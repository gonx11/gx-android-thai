import { describe, expect, it } from "vite-plus/test";
import {
  ProviderDriverKind,
  type AgentMcpServer,
  type McpGatewayServer,
  type McpServerConfig,
  type McpServerName,
} from "@t3tools/contracts";

import {
  configuredGatewayRows,
  isCapCutMcp,
  serverDraft,
  CAPCUT_PLUGIN_URL,
  classifyMcpServerGroup,
  filterAgentMcpServers,
  findSavedNameForAgentServer,
  groupMcpServers,
  gatewayPage,
  parseArgsText,
  formatArgsText,
  preserveMcpSettings,
  mcpEditIssue,
  planBulkAntigravityImport,
  sortAgentMcpServers,
  validateManualMcpServerDraft,
  validateMcpServerNameField,
  validateMcpServerUrlField,
  validateMcpServerCommandField,
  validateMcpServerArgsField,
  applyOptimisticServerToggle,
  clearOptimisticServerToggle,
  canUndoRemovedMcpServer,
} from "./mcp-settings.logic";

const antigravitySource = {
  agent: "Antigravity",
  driver: ProviderDriverKind.make("antigravity"),
  file: "~/.gemini/antigravity/mcp_config.json",
};

const claudeSource = {
  agent: "Claude",
  driver: ProviderDriverKind.make("claudeAgent"),
  file: "~/.claude.json",
};

describe("mcp-settings.logic", () => {
  it("keeps the complete group searchable and reports all hidden rows across pages", () => {
    const servers: McpGatewayServer[] = Array.from({ length: 31 }, (_, i) => ({
      name: ("plugin-" + i) as McpServerName,
      summary: "https://example.invalid/",
      signIn: "signed-out",
    }));
    const { groups } = groupMcpServers(servers);
    expect(gatewayPage(groups, 10).rows[0]?.total).toBe(31);
    expect(gatewayPage(groups, 10).remaining).toBe(21);
    expect(gatewayPage(groups, 20).rows[0]?.servers.length).toBe(20);
    expect(gatewayPage(groups, 40).rows[0]?.servers).toEqual(groups[0]?.servers);
    expect(groups[0]?.servers).toHaveLength(31);
    expect(gatewayPage([], 10)).toEqual({ rows: [], remaining: 0 });
  });
  it("groups and sorts gateway servers into signed-in, needs-sign-in, and other", () => {
    const servers: ReadonlyArray<McpGatewayServer> = [
      {
        name: "local" as McpServerName,
        summary: "npx foo",
        unavailable: "runs-locally",
        signIn: "no-sign-in",
      },
      {
        name: "notion" as McpServerName,
        summary: "https://mcp.notion.com/mcp",
        signIn: "signed-out",
      },
      { name: "figma" as McpServerName, summary: "https://mcp.figma.com/mcp", signIn: "signed-in" },
    ];
    expect(classifyMcpServerGroup(servers[2]!)).toBe("signed-in");
    expect(classifyMcpServerGroup(servers[1]!)).toBe("needs-sign-in");
    expect(classifyMcpServerGroup(servers[0]!)).toBe("other");

    const { groups, showGroupHeaders } = groupMcpServers(servers);
    expect(showGroupHeaders).toBe(true);
    expect(gatewayPage(groups, 1)).toEqual({
      rows: [{ ...groups[0], total: 1 }],
      remaining: 2,
    });
    const more = gatewayPage(groups, 3);
    expect(more.rows.flatMap((row) => row.servers)).toEqual([servers[2], servers[1], servers[0]]);
    expect(more.remaining).toBe(0);
    expect(groups.map((g) => g.group)).toEqual(["signed-in", "needs-sign-in", "other"]);
  });

  it("matches already-imported agent servers and plans bulk Antigravity import cleanly", () => {
    const existing: Record<string, McpServerConfig> = {
      notion: {
        enabled: true,
        transport: { type: "http", url: "https://mcp.notion.com/mcp", headers: [] },
      },
    };
    const agentServers: ReadonlyArray<AgentMcpServer> = [
      {
        name: "notion",
        transport: { type: "http", url: "https://mcp.notion.com/mcp", headers: [] },
        valuesToEnter: [],
        dropped: [],
        sources: [antigravitySource],
      },
      {
        name: "figma",
        transport: { type: "http", url: "https://mcp.figma.com/mcp", headers: [] },
        valuesToEnter: [],
        dropped: [],
        sources: [antigravitySource],
      },
      {
        name: "secret-tool",
        transport: {
          type: "http",
          url: "https://example.com/mcp",
          headers: [{ name: "X-Key", value: "", sensitive: true }],
        },
        valuesToEnter: ["X-Key header"],
        dropped: [],
        sources: [antigravitySource],
      },
      {
        name: "claude-only",
        transport: { type: "http", url: "https://claude.example/mcp", headers: [] },
        valuesToEnter: [],
        dropped: [],
        sources: [claudeSource],
      },
    ];

    expect(findSavedNameForAgentServer(agentServers[0]!, existing)).toBe("notion");
    expect(findSavedNameForAgentServer(agentServers[1]!, existing)).toBeNull();

    const bulk = planBulkAntigravityImport(agentServers, existing);
    expect(Object.keys(bulk)).toEqual(["figma"]);
    expect(bulk.figma?.enabled).toBe(true);

    const sorted = sortAgentMcpServers(agentServers, existing);
    expect(sorted[0]?.name).toBe("figma");

    expect(filterAgentMcpServers(agentServers, "fig", "antigravity").map((s) => s.name)).toEqual([
      "figma",
    ]);
  });

  it("validates manual HTTP and stdio drafts and parses quoted args", () => {
    expect(parseArgsText('-y "@modelcontextprotocol/server-gdrive" --port 3000')).toEqual([
      "-y",
      "@modelcontextprotocol/server-gdrive",
      "--port",
      "3000",
    ]);

    const okHttp = validateManualMcpServerDraft(
      {
        name: "Linear",
        transportType: "http",
        url: "https://mcp.linear.app/mcp",
        command: "",
        argsText: "",
        enabled: true,
      },
      new Set(["notion"]),
    );
    expect(okHttp.ok).toBe(true);
    if (okHttp.ok) {
      expect(okHttp.name).toBe("linear");
      expect(okHttp.config.transport.type).toBe("http");
    }

    const dup = validateManualMcpServerDraft(
      {
        name: "notion",
        transportType: "http",
        url: "https://mcp.notion.com/mcp",
        command: "",
        argsText: "",
        enabled: true,
      },
      new Set(["notion"]),
    );
    expect(dup.ok).toBe(false);
  });
});

