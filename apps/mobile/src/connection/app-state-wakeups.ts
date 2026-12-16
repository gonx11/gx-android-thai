import type { Wakeups } from "@t3tools/client-runtime/connection";

const MOBILE_LONG_BACKGROUND_AFTER_MS = 10_000;

export type MobileApplicationActiveWakeup = Extract<
  Wakeups.ConnectionWakeup,
  "application-active-probe" | "application-active-long"
>;

export function mobileApplicationActiveWakeup(
  backgroundedAtMs: number | null,
  activeAtMs: number,
  android = false,
): MobileApplicationActiveWakeup | null {
  // iOS goes inactive without suspending for Control Center, alerts, and the app switcher.
  if (backgroundedAtMs === null) return null;
  // Keep probing the existing socket during short Android app switches.
  // A dead connection still takes the normal silent socket recovery path.
  const longAfter = android ? 45_000 : MOBILE_LONG_BACKGROUND_AFTER_MS;
  return activeAtMs - backgroundedAtMs >= longAfter
    ? "application-active-long"
    : "application-active-probe";
}
