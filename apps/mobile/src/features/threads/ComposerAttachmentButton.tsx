import type { MenuAction } from "@react-native-menu/menu";
import { useGT } from "gt-react-native";
import { Pressable } from "react-native";

import { useAndroidControlSizing } from "../../components/ui/useAndroidControlSizing";
import { SymbolView } from "../../components/ui/AppSymbol";
import { Menu } from "../../components/ui/Menu";
import type { ComposerMediaSource } from "../../lib/composerImages";

export function ComposerAttachmentButton(props: {
  readonly disabled?: boolean;
  readonly size?: "regular" | "large";
  readonly onTools?: (tab: "mcp" | "skills") => void;
  readonly supportsFiles: boolean;
  readonly onPickMedia: (source: ComposerMediaSource) => Promise<void>;
  readonly onPickFiles: () => Promise<void>;
}) {
  const gt = useGT();

  const { scale } = useAndroidControlSizing();
  const button = (
    <Pressable
      accessibilityLabel={gt`Add attachment`}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      className="size-[44px] shrink-0 items-center justify-center rounded-full active:opacity-70 disabled:opacity-50"
      disabled={props.disabled}
    >
      <SymbolView
        name="plus"
        size={Math.round((props.size === "large" ? 26 : 20) * scale)}
        weight="regular"
        tintColorClassName="accent-icon"
        type="monochrome"
      />
    </Pressable>
  );

  if (props.disabled) {
    return button;
  }
  const MEDIA_MENU_ACTIONS: MenuAction[] = [
    { id: "camera", title: gt`Take photo`, image: "camera" },
    { id: "photos", title: gt`Photo library`, image: "photo" },
  ];
  const FILES_MENU_ACTION: MenuAction = { id: "files", title: gt`Choose files`, image: "folder" };

  const actions = props.supportsFiles
    ? [...MEDIA_MENU_ACTIONS, FILES_MENU_ACTION]
    : MEDIA_MENU_ACTIONS;

  return (
    <Menu
      accessible
      accessibilityLabel={gt`Add attachment`}
      accessibilityRole="button"
      actions={
        props.onTools
          ? [
              { id: "mcp", title: gt`MCP and plugins`, image: "wrench.and.screwdriver" },
              { id: "skills", title: gt`Skills`, image: "brain" },
              ...actions,
            ]
          : actions
      }
      onPressAction={({ nativeEvent }) => {
        if (nativeEvent.event === "mcp" || nativeEvent.event === "skills") {
          props.onTools?.(nativeEvent.event);
        } else if (nativeEvent.event === "camera") {
          void props.onPickMedia("camera");
        } else if (nativeEvent.event === "photos") {
          void props.onPickMedia("library");
        } else if (nativeEvent.event === "files") {
          void props.onPickFiles();
        }
      }}
    >
      {button}
    </Menu>
  );
}
