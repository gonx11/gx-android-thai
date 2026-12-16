import { describe, expect, it, vi } from "vite-plus/test";
import { HttpTunnelWebSocket } from "./nativeWebSocket";

describe("HTTP fallback under interrupted connectivity", () => {
  it.each(["timeout", "malformed", "recovered"] as const)(
    "handles %s polling without replaying sent prompts",
    async (condition) => {
      vi.useFakeTimers();
      const original = globalThis.fetch;
      const received: string[] = [];
      const closed: number[] = [];
      let polls = 0;
      let sends = 0;
      let aborted = 0;
      globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/open")) return Response.json({ tunnelId: "unit", tunnelToken: "unit" });
        if (url.includes("/send")) {
          sends++;
          return Response.json({ ok: true });
        }
        if (!url.includes("/poll")) return Response.json({});
        polls++;
        if (condition === "timeout")
          return new Promise<Response>((_, reject) => {
            init?.signal?.addEventListener(
              "abort",
              () => {
                aborted++;
                reject(new Error("timeout"));
              },
              { once: true },
            );
          });
        if (polls > 6) return new Response(null, { status: 404 });
        if (condition === "malformed")
          return Response.json({ seq: polls, frames: [null], closed: false });
        if (polls === 1 || polls === 4) return new Response(null, { status: 503 });
        if (polls === 2 || polls === 5) throw new Error("network unavailable");
        return Response.json({ seq: polls / 3, frames: [String(polls)], closed: polls === 6 });
      });
      const ws = new HttpTunnelWebSocket("wss://example.org/ws");
      try {
        ws.onmessage = (event) => received.push(event.data);
        ws.onclose = (event) => closed.push(event.code);
        ws.send("queued");
        await vi.advanceTimersByTimeAsync(70000);
        expect(sends).toBe(1);
        expect(aborted).toBe(condition === "timeout" ? 3 : 0);
        expect(polls).toBe(condition === "recovered" ? 6 : 3);
        expect(received).toEqual(condition === "recovered" ? ["3", "6"] : []);
        expect(closed).toEqual([condition === "recovered" ? 1000 : 1006]);
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        ws.close();
        globalThis.fetch = original;
        vi.useRealTimers();
      }
    },
  );
});

describe("HTTP fallback when the native bridge ignores abort", () => {
  it.each(["open", "send", "poll", "response-body"] as const)(
    "ends a stalled %s and drops late events",
    async (stage) => {
      vi.useFakeTimers();
      const original = globalThis.fetch;
      const stalled = Promise.withResolvers<Response>();
      const body = Promise.withResolvers<unknown>();
      const received: string[] = [],
        closed: number[] = [];
      let sends = 0,
        polls = 0,
        opens = 0;
      globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/open"))
          return stage === "open"
            ? stalled.promise
            : Response.json({ tunnelId: "unit", tunnelToken: "unit" });
        if (url.includes("/send")) {
          sends++;
          return stage === "send" ? stalled.promise : Response.json({ ok: true });
        }
        if (url.includes("/poll")) {
          polls++;
          if (stage === "response-body")
            return Object.assign(Response.json({}), { json: () => body.promise });
          return stalled.promise;
        }
        return Response.json({});
      });
      const ws = new HttpTunnelWebSocket("wss://example.org/ai/ws");
      ws.onmessage = (event) => received.push(event.data);
      ws.onopen = () => {
        opens++;
      };
      ws.onclose = (event) => closed.push(event.code);
      ws.send("queued");
      try {
        await vi.advanceTimersByTimeAsync(70000);
        expect(closed).toEqual([1006]);
        expect(sends).toBe(stage === "open" ? 0 : 1);
        expect(polls).toBeLessThanOrEqual(3);
        body.resolve({ seq: 1, frames: ["late"], closed: true });
        stalled.resolve(
          Response.json(
            stage === "open"
              ? { tunnelId: "late", tunnelToken: "unit" }
              : { seq: 1, frames: ["late"], closed: true },
          ),
        );
        await vi.advanceTimersByTimeAsync(1);
        expect(opens).toBe(stage === "open" ? 0 : 1);
        expect(received).toEqual([]);
        expect(closed).toEqual([1006]);
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        ws.close();
        globalThis.fetch = original;
        vi.useRealTimers();
      }
    },
  );
});
