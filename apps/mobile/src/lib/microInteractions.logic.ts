export const GX_FOCUS_RING_COLOR = "#54eaca";

export interface FocusRingStyle {
  readonly borderWidth: number;
  readonly borderColor: string;
  readonly borderRadius: number;
}

/** Returns the shared TV/keyboard focus border style when an interactive control is focused and enabled. */
export function focusRingStyle(
  focused: boolean,
  disabled = false,
  borderRadius = 10,
): FocusRingStyle | undefined {
  if (!focused || disabled) return undefined;
  return {
    borderWidth: 2,
    borderColor: GX_FOCUS_RING_COLOR,
    borderRadius,
  };
}

export interface InFlightGuard {
  readonly isBusy: () => boolean;
  readonly run: <T>(action: () => T | Promise<T>) => T | Promise<T> | undefined;
}

function isThenable<T>(value: T | Promise<T>): value is Promise<T> {
  return (
    value !== null &&
    (typeof value === "object" || typeof value === "function") &&
    "then" in value &&
    typeof (value as PromiseLike<unknown>).then === "function"
  );
}

/** Prevents duplicate invocations while an async action is already running. */
export function createInFlightGuard(): InFlightGuard {
  let busy = false;
  return {
    isBusy: () => busy,
    run: <T>(action: () => T | Promise<T>) => {
      if (busy) return undefined;
      const result = action();
      if (!isThenable(result)) return result;
      busy = true;
      return result.finally(() => {
        busy = false;
      });
    },
  };
}

/** Normalizes hold-to-confirm elapsed progress to the `[0, 1]` interval. */
export function computeHoldProgress(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return elapsedMs > 0 ? 1 : 0;
  if (elapsedMs <= 0) return 0;
  if (elapsedMs >= durationMs) return 1;
  return elapsedMs / durationMs;
}

/** Triggers a subtle badge bump only when a positive count changes after initial mount. */
export function shouldTriggerBadgeBump(previousCount: number | null, nextCount: number): boolean {
  return previousCount !== null && previousCount !== nextCount && nextCount > 0;
}
