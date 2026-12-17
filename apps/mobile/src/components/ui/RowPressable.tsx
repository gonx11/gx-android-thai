import { useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";

import { cn } from "../../lib/cn";
import { useHoverGesture } from "../../lib/useHoverGesture";

export function RowPressable({
  children,
  className,
  interactionClassName = "bg-row-hover",
  interactionOpacity = 1,
  onFocus,
  onBlur,
  ...props
}: Omit<ComponentProps<typeof Pressable>, "children"> & {
  readonly children: ReactNode;
  readonly interactionClassName?: string;
  readonly interactionOpacity?: number;
}) {
  const { hovered, hoverGesture } = useHoverGesture(props.disabled ?? false);
  const [focused, setFocused] = useState(false);
  const showInteraction = !props.disabled && (hovered || focused);
  return (
    <GestureDetector gesture={hoverGesture}>
      <Pressable
        focusable={!props.disabled}
        {...props}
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
        {() => (
          <>
            <View
              pointerEvents="none"
              className={cn("absolute inset-0", interactionClassName)}
              style={{
                opacity: showInteraction ? interactionOpacity : 0,
                ...(focused && !props.disabled
                  ? { borderWidth: 2, borderColor: "#54eaca", borderRadius: 10 }
                  : null),
              }}
            />
            {children}
          </>
        )}
      </Pressable>
    </GestureDetector>
  );
}
