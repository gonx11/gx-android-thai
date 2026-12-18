import { useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";

import { cn } from "../../lib/cn";
import { focusRingStyle } from "../../lib/microInteractions.logic";
import { useHoverGesture } from "../../lib/useHoverGesture";

export function RowPressable({
  children,
  className,
  interactionClassName = "bg-row-hover",
  interactionOpacity = 1,
  onFocus,
  onBlur,
  style: userStyle,
  ...props
}: Omit<ComponentProps<typeof Pressable>, "children"> & {
  readonly children: ReactNode;
  readonly interactionClassName?: string;
  readonly interactionOpacity?: number;
}) {
  const { hovered, hoverGesture } = useHoverGesture(props.disabled ?? false);
  const [focused, setFocused] = useState(false);
  const focusRing = focusRingStyle(focused, props.disabled ?? false, 10);
  return (
    <GestureDetector gesture={hoverGesture}>
      <Pressable
        focusable={!props.disabled}
        {...props}
        style={(state) => [
          typeof userStyle === "function" ? userStyle(state) : userStyle,
          state.pressed && !props.disabled ? { opacity: 0.94 } : undefined,
        ]}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        className={cn("relative overflow-hidden", className)}
      >
        {({ pressed }) => {
          const showInteraction = !props.disabled && (hovered || focused || pressed);
          const overlayOpacity = !showInteraction
            ? 0
            : pressed
              ? Math.max(interactionOpacity, 0.85)
              : interactionOpacity;
          return (
            <>
              <View
                pointerEvents="none"
                className={cn("absolute inset-0", interactionClassName)}
                style={{
                  opacity: overlayOpacity,
                  ...focusRing,
                }}
              />
              {children}
            </>
          );
        }}
      </Pressable>
    </GestureDetector>
  );
}
