import { CardGuide } from "../threads/CardGuide";
import { useAtomValue } from "@effect/atom-react";
import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  AuthSettingsWriteScope,
  isManagedSettingPath,
  mcpServerTransportSummary,
  suggestMcpServerName,
  type AgentMcpServer,
  type EnvironmentId,
  type McpGatewayServer,
  type McpServerConfig,
  type McpServerName,
} from "@t3tools/contracts";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { msg, useGT, useMessages } from "gt-react-native";
import { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createMobileReturnStore } from "./mcp-mobile-return";
import { useSuppressAndroidHomeFab } from "../home/FabScrollContext";
import { useAdaptiveWorkspaceLayout } from "../layout/adaptive-workspace-context";
import { filterGatewayRows, shouldRefreshGateway } from "./gon-desktop";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import {
  AppState,
  Platform,
  ScrollView as NativeScrollView,
  type TextInputInstance,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { MarketplaceButton } from "./MarketplaceButton";
import { isMcpAuthorizationUrl } from "./plugin-marketplace";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text, AppTextInput as TextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { Notice } from "../../components/ui/Notice";
import { ScreenScrollView as ScrollView } from "../../components/ui/ScreenScrollView";
import { SearchField } from "../../components/ui/SearchField";
import { SegmentedControl } from "../../components/ui/SegmentedControl";
import { Sheet } from "../../components/ui/Sheet";
import { NativeModules } from "react-native";

type MobileMcpBrowser = {
  prepare(url: string, id: string): Promise<boolean>;
  receive(id: string): Promise<string | null>;
  stop(id: string): void;
  openBrowser(url: string): Promise<boolean>;
};
const gxBrowser =
  Platform.OS === "android" ? (NativeModules.GxBrowser as MobileMcpBrowser | undefined) : undefined;
let nextSignIn = 0;
function newSignInId() {
  return String(++nextSignIn);
}
const mobileReturn = createMobileReturnStore((id) => gxBrowser?.stop(id));
function useMobileReturn(environment: string) {
  const active = useSyncExternalStore(mobileReturn.subscribe, mobileReturn.read);
  return active?.environment === environment ? active : null;
}
import { preferredMcpBrowser, openMcpAuthorization, type McpBrowser } from "./gon-desktop";
import { useEnvironmentQuery } from "../../state/query";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { useSettingsEnvironmentMenu } from "./components/SettingsEnvironmentFilterHeader";
import { SettingsProviderRow } from "./components/SettingsProviderRow";
import { SettingsScreen } from "./components/SettingsScreen";
import { SettingsSection } from "./components/SettingsSection";
import { SettingsSwitchRow } from "./components/SettingsSwitchRow";
import {
  configOf,
  filterAgentMcpServers,
  findSavedNameForAgentServer,
  formatAgentSourcesLabel,
  groupMcpServers,
  gatewayPage,
  planBulkAntigravityImport,
  sortAgentMcpServers,
  configuredGatewayRows,
  serverDraft,
  isCapCutMcp,
  CAPCUT_PLUGIN_URL,
  mcpEditIssue,
  preserveMcpSettings,
  validateManualMcpServerDraft,
  type ManualMcpServerDraft,
  type McpServerGroup,
} from "./mcp-settings.logic";
import { useSettingsEnvironmentFilter, type SettingsTarget } from "./settings-environment-filter";

const KNOWN_PLUGIN_ICONS: Readonly<Record<string, string>> = {
  notion: "https://www.notion.so/images/favicon.ico",
  figma: "https://static.figma.com/app/icon/1/favicon.png",
  canva: "https://static.canva.com/domain-assets/canva/static/images/favicon-1.ico",
  linear: "https://linear.app/favicon.ico",
  cloudflare: "https://www.cloudflare.com/favicon.ico",
  vercel: "https://vercel.com/favicon.ico",
  sentry: "https://sentry.io/_assets/favicon-32x32-3832541c.png",
  clickup: "https://clickup.com/favicon.ico",
  dropbox: "https://cfl.dropboxstatic.com/static/images/favicon-vflUeLeeY.ico",
  coderabbit: "https://coderabbit.ai/favicon.ico",
  context7: "https://context7.com/favicon.ico",
  trello: "https://trello.com/favicon.ico",
  wix: "https://www.wix.com/favicon.ico",
  netlify: "https://www.netlify.com/favicon.ico",
  railway: "https://railway.app/favicon.ico",
  monday: "https://monday.com/favicon.ico",
  pandadoc: "https://www.pandadoc.com/favicon.ico",
  granola: "https://www.granola.ai/favicon.ico",
  mobbin: "https://mobbin.com/favicon.ico",
  invideo: "https://invideo.io/favicon.ico",
  gdrive: "https://www.gstatic.com/images/branding/productlogos/drive_2026/v2/web/192px.svg",
  "chrome-devtools": "https://www.gstatic.com/images/branding/productlogos/chrome/v7/192px.svg",
  "dart-mcp-server": "https://dart.dev/assets/img/logo/dart-192.png",
  "neo4j-mcp": "https://neo4j.com/favicon.ico",
};

function resolvePluginIcon(name: string, icon?: string): string | undefined {
  if (icon) return icon;
  const lower = name.toLowerCase();
  if (KNOWN_PLUGIN_ICONS[lower]) return KNOWN_PLUGIN_ICONS[lower];
  if (lower.startsWith("dak-") || lower.includes("google") || lower.includes("gemini")) {
    return "https://www.gstatic.com/devrel-devsite/prod/v0e0f589edd85502a40d78d7d0825db8ea5ef3b99ab4070381ee869776b163356/cloud/images/favicons/onecloud/favicon.ico";
  }
  return undefined;
}

function McpRowIcon(props: {
  readonly name: string;
  readonly icon?: string;
  readonly isStdio: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const size = Platform.OS === "android" ? 20 : 18;
  const resolvedIcon = resolvePluginIcon(props.name, props.icon);
  if (resolvedIcon && !failed) {
    return (
      <Image
        source={resolvedIcon}
        cachePolicy="memory-disk"
        contentFit="contain"
        onError={() => setFailed(true)}
        style={{ width: size, height: size, borderRadius: 4 }}
      />
    );
  }
  return (
    <SymbolView
      name={props.isStdio ? "terminal" : "globe"}
      size={size}
      tintColorClassName="accent-icon"
    />
  );
}

function commandErrorText(
  result: AtomCommandResult<unknown, unknown> & { readonly _tag: "Failure" },
  m: ReturnType<typeof useMessages>,
): string | null {
  if (isAtomCommandInterrupted(result)) return null;
  return (
    errorDisplayMessage(squashAtomCommandFailure(result), m) ??
    m(msg("The action could not be completed. Try again."))
  );
}

export function SettingsMcpRouteScreen() {
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const environmentMenu = useSettingsEnvironmentMenu();
  const { startNewTask } = useAdaptiveWorkspaceLayout();
  const focused = useIsFocused();
  useSuppressAndroidHomeFab(focused && Platform.OS === "android");
  const { selectedTargets } = useSettingsEnvironmentFilter();

  return (
    <SettingsScreen
      title={gt`MCP & Plugins`}
      menus={[environmentMenu]}
      actions={
        Platform.OS === "android"
          ? [
              {
                icon: "square.and.pencil",
                accessibilityLabel: gt`New conversation`,
                onPress: startNewTask,
              },
            ]
          : []
      }
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        className="flex-1"
        contentContainerClassName="gap-6 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 24) + 24 }}
      >
        {selectedTargets.length === 0 ? (
          <EmptyState
            title={gt`No environment connected`}
            detail={gt`Connect to a T3 Code environment to manage MCP servers and Antigravity Desktop plugins.`}
          />
        ) : (
          selectedTargets.map((target) => (
            <EnvironmentMcpSection
              key={target.environmentId}
              target={target}
              showEnvironmentLabel={selectedTargets.length > 1}
            />
          ))
        )}
        <CardGuide />
      </ScrollView>
    </SettingsScreen>
  );
}

function EnvironmentMcpSection(props: {
  readonly target: SettingsTarget;
  readonly showEnvironmentLabel: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const { environmentId, label: envLabel } = props.target;

  const settings = useAtomValue(serverEnvironment.settingsValueAtom(environmentId));
  const canManage = useAtomValue(
    serverEnvironment.mcpGatewaySignInStart.permissionAtom(environmentId),
  );
  const canWriteSettings = useEnvironmentScope(environmentId, AuthSettingsWriteScope);
  const policy = props.target.serverConfig.managedPolicy;

  const gatewayQuery = useEnvironmentQuery(
    serverEnvironment.mcpGatewayServers({ environmentId, input: {} }),
  );
  const [panel, setPanel] = useState<"gateway" | "agent">("gateway");
  const showAgents = canManage && panel === "agent";
  const [serverLimit, setServerLimit] = useState(10);
  const [agentLimit, setAgentLimit] = useState(10);
  const agentQuery = useEnvironmentQuery(
    showAgents ? serverEnvironment.agentMcpServers({ environmentId, input: {} }) : null,
  );

  const updateSettings = useAtomCommand(serverEnvironment.updateSettings, {
    label: "update MCP servers",
    reportFailure: false,
    reportDefect: false,
  });

  const configs = settings?.mcpServers ?? {};
  const existingNames = useMemo(() => new Set(Object.keys(configs)), [configs]);
  const gatewayEnabled = gatewayQuery.data?.enabled ?? settings?.mcpGatewayEnabled ?? false;
  const canEdit = canManage && settings !== null;
  const canToggleGateway =
    canWriteSettings && settings !== null && !isManagedSettingPath(policy, "mcpGatewayEnabled");
  const navigation = useNavigation();
  const pending = useRef(false);
  const focused = useIsFocused();
  const [serverSearch, setServerSearch] = useState("");
  const gatewaySearchRef = useRef<TextInputInstance>(null);
  const lastRefresh = useRef(0);
  const refreshGateway = gatewayQuery.refresh;
  const gatewayPending = gatewayQuery.isPending;
  useEffect(() => {
    if (gatewayQuery.successResult) lastRefresh.current = Date.now();
  }, [gatewayQuery.successResult]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    readonly tone: "default" | "danger";
    readonly message: string;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"antigravity" | "all">("antigravity");
  const searchRef = useRef<TextInputInstance | null>(null);

  const pendingLogin = useMobileReturn(environmentId);
  const [chosenServer, setSelectedServerName] = useState<string | null>(
    pendingLogin?.server ?? null,
  );
  const selectedServerName = chosenServer ?? pendingLogin?.server ?? null;
  useEffect(() => {
    if (!focused) return;
    const listener = AppState.addEventListener("change", (state) => {
      const now = Date.now();
      if (
        state !== "active" ||
        !shouldRefreshGateway(
          focused,
          gatewayPending,
          lastRefresh.current,
          now,
          selectedServerName !== null,
        )
      )
        return;
      lastRefresh.current = now;
      refreshGateway();
    });
    return () => listener.remove();
  }, [focused, gatewayPending, selectedServerName, refreshGateway]);
  const [draft, setDraft] = useState<ManualMcpServerDraft | null>(null);
  const [editorState, setEditorState] = useState<{
    readonly editingName: string | null;
    readonly original?: McpServerConfig;
    readonly initial: ManualMcpServerDraft;
  } | null>(null);

  const suffix = props.showEnvironmentLabel ? ` · ${envLabel}` : "";

  const isLocked = (name: string) =>
    isManagedSettingPath(policy, `mcpServers.${name}`) ||
    (policy?.lockedSettings.includes("mcpServers") ?? false);

  const runSettingsPatch = async (
    key: string,
    patch: Record<string, unknown>,
    successMessage?: string,
  ): Promise<boolean> => {
    if (pending.current) return false;
    pending.current = true;
    const applyPatch = async () => {
      setBusyKey(key);
      setBanner(null);
      const result = await updateSettings({
        environmentId,
        input: { patch },
      });

      if (result._tag === "Failure") {
        const msgText = commandErrorText(result, m);
        if (msgText) setBanner({ tone: "danger", message: msgText });
        return false;
      }
      void Haptics.selectionAsync();
      if (successMessage) setBanner({ tone: "default", message: successMessage });
      return true;
    };
    return applyPatch()
      .catch(() => {
        setBanner({
          tone: "danger",
          message: gt`Could not save. Refresh to check the current status.`,
        });
        return false;
      })
      .finally(() => {
        pending.current = false;
        setBusyKey(null);
      });
  };

  const toggleGateway = async (enabled: boolean) => {
    const ok = await runSettingsPatch(
      "gateway",
      { mcpGatewayEnabled: enabled },
      enabled ? gt`MCP Gateway enabled.` : gt`MCP Gateway turned off.`,
    );
    if (ok) gatewayQuery.refresh();
  };

  const toggleConfiguredServer = async (
    name: string,
    config: McpServerConfig,
    enabled: boolean,
  ) => {
    const ok = await runSettingsPatch(`toggle:${name}`, {
      mcpServers: { [name]: { ...config, enabled } },
    });
    if (ok) gatewayQuery.refresh();
  };

  const importSingleAgentServer = async (server: AgentMcpServer) => {
    if (!server.transport) return;
    if (server.valuesToEnter.length > 0) {
      setBanner({
        tone: "danger",
        message: gt`${{ server: server.name }} requires secret variables (${{ vars: server.valuesToEnter.join(", ") }}). Please add it manually or configure via environment variables.`,
      });
      return;
    }
    const targetName = suggestMcpServerName(server.name, existingNames);
    const patch: Record<string, unknown> = {
      mcpServers: {
        [targetName]: {
          enabled: true,
          transport: server.transport,
        },
      },
    };
    if (canToggleGateway && !gatewayEnabled && server.transport.type === "http") {
      patch.mcpGatewayEnabled = true;
    }
    const ok = await runSettingsPatch(
      `import:${server.name}`,
      patch,
      gt`Added ${{ server: targetName }} to T3 Code.`,
    );
    if (ok) {
      gatewayQuery.refresh();
      agentQuery.refresh();
      if (server.transport.type === "http") {
        setSelectedServerName(targetName);
      }
    }
  };

  const importAllAntigravity = async () => {
    const agentServers = agentQuery.data?.servers ?? [];
    const planned = planBulkAntigravityImport(agentServers, configs);
    const count = Object.keys(planned).length;
    if (count === 0) {
      setBanner({
        tone: "default",
        message: gt`All Antigravity Desktop MCP plugins are already added.`,
      });
      return;
    }
    const patch: Record<string, unknown> = { mcpServers: planned };
    if (
      canToggleGateway &&
      !gatewayEnabled &&
      Object.values(planned).some((s) => s.transport.type === "http" && s.enabled)
    ) {
      patch.mcpGatewayEnabled = true;
    }
    const ok = await runSettingsPatch(
      "bulk-import",
      patch,
      gt`Imported ${{ count }} Antigravity Desktop MCP plugins.`,
    );
    if (ok) {
      gatewayQuery.refresh();
      agentQuery.refresh();
    }
  };

  const gatewayServers = useMemo(() => {
    const live = gatewayQuery.data?.servers ?? [];
    return settings === null || !canManage ? live : configuredGatewayRows(configs, live);
  }, [gatewayQuery.data, configs, settings, canManage]);

  const { groups } = useMemo(
    () => groupMcpServers(filterGatewayRows(gatewayServers, serverSearch)),
    [gatewayServers, serverSearch],
  );

  const page = useMemo(() => gatewayPage(groups, serverLimit), [groups, serverLimit]);
  const gatewayByName = useMemo(
    () => new Map<string, McpGatewayServer>(gatewayServers.map((server) => [server.name, server])),
    [gatewayServers],
  );
  const selectedServer: McpGatewayServer | null = useMemo(() => {
    if (selectedServerName === null) return null;
    const live = gatewayByName.get(selectedServerName);
    if (live) return live;
    const cfg = configOf(configs, selectedServerName);
    if (!cfg) return null;
    return {
      name: selectedServerName as McpServerName,
      summary: mcpServerTransportSummary(cfg.transport),
      unavailable: !cfg.enabled ? "turned-off" : undefined,
      signIn: cfg.transport.type === "stdio" ? "no-sign-in" : "signed-out",
    };
  }, [selectedServerName, gatewayByName, configs]);

  const allAgentServers = useMemo(
    () => (showAgents ? (agentQuery.data?.servers ?? []) : []),
    [showAgents, agentQuery.data],
  );
  const antigravityCount = useMemo(
    () =>
      allAgentServers.filter((s) => s.sources.some((src) => src.driver === "antigravity")).length,
    [allAgentServers],
  );
  const unimportedAntigravityCount = useMemo(
    () => Object.keys(planBulkAntigravityImport(allAgentServers, configs)).length,
    [allAgentServers, configs],
  );
  const visibleAgentServers = useMemo(() => {
    const effectiveFilter = antigravityCount > 0 ? sourceFilter : "all";
    return sortAgentMcpServers(
      filterAgentMcpServers(allAgentServers, searchQuery, effectiveFilter),
      configs,
    );
  }, [allAgentServers, antigravityCount, sourceFilter, searchQuery, configs]);

  const groupTitle = (group: McpServerGroup): string => {
    switch (group) {
      case "signed-in":
        return `${gt`Signed in`}${suffix}`;
      case "needs-sign-in":
        return `${gt`Needs sign-in`}${suffix}`;
      case "other":
        return `${gt`MCP servers`}${suffix}`;
    }
  };

  const serverStatusText = (server: McpGatewayServer, cfg: McpServerConfig | undefined): string => {
    if (isLocked(server.name)) return "ล็อกโดยนโยบายเครื่อง";
    if (cfg && !cfg.enabled) return "ปิดอยู่";
    if (!gatewayQuery.data && cfg?.transport.type === "http") return "รอตรวจสถานะ";
    if (server.signIn === "signed-in") return "เชื่อมต่อแล้ว";
    if (server.signIn === "signed-out")
      return !canManage
        ? "รออนุญาตจากเครื่องหลัก"
        : gatewayEnabled
          ? "แตะเพื่อเชื่อมต่อ"
          : gt`Enable the gateway first`;
    const summary = server.summary;
    if (server.signIn === "unreachable") return gt`Unreachable · ${{ summary }}`;
    if (server.unavailable === "runs-locally") return gt`Local command · ${{ summary }}`;
    if (server.unavailable === "insecure-address") return gt`Needs HTTPS · ${{ summary }}`;
    return gt`Ready · ${{ summary }}`;
  };

  return (
    <View className="gap-5">
      {banner ? (
        <Notice tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} />
      ) : null}

      {canManage ? (
        <SegmentedControl
          options={[
            { value: "gateway" as const, label: gt`My servers` },
            { value: "agent" as const, label: gt`Agent plugins` },
          ]}
          selected={panel}
          onSelect={setPanel}
        />
      ) : null}
      {!canManage || !canWriteSettings ? (
        <View className="gap-2 rounded-2xl bg-grouped-card px-4 py-3">
          <Text className="text-base font-t3-medium text-foreground">
            {!canManage
              ? gt`Manage plugins on the computer`
              : gt`Turn the gateway on or off on the computer`}
          </Text>
          <Text className="text-sm text-foreground-muted">
            {"สิทธิ์ที่ต้องเพิ่มบนมือถือ · " +
              [!canManage && "providers:manage", !canWriteSettings && "settings:write"]
                .filter(Boolean)
                .join(" · ")}
          </Text>
          <Button
            label={gt`Pair with a new link`}
            size="compact"
            tone="secondary"
            onPress={() =>
              navigation.navigate("SettingsEnvironmentNew", { routeFor: environmentId })
            }
          />
        </View>
      ) : null}
      {!showAgents ? (
        <>
          {/* MCP Gateway Control */}
          <SettingsSection
            title={`${gt`MCP Gateway`}${suffix}`}
            footer={
              gatewayEnabled
                ? "แตะชื่อเพื่อแก้ไข URL หรือจัดการบัญชี ใช้สวิตช์เพื่อเปิดหรือปิด"
                : "เปิด Gateway เพื่อเชื่อมต่อบริการ OAuth"
            }
          >
            <SettingsSwitchRow
              label={
                gatewayQuery.data === null && settings === null
                  ? gt`Checking…`
                  : gatewayEnabled
                    ? gt`Accepting connections`
                    : gt`Connections disabled`
              }
              value={gatewayEnabled}
              disabled={!canToggleGateway || busyKey !== null}
              onValueChange={(value) => void toggleGateway(value)}
            />
          </SettingsSection>

          {/* Quick Action Bar */}
          <View className="flex-row flex-wrap items-center gap-2">
            <Button
              label={gt`Add server`}
              icon="plus"
              size="compact"
              tone="primary"
              onPress={() =>
                setEditorState({
                  editingName: null,
                  initial: draft ?? {
                    name: "",
                    transportType: "http",
                    url: "https://",
                    command: "",
                    argsText: "",
                    enabled: true,
                  },
                })
              }
            />
            <Button
              label={gt`Refresh`}
              icon="arrow.clockwise"
              size="compact"
              tone="secondary"
              loading={gatewayQuery.isPending}
              disabled={gatewayQuery.isPending}
              onPress={() => {
                gatewayQuery.refresh();
              }}
            />
            <MarketplaceButton names={gatewayServers.map((server) => server.name)} />
          </View>
          {gatewayQuery.error ? (
            <Notice
              tone="danger"
              message={gt`Could not check the status. Check your connection and refresh.`}
            />
          ) : null}
          {gatewayServers.length > 0 ? (
            <View className="gap-2">
              <Text className="text-base font-t3-medium text-foreground">
                {"เซิร์ฟเวอร์ของคุณ · " + gatewayServers.length}
              </Text>
              <View className="flex-row">
                <SearchField
                  inputRef={gatewaySearchRef}
                  autoFocus={false}
                  accessibilityLabel={gt`Search MCP servers`}
                  clearAccessibilityLabel={gt`Clear search`}
                  placeholder={gt`Search servers, such as CapCut`}
                  value={serverSearch}
                  onChangeText={(query) => {
                    setServerSearch(query);
                    setServerLimit(10);
                  }}
                />
              </View>
            </View>
          ) : null}
          {gatewayServers.length > 0 && groups.length === 0 ? (
            <Text className="text-sm text-foreground-muted">{gt`No servers match your search`}</Text>
          ) : null}
          {/* Configured MCP Servers */}
          {gatewayQuery.error && gatewayServers.length === 0 ? null : gatewayQuery.data === null &&
            gatewayServers.length === 0 ? (
            <SettingsSection title={`${gt`MCP servers`}${suffix}`}>
              <View className="flex-row items-center gap-3 px-4 py-4">
                <AppActivityIndicator colorClassName="accent-foreground-muted" />
                <Text className="text-sm text-foreground-muted">{gt`Checking MCP servers…`}</Text>
              </View>
            </SettingsSection>
          ) : gatewayServers.length === 0 ? (
            <SettingsSection title={`${gt`MCP servers`}${suffix}`}>
              <View className="px-4 py-4">
                <Text className="text-sm text-foreground-muted">
                  {gt`No MCP servers added yet. Toggle any Antigravity Desktop plugin below or tap Add server.`}
                </Text>
              </View>
            </SettingsSection>
          ) : (
            page.rows.map(({ group, servers, total }) => (
              <SettingsSection key={group} title={groupTitle(group) + " · " + total}>
                {servers.map((server, index) => {
                  const cfg = configOf(configs, server.name);
                  const enabled = cfg ? cfg.enabled : server.unavailable !== "turned-off";
                  const isReady =
                    enabled &&
                    (server.signIn === "signed-in" ||
                      server.signIn === "no-sign-in" ||
                      server.unavailable === "runs-locally");
                  return (
                    <SettingsProviderRow
                      key={server.name}
                      icon={
                        <McpRowIcon
                          name={server.name}
                          icon={server.icon}
                          isStdio={
                            cfg?.transport.type === "stdio" || server.unavailable === "runs-locally"
                          }
                        />
                      }
                      label={server.name}
                      compact
                      description={serverStatusText(server, cfg)}
                      ready={isReady}
                      separated={index > 0}
                      onPress={() => {
                        setSelectedServerName(server.name);
                      }}
                      toggle={
                        cfg
                          ? {
                              accessibilityLabel: gt`Enable ${{ server: server.name }}`,
                              value: enabled,
                              disabled: !canEdit || isLocked(server.name) || busyKey !== null,
                              onValueChange: (value) =>
                                void toggleConfiguredServer(server.name, cfg, value),
                            }
                          : undefined
                      }
                    />
                  );
                })}
              </SettingsSection>
            ))
          )}

          {page.remaining > 0 ? (
            <Button
              label={
                "แสดงเพิ่มอีก " + Math.min(10, page.remaining) + " รายการ · เหลือ " + page.remaining
              }
              tone="secondary"
              onPress={() => setServerLimit((value) => value + 10)}
            />
          ) : null}
        </>
      ) : null}
      <Button
        label={gt`Check versions and update providers`}
        icon="arrow.up.circle"
        tone="secondary"
        onPress={() => navigation.navigate("SettingsEnvironmentDetail", { environmentId })}
      />
      {showAgents ? (
        <View className="gap-3">
          <View className="flex-row items-center justify-between px-1">
            <Text className="text-xs font-t3-medium uppercase tracking-wide text-foreground-muted">
              {gt`Local plugins (`}
              {allAgentServers.length})
            </Text>
          </View>

          <View className="flex-row flex-wrap items-center gap-2">
            <MarketplaceButton names={gatewayServers.map((server) => server.name)} />
            <Button
              label={gt`Refresh plugins`}
              tone="secondary"
              size="compact"
              icon="arrow.clockwise"
              disabled={agentQuery.isPending}
              loading={agentQuery.isPending}
              onPress={() => agentQuery.refresh()}
            />
          </View>
          {agentQuery.error ? (
            <Notice tone="danger" message={gt`Could not load plugins. Refresh to try again.`} />
          ) : null}
          {unimportedAntigravityCount > 0 && canEdit ? (
            <Button
              label={"นำเข้าปลั๊กอิน Antigravity ทั้งหมด (" + unimportedAntigravityCount + ")"}
              icon="arrow.clockwise"
              tone="secondary"
              size="compact"
              loading={busyKey === "bulk-import"}
              onPress={() => void importAllAntigravity()}
            />
          ) : null}

          {antigravityCount > 0 && allAgentServers.length > antigravityCount ? (
            <SegmentedControl
              options={[
                { value: "antigravity" as const, label: `Antigravity (${antigravityCount})` },
                { value: "all" as const, label: `${gt`All`} (${allAgentServers.length})` },
              ]}
              selected={sourceFilter}
              onSelect={(next) => {
                setSourceFilter(next);
                setAgentLimit(10);
              }}
            />
          ) : null}

          <SearchField
            inputRef={searchRef}
            autoFocus={false}
            accessibilityLabel={gt`Search plugins`}
            clearAccessibilityLabel={gt`Clear search`}
            placeholder={gt`Search plugins or agents`}
            value={searchQuery}
            onChangeText={(query) => {
              setSearchQuery(query);
              setAgentLimit(10);
            }}
          />

          <SettingsSection footer="เปิดสวิตช์เพื่อเพิ่มปลั๊กอิน แล้วแตะชื่อเพื่อเชื่อมต่อบัญชี">
            {agentQuery.data === null && agentQuery.isPending ? (
              <View className="flex-row items-center gap-3 px-4 py-4">
                <AppActivityIndicator colorClassName="accent-foreground-muted" />
                <Text className="text-sm text-foreground-muted">{gt`Looking for local plugins…`}</Text>
              </View>
            ) : visibleAgentServers.length === 0 ? (
              <View className="px-4 py-4">
                <Text className="text-sm text-foreground-muted">
                  {searchQuery.trim().length > 0
                    ? gt`No plugins match your search.`
                    : gt`No Antigravity or agent MCP plugins found on this machine.`}
                </Text>
              </View>
            ) : (
              visibleAgentServers.slice(0, agentLimit).map((server, index) => {
                const savedName = findSavedNameForAgentServer(server, configs);
                const savedConfig = savedName ? configOf(configs, savedName) : undefined;
                const savedGateway = savedName ? gatewayByName.get(savedName) : undefined;
                const isAdded = savedName !== null && savedConfig !== undefined;
                const isEnabled = isAdded && savedConfig.enabled;
                const unsupported = server.transport === undefined;
                const needsSecrets = server.valuesToEnter.length > 0;
                const sourcesLabel = formatAgentSourcesLabel(server.sources);
                const summary = server.transport
                  ? mcpServerTransportSummary(server.transport)
                  : gt`Unsupported SSE transport`;

                const statusLabel = unsupported
                  ? gt`Unsupported`
                  : isAdded
                    ? savedGateway?.signIn === "signed-in"
                      ? gt`Signed in`
                      : isEnabled
                        ? gt`Added`
                        : gt`Off`
                    : needsSecrets
                      ? gt`Needs keys`
                      : sourcesLabel;

                return (
                  <SettingsProviderRow
                    key={`${server.name}:${summary}`}
                    icon={
                      <McpRowIcon
                        name={server.name}
                        icon={server.icon ?? savedGateway?.icon}
                        isStdio={server.transport?.type === "stdio"}
                      />
                    }
                    label={server.name}
                    compact
                    detail={statusLabel}
                    description={
                      isAdded && savedGateway?.signIn === "signed-out"
                        ? gt`Tap to sign in · ${{ summary }}`
                        : `${sourcesLabel} · ${summary}`
                    }
                    ready={
                      isEnabled &&
                      (savedGateway?.signIn === "signed-in" ||
                        savedGateway?.signIn === "no-sign-in" ||
                        server.transport?.type === "stdio")
                    }
                    separated={index > 0}
                    onPress={
                      isAdded && savedName
                        ? () => {
                            setSelectedServerName(savedName);
                          }
                        : undefined
                    }
                    toggle={
                      !unsupported
                        ? {
                            accessibilityLabel: isAdded
                              ? gt`Enable ${{ server: server.name }}`
                              : gt`Add and enable ${{ server: server.name }}`,
                            value: isEnabled,
                            disabled:
                              !canEdit ||
                              busyKey !== null ||
                              (savedName !== null && isLocked(savedName)),
                            onValueChange: (value) => {
                              if (isAdded && savedName && savedConfig) {
                                void toggleConfiguredServer(savedName, savedConfig, value);
                              } else if (value) {
                                void importSingleAgentServer(server);
                              }
                            },
                          }
                        : undefined
                    }
                  />
                );
              })
            )}
          </SettingsSection>
          {visibleAgentServers.length > agentLimit ? (
            <Button
              label={"แสดงปลั๊กอินเพิ่ม · เหลือ " + (visibleAgentServers.length - agentLimit)}
              tone="secondary"
              onPress={() => setAgentLimit((value) => value + 10)}
            />
          ) : null}
        </View>
      ) : null}

      {/* Manage & OAuth Sign-In Sheet */}
      {selectedServer && !editorState ? (
        <McpGatewayServerSheet
          environmentId={environmentId}
          server={selectedServer}
          config={configOf(configs, selectedServer.name)}
          gatewayEnabled={gatewayEnabled}
          key={selectedServer.name}
          canToggleGateway={canToggleGateway && busyKey === null}
          onRefresh={() => gatewayQuery.refresh()}
          saving={busyKey !== null}
          onToggle={(enabled) => {
            const cfg = configOf(configs, selectedServer.name);
            if (cfg && canEdit && !isLocked(selectedServer.name))
              void toggleConfiguredServer(selectedServer.name, cfg, enabled);
          }}
          canManage={canManage}
          canEdit={canEdit && !isLocked(selectedServer.name)}
          onEnableGateway={() => toggleGateway(true)}
          onEdit={(name, cfg) => {
            setSelectedServerName(null);
            setEditorState({
              editingName: name,
              original: cfg,
              initial: serverDraft(name, cfg),
            });
          }}
          onChanged={() => {
            gatewayQuery.refresh();
            agentQuery.refresh();
          }}
          onClose={() => {
            setSelectedServerName(null);
          }}
        />
      ) : null}

      {/* Add / Edit Custom MCP Server Sheet */}
      {editorState ? (
        <McpServerEditorSheet
          needsPairing={!canManage}
          blockedReason={
            !canManage
              ? gt`You can fill out the form. Saving requires the providers:manage permission from the host.`
              : settings === null
                ? gt`Waiting for server settings`
                : editorState.editingName &&
                    JSON.stringify(configOf(configs, editorState.editingName)) !==
                      JSON.stringify(editorState.original)
                  ? gt`Settings changed on another device. Close this form and open it again.`
                  : policy?.lockedSettings.includes("mcpServers")
                    ? gt`The host has locked MCP settings.`
                    : null
          }
          onPair={(values) => {
            setDraft(editorState.editingName === null ? values : null);
            setEditorState(null);
            navigation.navigate("SettingsEnvironmentNew", { routeFor: environmentId });
          }}
          original={editorState.original}
          editingName={editorState.editingName}
          initial={editorState.initial}
          existingNames={existingNames}
          onCopy={(values) => {
            setEditorState({
              editingName: null,
              initial: {
                ...values,
                enabled: false,
                name: suggestMcpServerName(values.name, existingNames),
              },
            });
          }}
          key={editorState.editingName ?? "new"}
          onSave={async (name, config) => {
            if (
              !canEdit ||
              isLocked(name) ||
              (editorState.editingName && isLocked(editorState.editingName))
            )
              return false;
            const old = editorState.editingName;
            if (
              old &&
              (!editorState.original ||
                JSON.stringify(configOf(configs, old)) !== JSON.stringify(editorState.original))
            )
              return false;
            if (old !== name && Object.hasOwn(configs, name)) return false;
            const patchServers: Record<string, McpServerConfig | null> = {
              [name]:
                old && editorState.original
                  ? preserveMcpSettings(editorState.original, config, old, name)
                  : config,
            };
            if (editorState.editingName && editorState.editingName !== name) {
              patchServers[editorState.editingName] = null;
            }
            const patch: Record<string, unknown> = { mcpServers: patchServers };
            if (
              !old &&
              config.enabled &&
              canToggleGateway &&
              !gatewayEnabled &&
              config.transport.type === "http"
            ) {
              patch.mcpGatewayEnabled = true;
            }
            const ok = await runSettingsPatch(
              `save:${name}`,
              patch,
              gt`Saved ${{ server: name }}.`,
            );
            if (ok) {
              setDraft(null);
              setEditorState(null);
              gatewayQuery.refresh();
              agentQuery.refresh();
              if (old && old !== name && serverSearch) setServerSearch(name);
              if (old || config.transport.type === "http") {
                setSelectedServerName(name);
              }
            }
            return ok;
          }}
          onClose={() => {
            setDraft(null);
            setEditorState(null);
            setSelectedServerName(editorState.editingName);
          }}
        />
      ) : null}
    </View>
  );
}

function McpGatewayServerSheet(props: {
  readonly environmentId: EnvironmentId;
  readonly server: McpGatewayServer;
  readonly config: McpServerConfig | undefined;
  readonly gatewayEnabled: boolean;
  readonly canManage: boolean;
  readonly canToggleGateway: boolean;
  readonly onRefresh: () => void;
  readonly saving: boolean;
  readonly onToggle: (enabled: boolean) => void;
  readonly canEdit: boolean;
  readonly onEnableGateway: () => Promise<void>;
  readonly onEdit: (name: string, config: McpServerConfig) => void;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const { server, config } = props;

  const start = useAtomCommand(serverEnvironment.mcpGatewaySignInStart, {
    label: "start MCP gateway sign-in",
    reportFailure: false,
    reportDefect: false,
  });
  const complete = useAtomCommand(serverEnvironment.mcpGatewaySignInComplete, {
    label: "complete MCP gateway sign-in",
    reportFailure: false,
    reportDefect: false,
  });
  const signOut = useAtomCommand(serverEnvironment.mcpGatewaySignOut, {
    label: "sign out MCP gateway server",
    reportFailure: false,
    reportDefect: false,
  });
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings, {
    label: "remove MCP server",
    reportFailure: false,
    reportDefect: false,
  });

  const pendingLogin = useMobileReturn(props.environmentId);
  const activeLogin = pendingLogin?.server === server.name ? pendingLogin : null;
  const [authUrl, setAuthUrl] = useState<string | null>(activeLogin?.url ?? null);
  const starting = useRef(false);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closed = useRef(false);
  const handledCallbackRef = useRef(false);
  const attempt = useRef<string | null>(activeLogin?.id ?? null);
  const listening = activeLogin !== null && activeLogin.result === null;
  const returned = activeLogin?.result ?? null;
  const stopReturn = () => {
    if (attempt.current !== null) mobileReturn.cancel(attempt.current);
    attempt.current = null;
  };
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      // Losing the settings view while in Chrome must not cancel the browser return.
    };
  }, []);

  const close = () => {
    // Android may dismiss the native sheet as the entire connection view goes away.
    if (
      AppState.currentState !== "active" &&
      attempt.current &&
      mobileReturn.read()?.id === attempt.current
    )
      return;
    closed.current = true;
    stopReturn();
    setCallbackUrl("");
    setAuthUrl(null);
    props.onClose();
  };

  const isHttp = config ? config.transport.type === "http" : server.unavailable !== "runs-locally";
  const canSignIn =
    props.canManage &&
    isHttp &&
    props.gatewayEnabled &&
    config?.enabled !== false &&
    server.signIn === "signed-out" &&
    server.unavailable === undefined;

  useEffect(() => {
    if (activeLogin && server.signIn === "signed-in") {
      mobileReturn.cancel(activeLogin.id);
    }
  }, [activeLogin, server.signIn]);

  const retainAttempt = canSignIn || activeLogin !== null;
  const [previouslyAllowed, setPreviouslyAllowed] = useState(retainAttempt);
  if (previouslyAllowed !== retainAttempt) {
    setPreviouslyAllowed(retainAttempt);
    if (!retainAttempt) {
      setAuthUrl(null);
      setCallbackUrl("");
    }
  }

  const completeWithUrl = async (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    if (trimmed.length === 0 || busy || handledCallbackRef.current || !canSignIn) return;
    handledCallbackRef.current = true;
    stopReturn();
    setBusy(true);
    setError(null);
    const perform = async () => {
      const result = await complete({
        environmentId: props.environmentId,
        input: { server: server.name, callbackUrl: trimmed },
      });
      if (closed.current) return;
      if (result._tag === "Failure") {
        setError(commandErrorText(result, m));
        return;
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      props.onChanged();
      close();
    };
    await perform()
      .catch(() => {
        if (!closed.current) setError(gt`Could not verify sign-in. Try again.`);
      })
      .finally(() => {
        handledCallbackRef.current = false;
        if (!closed.current) setBusy(false);
      });
  };

  const handleReturn = useEffectEvent((url: string) => {
    if (url !== returned || busy || !canSignIn || activeLogin?.id !== attempt.current) return;
    setCallbackUrl(url);
    void completeWithUrl(url);
  });

  // Wait until the app resumes so the environment connection can handle the existing completion RPC.
  useEffect(() => {
    if (!returned || busy || !canSignIn) return;
    let sent = false;
    const finish = () => {
      if (sent || closed.current || !attempt.current) return;
      sent = true;
      handleReturn(returned);
    };
    if (AppState.currentState === "active") {
      finish();
      return;
    }
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") finish();
    });
    return () => subscription.remove();
  }, [returned, busy, canSignIn]);

  const capCut = isHttp && isCapCutMcp(server.summary);
  const preferredBrowser = preferredMcpBrowser(
    capCut ? "capcut" : server.name,
    Platform.OS === "android",
  );
  const beginSignIn = async (restart = false, browser: McpBrowser = preferredBrowser) => {
    if (!canSignIn || busy || starting.current || closed.current) return;
    starting.current = true;
    setBusy(true);
    setError(null);
    const perform = async () => {
      stopReturn();
      let url = restart ? null : authUrl;
      if (!url) {
        setAuthUrl(null);
        setCallbackUrl("");
        const result = await start({
          environmentId: props.environmentId,
          input: { server: server.name },
        });
        if (closed.current) return;
        if (result._tag === "Failure") {
          setError(commandErrorText(result, m));
          return;
        }
        url = result.value.authorizationUrl;
        if (!isMcpAuthorizationUrl(url)) {
          setError(gt`The service did not provide an HTTPS sign-in link.`);
          return;
        }
        setAuthUrl(url);
      }
      if (gxBrowser) {
        const id = newSignInId();
        attempt.current = id;
        const bound = await gxBrowser.prepare(url, id).catch(() => false);
        if (closed.current || attempt.current !== id) {
          gxBrowser.stop(id);
          return;
        }
        if (bound) {
          mobileReturn.start(
            {
              id,
              environment: props.environmentId,
              server: server.name,
              url,
            },
            gxBrowser.receive(id),
          );
        }
      }
      const opened = await openMcpAuthorization(
        url,
        browser,
        async (mode, target) => {
          if (mode === "external") {
            if (!gxBrowser || !(await gxBrowser.openBrowser(target))) throw new Error("No browser");
          } else {
            await WebBrowser.openBrowserAsync(target, {
              showTitle: true,
              enableDefaultShareMenuItem: false,
            });
          }
        },
        () => !closed.current,
      );
      if (!opened && !closed.current) {
        stopReturn();
        setError(gt`Could not open the browser. Try the other browser option.`);
      }
    };
    await perform()
      .catch(() => {
        if (!closed.current) setError(gt`Could not start sign-in. Try again.`);
      })
      .finally(() => {
        starting.current = false;
        if (!closed.current) setBusy(false);
      });
  };

  const finishSignIn = async () => {
    await completeWithUrl(callbackUrl);
  };

  const changing = useRef(false);
  const runChange = async (remove: boolean) => {
    if (
      busy ||
      props.saving ||
      changing.current ||
      closed.current ||
      (remove ? !props.canEdit : !props.canManage)
    )
      return;
    changing.current = true;
    setBusy(true);
    setError(null);
    const perform = async () => {
      if (!remove || (isHttp && server.signIn === "signed-in")) {
        const result = await signOut({
          environmentId: props.environmentId,
          input: { server: server.name },
        });
        if (closed.current) return;
        if (result._tag === "Failure") {
          setError(
            commandErrorText(result, m) ?? gt`Sign-out failed. The server is still configured.`,
          );
          return;
        }
      }
      if (remove) {
        const result = await updateSettings({
          environmentId: props.environmentId,
          input: { patch: { mcpServers: { [server.name]: null } } },
        });
        if (closed.current) return;
        if (result._tag === "Failure") {
          props.onChanged();
          setError(
            commandErrorText(result, m) ??
              gt`The server is still configured. Refresh the status before retrying.`,
          );
          return;
        }
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      props.onChanged();
      close();
    };
    await perform()
      .catch(() => {
        if (!closed.current) {
          props.onChanged();
          setError(gt`Connection interrupted. Check the current status before retrying.`);
        }
      })
      .finally(() => {
        changing.current = false;
        if (!closed.current) setBusy(false);
      });
  };
  const handleSignOut = () => runChange(false);
  const handleRemove = () => runChange(true);
  return (
    <Sheet title={server.name} onClose={close} dismissDisabled={busy}>
      <NativeScrollView
        className="flex-1 bg-sheet-solid"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-4 p-5"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-1 rounded-2xl bg-grouped-card px-4 py-3">
          <Text className="text-xs font-t3-medium text-foreground-muted">
            {gt`Address or command`}
          </Text>
          <Text selectable className="font-mono text-xs text-foreground">
            {server.summary}
          </Text>
        </View>

        {config && props.canEdit ? (
          <Button
            label={isHttp ? gt`Edit name and URL` : gt`Edit name and command`}
            tone="secondary"
            disabled={busy || props.saving}
            onPress={() => {
              if (starting.current || changing.current || closed.current) return;
              closed.current = true;
              stopReturn();
              setCallbackUrl("");
              setAuthUrl(null);
              props.onEdit(server.name, config);
            }}
            fullWidth
          />
        ) : props.canManage ? (
          <Notice
            message={config ? gt`The host has locked this server.` : gt`Waiting for host settings`}
          />
        ) : null}
        {config && props.canEdit ? (
          <SettingsSwitchRow
            label={config.enabled ? gt`Enabled` : gt`Disabled`}
            value={config.enabled}
            onValueChange={props.onToggle}
            disabled={busy || props.saving}
          />
        ) : null}
        {!props.canManage ? (
          <View className="gap-2">
            <Notice
              message={gt`This device has read-only access. Select a plugin on the computer, sign in there, then check its status here.`}
            />
            <Button
              label={gt`Check status on the server`}
              tone="secondary"
              onPress={props.onRefresh}
              fullWidth
            />
          </View>
        ) : null}
        {!props.gatewayEnabled && isHttp ? (
          <View className="gap-3">
            <Text className="text-sm text-foreground-muted">
              {gt`MCP Gateway is currently off. Enable it to sign in to this plugin.`}
            </Text>
            <Button
              label={gt`Enable MCP Gateway`}
              icon="bolt.circle"
              tone="primary"
              disabled={busy || !props.canToggleGateway}
              onPress={() => void props.onEnableGateway()}
              fullWidth
            />
          </View>
        ) : null}

        {server.signIn === "signed-in" ? (
          <View className="gap-3">
            <Notice
              icon="checkmark.circle.fill"
              message={gt`Signed in and ready for all agents.`}
            />
            {props.canManage ? (
              <Button
                label={gt`Sign out`}
                tone="secondary"
                loading={busy}
                onPress={() => void handleSignOut()}
                fullWidth
              />
            ) : null}
          </View>
        ) : canSignIn ? (
          <View className="gap-3">
            <Text className="text-sm leading-5 text-foreground-muted">
              {capCut
                ? gt`CapCut may ask you to grant ChatGPT access, including use of your credits. Cancel on that page if you only want to connect GX.` +
                  "\n"
                : ""}
              {listening
                ? gt`Waiting for the browser. Return to GX within 10 minutes of granting access.`
                : authUrl
                  ? gt`If your browser cannot open 127.0.0.1, paste the callback link below. Keep it out of chat.`
                  : gt`Sign in on this device, then return to GX.`}
            </Text>
            <Button
              label={
                preferredBrowser === "external"
                  ? gt`Open in Chrome`
                  : authUrl
                    ? gt`Reopen browser`
                    : gt`Sign in using a browser`
              }
              icon="globe"
              tone="primary"
              loading={busy && authUrl === null}
              disabled={busy}
              onPress={() => void beginSignIn()}
              fullWidth
            />
            {Platform.OS === "android" && authUrl !== null ? (
              <Button
                label={
                  preferredBrowser === "external"
                    ? gt`Blank page? Try the in-app tab`
                    : gt`Blank page? Try the default browser`
                }
                disabled={busy}
                tone="secondary"
                onPress={() =>
                  void beginSignIn(true, preferredBrowser === "external" ? "tab" : "external")
                }
                fullWidth
              />
            ) : null}
            {authUrl !== null ? (
              <View className="gap-3">
                <TextInput
                  accessibilityLabel={gt`Callback URL`}
                  placeholder="http://127.0.0.1:…/callback?code=…"
                  value={callbackUrl}
                  secureTextEntry
                  autoComplete="off"
                  onChangeText={setCallbackUrl}
                  editable={!busy}
                  autoCorrect={false}
                  autoCapitalize="none"
                  keyboardType="url"
                  spellCheck={false}
                  returnKeyType="done"
                  onSubmitEditing={() => void finishSignIn()}
                  className="rounded-xl border border-input-border bg-input px-3.5 py-3 font-mono text-sm text-foreground"
                />
                <Button
                  label={gt`Confirm sign-in`}
                  tone="primary"
                  loading={busy}
                  disabled={busy || callbackUrl.trim().length === 0}
                  onPress={() => void finishSignIn()}
                  fullWidth
                />
                <Button
                  label={gt`Expired link · Start again`}
                  tone="text"
                  disabled={busy}
                  onPress={() => void beginSignIn(true)}
                  fullWidth
                />
              </View>
            ) : null}
          </View>
        ) : server.signIn === "unreachable" ? (
          <Button
            label={gt`Check again`}
            icon="arrow.clockwise"
            tone="secondary"
            disabled={busy}
            onPress={() => {
              props.onChanged();
              close();
            }}
            fullWidth
          />
        ) : null}

        {error ? <Notice tone="danger" message={error} onDismiss={() => setError(null)} /> : null}

        {props.canEdit && config ? (
          <View className="gap-2 pt-2">
            {confirmRemove ? (
              <View className="gap-2 rounded-2xl border border-danger-border bg-danger/10 p-3">
                <Text className="text-sm text-foreground">
                  {gt`Remove ${{ server: server.name }} from T3 Code?`}
                </Text>
                <Button
                  label={gt`Confirm remove`}
                  icon="trash"
                  tone="danger"
                  loading={busy}
                  onPress={() => void handleRemove()}
                  fullWidth
                />
              </View>
            ) : (
              <Button
                label={gt`Remove server`}
                icon="trash"
                tone="danger"
                disabled={busy}
                onPress={() => setConfirmRemove(true)}
                fullWidth
              />
            )}
          </View>
        ) : null}

        <Button label={gt`Close`} tone="text" disabled={busy} onPress={close} fullWidth />
      </NativeScrollView>
    </Sheet>
  );
}

