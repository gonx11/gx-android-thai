import { msg } from "gt-react-native";
import { m } from "../../i18n/messages";
import {
  isSuggestedMcpServerName,
  mcpServerTransportSummary,
  suggestMcpServerName,
  type AgentMcpServer,
  type AgentMcpServerSource,
  type McpGatewayServer,
  type McpServerConfig,
  type McpServerName,
  type McpServerTransport,
} from "@t3tools/contracts";

export const MCP_SERVER_GROUPS = ["signed-in", "needs-sign-in", "other"] as const;
export type McpServerGroup = (typeof MCP_SERVER_GROUPS)[number];

export interface GroupedMcpServers {
  readonly group: McpServerGroup;
  readonly servers: ReadonlyArray<McpGatewayServer>;
}

export interface ManualMcpServerDraft {
  readonly name: string;
  readonly transportType: "http" | "stdio";
  readonly url: string;
  readonly command: string;
  readonly argsText: string;
  readonly enabled: boolean;
}

const MCP_NAME_PATTERN = /^[a-z][a-z0-9_-]*$/;
const MCP_NAME_MAX_CHARS = 48;
const RESERVED_NAMES = new Set(["t3-code", "t3-code-direct"]);

export function configOf(
  configs: Readonly<Record<string, McpServerConfig>>,
  name: string,
): McpServerConfig | undefined {
  return Object.hasOwn(configs, name) ? configs[name] : undefined;
}

export function classifyMcpServerGroup(server: McpGatewayServer): McpServerGroup {
  if (server.signIn === "signed-in") return "signed-in";
  const unavailable = server.unavailable === "labs-off" ? undefined : server.unavailable;
  return server.signIn === "signed-out" && unavailable === undefined ? "needs-sign-in" : "other";
}

function serverSortRank(server: McpGatewayServer): number {
  if (server.signIn === "signed-in") {
    return server.unavailable === undefined || server.unavailable === "labs-off" ? 0 : 1;
  }
  switch (server.unavailable) {
    case "turned-off":
      return 3;
    case "insecure-address":
      return 2;
    case "runs-locally":
      return 1;
    case "labs-off":
    default:
      return server.signIn === "unreachable" ? 0 : 1;
  }
}

export function groupMcpServers(servers: ReadonlyArray<McpGatewayServer>): {
  readonly groups: ReadonlyArray<GroupedMcpServers>;
  readonly showGroupHeaders: boolean;
} {
  const buckets = new Map<McpServerGroup, Array<McpGatewayServer>>();
  for (const server of servers) {
    const group = classifyMcpServerGroup(server);
    const list = buckets.get(group);
    if (list) list.push(server);
    else buckets.set(group, [server]);
  }

  const groups: Array<GroupedMcpServers> = [];
  for (const group of MCP_SERVER_GROUPS) {
    const list = buckets.get(group);
    if (!list || list.length === 0) continue;
    groups.push({
      group,
      servers: [...list].sort(
        (left, right) =>
          serverSortRank(left) - serverSortRank(right) || left.name.localeCompare(right.name),
      ),
    });
  }

  const showGroupHeaders =
    groups.length > 1 || (groups.length === 1 && groups[0]!.group !== "other");
  return { groups, showGroupHeaders };
}

// Limit mounted rows across groups, while preserving the full counts and search results.
export function gatewayPage(groups: ReadonlyArray<GroupedMcpServers>, limit: number) {
  const rows: Array<GroupedMcpServers & { readonly total: number }> = [];
  let left = Math.max(0, limit);
  let remaining = 0;
  for (const { group, servers } of groups) {
    const shown = Math.min(left, servers.length);
    if (shown > 0) rows.push({ group, servers: servers.slice(0, shown), total: servers.length });
    remaining += servers.length - shown;
    left -= shown;
  }
  return { rows, remaining };
}

const variablesOf = (transport: McpServerTransport) =>
  transport.type === "stdio" ? transport.env : transport.headers;

function sameAddress(found: McpServerTransport, saved: McpServerTransport): boolean {
  if (found.type === "http" || saved.type === "http") {
    return found.type === "http" && saved.type === "http" && found.url === saved.url;
  }
  return (
    found.command === saved.command &&
    found.args.length === saved.args.length &&
    found.args.every((arg, index) => arg === saved.args[index])
  );
}

