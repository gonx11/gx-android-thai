import * as Layer from "effect/Layer";
import * as Socket from "effect/socket/Socket";

const TUNNEL_POLL_WAIT_MS = 6500;
const MAX_TRANSIENT_ERRORS = 3;
const MAX_SEND_TRANSIENT_RETRIES = 2;

function computeBackoffWithJitterMs(attempt: number, baseMs = 350, capMs = 3000): number {
  const exp = Math.min(capMs, baseMs * 2 ** Math.max(0, attempt - 1));
  const jitter = 0.75 + Math.random() * 0.5;
  return Math.round(exp * jitter);
}

export function shouldUseHttpTunnel(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.pathname === "/ai" ||
      parsed.pathname.startsWith("/ai/") ||
      parsed.hostname.endsWith(".workers.dev")
    );
  } catch {
    return false;
  }
}

type ListenerEntry = {
  readonly original: EventListenerOrEventListenerObject;
  readonly once: boolean;
};

function decodeOutgoingData(data: string | ArrayBufferLike | Blob | ArrayBufferView): string {
  if (typeof data === "string") {
    return data;
  }
  if (ArrayBuffer.isView(data)) {
    return new TextDecoder().decode(data);
  }
  if (data instanceof ArrayBuffer) {
    return new TextDecoder().decode(new Uint8Array(data));
  }
  return String(data);
}

