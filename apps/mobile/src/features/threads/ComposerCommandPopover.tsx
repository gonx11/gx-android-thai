import { NativeScrollView } from "../../native/NativeScrollViewMarker";
import type {
  EnvironmentId,
  EnvironmentMachineKind,
  PullRequestContextMetadata,
  ScopedThreadRef,
  ServerProviderSkill,
  ServerProviderSlashCommand,
} from "@t3tools/contracts";
import type { ComposerTriggerKind } from "@t3tools/shared/composerTrigger";
import { formatProviderSkillDisplayName } from "@t3tools/shared/inlineSkills";
import { useGT, msg, useMessages } from "gt-react-native";
import { memo, useState } from "react";
import { LegendList } from "@legendapp/list/react-native";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";

import { SymbolView, type AppSymbolName } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { ENVIRONMENT_MACHINE_SYMBOLS } from "../../components/EnvironmentMachineSymbol";
import { GlassSurface } from "../../components/ui/GlassSurface";
import { PierreEntryIcon } from "../../components/PierreEntryIcon";
import { ProviderIcon } from "../../components/ProviderIcon";
import type { MessageResolver } from "../../i18n/messages";
import { cn } from "../../lib/cn";
import type { ModelOption } from "../../lib/modelOptions";
import { pullRequestStatus } from "../pull-requests/pullRequestStatus";
export type ComposerCommandItem =
  | {
      readonly id: string;
      readonly type: "pull-request";
      readonly pullRequest: PullRequestContextMetadata;
      readonly label: string;
      readonly description: string;
    }
  | {
      readonly id: string;
      readonly type: "path";
      readonly path: string;
      readonly kind: "file" | "directory";
      readonly label: string;
      readonly description: string;
    }
  | {
      readonly id: string;
      readonly type: "thread";
      readonly thread: ScopedThreadRef;
      readonly label: string;
      readonly description: string;
    }
  | {
      readonly id: string;
      readonly type: "environment";
      readonly environmentId: EnvironmentId;
      readonly machine: EnvironmentMachineKind;
      readonly label: string;
      readonly description: string;
    }
  | {
      readonly id: string;
      readonly type: "slash-command";
      readonly command: string;
      readonly label: string;
      readonly description: string;
    }
  | {
      readonly id: string;
      readonly type: "provider-slash-command";
      readonly command: ServerProviderSlashCommand;
      readonly label: string;
      readonly description: string;
    }
  | {
      readonly id: string;
      readonly type: "skill";
      readonly skill: ServerProviderSkill;
      readonly label: string;
      readonly description: string;
    }
  | {
      readonly id: string;
      readonly type: "model";
      readonly option: ModelOption;
      readonly label: string;
      readonly description: string;
    };

interface ComposerCommandPopoverProps {
  readonly items: ReadonlyArray<ComposerCommandItem>;
  readonly openMcp: () => void;
  readonly reloadSkills: () => Promise<boolean>;
  readonly triggerKind: ComposerTriggerKind | null;
  readonly isLoading: boolean;
  readonly error?: string | null;
  readonly onSelect: (item: ComposerCommandItem) => void;
}

function PopoverSurface(props: { readonly children: React.ReactNode; readonly style?: ViewStyle }) {
  const baseStyle: ViewStyle = {
    borderRadius: 16,
    overflow: "hidden",
    ...props.style,
  };

  return (
    <GlassSurface
      glassEffectStyle="clear"
      tintColorClassName="accent-glass-surface"
      style={baseStyle}
    >
      {props.children}
    </GlassSurface>
  );
}

function itemIcon(item: ComposerCommandItem): AppSymbolName | null {
  switch (item.type) {
    case "pull-request":
      return pullRequestStatus(item.pullRequest).icon;
    case "slash-command":
    case "provider-slash-command":
      return "terminal";
    case "skill":
      return "brain";
    case "path":
    case "model":
      return null;
    case "thread":
      return "text.bubble";
    case "environment":
      return ENVIRONMENT_MACHINE_SYMBOLS[item.machine];
  }
}

function groupLabel(
  triggerKind: ComposerTriggerKind | null,
  items: ReadonlyArray<ComposerCommandItem>,
  resolve: MessageResolver,
): string | null {
  switch (triggerKind) {
    case "pull-request":
      return resolve(msg("Pull requests"));
    case "slash-command":
      return resolve(msg("Commands"));
    case "skill":
      return resolve(msg("Skills"));
    case "path":
      return items.every((item) => item.type === "path")
        ? resolve(msg("Files"))
        : resolve(msg("Mentions"));
    default:
      return null;
  }
}

function emptyText(
  triggerKind: ComposerTriggerKind | null,
  isLoading: boolean,
  resolve: MessageResolver,
): string {
  if (isLoading) {
    return triggerKind === "path" ? resolve(msg("Searching files…")) : resolve(msg("Loading…"));
  }
  switch (triggerKind) {
    case "pull-request":
      return resolve(msg("No matching pull requests."));
    case "path":
      return resolve(msg("No matching mentions."));
    case "skill":
      return resolve(msg("No skills found."));
    case "slash-command":
      return resolve(msg("No matching commands."));
    default:
      return resolve(msg("No results."));
  }
}