function McpServerEditorSheet(props: {
  readonly blockedReason: string | null;
  readonly onPair: (draft: ManualMcpServerDraft) => void;
  readonly onCopy: (draft: ManualMcpServerDraft) => void;
  readonly needsPairing: boolean;
  readonly original: McpServerConfig | undefined;
  readonly editingName: string | null;
  readonly initial: ManualMcpServerDraft;
  readonly existingNames: ReadonlySet<string>;
  readonly onSave: (name: McpServerName, config: McpServerConfig) => Promise<boolean>;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState(props.initial.name);
  const [transportType, setTransportType] = useState<"http" | "stdio">(props.initial.transportType);
  const [url, setUrl] = useState(props.initial.url);
  const [command, setCommand] = useState(props.initial.command);
  const [argsText, setArgsText] = useState(props.initial.argsText);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const values = { name, transportType, url, command, argsText, enabled: props.initial.enabled };
  const preview = props.original
    ? validateManualMcpServerDraft(values, props.existingNames, props.editingName)
    : null;
  const needsCopy = props.original && preview?.ok && mcpEditIssue(props.original, preview.config);
  const submitting = useRef(false);
  const submit = async () => {
    if (saving || submitting.current || props.blockedReason) return;
    const validated = validateManualMcpServerDraft(values, props.existingNames, props.editingName);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }
    const issue = props.original ? mcpEditIssue(props.original, validated.config) : null;
    if (issue) {
      setError(issue);
      return;
    }
    submitting.current = true;
    setError(null);
    setSaving(true);
    try {
      const saved = await props.onSave(validated.name, validated.config);
      if (!saved)
        setError(
          gt`Changes have not been saved. Check your permissions and connection, then try again.`,
        );
    } catch {
      setError(gt`Could not save. Refresh and try again.`);
    }
    submitting.current = false;
    setSaving(false);
  };

  return (
    <Sheet
      title={props.editingName ? gt`Edit MCP server` : gt`Add MCP server`}
      onClose={props.onClose}
      dismissDisabled={saving}
    >
      <NativeScrollView
        className="flex-1 bg-sheet-solid"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-4 p-5"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
      >
        {props.blockedReason ? <Notice message={props.blockedReason} /> : null}
        <View className="gap-1.5">
          <Text className="text-xs font-t3-medium text-foreground-muted">{gt`Server name`}</Text>
          <TextInput
            accessibilityLabel={gt`MCP server name`}
            value={name}
            onChangeText={setName}
            placeholder="notion"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!saving}
            className="rounded-xl border border-input-border bg-input px-3.5 py-3 font-mono text-sm text-foreground"
          />
        </View>

        <SegmentedControl
          options={[
            { value: "http" as const, label: gt`URL (HTTP / OAuth)` },
            { value: "stdio" as const, label: gt`Command (Local)` },
          ]}
          selected={transportType}
          onSelect={setTransportType}
        />

        {transportType === "http" ? (
          <View className="gap-1.5">
            <Text className="text-xs font-t3-medium text-foreground-muted">{gt`Server URL`}</Text>
            <TextInput
              accessibilityLabel={gt`MCP server URL`}
              value={url}
              onChangeText={(value) => {
                setUrl(value);
                setError(null);
              }}
              multiline
              autoComplete="off"
              spellCheck={false}
              placeholder="https://example.org/mcp"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              editable={!saving}
              className="rounded-xl border border-input-border bg-input px-3.5 py-3 font-mono text-sm text-foreground"
            />
          </View>
        ) : (
          <View className="gap-3">
            <View className="gap-1.5">
              <Text className="text-xs font-t3-medium text-foreground-muted">{gt`Command`}</Text>
              <TextInput
                value={command}
                onChangeText={setCommand}
                placeholder="npx"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!saving}
                className="rounded-xl border border-input-border bg-input px-3.5 py-3 font-mono text-sm text-foreground"
              />
            </View>
            <View className="gap-1.5">
              <Text className="text-xs font-t3-medium text-foreground-muted">{gt`Arguments`}</Text>
              <TextInput
                value={argsText}
                onChangeText={setArgsText}
                placeholder="-y @modelcontextprotocol/server-gdrive"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!saving}
                className="rounded-xl border border-input-border bg-input px-3.5 py-3 font-mono text-sm text-foreground"
              />
            </View>
          </View>
        )}

        {error ? <Notice tone="danger" message={error} onDismiss={() => setError(null)} /> : null}

        {transportType === "http" &&
        (isCapCutMcp(url) || /^capcut(?:[-_]|$)/i.test(name.trim())) ? (
          url.trim() === CAPCUT_PLUGIN_URL ? (
            <Text className="text-sm text-foreground-muted">{gt`This URL matches the CapCut plugin for Codex. CapCut controls the name on the authorization page.`}</Text>
          ) : (
            <Button
              label={gt`Use URL from the CapCut plugin`}
              tone="secondary"
              disabled={saving}
              onPress={() => {
                setUrl(CAPCUT_PLUGIN_URL);
                setError(null);
              }}
              fullWidth
            />
          )
        ) : null}
        {props.original &&
        preview?.ok &&
        !needsCopy &&
        (props.editingName !== preview.name ||
          mcpServerTransportSummary(props.original.transport) !==
            mcpServerTransportSummary(preview.config.transport)) ? (
          <Notice
            message={gt`Check the name and destination before saving. You may need to sign in again.`}
          />
        ) : null}
        {!props.editingName && !props.initial.enabled ? (
          <Notice message={gt`The copy starts disabled. Review it before enabling it.`} />
        ) : null}
        {needsCopy ? (
          <View className="gap-2">
            <Notice
              message={gt`This entry contains account details or variables. The edited copy will omit them and the original will remain available.`}
            />
            <Button
              label={gt`Edit as a new copy`}
              tone="primary"
              disabled={saving || !!props.blockedReason}
              onPress={() => props.onCopy(values)}
              fullWidth
            />
          </View>
        ) : (
          <Button
            label={props.editingName ? gt`Save MCP changes` : gt`Add server`}
            tone="primary"
            loading={saving}
            disabled={saving || props.blockedReason !== null}
            onPress={() => void submit()}
            fullWidth
          />
        )}
        {props.needsPairing ? (
          <Button
            label={gt`Pair to request write access`}
            fullWidth
            tone="secondary"
            onPress={() =>
              props.onPair({
                name,
                transportType,
                url,
                command,
                argsText,
                enabled: props.initial.enabled,
              })
            }
          />
        ) : null}
        {props.original ? (
          <Button
            label={gt`Restore original`}
            tone="text"
            disabled={saving}
            fullWidth
            onPress={() => {
              const d = props.initial;
              setName(d.name);
              setUrl(d.url);
              setTransportType(d.transportType);
              setCommand(d.command);
              setArgsText(d.argsText);
              setError(null);
            }}
          />
        ) : null}
        <Button
          label={gt`Cancel`}
          tone="secondary"
          disabled={saving}
          onPress={props.onClose}
          fullWidth
        />
      </NativeScrollView>
    </Sheet>
  );
}