import { parseCatalog, isMcpAuthorizationUrl, bundledCatalog } from "./plugin-marketplace";
describe("plugin marketplace and browser sign-in", () => {
  it("keeps only listed sources and valid IDs, deduplicating cards", () => {
    const card = '<article data-plugin-id="canva" data-marketplace="antigravity-plugins-partners">';
    expect(
      parseCatalog(
        card + card + card.replace("canva", "../bad") + card.replace("partners", "other"),
      ),
    ).toEqual([{ id: "canva", source: "partners" }]);
    expect(parseCatalog("<html></html>")).toEqual([]);
  });
  it("carries Google and partner entries offline", () => {
    expect(bundledCatalog.some((x) => x.source === "official")).toBe(true);
    expect(bundledCatalog.some((x) => x.source === "partners")).toBe(true);
  });
  it("requires HTTPS for the outgoing browser", () => {
    expect(isMcpAuthorizationUrl("https://accounts.google.com/")).toBe(true);
    for (const value of [
      "",
      "http://localhost",
      "file:///tmp",
      "javascript:void(0)",
      "https://user@example.org",
    ])
      expect(isMcpAuthorizationUrl(value)).toBe(false);
  });
});

describe("MCP edit regression", () => {
  const draft = {
    name: "demo",
    transportType: "http" as const,
    url: "https://example.org/mcp",
    argsText: "",
    command: "",
    enabled: true,
  };
  it("rejects malformed addresses before saving", () => {
    for (const url of ["https://?", "https://:", "https://example.org:88888", "https://#"])
      expect(validateManualMcpServerDraft({ ...draft, url }, new Set()).ok).toBe(false);
  });
  it("keeps empty quoted arguments and spaces", () => {
    expect(parseArgsText('one "" "x y"')).toEqual(["one", "", "x y"]);
  });
  it("requires balanced quotes", () => {
    expect(
      validateManualMcpServerDraft(
        { ...draft, transportType: "stdio", command: "node", argsText: '"unfinished' },
        new Set(),
      ).ok,
    ).toBe(false);
  });
});