const CommandRow = memo(function CommandRow(props: {
  readonly item: ComposerCommandItem;
  readonly onPress: () => void;
  readonly isLast: boolean;
  readonly isSlashSkill: boolean;
}) {
  const iconName = itemIcon(props.item);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      className="flex-row items-center gap-2.5 border-border px-3.5 py-2.5 active:opacity-60"
      style={{ borderBottomWidth: props.isLast ? 0 : StyleSheet.hairlineWidth }}
    >
      {props.item.type === "path" ? (
        <PierreEntryIcon path={props.item.path} kind={props.item.kind} size={16} />
      ) : props.item.type === "model" ? (
        <ProviderIcon
          iconUrl={props.item.option.providerIconUrl}
          provider={props.item.option.providerDriver}
          size={16}
        />
      ) : iconName ? (
        <SymbolView
          name={iconName}
          size={props.item.type === "skill" ? 19 : 14}
          tintColorClassName={
            props.item.type === "pull-request"
              ? pullRequestStatus(props.item.pullRequest).tint
              : "accent-icon-subtle"
          }
          type="monochrome"
        />
      ) : null}
      <Text
        className={cn(
          "shrink-0 text-base font-t3-medium text-foreground",
          (props.item.type === "thread" || props.item.type === "skill") && "max-w-[55%]",
        )}
        numberOfLines={1}
      >
        {props.isSlashSkill && props.item.type === "skill" ? (
          <>{formatProviderSkillDisplayName(props.item.skill)}</>
        ) : (
          props.item.label
        )}
      </Text>
      {props.item.description ? (
        <Text className="min-w-0 flex-1 text-xs text-foreground-muted" numberOfLines={1}>
          {props.item.description}
        </Text>
      ) : null}
    </Pressable>
  );
});

export const ComposerCommandPopover = memo(function ComposerCommandPopover(
  props: ComposerCommandPopoverProps,
) {
  const gt = useGT();
  const m = useMessages();
  const [skillsOnly, setSkillsOnly] = useState(false);
  const [refresh, setRefresh] = useState<"idle" | "loading" | "failed">("idle");
  const slash = props.triggerKind === "slash-command";
  const skills = props.items.filter((item) => item.type === "skill");
  const visible = slash && skillsOnly ? skills : props.items;
  const label = groupLabel(props.triggerKind, props.items, m);
  const reload = async () => {
    if (refresh === "loading") return;
    setRefresh("loading");
    let ok = false;
    try {
      ok = await props.reloadSkills();
    } catch {
      ok = false;
    }
    setRefresh(ok ? "idle" : "failed");
  };

  return (
    <PopoverSurface>
      {slash ? (
        <View className="flex-row flex-wrap items-center px-3 gap-x-3">
          {([false, true] as const).map((tab) => (
            <Pressable
              key={String(tab)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === skillsOnly }}
              className="py-3"
              onPress={() => setSkillsOnly(tab)}
            >
              <Text
                className={
                  tab === skillsOnly
                    ? "text-sm font-t3-bold text-foreground"
                    : "text-sm text-foreground-muted"
                }
              >
                {tab ? gt`Skills` + " (" + skills.length + ")" : gt`All`}
              </Text>
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={gt`MCP and plugins`}
            className="py-3"
            onPress={props.openMcp}
          >
            <Text className="text-sm font-t3-medium text-foreground">{gt`MCP · Plugins`}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={refresh === "loading"}
            className="ml-auto py-3"
            onPress={() => void reload()}
          >
            <Text className="text-xs text-foreground">
              {refresh === "loading" ? gt`Loading…` : gt`Reload`}
            </Text>
          </Pressable>
        </View>
      ) : label ? (
        <View className="px-3.5 pt-2.5 pb-1">
          <Text className="text-3xs font-t3-bold tracking-[0.8px] uppercase text-foreground-muted">
            {label}
          </Text>
        </View>
      ) : null}
      {slash && refresh === "failed" ? (
        <Text className="px-3 text-xs text-foreground-muted">{gt`Could not load skills. Check your connection and server permissions.`}</Text>
      ) : null}
      {visible.length > 0 ? (
        <LegendList
          renderScrollComponent={NativeScrollView}
          estimatedItemSize={48}
          recycleItems
          key={String(skillsOnly)}
          style={{ height: Math.min(180, visible.length * 52), flexGrow: 0 }}
          data={visible}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="always"
          renderItem={({ item, index }) => (
            <CommandRow
              item={item}
              onPress={() => props.onSelect(item)}
              isLast={index === visible.length - 1}
              isSlashSkill={slash && item.type === "skill"}
            />
          )}
        />
      ) : (
        <View className="px-3.5 py-2.5">
          <Text className="text-xs text-foreground-tertiary">
            {slash && skillsOnly
              ? gt`No available skills. Clear the search, refresh, or switch providers.`
              : (props.error ?? emptyText(props.triggerKind, props.isLoading, m))}
          </Text>
        </View>
      )}
    </PopoverSurface>
  );
});
