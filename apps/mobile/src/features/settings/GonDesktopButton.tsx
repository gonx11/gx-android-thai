import { useGT } from "gt-react-native";
import { useRef, useState } from "react";
import { Platform, View } from "react-native";
import { Button } from "../../components/ui/Button";
import { AppText as Text } from "../../components/ui/AppText";
import { triggerHapticSafe } from "../../lib/microInteractions";
import { openGonMcp } from "./gon-desktop";

export function GonDesktopButton({ disabled = false }: { readonly disabled?: boolean }) {
  const gt = useGT();
  const pending = useRef(false);
  const [status, setStatus] = useState<"idle" | "pending" | "opened" | "failed">("idle");
  if (Platform.OS !== "android") return null;
  const open = async () => {
    if (disabled || pending.current) return;
    pending.current = true;
    setStatus("pending");
    const opened = await openGonMcp().catch(() => false);
    pending.current = false;
    triggerHapticSafe(opened ? "success" : "error");
    setStatus(opened ? "opened" : "failed");
  };
  return (
    <View className="gap-1">
      <Button
        label={gt`Open MCP on GON via USB`}
        icon={
          status === "opened"
            ? "checkmark.circle"
            : status === "failed"
              ? "exclamationmark.triangle"
              : "globe"
        }
        tone="secondary"
        fullWidth
        disabled={disabled || status === "pending"}
        loading={status === "pending"}
        onPress={() => void open()}
      />
      {status === "opened" || status === "failed" ? (
        <Text
          accessibilityLiveRegion="polite"
          className={
            status === "failed" ? "text-sm text-danger-foreground" : "text-sm text-foreground-muted"
          }
        >
          {status === "opened"
            ? gt`Request sent. Select the plugin on the computer and refresh when done.`
            : gt`Could not open MCP on GON. Check the USB cable and the T3 helper.`}
        </Text>
      ) : null}
    </View>
  );
}
