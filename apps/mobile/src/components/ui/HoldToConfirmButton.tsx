import { useLayoutEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { cn } from "../../lib/cn";
import {
  createInFlightGuard,
  focusRingStyle,
  triggerHapticSafe,
} from "../../lib/microInteractions";
import { AppActivityIndicator } from "./AppActivityIndicator";
import { SymbolView } from "./AppSymbol";
import { AppText } from "./AppText";
import * as Dialog from "./Dialog";

const DEFAULT_HOLD_DURATION_MS = 900;

/**
 * Destructive confirmation control that requires a sustained touch hold to confirm, while offering
 * an explicit accessible dialog fallback for keyboard, D-Pad, and screen-reader users.
 */
export function HoldToConfirmButton(props: {
  readonly label: string;
  readonly holdingLabel?: string;
  readonly shortPressHint?: string;
  readonly accessibleFallbackLabel: string;
  readonly confirmDialogTitle: string;
  readonly confirmDialogMessage: string;
  readonly confirmActionLabel: string;
  readonly cancelActionLabel: string;
  readonly durationMs?: number;
  readonly disabled?: boolean;
  readonly loading?: boolean;
  readonly onConfirm: () => void | Promise<unknown>;
}) {
  const durationMs = props.durationMs ?? DEFAULT_HOLD_DURATION_MS;
  const disabled = Boolean(props.disabled || props.loading);
  const [holding, setHolding] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [mainFocused, setMainFocused] = useState(false);
  const [fallbackFocused, setFallbackFocused] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completedRef = useRef(false);
  const confirmGuardRef = useRef<ReturnType<typeof createInFlightGuard> | null>(null);

  const progress = useSharedValue(0);
  const trackWidth = useSharedValue(0);

  const clearHoldTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears active hold timer and Reanimated progress on unmount
  useLayoutEffect(
    () => () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      cancelAnimation(progress);
    },
    [progress],
  );

  const fillStyle = useAnimatedStyle(() => ({
    width: trackWidth.value * progress.value,
  }));

  const executeConfirm = () => {
    if (disabled) return;
    if (confirmGuardRef.current === null) confirmGuardRef.current = createInFlightGuard();
    void confirmGuardRef.current.run(props.onConfirm);
  };

  const openConfirmDialog = () => {
    if (disabled) return;
    Dialog.confirm({
      title: props.confirmDialogTitle,
      message: props.confirmDialogMessage,
      confirmText: props.confirmActionLabel,
      cancelText: props.cancelActionLabel,
      destructive: true,
      onConfirm: executeConfirm,
    });
  };

  const startHold = () => {
    if (disabled) return;
    clearHoldTimer();
    completedRef.current = false;
    setHolding(true);
    setShowHint(false);
    triggerHapticSafe("light");
    progress.set(0);
    progress.set(
      withTiming(1, {
        duration: durationMs,
        easing: Easing.linear,
        reduceMotion: ReduceMotion.System,
      }),
    );
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      completedRef.current = true;
      setHolding(false);
      triggerHapticSafe("warning");
      executeConfirm();
    }, durationMs);
  };

  const cancelHold = () => {
    if (!holding && timerRef.current === null) return;
    clearHoldTimer();
    setHolding(false);
    if (!completedRef.current) {
      setShowHint(true);
      progress.set(withTiming(0, { duration: 120, reduceMotion: ReduceMotion.System }));
    }
  };

  return (
    <View className="gap-2">
      <Pressable
        focusable={!disabled}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={holding ? (props.holdingLabel ?? props.label) : props.label}
        accessibilityHint={props.shortPressHint}
        accessibilityState={{ disabled, busy: Boolean(props.loading) }}
        accessibilityActions={
          disabled ? undefined : [{ name: "activate", label: props.confirmDialogTitle }]
        }
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "activate") openConfirmDialog();
        }}
        onFocus={() => setMainFocused(true)}
        onBlur={() => setMainFocused(false)}
        onPressIn={startHold}
        onPressOut={cancelHold}
        onLayout={(event) => {
          trackWidth.set(event.nativeEvent.layout.width);
        }}
        style={focusRingStyle(mainFocused, disabled, 999)}
        className={cn(
          "min-h-[48px] w-full flex-row items-center justify-center gap-2 overflow-hidden rounded-full border px-5",
          disabled ? "border-border-subtle bg-subtle-strong" : "border-danger-border bg-danger/10",
        )}
      >
        <Animated.View
          pointerEvents="none"
          className="absolute inset-y-0 left-0 bg-danger/25"
          style={fillStyle}
        />
        {props.loading ? (
          <AppActivityIndicator colorClassName="accent-danger-foreground" />
        ) : (
          <SymbolView
            name="trash"
            size={16}
            tintColorClassName={disabled ? "accent-foreground-muted" : "accent-danger-foreground"}
          />
        )}
        <AppText
          textRole="footnote"
          className={cn(
            "font-t3-medium",
            disabled ? "text-foreground-muted" : "text-danger-foreground",
          )}
        >
          {holding ? (props.holdingLabel ?? props.label) : props.label}
        </AppText>
      </Pressable>

      {showHint && props.shortPressHint ? (
        <AppText
          textRole="caption"
          accessibilityLiveRegion="polite"
          className="px-2 text-center text-foreground-muted"
        >
          {props.shortPressHint}
        </AppText>
      ) : null}

      <Pressable
        focusable={!disabled}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={props.accessibleFallbackLabel}
        accessibilityState={{ disabled }}
        onFocus={() => setFallbackFocused(true)}
        onBlur={() => setFallbackFocused(false)}
        onPress={openConfirmDialog}
        style={focusRingStyle(fallbackFocused, disabled, 10)}
        className="min-h-10 items-center justify-center self-center rounded-[10px] px-3 py-1.5 active:opacity-65"
      >
        <AppText
          textRole="caption"
          className={cn(
            "font-t3-medium underline",
            disabled ? "text-foreground-muted" : "text-danger-foreground",
          )}
        >
          {props.accessibleFallbackLabel}
        </AppText>
      </Pressable>
    </View>
  );
}