describe("MCP edit round trip", () => {
  it("preserves quoted paths, empty strings, and literal quotes", () => {
    const args = ["", "a b", "a'b", 'a"b', "C:\\one two", "ภาษาไทย", " "];
    expect(parseArgsText(formatArgsText(args))).toEqual(args);
  });
  it("keeps HTTP options on rename and blocks accidental destination changes", () => {
    const old: McpServerConfig = {
      enabled: true,
      transport: {
        type: "http",
        url: "https://example.org/mcp",
        headers: [{ name: "X-Test", value: "", sensitive: true, valueRedacted: true }],
        oauth: { clientId: "demo" },
      },
    };
    const next: McpServerConfig = {
      enabled: true,
      transport: { type: "http", url: "https://example.org/mcp", headers: [] },
    };
    expect(preserveMcpSettings(old, next, "demo", "demo")).toEqual(old);
    expect(preserveMcpSettings(old, next, "demo", "renamed").transport).toMatchObject({
      headers: [{ storedAs: { server: "demo", variable: "X-Test" } }],
      oauth: { clientId: "demo" },
    });
    expect(
      mcpEditIssue(old, {
        enabled: true,
        transport: { type: "http", url: "https://example.org/changed", headers: [] },
      }),
    ).not.toBeNull();
  });
  it("preserves stdio variables and blocks changing the command underneath them", () => {
    const old: McpServerConfig = {
      enabled: true,
      transport: {
        type: "stdio",
        command: "node",
        args: ["a b"],
        env: [{ name: "LANG", value: "th", sensitive: false }],
      },
    };
    const next: McpServerConfig = {
      enabled: true,
      transport: { type: "stdio", command: "node", args: ["a b"], env: [] },
    };
    expect(preserveMcpSettings(old, next, "one", "one")).toEqual(old);
    expect(
      mcpEditIssue(old, {
        enabled: true,
        transport: { type: "stdio", command: "node", args: ["b"], env: [] },
      }),
    ).not.toBeNull();
  });
});

describe("editing an imported MCP connection", () => {
  const cap: McpServerConfig = {
    enabled: true,
    transport: { type: "http", url: CAPCUT_PLUGIN_URL, headers: [] },
  };
  const draft = serverDraft("capcut", cap);
  const names = new Set(["capcut", "notion"]);
  it("allows correcting the destination, then discards the previous address and sign-in badge", () => {
    const next = validateManualMcpServerDraft(
      { ...draft, url: "https://example.org/mcp" },
      names,
      "capcut",
    );
    if (!next.ok) throw Error(next.error);
    const cfg = preserveMcpSettings(cap, next.config, "capcut", "capcut");
    const live: McpGatewayServer = {
      name: next.name,
      summary: CAPCUT_PLUGIN_URL,
      signIn: "signed-in",
    };
    expect(configuredGatewayRows({ capcut: cap }, [live])[0]).toBe(live);
    expect(configuredGatewayRows({ capcut: cfg }, [live])[0]).toMatchObject({
      summary: "https://example.org/mcp",
      signIn: "signed-out",
    });
    expect(configuredGatewayRows({ renamed: cfg }, [live]).map((r) => r.name)).toEqual(["renamed"]);
    expect(
      configuredGatewayRows({ capcut: { ...cap, enabled: false } }, [live])[0]?.unavailable,
    ).toBe("turned-off");
  });
  it("does not overwrite an existing plugin during a rename", () => {
    expect(validateManualMcpServerDraft({ ...draft, name: "notion" }, names, "capcut").ok).toBe(
      false,
    );
  });
  it("recognizes the CapCut service by destination even after renaming", () => {
    expect(isCapCutMcp(draft.url)).toBe(true);
    expect(isCapCutMcp("https://www.capcut.com.example.org/api/external_mcp")).toBe(false);
    expect(isCapCutMcp(CAPCUT_PLUGIN_URL + "/oauth/authorize")).toBe(false);
  });
  it("rejects sign-in and return links instead of saving them as MCP servers", () => {
    for (const url of [
      CAPCUT_PLUGIN_URL + "/oauth/authorize",
      "http://127.0.0.1:39876/callback",
      "https://example.org/?code=test&state=test",
    ]) {
      expect(validateManualMcpServerDraft({ ...draft, url }, names, "capcut").ok).toBe(false);
    }
    expect(
      validateManualMcpServerDraft({ ...draft, url: CAPCUT_PLUGIN_URL }, names, "capcut").ok,
    ).toBe(true);
  });
});