function sameVariables(found: McpServerTransport, saved: McpServerTransport): boolean {
  const ours = variablesOf(saved);
  const theirs = variablesOf(found);
  return (
    ours.length === theirs.length &&
    theirs.every((variable) =>
      ours.some(
        (own) => own.name === variable.name && (variable.sensitive || own.value === variable.value),
      ),
    )
  );
}

/** Find the saved T3 server name that matches an agent-discovered MCP server, if already added. */
export function findSavedNameForAgentServer(
  server: AgentMcpServer,
  configs: Readonly<Record<string, McpServerConfig>>,
): string | null {
  const transport = server.transport;
  if (transport === undefined) return null;
  for (const [name, config] of Object.entries(configs)) {
    if (
      isSuggestedMcpServerName(server.name, name) &&
      sameAddress(transport, config.transport) &&
      sameVariables(transport, config.transport)
    ) {
      return name;
    }
  }
  return null;
}

export function isAgentMcpServerInT3(
  server: AgentMcpServer,
  configs: Readonly<Record<string, McpServerConfig>>,
): boolean {
  return findSavedNameForAgentServer(server, configs) !== null;
}

export function sortAgentMcpServers(
  servers: ReadonlyArray<AgentMcpServer>,
  configs: Readonly<Record<string, McpServerConfig>>,
): ReadonlyArray<AgentMcpServer> {
  const isAntigravity = (server: AgentMcpServer) =>
    server.sources.some((source) => source.driver === "antigravity");
  const rank = (server: AgentMcpServer) => {
    if (server.transport === undefined) return 4;
    const added = isAgentMcpServerInT3(server, configs);
    if (!added && isAntigravity(server)) return 0;
    if (!added) return 1;
    if (isAntigravity(server)) return 2;
    return 3;
  };
  // Matching against saved configurations involves inspecting transports and variables.
  // Compute this once per item instead of twice for every sort comparison.
  return servers
    .map((server) => ({ server, priority: rank(server) }))
    .sort((a, b) => a.priority - b.priority || a.server.name.localeCompare(b.server.name))
    .map(({ server }) => server);
}

export function filterAgentMcpServers(
  servers: ReadonlyArray<AgentMcpServer>,
  query: string,
  sourceFilter: "all" | "antigravity" = "all",
): ReadonlyArray<AgentMcpServer> {
  const needle = query.trim().toLowerCase();
  return servers.filter((server) => {
    if (
      sourceFilter === "antigravity" &&
      !server.sources.some((source) => source.driver === "antigravity")
    ) {
      return false;
    }
    if (needle.length === 0) return true;
    const summary = server.transport ? mcpServerTransportSummary(server.transport) : "";
    const agents = server.sources.map((source) => source.agent).join(" ");
    return (
      server.name.toLowerCase().includes(needle) ||
      summary.toLowerCase().includes(needle) ||
      agents.toLowerCase().includes(needle)
    );
  });
}

export function formatAgentSourcesLabel(sources: ReadonlyArray<AgentMcpServerSource>): string {
  const seen = new Set<string>();
  const labels: Array<string> = [];
  for (const source of sources) {
    if (!seen.has(source.agent)) {
      seen.add(source.agent);
      labels.push(source.agent);
    }
  }
  return labels.join(", ");
}

/**
 * Prepares a single patch importing all unimported Antigravity MCP servers that don't require
 * manual secret entry.
 */
export function planBulkAntigravityImport(
  agentServers: ReadonlyArray<AgentMcpServer>,
  configs: Readonly<Record<string, McpServerConfig>>,
): Record<string, McpServerConfig> {
  const taken = new Set(Object.keys(configs));
  const patch: Record<string, McpServerConfig> = {};
  for (const server of agentServers) {
    if (server.transport === undefined) continue;
    if (server.valuesToEnter.length > 0) continue;
    if (!server.sources.some((source) => source.driver === "antigravity")) continue;
    if (isAgentMcpServerInT3(server, configs)) continue;
    const name = suggestMcpServerName(server.name, taken);
    taken.add(name);
    patch[name] = {
      enabled: true,
      transport: server.transport,
    };
  }
  return patch;
}

export function formatArgsText(args: readonly string[]): string {
  return args
    .map((arg) => (arg && !/[\s'"]/.test(arg) ? arg : "'" + arg.replaceAll("'", "'\"'\"'") + "'"))
    .join(" ");
}

