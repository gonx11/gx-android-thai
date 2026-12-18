import { useEffect, useLayoutEffect, useRef } from "react";
import Animated, {
  cancelAnimation,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { cn } from "../../lib/cn";
import { shouldTriggerBadgeBump } from "../../lib/microInteractions.logic";
import { AppText } from "./AppText";

/** Compact count pill that subtly bumps when a positive count changes after initial render. */
export function AnimatedCountBadge(props: {
  readonly count: number;
  readonly label?: string;
  readonly tone?: "default" | "primary";
  readonly accessibilityLabel?: string;
  readonly liveRegion?: "none" | "polite";
}) {
  const scale = useSharedValue(1);
  const prevCountRef = useRef<number | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cancels badge bump animation on unmount
  useLayoutEffect(() => () => cancelAnimation(scale), [scale]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- triggers subtle Reanimated badge bump when count changes
  useEffect(() => {
    const bumped = shouldTriggerBadgeBump(prevCountRef.current, props.count);
    prevCountRef.current = props.count;
    if (!bumped) return;
    scale.set(
      withSequence(
        withTiming(1.14, { duration: 90, reduceMotion: ReduceMotion.System }),
        withTiming(1, { duration: 110, reduceMotion: ReduceMotion.System }),
      ),
    );
  }, [props.count, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const isPrimary = props.tone === "primary";

  return (
    <Animated.View
      accessibilityLabel={props.accessibilityLabel}
      accessibilityLiveRegion={props.liveRegion}
      style={animatedStyle}
      className={cn(
        "items-center justify-center rounded-full px-2.5 py-0.5",
        isPrimary ? "bg-primary" : "bg-subtle-strong",
      )}
    >
      <AppText
        textRole="caption"
        className={cn(
          "font-t3-semibold",
          isPrimary ? "text-primary-foreground" : "text-foreground",
        )}
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {props.label ?? props.count}
      </AppText>
    </Animated.View>
  );
}
