import { useState, type ReactNode } from "react";
import { useGT } from "gt-react-native";
import { Platform, Pressable, Switch, View } from "react-native";

import { SymbolView } from "../../../components/ui/AppSymbol";
import { AppText as Text } from "../../../components/ui/AppText";
import { ThemedSwitch } from "../../../components/ui/ThemedSwitch";
import { cn } from "../../../lib/cn";
import { focusRingStyle, triggerHapticSafe } from "../../../lib/microInteractions";
import { ConnectionStatusDot } from "../../connection/ConnectionStatusDot";

/**
 * One integration in a settings list: its mark with a status dot, what state it is in, an
 * optional switch, and its own page behind the row. The layout of the Environments list's rows.
 */
export function SettingsProviderRow(props: {
  readonly compact?: boolean;
  readonly icon: ReactNode;
  readonly label: string;
  readonly detail?: string | null;
  readonly description: string;
  readonly ready: boolean;
  readonly separated: boolean;
  /** Opens the integration's page; a row without one only reports. */
  readonly onPress?: () => void;
  readonly toggle?: {
    readonly accessibilityLabel: string;
    readonly value: boolean;
    readonly disabled: boolean;
    readonly onValueChange: (value: boolean) => void;
  };
}) {
  const gt = useGT();
  const [focused, setFocused] = useState(false);
  // Compact lists can contain dozens of switches. Use an Android View rather than
  // starting a new Compose host per item. Keep the existing separate press target.
  const compact = props.compact && Platform.OS === "android";
  const summary = (
    <View className="min-w-0 flex-1 gap-0.5">
      <View className="flex-row items-center gap-2 overflow-hidden">
        <View className="size-5 items-center justify-center">
          {props.icon}
          <View className="absolute -top-1 -left-1">
            <ConnectionStatusDot
              state={props.ready ? "connected" : "available"}
              pulse={false}
              size={7}
            />
          </View>
        </View>
        <Text
          numberOfLines={1}
          className="min-w-0 shrink text-base font-t3-bold leading-snug text-foreground"
        >
          {props.label}
        </Text>
        {props.detail ? (
          <Text
            className="min-w-0 shrink font-mono text-xs text-foreground-muted"
            numberOfLines={1}
          >
            {props.detail}
          </Text>
        ) : null}
      </View>
      <Text
        className={
          compact && props.ready
            ? "text-xs font-t3-medium text-foreground"
            : "text-xs text-foreground-muted"
        }
        numberOfLines={2}
      >
        {props.description}
      </Text>
    </View>
  );
  return (
    <View
      className={cn(
        "flex-row items-center bg-grouped-card py-3.5",
        props.compact ? "gap-2 px-4" : "gap-3 px-4",
        props.separated && "border-t border-border-subtle",
      )}
    >
      {props.onPress ? (
        <Pressable
          focusable
          className="min-w-0 flex-1 rounded-[10px] active:opacity-70"
          style={focusRingStyle(focused, false, 10)}
          accessibilityRole="button"
          accessibilityLabel={gt`Manage ${{ provider: props.label }}`}
          accessibilityHint={props.description}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPress={props.onPress}
        >
          {summary}
        </Pressable>
      ) : (
        summary
      )}
      {props.toggle && compact ? (
        <Switch
          accessibilityLabel={props.toggle.accessibilityLabel}
          disabled={props.toggle.disabled}
          value={props.toggle.value}
          onValueChange={(value) => {
            triggerHapticSafe("selection");
            props.toggle?.onValueChange(value);
          }}
          trackColor={{ true: "#2563eb", false: "#94a3b8" }}
          thumbColor="#ffffff"
          style={{ minWidth: 52, minHeight: 48 }}
        />
      ) : props.toggle ? (
        <ThemedSwitch
          accessibilityLabel={props.toggle.accessibilityLabel}
          style={{ alignSelf: "center" }}
          disabled={props.toggle.disabled}
          onValueChange={props.toggle.onValueChange}
          value={props.toggle.value}
        />
      ) : null}
      {props.onPress && !props.compact ? (
        <Pressable
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onPress={props.onPress}
          style={{ minWidth: 24, minHeight: 44, alignItems: "center", justifyContent: "center" }}
        >
          <SymbolView
            name="chevron.right"
            size={12}
            tintColorClassName="accent-icon-subtle"
            type="monochrome"
          />
        </Pressable>
      ) : null}
    </View>
  );
}
