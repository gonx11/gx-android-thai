import * as Dialog from "../../components/ui/Dialog";
import { SymbolView } from "../../components/ui/AppSymbol";
import { useGT } from "gt-react-native";
import { memo, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Pressable, type ColorValue } from "react-native";
import Animated, {
  cancelAnimation,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { useDeadlinePassed } from "../../lib/clock";
import { tryCopyTextWithHaptic } from "../../lib/copyTextWithHaptic";
import { focusRingStyle } from "../../lib/microInteractions.logic";

const COPY_FEEDBACK_DURATION_MS = 1200;

export const CopyTextButton = memo(function CopyTextButton(props: {
  readonly accessibilityLabel: string;
  readonly text: string;
  readonly onBeforeCopy?: () => void;
  readonly onCopy?: () => Promise<void>;
  /** Lets a long-press menu wrap the button (`Menu` injects it on Android). */
  readonly onLongPress?: () => void;
  readonly tintColor?: ColorValue;
  readonly copiedTintColor?: ColorValue;
  readonly backgroundColor?: ColorValue;
  readonly borderColor?: ColorValue;
  readonly iconSize?: number;
  readonly buttonSize?: number;
}) {
  const gt = useGT();
  const copyingRef = useRef(false);
  const [focused, setFocused] = useState(false);
  const [copiedAtMs, setCopiedAtMs] = useState<number | null>(null);
  const iconScale = useSharedValue(1);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cancels copy icon animation on unmount
  useLayoutEffect(() => () => cancelAnimation(iconScale), [iconScale]);
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
  }));
  const feedbackEnded = useDeadlinePassed(
    copiedAtMs === null ? null : copiedAtMs + COPY_FEEDBACK_DURATION_MS,
  );
  const copied = copiedAtMs !== null && !feedbackEnded;
  const disabled = props.text.length === 0;
  const focusRing = focusRingStyle(focused, disabled, 9);

  return (
    <Pressable
      focusable={!disabled}
      accessibilityRole="button"
      accessibilityLabel={copied ? gt`Copied` : props.accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onLongPress={props.onLongPress}
      onPress={async () => {
        if (copyingRef.current || disabled) return;
        copyingRef.current = true;
        props.onBeforeCopy?.();
        let copiedOk = false;
        try {
          if (props.onCopy) {
            await props.onCopy();
            copiedOk = true;
          } else {
            copiedOk = await tryCopyTextWithHaptic(props.text);
          }
        } catch {
          copiedOk = false;
        }
        copyingRef.current = false;
        if (!copiedOk) {
          Dialog.alert(gt`Could not copy`, gt`Try again.`);
          return;
        }
        iconScale.set(0.84);
        iconScale.set(withTiming(1, { duration: 140, reduceMotion: ReduceMotion.System }));
        setCopiedAtMs(Date.now());
        AccessibilityInfo.announceForAccessibility(gt`Copied`);
      }}
      style={({ pressed }) => [
        {
          width: props.buttonSize ?? 30,
          height: props.buttonSize ?? 30,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 9,
          borderWidth: props.borderColor ? 1 : 0,
          borderColor: props.borderColor,
          backgroundColor: props.backgroundColor,
          opacity: pressed ? 0.52 : 1,
        },
        focusRing,
      ]}
    >
      <Animated.View style={iconStyle}>
        <SymbolView
          name={
            copied
              ? { ios: "checkmark", android: "check" }
              : { ios: "doc.on.doc", android: "content_copy" }
          }
          size={props.iconSize ?? 13}
          tintColor={copied ? (props.copiedTintColor ?? props.tintColor) : props.tintColor}
          tintColorClassName={props.tintColor ? undefined : "accent-foreground"}
          type="monochrome"
        />
      </Animated.View>
    </Pressable>
  );
});
