import { describe, expect, it, vi } from "vite-plus/test";

import {
  GX_FOCUS_RING_COLOR,
  computeHoldProgress,
  createInFlightGuard,
  focusRingStyle,
  shouldTriggerBadgeBump,
} from "./microInteractions.logic";

describe("microInteractions.logic", () => {
  describe("focusRingStyle", () => {
    it("returns the focus ring when focused and enabled", () => {
      expect(focusRingStyle(true)).toEqual({
        borderWidth: 2,
        borderColor: GX_FOCUS_RING_COLOR,
        borderRadius: 10,
      });
      expect(focusRingStyle(true, false, 16)).toEqual({
        borderWidth: 2,
        borderColor: GX_FOCUS_RING_COLOR,
        borderRadius: 16,
      });
    });

    it("returns undefined when blurred or disabled", () => {
      expect(focusRingStyle(false)).toBeUndefined();
      expect(focusRingStyle(true, true)).toBeUndefined();
    });
  });

  describe("createInFlightGuard", () => {
    it("passes through synchronous return values without locking", () => {
      const guard = createInFlightGuard();
      const action = vi.fn(() => 42);

      expect(guard.run(action)).toBe(42);
      expect(guard.isBusy()).toBe(false);
      expect(guard.run(action)).toBe(42);
      expect(action).toHaveBeenCalledTimes(2);
    });

    it("blocks duplicate taps while an async action is pending and releases on resolve", async () => {
      const guard = createInFlightGuard();
      let resolvePending!: (value: string) => void;
      const action = vi.fn(
        () =>
          new Promise<string>((resolve) => {
            resolvePending = resolve;
          }),
      );

      const first = guard.run(action);
      expect(guard.isBusy()).toBe(true);
      expect(guard.run(action)).toBeUndefined();
      expect(action).toHaveBeenCalledTimes(1);

      resolvePending("ok");
      await expect(first).resolves.toBe("ok");
      expect(guard.isBusy()).toBe(false);

      const second = guard.run(action);
      expect(action).toHaveBeenCalledTimes(2);
      resolvePending("again");
      await expect(second).resolves.toBe("again");
    });

    it("releases the guard even when an async action rejects", async () => {
      const guard = createInFlightGuard();
      const failing = vi.fn(async () => {
        throw new Error("network");
      });

      await expect(guard.run(failing)).rejects.toThrow("network");
      expect(guard.isBusy()).toBe(false);

      const ok = vi.fn(() => "recovered");
      expect(guard.run(ok)).toBe("recovered");
    });
  });

  describe("computeHoldProgress", () => {
    it("clamps elapsed time across boundaries and zero duration", () => {
      expect(computeHoldProgress(-50, 900)).toBe(0);
      expect(computeHoldProgress(0, 900)).toBe(0);
      expect(computeHoldProgress(450, 900)).toBe(0.5);
      expect(computeHoldProgress(1200, 900)).toBe(1);
      expect(computeHoldProgress(0, 0)).toBe(0);
      expect(computeHoldProgress(10, 0)).toBe(1);
    });
  });

  describe("shouldTriggerBadgeBump", () => {
    it("bumps only when a positive count changes after initial mount", () => {
      expect(shouldTriggerBadgeBump(null, 3)).toBe(false);
      expect(shouldTriggerBadgeBump(3, 3)).toBe(false);
      expect(shouldTriggerBadgeBump(3, 4)).toBe(true);
      expect(shouldTriggerBadgeBump(4, 2)).toBe(true);
      expect(shouldTriggerBadgeBump(1, 0)).toBe(false);
    });
  });
});