function readArgs(input: string) {
  const args: string[] = [];
  let current = "",
    quote = "",
    started = false;
  for (const ch of input) {
    if (quote) {
      if (ch === quote) quote = "";
      else current += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) args.push(current);
      current = "";
      started = false;
    } else {
      current += ch;
      started = true;
    }
  }
  if (started) args.push(current);
  return { args, balanced: !quote };
}
export function parseArgsText(input: string): readonly string[] {
  return readArgs(input).args;
}

export function mcpEditIssue(original: McpServerConfig, next: McpServerConfig): string | null {
  const a = original.transport,
    b = next.transport;
  const advanced = a.type === "http" ? a.headers.length > 0 || !!a.oauth : a.env.length > 0;
  if (!advanced) return null;
  if (a.type === "http" && b.type === "http" && a.url === b.url) return null;
  if (
    a.type === "stdio" &&
    b.type === "stdio" &&
    a.command === b.command &&
    formatArgsText(a.args) === formatArgsText(b.args)
  )
    return null;
  return "มีการตั้งค่าบัญชีหรือตัวแปรเดิม หากเปลี่ยนปลายทางให้เพิ่มเป็นเซิร์ฟเวอร์ใหม่";
}

export function preserveMcpSettings(
  original: McpServerConfig,
  next: McpServerConfig,
  oldName: string,
  newName: string,
): McpServerConfig {
  if (mcpEditIssue(original, next)) throw Error("MCP destination changed");
  const a = original.transport,
    b = next.transport;
  const rename = oldName !== newName;
  const variables = (rows: Extract<McpServerTransport, { type: "http" }>["headers"]) =>
    rows.map((v) =>
      rename && v.valueRedacted ? { ...v, storedAs: { server: oldName, variable: v.name } } : v,
    );
  if (a.type === "http" && b.type === "http") {
    const oauth = a.oauth;
    return {
      ...next,
      transport: {
        ...b,
        headers: variables(a.headers),
        ...(oauth
          ? {
              oauth:
                rename && oauth.clientSecret?.valueRedacted
                  ? {
                      ...oauth,
                      clientSecret: { ...oauth.clientSecret, storedAs: { server: oldName } },
                    }
                  : oauth,
            }
          : {}),
      },
    };
  }
  if (a.type === "stdio" && b.type === "stdio")
    return { ...next, transport: { ...b, env: variables(a.env) } };
  return next;
}

export type ManualMcpServerValidationResult =
  | { readonly ok: true; readonly name: McpServerName; readonly config: McpServerConfig }
  | { readonly ok: false; readonly error: string };

export function validateMcpServerNameField(
  rawName: string,
  existingNames: ReadonlySet<string>,
  editingName: string | null = null,
): string | null {
  const name = rawName.trim().toLowerCase();
  if (name.length === 0) {
    return m(msg("Enter a server name, such as notion or figma."));
  }
  if (name.length > MCP_NAME_MAX_CHARS || !MCP_NAME_PATTERN.test(name)) {
    return m(
      msg(
        "Start with a letter from a to z. Use only lowercase letters, digits, hyphens and underscores.",
      ),
    );
  }
  if (RESERVED_NAMES.has(name)) {
    return m(msg("This server name is reserved by T3 Code.")) + " (" + name + ")";
  }
  if (name !== editingName && existingNames.has(name)) {
    return m(msg("A server with this name already exists.")) + " (" + name + ")";
  }
  return null;
}

export function validateMcpServerUrlField(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!/^https?:\/\/\S+$/i.test(url)) {
    return m(msg("Enter a URL starting with https:// or http://."));
  }
  try {
    const parsed = new URL(url);
    if (
      /\/(oauth2?\/)?(authorize|callback)\/?$/i.test(parsed.pathname) ||
      (parsed.searchParams.has("state") &&
        (parsed.searchParams.has("code") || parsed.searchParams.has("error"))) ||
      (parsed.searchParams.has("client_id") && parsed.searchParams.has("redirect_uri"))
    ) {
      return m(msg("This is a sign-in or callback link. Enter the MCP server URL."));
    }
    if (
      !parsed.hostname ||
      parsed.username ||
      parsed.password ||
      parsed.hash ||
      url.includes("\\") ||
      url.slice(url.indexOf("://") + 3).startsWith("/")
    )
      throw Error();
  } catch {
    return m(msg("Check the server name and port."));
  }
  return null;
}

