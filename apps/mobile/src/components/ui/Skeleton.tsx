import { useEffect, useLayoutEffect } from "react";
import { View, type DimensionValue } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { cn } from "../../lib/cn";

/** Subtle pulsing placeholder block that respects system reduced-motion settings. */
export function SkeletonBlock(props: {
  readonly width?: DimensionValue;
  readonly height: number;
  readonly borderRadius?: number;
  readonly className?: string;
}) {
  const opacity = useSharedValue(0.45);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cancels skeleton pulse animation on unmount
  useLayoutEffect(() => () => cancelAnimation(opacity), [opacity]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- drives Reanimated opacity pulse while placeholder is visible
  useEffect(() => {
    opacity.set(
      withRepeat(
        withTiming(0.85, {
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          reduceMotion: ReduceMotion.System,
        }),
        -1,
        true,
      ),
    );
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={cn("bg-subtle-strong", props.className)}
      style={[
        {
          width: props.width ?? "100%",
          height: props.height,
          borderRadius: props.borderRadius ?? 8,
        },
        animatedStyle,
      ]}
    />
  );
}

/** Row-shaped skeleton placeholder matching provider/MCP list rows to minimize layout shift. */
export function SkeletonRowList(props: {
  readonly count?: number;
  readonly accessibilityLabel?: string;
}) {
  const count = props.count ?? 3;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityLiveRegion="polite"
    >
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          className={cn(
            "flex-row items-center gap-3 bg-grouped-card px-4 py-3.5",
            index > 0 && "border-t border-border-subtle",
          )}
        >
          <SkeletonBlock width={20} height={20} borderRadius={6} />
          <View className="min-w-0 flex-1 gap-2">
            <SkeletonBlock width={index % 2 === 0 ? "52%" : "64%"} height={15} borderRadius={6} />
            <SkeletonBlock width={index % 2 === 0 ? "78%" : "68%"} height={11} borderRadius={5} />
          </View>
          <SkeletonBlock width={48} height={28} borderRadius={14} />
        </View>
      ))}
    </View>
  );
}
