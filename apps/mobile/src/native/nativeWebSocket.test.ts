import { describe, expect, it, vi } from "vite-plus/test";
import { HttpTunnelWebSocket, shouldUseHttpTunnel } from "./nativeWebSocket";

describe("shouldUseHttpTunnel", () => {
  it("routes /ai/* and *.workers.dev URLs through HttpTunnelWebSocket while keeping local WS native", () => {
    expect(
      shouldUseHttpTunnel("wss://gnal-connect.gonamol43.workers.dev/ai/t3/ws?ticket=abc"),
    ).toBe(true);
    expect(shouldUseHttpTunnel("http://127.0.0.1:43920/ai/t3/ws")).toBe(true);
    expect(shouldUseHttpTunnel("ws://192.168.1.5:3773/ws?ticket=abc")).toBe(false);
    expect(shouldUseHttpTunnel("wss://desktop.tailnet.ts.net/ws")).toBe(false);
  });
});

describe("HttpTunnelWebSocket", () => {
  it("opens, queues sends, delivers polled messages, and closes cleanly", async () => {
    const calls: Array<{
      url: string;
      method: string;
      headers?: Record<string, string>;
      body?: string;
    }> = [];
    let pollCount = 0;

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? "GET";
      calls.push({
        url,
        method,
        headers: init?.headers as Record<string, string> | undefined,
        body: typeof init?.body === "string" ? init.body : undefined,
      });

      if (url.includes("/ws-tunnel/open")) {
        return new Response(JSON.stringify({ tunnelId: "tun_1", tunnelToken: "tok_secret" }), {
          status: 200,
        });
      }
      if (url.includes("/ws-tunnel/send")) {
        return new Response(JSON.stringify({ ok: true, closed: false }), { status: 200 });
      }
      if (url.includes("/ws-tunnel/poll")) {
        pollCount += 1;
        if (pollCount === 1) {
          return new Response(
            JSON.stringify({ seq: 1, frames: ['{"_tag":"Pong"}'], closed: false }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ seq: 1, frames: [], closed: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    try {
      const messages: string[] = [];
      let opened = false;
      let closedCode: number | undefined;

      await new Promise<void>((resolveTest) => {
        const ws = new HttpTunnelWebSocket(
          "wss://gnal-connect.gonamol43.workers.dev/ai/t3/ws?ticket=wst_abc",
        );
        // Queue frame synchronously before /open completes
        ws.send('{"_tag":"Ping"}');
        ws.onopen = () => {
          opened = true;
        };
        ws.onmessage = (ev) => {
          messages.push(ev.data);
        };
        ws.onclose = (ev) => {
          closedCode = ev.code;
          resolveTest();
        };
      });

      expect(opened).toBe(true);
      expect(messages).toEqual(['{"_tag":"Pong"}']);
      expect(closedCode).toBe(1000);
      expect(calls[0]?.url).toBe(
        "https://gnal-connect.gonamol43.workers.dev/ai/t3/ws-tunnel/open?ticket=wst_abc",
      );
      const sendCall = calls.find((c) => c.url.includes("/ws-tunnel/send"));
      expect(sendCall?.headers?.["Authorization"]).toBe("Bearer tok_secret");
      expect(JSON.parse(sendCall?.body ?? "{}")).toEqual({
        tunnelId: "tun_1",
        frames: ['{"_tag":"Ping"}'],
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("forwards Authorization header from constructor options to /ws-tunnel/open when no ?ticket is present", async () => {
    const calls: Array<{ url: string; method: string; headers?: Record<string, string> }> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      calls.push({
        url,
        method: init?.method ?? "GET",
        headers: init?.headers as Record<string, string> | undefined,
      });
      if (url.includes("/ws-tunnel/open")) {
        return new Response(JSON.stringify({ tunnelId: "tun_2", tunnelToken: "tok_2" }), {
          status: 200,
        });
      }
      if (url.includes("/ws-tunnel/poll")) {
        return new Response(JSON.stringify({ seq: 0, frames: [], closed: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    try {
      let opened = false;
      await new Promise<void>((resolveTest) => {
        const ws = new HttpTunnelWebSocket("wss://gnal-connect.gonamol43.workers.dev/ai/t3/ws", {
          authorization: "Bearer agy_dev_test_token",
        });
        ws.onopen = () => {
          opened = true;
        };
        ws.onclose = () => {
          resolveTest();
        };
      });
      expect(opened).toBe(true);
      expect(calls[0]?.url).toBe("https://gnal-connect.gonamol43.workers.dev/ai/t3/ws-tunnel/open");
      expect(calls[0]?.headers?.["authorization"]).toBe("Bearer agy_dev_test_token");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("extracts ?wsTicket= query parameter and forwards it to /ws-tunnel/open", async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      calls.push({ url, method: init?.method ?? "GET" });
      if (url.includes("/ws-tunnel/open")) {
        return new Response(JSON.stringify({ tunnelId: "tun_3", tunnelToken: "tok_3" }), {
          status: 200,
        });
      }
      if (url.includes("/ws-tunnel/poll")) {
        return new Response(JSON.stringify({ seq: 0, frames: [], closed: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    try {
      let opened = false;
      await new Promise<void>((resolveTest) => {
        const ws = new HttpTunnelWebSocket(
          "wss://gnal-connect.gonamol43.workers.dev/ai/t3/ws?wsTicket=wst_xyz",
        );
        ws.onopen = () => {
          opened = true;
        };
        ws.onclose = () => {
          resolveTest();
        };
      });
      expect(opened).toBe(true);
      expect(calls[0]?.url).toBe(
        "https://gnal-connect.gonamol43.workers.dev/ai/t3/ws-tunnel/open?ticket=wst_xyz",
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

it("preserves pre-open send order, ignores repeated sequence batches and respects removed listeners", async () => {
  const original = globalThis.fetch;
  const sent: string[] = [];
  let i = 0;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).includes("/open"))
      return Response.json({ tunnelId: "unit", tunnelToken: "unit" });
    if (String(input).includes("/send")) {
      sent.push(...JSON.parse(String(init?.body)).frames);
      return Response.json({ ok: true });
    }
    i++;
    return Response.json(
      i < 3
        ? { seq: 1, frames: ["first"], closed: false }
        : { seq: 2, frames: ["last"], closed: true },
    );
  });
  try {
    const received: string[] = [],
      invoked: string[] = [];
    await new Promise<void>((resolve) => {
      const ws = new HttpTunnelWebSocket("wss://example.org/ws");
      ws.send("queued");
      ws.onopen = () => ws.send("after");
      ws.onmessage = (ev) => received.push(ev.data);
      const handler = () => {
        invoked.push("first");
        ws.removeEventListener("message", handler);
      };
      ws.addEventListener("message", handler);
      ws.onclose = () => resolve();
    });
    expect.soft(received).toEqual(["first", "last"]);
    expect.soft(sent).toEqual(["queued", "after"]);
    expect(invoked).toHaveLength(1);
  } finally {
    globalThis.fetch = original;
  }
});
