export * from "./microInteractions.logic";

export type MicroHapticKind = "selection" | "light" | "success" | "warning" | "error";

/** Triggers tactile feedback when supported, lazily loading expo-haptics so non-RN tests stay isolated. */
export function triggerHapticSafe(kind: MicroHapticKind): void {
  void import("expo-haptics")
    .then((Haptics) =>
      kind === "selection"
        ? Haptics.selectionAsync()
        : kind === "light"
          ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
          : kind === "success"
            ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
            : kind === "warning"
              ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
              : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
    )
    .catch(() => undefined);
}