export class HttpTunnelWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  readonly url: string;
  readonly protocol = "";
  readonly extensions = "";
  readonly bufferedAmount = 0;
  binaryType: BinaryType = "blob";
  readyState: number = HttpTunnelWebSocket.CONNECTING;

  onopen: ((ev: Event) => unknown) | null = null;
  onmessage: ((ev: MessageEvent<string>) => unknown) | null = null;
  onerror: ((ev: Event) => unknown) | null = null;
  onclose: ((ev: CloseEvent) => unknown) | null = null;

  private readonly listeners = new Map<string, ListenerEntry[]>();
  private readonly baseHttpUrl: string;
  private readonly ticket: string | null;
  private readonly openHeaders: Record<string, string> | undefined;
  private readonly pendingOutgoing: string[] = [];
  private tunnelId: string | null = null;
  private tunnelToken: string | null = null;
  private lastSeq = 0;
  private delivered = false;
  private sendChain: Promise<void> = Promise.resolve();
  private abortController = new AbortController();
  private disposed = false;

  constructor(url: string, openHeaders?: Readonly<Record<string, string>>) {
    this.url = url;
    this.openHeaders = openHeaders ? { ...openHeaders } : undefined;
    const parsed = new URL(url);
    const httpProto =
      parsed.protocol === "wss:" ? "https:" : parsed.protocol === "ws:" ? "http:" : parsed.protocol;
    this.ticket = parsed.searchParams.get("wsTicket") ?? parsed.searchParams.get("ticket");
    const strippedPath = parsed.pathname.replace(/\/ws\/?$/, "");
    const mounted = strippedPath === "/" ? "" : strippedPath;
    this.baseHttpUrl = `${httpProto}//${parsed.host}${mounted}`;

    void this.connectAndPoll();
  }

  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ): void {
    if (!listener) {
      return;
    }
    const once = typeof options === "object" ? Boolean(options?.once) : false;
    const current = this.listeners.get(type) ?? [];
    if (!current.some((item) => item.original === listener)) {
      this.listeners.set(type, [...current, { original: listener, once }]);
    }
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null): void {
    if (!listener) {
      return;
    }
    const current = this.listeners.get(type);
    if (!current) {
      return;
    }
    this.listeners.set(
      type,
      current.filter((item) => item.original !== listener),
    );
  }

  send(data: string | ArrayBufferLike | Blob | ArrayBufferView): void {
    if (
      this.disposed ||
      this.readyState === HttpTunnelWebSocket.CLOSING ||
      this.readyState === HttpTunnelWebSocket.CLOSED
    ) {
      throw new Error("WebSocket is not open.");
    }
    const text = decodeOutgoingData(data);
    if (!this.tunnelId || this.readyState !== HttpTunnelWebSocket.OPEN) {
      this.pendingOutgoing.push(text);
      return;
    }
    this.enqueueSend([text]);
  }

  close(code = 1000, reason = ""): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    const wasOpen =
      this.readyState === HttpTunnelWebSocket.OPEN ||
      this.readyState === HttpTunnelWebSocket.CONNECTING;
    this.readyState = HttpTunnelWebSocket.CLOSED;
    this.pendingOutgoing.length = 0;
    this.abortController.abort();

    if (this.tunnelId && this.tunnelToken) {
      const id = this.tunnelId;
      const tok = this.tunnelToken;
      void fetch(`${this.baseHttpUrl}/ws-tunnel/close`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify({ tunnelId: id }),
        keepalive: true,
      }).catch(() => undefined);
    }

    if (wasOpen) {
      this.dispatch("close", { type: "close", code, reason, wasClean: code === 1000 });
    }
  }

  private async request<T>(
    url: string,
    init: RequestInit,
    consume: (r: Response) => Promise<T>,
  ): Promise<T> {
    const parent = this.abortController.signal;
    if (parent.aborted) throw new Error("Closed tunnel");
    const controller = new AbortController();
    // Some native fetch implementations ignore abort during response/body reads.
    // Settle the logical request independently so the connection can recover.
    let rejectStop!: (reason: Error) => void;
    const stopped = new Promise<never>((_, reject) => {
      rejectStop = reject;
    });
    const cancel = () => {
      rejectStop(new Error(parent.aborted ? "Closed tunnel" : "Tunnel timed out"));
      controller.abort();
    };
    const timeout = setTimeout(cancel, 20000);
    parent.addEventListener("abort", cancel, { once: true });
    try {
      const receive = async () => {
        const res = await fetch(url, { ...init, signal: controller.signal });
        if (controller.signal.aborted) throw new Error("Aborted tunnel request");
        return consume(res);
      };
      return await Promise.race([receive(), stopped]);
    } finally {
      clearTimeout(timeout);
      parent.removeEventListener("abort", cancel);
    }
  }

  private waitBackoff(attempt: number): Promise<void> {
    const parent = this.abortController.signal;
    if (this.disposed || parent.aborted) return Promise.resolve();
    const delayMs = computeBackoffWithJitterMs(attempt);
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        parent.removeEventListener("abort", done);
        resolve();
      };
      const timer = setTimeout(done, delayMs);
      parent.addEventListener("abort", done, { once: true });
    });
  }

  private enqueueSend(frames: readonly string[]): void {
    const id = this.tunnelId;
    const tok = this.tunnelToken;
    if (!id || !tok || frames.length === 0) {
      return;
    }
    this.sendChain = this.sendChain
      .then(async () => {
        let attempt = 0;
        while (!this.disposed) {
          try {
            const res = await this.request(
              `${this.baseHttpUrl}/ws-tunnel/send`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${tok}`,
                },
                body: JSON.stringify({ tunnelId: id, frames }),
              },
              async (r) => r,
            );
            if (res.status === 401 || res.status === 404) {
              this.failAndClose(res.status === 401 ? 4401 : 1006, `Tunnel send HTTP ${res.status}`);
              return;
            }
            if (res.ok) {
              return;
            }
            if (
              (res.status === 502 || res.status === 503 || res.status === 504 || res.status === 522 || res.status === 524) &&
              attempt < MAX_SEND_TRANSIENT_RETRIES
            ) {
              attempt += 1;
              await this.waitBackoff(attempt);
              continue;
            }
            throw new Error(`Tunnel send failed with HTTP ${res.status}`);
          } catch (error) {
            if (this.disposed || this.abortController.signal.aborted) {
              return;
            }
            // Do not retry a 20s stalled send timeout to avoid duplicate frame delivery.
            throw error;
          }
        }
      })
      .catch((error) => {
        if (!this.disposed) {
          this.dispatch("error", { type: "error", error });
          this.failAndClose(1006, error instanceof Error ? error.message : "Tunnel send failed");
        }
      });
  }

  private async connectAndPoll(): Promise<void> {
    try {
      const openUrl = `${this.baseHttpUrl}/ws-tunnel/open${
        this.ticket ? `?ticket=${encodeURIComponent(this.ticket)}` : ""
      }`;
      const { res: openRes, body: opened } = await this.request(
        openUrl,
        {
          method: "POST",
          ...(this.openHeaders ? { headers: this.openHeaders } : {}),
        },
        async (res) => ({
          res,
          body: res.ok ? ((await res.json()) as { tunnelId: string; tunnelToken: string }) : null,
        }),
      );
      if (!openRes.ok) {
        this.dispatch("error", { type: "error", message: `Tunnel open HTTP ${openRes.status}` });
        this.failAndClose(
          openRes.status === 401 ? 4401 : 1006,
          `Tunnel open failed: HTTP ${openRes.status}`,
        );
        return;
      }
      if (
        !opened ||
        typeof opened.tunnelId !== "string" ||
        !opened.tunnelId ||
        typeof opened.tunnelToken !== "string" ||
        !opened.tunnelToken
      )
        throw new Error("Malformed tunnel handshake");
      if (this.disposed) {
        return;
      }
      this.tunnelId = opened.tunnelId;
      this.tunnelToken = opened.tunnelToken;
      this.readyState = HttpTunnelWebSocket.OPEN;

      if (this.pendingOutgoing.length > 0) {
        const flush = this.pendingOutgoing.splice(0, this.pendingOutgoing.length);
        this.enqueueSend(flush);
      }

      // An open handler can send synchronously. Earlier queued frames go first.
      this.dispatch("open", { type: "open" });
      let transientErrors = 0;
      while (!this.disposed) {
        try {
          const pollUrl = `${this.baseHttpUrl}/ws-tunnel/poll?tunnelId=${encodeURIComponent(
            this.tunnelId,
          )}&afterSeq=${this.lastSeq}&waitMs=${TUNNEL_POLL_WAIT_MS}`;
          const { res: pollRes, body } = await this.request(
            pollUrl,
            {
              method: "GET",
              headers: {
                Authorization: `Bearer ${this.tunnelToken}`,
              },
            },
            async (res) => ({ res, body: res.ok ? await res.json() : null }),
          );
          if (this.disposed) {
            break;
          }
          if (pollRes.status === 401 || pollRes.status === 404) {
            this.failAndClose(
              pollRes.status === 401 ? 4401 : 1006,
              `Tunnel closed: HTTP ${pollRes.status}`,
            );
            break;
          }
          if (!pollRes.ok) {
            transientErrors += 1;
            if (transientErrors >= MAX_TRANSIENT_ERRORS) {
              this.failAndClose(1006, `Tunnel poll HTTP ${pollRes.status}`);
              break;
            }
            await this.waitBackoff(transientErrors);
            continue;
          }

          const payload = body as {
            readonly seq: number;
            readonly frames: readonly string[];
            readonly closed: boolean;
          };
          if (this.disposed) break;
          if (
            !Number.isSafeInteger(payload?.seq) ||
            payload.seq < 0 ||
            !Array.isArray(payload.frames) ||
            !payload.frames.every((frame) => typeof frame === "string")
          ) {
            throw new Error("Malformed tunnel response");
          }
          transientErrors = 0;
          const replay = this.delivered && payload.seq <= this.lastSeq;
          if (!replay && payload.frames.length) this.delivered = true;
          this.lastSeq = Math.max(this.lastSeq, payload.seq);
          for (const frame of replay ? [] : payload.frames) {
            if (this.disposed) {
              break;
            }
            this.dispatch("message", { type: "message", data: frame, origin: this.baseHttpUrl });
          }
          if (payload.closed) {
            this.failAndClose(1000, "Server closed tunnel");
            break;
          }
        } catch (err) {
          if (this.disposed) {
            break;
          }
          transientErrors += 1;
          if (transientErrors >= MAX_TRANSIENT_ERRORS) {
            this.dispatch("error", { type: "error", error: err });
            this.failAndClose(1006, err instanceof Error ? err.message : "Tunnel poll error");
            break;
          }
          await this.waitBackoff(transientErrors);
        }
      }
    } catch (error) {
      if (!this.disposed) {
        this.dispatch("error", { type: "error", error });
        this.failAndClose(1006, error instanceof Error ? error.message : "Tunnel connection error");
      }
    }
  }

  private failAndClose(code: number, reason: string): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.readyState = HttpTunnelWebSocket.CLOSED;
    this.pendingOutgoing.length = 0;
    this.abortController.abort();
    this.dispatch("close", { type: "close", code, reason, wasClean: code === 1000 });
  }

  private dispatch(type: string, eventObj: Record<string, unknown>): void {
    const prop =
      type === "open"
        ? this.onopen
        : type === "message"
          ? this.onmessage
          : type === "error"
            ? this.onerror
            : type === "close"
              ? this.onclose
              : null;
    if (typeof prop === "function") {
      try {
        prop.call(this, eventObj as never);
      } catch {
        // Ignore handler exception
      }
    }

    const registered = this.listeners.get(type);
    if (!registered || registered.length === 0) {
      return;
    }
    for (const entry of registered) {
      if (!this.listeners.get(type)?.includes(entry)) continue;
      if (entry.once) this.removeEventListener(type, entry.original);
      try {
        if (typeof entry.original === "function") {
          entry.original.call(this, eventObj as unknown as Event);
        } else {
          entry.original.handleEvent(eventObj as unknown as Event);
        }
      } catch {
        // Ignore listener exception
      }
    }
  }
}

function extractSocketHeaders(options: unknown): Readonly<Record<string, string>> | undefined {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    return undefined;
  }
  const raw = (options as { readonly headers?: unknown }).headers;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return undefined;
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string" && v.length > 0) {
      out[k] = v;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export const layer = Layer.succeed(Socket.WebSocketConstructor)((url, options) => {
  const headers = extractSocketHeaders(options);
  if (shouldUseHttpTunnel(url)) {
    return new HttpTunnelWebSocket(url, headers) as unknown as Socket.WebSocketLike;
  }
  const protocols =
    typeof options === "string" || Array.isArray(options)
      ? options
      : options && typeof options === "object" && "protocols" in options
        ? (options as { readonly protocols?: string | string[] }).protocols
        : undefined;
  if (headers) {
    return new (globalThis.WebSocket as unknown as new (
      u: string,
      p?: string | string[],
      o?: { readonly headers?: Readonly<Record<string, string>> },
    ) => globalThis.WebSocket)(url, protocols, { headers });
  }
  return new globalThis.WebSocket(url, protocols);
});
