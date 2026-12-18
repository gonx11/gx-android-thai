import { useGT } from "gt-react-native";
import { useState } from "react";
import { Pressable } from "react-native";

import { focusRingStyle, triggerHapticSafe } from "../../lib/microInteractions";
import { SymbolView } from "./AppSymbol";

/** Eye toggle that shows or hides a secret field's typed text. */
export function SecretRevealButton(props: {
  readonly revealed: boolean;
  readonly onPress: () => void;
}) {
  const gt = useGT();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      focusable
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() => {
        triggerHapticSafe("selection");
        props.onPress();
      }}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={props.revealed ? gt`Hide secret` : gt`Show secret`}
      accessibilityState={{ expanded: props.revealed }}
      style={focusRingStyle(focused, false, 10)}
      className="size-10 items-center justify-center rounded-[10px] active:opacity-60"
    >
      <SymbolView
        name={props.revealed ? "eye.slash" : "eye"}
        size={18}
        tintColorClassName="accent-icon-muted"
      />
    </Pressable>
  );
}