export function validateMcpServerCommandField(rawCommand: string): string | null {
  if (rawCommand.trim().length === 0) {
    return m(msg("Enter a server command, such as npx."));
  }
  return null;
}

export function validateMcpServerArgsField(argsText: string): string | null {
  if (!readArgs(argsText).balanced) {
    return m(msg("Close the quotation marks in the arguments."));
  }
  return null;
}

export function validateManualMcpServerDraft(
  draft: ManualMcpServerDraft,
  existingNames: ReadonlySet<string>,
  editingName: string | null = null,
): ManualMcpServerValidationResult {
  const nameError = validateMcpServerNameField(draft.name, existingNames, editingName);
  if (nameError) return { ok: false, error: nameError };
  const name = draft.name.trim().toLowerCase();

  if (draft.transportType === "http") {
    const urlError = validateMcpServerUrlField(draft.url);
    if (urlError) return { ok: false, error: urlError };
    const url = draft.url.trim();
    return {
      ok: true,
      name: name as McpServerName,
      config: {
        enabled: draft.enabled,
        transport: {
          type: "http",
          url,
          headers: [],
        },
      },
    };
  }

  const argsError = validateMcpServerArgsField(draft.argsText);
  if (argsError) return { ok: false, error: argsError };
  const commandError = validateMcpServerCommandField(draft.command);
  if (commandError) return { ok: false, error: commandError };

  const parsedArgs = readArgs(draft.argsText);
  const command = draft.command.trim();
  return {
    ok: true,
    name: name as McpServerName,
    config: {
      enabled: draft.enabled,
      transport: {
        type: "stdio",
        command,
        args: parsedArgs.args,
        env: [],
      },
    },
  };
}

export function applyOptimisticServerToggle(
  overrides: Readonly<Record<string, boolean>>,
  name: string,
  enabled: boolean,
): Readonly<Record<string, boolean>> {
  return { ...overrides, [name]: enabled };
}

export function clearOptimisticServerToggle(
  overrides: Readonly<Record<string, boolean>>,
  name: string,
): Readonly<Record<string, boolean>> {
  if (!Object.hasOwn(overrides, name)) return overrides;
  const next = { ...overrides };
  delete next[name];
  return next;
}

/**
 * Only servers without redacted secrets or OAuth client secrets can be restored cleanly client-side
 * without losing credentials.
 */
export function canUndoRemovedMcpServer(config: McpServerConfig | undefined): boolean {
  if (!config) return false;
  if (config.transport.type === "http") {
    return (
      !config.transport.headers.some((header) => header.valueRedacted) &&
      !config.transport.oauth?.clientSecret?.valueRedacted
    );
  }
  return !config.transport.env.some((entry) => entry.valueRedacted);
}

// Compare the configured transport before reusing a cached sign-in badge.
export function configuredGatewayRows(
  configs: Readonly<Record<string, McpServerConfig>>,
  live: readonly McpGatewayServer[],
): readonly McpGatewayServer[] {
  const byName = new Map(live.map((row) => [row.name as string, row]));
  return Object.entries(configs).map(([name, cfg]): McpGatewayServer => {
    const summary = mcpServerTransportSummary(cfg.transport);
    const row = byName.get(name);
    if (row && row.summary === summary && (row.unavailable === "turned-off") === !cfg.enabled)
      return row;
    return {
      name: name as McpServerName,
      summary,
      unavailable: !cfg.enabled
        ? "turned-off"
        : cfg.transport.type === "stdio"
          ? "runs-locally"
          : undefined,
      signIn: cfg.transport.type === "stdio" ? "no-sign-in" : "signed-out",
    };
  });
}

export const CAPCUT_PLUGIN_URL = "https://www.capcut.com/api/external_mcp";
export function isCapCutMcp(url: string) {
  try {
    const target = new URL(url);
    return (
      target.origin === "https://www.capcut.com" &&
      target.pathname.replace(/\/$/, "") === "/api/external_mcp"
    );
  } catch {
    return false;
  }
}

export function serverDraft(name: string, cfg: McpServerConfig): ManualMcpServerDraft {
  const t = cfg.transport;
  return {
    name,
    enabled: cfg.enabled,
    transportType: t.type,
    url: t.type === "http" ? t.url : "https://",
    command: t.type === "stdio" ? t.command : "",
    argsText: t.type === "stdio" ? formatArgsText(t.args) : "",
  };
}
