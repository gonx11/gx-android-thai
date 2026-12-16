import { useGT } from "gt-react-native";
import { NativeScrollView } from "../../native/NativeScrollViewMarker";
import { SymbolView } from "../../components/ui/AppSymbol";
import { useMemo, useState } from "react";
import { LegendList } from "@legendapp/list/react-native";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AgentToolsListInput, EnvironmentId, ServerProviderSkill } from "@t3tools/contracts";
import { getProviderSkillsForSlashMenu } from "@t3tools/client-runtime/providerSkills";
import { Sheet } from "../../components/ui/Sheet";
import { AppText as Text, AppTextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { MarketplaceList } from "../settings/MarketplaceButton";
import { pluginState } from "./composer-tools";

type Tab = "mcp" | "skills";
type Row = { name: string; description: string; usable: boolean };
export function ComposerToolsSheet(props: {
  tab: Tab;
  environmentId: EnvironmentId;
  target: AgentToolsListInput;
  skills: ReadonlyArray<ServerProviderSkill>;
  onPick: (type: Tab, name: string) => void;
  onClose: () => void;
  onManage: () => void;
}) {
  const gt = useGT();
  const [catalog, setCatalog] = useState(false);
  const [tab, setTab] = useState(props.tab);
  const [query, setQuery] = useState("");
  const { environmentId } = props;
  const insets = useSafeAreaInsets();
  const tools = useEnvironmentQuery(
    serverEnvironment.toolsList({ environmentId, input: props.target }),
  );
  const gateway = useEnvironmentQuery(
    tab === "mcp" ? serverEnvironment.mcpGatewayServers({ environmentId, input: {} }) : null,
  );
  const { skills, servers, rows } = useMemo(() => {
    const status = new Map(gateway.data?.servers.map((x) => [x.name, x]));
    const disabled = new Set(tools.data?.skills.filter((x) => !x.enabled).map((x) => x.name));
    const skills = getProviderSkillsForSlashMenu(props.skills, true).filter(
      (x) => !disabled.has(x.name),
    );
    const servers =
      tools.data?.mcpServers ??
      (gateway.data?.servers ?? []).map((s) => ({
        name: s.name,
        enabled: s.unavailable !== "turned-off",
        definedBy: "settings" as const,
      }));
    const rows: Row[] =
      tab === "skills"
        ? skills.map((s) => ({
            name: s.name,
            description: s.shortDescription ?? s.description ?? "",
            usable: true,
          }))
        : servers
            .map((s) => {
              const g = status.get(s.name);
              const usable =
                s.enabled &&
                tools.data !== null &&
                !tools.error &&
                !gateway.error &&
                (!g
                  ? s.definedBy === "project"
                  : g.unavailable === "runs-locally" ||
                    (!g.unavailable && (g.signIn === "signed-in" || g.signIn === "no-sign-in")));
              return { name: s.name, description: pluginState(s.enabled, g), usable };
            })
            .sort((a, b) => Number(b.usable) - Number(a.usable) || a.name.localeCompare(b.name));
    return { skills, servers, rows };
  }, [gateway.data, gateway.error, tools.data, tools.error, props.skills, tab]);
  const search = query.trim().toLowerCase();
  const searchable = useMemo(
    () => rows.map((row) => (row.name + " " + row.description).toLowerCase()),
    [rows],
  );
  const visible = useMemo(
    () => (search ? rows.filter((_, i) => searchable[i]?.includes(search)) : rows),
    [search, rows, searchable],
  );
  const pending = tools.isPending || gateway.isPending;
  if (catalog)
    return (
      <Sheet title={gt`Plugin catalog`} onClose={props.onClose}>
        <Button
          label={gt`Back to chat tools`}
          tone="text"
          size="compact"
          onPress={() => setCatalog(false)}
        />
        <MarketplaceList names={servers.map((x) => x.name)} />
      </Sheet>
    );
  return (
    <Sheet title={gt`Chat tools`} onClose={props.onClose}>
      <View className="flex-1 gap-2 px-4 pt-2">
        <View className="flex-row flex-wrap items-center gap-2">
          {(["mcp", "skills"] as const).map((k) => (
            <Button
              key={k}
              tone={k === tab ? "primary" : "secondary"}
              size="compact"
              label={
                k === "mcp"
                  ? gt`MCP and plugins` + " (" + servers.length + ")"
                  : gt`Skills` + " (" + skills.length + ")"
              }
              onPress={() => {
                setQuery("");
                setTab(k);
              }}
            />
          ))}
        </View>
        <AppTextInput
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={tab === "mcp" ? gt`Search plugins` : gt`Search skills`}
          className="rounded-xl bg-grouped-card px-3 py-2 text-base text-foreground"
        />
        <View className="flex-row flex-wrap items-center justify-between">
          <Button
            size="compact"
            tone="text"
            label={gt`Plugin catalog`}
            onPress={() => setCatalog(true)}
          />
          <Button size="compact" tone="text" label={gt`Manage MCP`} onPress={props.onManage} />
          <Button
            size="compact"
            tone="text"
            label={gt`Refresh`}
            loading={pending}
            disabled={pending}
            onPress={() => {
              tools.refresh();
              if (tab === "mcp") gateway.refresh();
            }}
          />
        </View>
        {tools.error || gateway.error ? (
          <Text className="text-sm text-foreground">{gt`Some statuses are unavailable. Refresh to try again.`}</Text>
        ) : null}
        <LegendList
          renderScrollComponent={NativeScrollView}
          estimatedItemSize={70}
          recycleItems
          key={tab}
          style={{ flex: 1 }}
          data={visible}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(row) => row.name}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          ListEmptyComponent={
            <Text className="py-4 text-center text-sm text-foreground-muted">
              {pending
                ? gt`Loading…`
                : search
                  ? gt`No matching results`
                  : gt`No tools in this chat yet`}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.name + " · " + item.description}
              accessibilityHint={item.usable ? gt`Insert into message` : gt`Manage MCP`}
              onPress={() => (item.usable ? props.onPick(tab, item.name) : props.onManage())}
              className="mb-2 flex-row items-center gap-3 rounded-2xl bg-grouped-card px-3 py-3 active:opacity-60"
            >
              <View
                className="size-10 items-center justify-center rounded-xl"
                style={{ backgroundColor: tab === "skills" ? "#99f6e4" : "#c7d2fe" }}
              >
                <SymbolView
                  name={tab === "skills" ? "brain" : "wrench.and.screwdriver"}
                  size={22}
                  tintColor={tab === "skills" ? "#115e59" : "#3730a3"}
                  type="monochrome"
                />
              </View>
              <View className="flex-1 gap-1">
                <Text numberOfLines={1} className="text-base font-t3-bold text-foreground">
                  {item.name}
                </Text>
                <Text numberOfLines={2} className="text-xs text-foreground-muted">
                  {item.description}
                </Text>
              </View>
              <SymbolView
                name={item.usable ? "plus" : "chevron.right"}
                size={18}
                tintColorClassName="accent-icon-muted"
              />
            </Pressable>
          )}
        />
      </View>
    </Sheet>
  );
}
