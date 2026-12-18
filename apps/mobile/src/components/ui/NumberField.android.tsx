import { useGT } from "gt-react-native";
import { useEffect, useLayoutEffect, useRef } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { triggerHapticSafe } from "../../lib/microInteractions";
import { AppText } from "./AppText";
import { IconButton } from "./IconButton";
import type { NumberFieldProps } from "./NumberField.types";

export function NumberField(props: NumberFieldProps) {
  const gt = useGT();
  const valueScale = useSharedValue(1);
  const prevValueRef = useRef(props.value);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cancels number bump animation on unmount
  useLayoutEffect(() => () => cancelAnimation(valueScale), [valueScale]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- animates a brief value bump when the stepper count changes
  useEffect(() => {
    if (prevValueRef.current !== props.value) {
      prevValueRef.current = props.value;
      valueScale.set(1.12);
      valueScale.set(withTiming(1, { duration: 140, reduceMotion: ReduceMotion.System }));
    }
  }, [props.value, valueScale]);
  const valueAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: valueScale.value }],
  }));

  const adjust = (amount: number) => {
    if (props.disabled) return;
    const next = Math.max(props.min, Math.min(props.max, props.value + amount));
    if (next !== props.value) {
      triggerHapticSafe("selection");
      props.onValueChange(next);
    }
  };

  return (
    <View className="shrink-0 flex-row items-center">
      <View
        pointerEvents="none"
        className="absolute inset-x-0 rounded-full bg-subtle"
        style={{ height: 32 }}
      />
      <IconButton
        icon="minus"
        accessibilityLabel={gt`Decrease ${{ label: props.label }}`}
        disabled={props.disabled || props.value <= props.min}
        onPress={() => adjust(-1)}
      />
      <Animated.View style={valueAnimatedStyle}>
        <AppText
          textRole="body"
          className="min-w-8 text-center"
          style={{ fontVariant: ["tabular-nums"] }}
          accessibilityRole="adjustable"
          accessibilityLabel={gt`${{ label: props.label }}: ${{ value: props.formatValue?.(props.value) ?? props.value }}`}
          accessibilityValue={{
            min: props.min,
            max: props.max,
            now: props.value,
            text: props.formatValue?.(props.value) ?? String(props.value),
          }}
          accessibilityActions={
            props.disabled ? undefined : [{ name: "increment" }, { name: "decrement" }]
          }
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === "increment") adjust(1);
            else if (event.nativeEvent.actionName === "decrement") adjust(-1);
          }}
          accessibilityLiveRegion="polite"
        >
          {props.value}
        </AppText>
      </Animated.View>
      <IconButton
        icon="plus"
        accessibilityLabel={gt`Increase ${{ label: props.label }}`}
        disabled={props.disabled || props.value >= props.max}
        onPress={() => adjust(1)}
      />
    </View>
  );
}