describe("inline validation, optimistic toggle, and undo eligibility", () => {
  const existing = new Set(["notion", "figma"]);

  it("validates individual MCP editor fields cleanly", () => {
    expect(validateMcpServerNameField("", existing)).not.toBeNull();
    expect(validateMcpServerNameField("Bad Name", existing)).not.toBeNull();
    expect(validateMcpServerNameField("t3-code", existing)).not.toBeNull();
    expect(validateMcpServerNameField("notion", existing)).not.toBeNull();
    expect(validateMcpServerNameField("notion", existing, "notion")).toBeNull();
    expect(validateMcpServerNameField("canva", existing)).toBeNull();

    expect(validateMcpServerUrlField("ftp://example.com")).not.toBeNull();
    expect(validateMcpServerUrlField("https://example.com/oauth/callback")).not.toBeNull();
    expect(validateMcpServerUrlField("https://mcp.canva.com/mcp")).toBeNull();

    expect(validateMcpServerCommandField("   ")).not.toBeNull();
    expect(validateMcpServerCommandField("npx")).toBeNull();

    expect(validateMcpServerArgsField('-y "unterminated')).not.toBeNull();
    expect(validateMcpServerArgsField('-y "@scope/pkg"')).toBeNull();
  });

  it("applies and clears optimistic toggle state without mutating prior objects", () => {
    const base = { notion: true };
    const applied = applyOptimisticServerToggle(base, "figma", false);
    expect(base).toEqual({ notion: true });
    expect(applied).toEqual({ notion: true, figma: false });

    const cleared = clearOptimisticServerToggle(applied, "figma");
    expect(cleared).toEqual({ notion: true });
    expect(clearOptimisticServerToggle(cleared, "missing")).toBe(cleared);
  });

  it("allows undo only when no redacted secrets would be lost", () => {
    expect(canUndoRemovedMcpServer(undefined)).toBe(false);
    expect(
      canUndoRemovedMcpServer({
        enabled: true,
        transport: { type: "http", url: "https://mcp.notion.com/mcp", headers: [] },
      }),
    ).toBe(true);
    expect(
      canUndoRemovedMcpServer({
        enabled: true,
        transport: {
          type: "http",
          url: "https://mcp.notion.com/mcp",
          headers: [{ name: "Authorization", value: "", sensitive: true, valueRedacted: true }],
        },
      }),
    ).toBe(false);
    expect(
      canUndoRemovedMcpServer({
        enabled: true,
        transport: {
          type: "http",
          url: "https://mcp.notion.com/mcp",
          headers: [],
          oauth: {
            clientId: "demo",
            clientSecret: { value: "", sensitive: true, valueRedacted: true },
          },
        },
      }),
    ).toBe(false);
    expect(
      canUndoRemovedMcpServer({
        enabled: true,
        transport: {
          type: "stdio",
          command: "npx",
          args: ["-y", "demo"],
          env: [{ name: "PORT", value: "3000", sensitive: false }],
        },
      }),
    ).toBe(true);
    expect(
      canUndoRemovedMcpServer({
        enabled: true,
        transport: {
          type: "stdio",
          command: "npx",
          args: ["-y", "demo"],
          env: [{ name: "API_KEY", value: "", sensitive: true, valueRedacted: true }],
        },
      }),
    ).toBe(false);
  });
});
