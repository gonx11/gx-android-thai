export type CatalogEntry = { id: string; source: "official" | "partners" };
export const marketplaceUrl = "https://antigravity.google/docs/marketplace/";
export function isMcpAuthorizationUrl(raw: string) {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
}
export function parseCatalog(html: string): CatalogEntry[] {
  if (html.length > 5000000) return [];
  const items = new Map<string, CatalogEntry>();
  for (const match of html.matchAll(/<article\b[^>]{1,12000}>/gi)) {
    const id = /\sdata-plugin-id="([A-Za-z0-9][A-Za-z0-9_.-]{0,100})"/.exec(match[0])?.[1];
    const source = /\sdata-marketplace="antigravity-plugins-(official|partners)"/.exec(
      match[0],
    )?.[1];
    if (id && (source === "official" || source === "partners"))
      items.set(source + "/" + id, { id, source });
  }
  return [...items.values()];
}
export const bundledCatalog: CatalogEntry[] = [
  {
    id: "chrome-devtools-plugin",
    source: "official",
  },
  {
    id: "flutter",
    source: "official",
  },
  {
    id: "firebase",
    source: "official",
  },
  {
    id: "gemini-api",
    source: "official",
  },
  {
    id: "gdocs",
    source: "official",
  },
  {
    id: "science-overview",
    source: "official",
  },
  {
    id: "datadog",
    source: "partners",
  },
  {
    id: "designkit",
    source: "partners",
  },
  {
    id: "figma",
    source: "partners",
  },
  {
    id: "linear",
    source: "partners",
  },
  {
    id: "notion",
    source: "partners",
  },
  {
    id: "stripe",
    source: "partners",
  },
  {
    id: "vercel-plugin",
    source: "partners",
  },
  {
    id: "android-cli-plugin",
    source: "official",
  },
  {
    id: "cad",
    source: "official",
  },
  {
    id: "chemistry",
    source: "official",
  },
  {
    id: "data-agent-kit-plugin",
    source: "official",
  },
  {
    id: "egm",
    source: "official",
  },
  {
    id: "genomics",
    source: "official",
  },
  {
    id: "gmail",
    source: "official",
  },
  {
    id: "google-antigravity-sdk",
    source: "official",
  },
  {
    id: "gcalendar",
    source: "official",
  },
  {
    id: "google-cloud-developer",
    source: "official",
  },
  {
    id: "google-developer-knowledge",
    source: "official",
  },
  {
    id: "gdrive",
    source: "official",
  },
  {
    id: "google-health-developer",
    source: "official",
  },
  {
    id: "google-home-developer",
    source: "official",
  },
  {
    id: "google_maps_platform",
    source: "official",
  },
  {
    id: "gsheets",
    source: "official",
  },
  {
    id: "gslides",
    source: "official",
  },
  {
    id: "looker",
    source: "official",
  },
  {
    id: "mass-spectrometry",
    source: "official",
  },
  {
    id: "modern-web-guidance-plugin",
    source: "official",
  },
  {
    id: "robotics",
    source: "official",
  },
  {
    id: "scientific-literature",
    source: "official",
  },
  {
    id: "structural-biology",
    source: "official",
  },
  {
    id: "adspirer-analytics",
    source: "partners",
  },
  {
    id: "ai-puffer",
    source: "partners",
  },
  {
    id: "aiven",
    source: "partners",
  },
  {
    id: "anydo",
    source: "partners",
  },
  {
    id: "arize-skills",
    source: "partners",
  },
  {
    id: "atlassian-twg-cli",
    source: "partners",
  },
  {
    id: "auth0",
    source: "partners",
  },
  {
    id: "base44",
    source: "partners",
  },
  {
    id: "betterstack",
    source: "partners",
  },
  {
    id: "zoho-bigin",
    source: "partners",
  },
  {
    id: "bird",
    source: "partners",
  },
  {
    id: "boardwise",
    source: "partners",
  },
  {
    id: "braintrust",
    source: "partners",
  },
  {
    id: "browse",
    source: "partners",
  },
  {
    id: "canva",
    source: "partners",
  },
  {
    id: "clerk",
    source: "partners",
  },
  {
    id: "clickup",
    source: "partners",
  },
  {
    id: "cloudflare",
    source: "partners",
  },
  {
    id: "cobrief",
    source: "partners",
  },
  {
    id: "coderabbit",
    source: "partners",
  },
  {
    id: "comethru",
    source: "partners",
  },
  {
    id: "context7",
    source: "partners",
  },
  {
    id: "forge-agent-lens",
    source: "partners",
  },
  {
    id: "cortex-appsec",
    source: "partners",
  },
  {
    id: "courtlistener",
    source: "partners",
  },
  {
    id: "courtroom5",
    source: "partners",
  },
  {
    id: "crowdstrike",
    source: "partners",
  },
  {
    id: "databricks",
    source: "partners",
  },
  {
    id: "descrybe-legal-engine",
    source: "partners",
  },
  {
    id: "directcase-legal-search",
    source: "partners",
  },
  {
    id: "docusign",
    source: "partners",
  },
  {
    id: "dropbox",
    source: "partners",
  },
  {
    id: "dynatrace",
    source: "partners",
  },
  {
    id: "endor-labs-agent-kit",
    source: "partners",
  },
  {
    id: "soc",
    source: "partners",
  },
  {
    id: "expo",
    source: "partners",
  },
  {
    id: "firecrawl",
    source: "partners",
  },
  {
    id: "grafana-cloud-mcp",
    source: "partners",
  },
  {
    id: "granola",
    source: "partners",
  },
  {
    id: "graphify",
    source: "partners",
  },
  {
    id: "harness-antigravity",
    source: "partners",
  },
  {
    id: "harvey",
    source: "partners",
  },
  {
    id: "ideals",
    source: "partners",
  },
  {
    id: "incident-io",
    source: "partners",
  },
  {
    id: "intercom",
    source: "partners",
  },
  {
    id: "invideo",
    source: "partners",
  },
  {
    id: "keenable",
    source: "partners",
  },
  {
    id: "keenable-select",
    source: "partners",
  },
  {
    id: "kling-ai",
    source: "partners",
  },
  {
    id: "lawve",
    source: "partners",
  },
  {
    id: "leapwork-play",
    source: "partners",
  },
  {
    id: "legal-data-hunter",
    source: "partners",
  },
  {
    id: "legalquants",
    source: "partners",
  },
  {
    id: "levels-fyi",
    source: "partners",
  },
  {
    id: "meshy",
    source: "partners",
  },
  {
    id: "midpage",
    source: "partners",
  },
  {
    id: "mobbin",
    source: "partners",
  },
  {
    id: "monday",
    source: "partners",
  },
  {
    id: "mongodb-atlas",
    source: "partners",
  },
  {
    id: "mumo",
    source: "partners",
  },
  {
    id: "n8n-skills",
    source: "partners",
  },
  {
    id: "neo4j",
    source: "partners",
  },
  {
    id: "netlify",
    source: "partners",
  },
  {
    id: "obsidian",
    source: "partners",
  },
  {
    id: "orca-security",
    source: "partners",
  },
  {
    id: "pandadoc",
    source: "partners",
  },
  {
    id: "parallel",
    source: "partners",
  },
  {
    id: "passim",
    source: "partners",
  },
  {
    id: "ping-identity-pingone",
    source: "partners",
  },
  {
    id: "policymate",
    source: "partners",
  },
  {
    id: "postman",
    source: "partners",
  },
  {
    id: "qodo",
    source: "partners",
  },
  {
    id: "railway",
    source: "partners",
  },
  {
    id: "remote-desktop-commander",
    source: "partners",
  },
  {
    id: "res-ipsa",
    source: "partners",
  },
  {
    id: "scandit-sdk",
    source: "partners",
  },
  {
    id: "scriptivox",
    source: "partners",
  },
  {
    id: "semrush",
    source: "partners",
  },
  {
    id: "sentinelone-purple-mcp",
    source: "partners",
  },
  {
    id: "sentry",
    source: "partners",
  },
  {
    id: "sinch",
    source: "partners",
  },
  {
    id: "smarter-drafter",
    source: "partners",
  },
  {
    id: "solve-eu",
    source: "partners",
  },
  {
    id: "solve-us",
    source: "partners",
  },
  {
    id: "sonarqube",
    source: "partners",
  },
  {
    id: "spacefast",
    source: "partners",
  },
  {
    id: "subframe",
    source: "partners",
  },
  {
    id: "supabase",
    source: "partners",
  },
  {
    id: "superpowers",
    source: "partners",
  },
  {
    id: "syntheia",
    source: "partners",
  },
  {
    id: "tavily",
    source: "partners",
  },
  {
    id: "testmu-ai",
    source: "partners",
  },
  {
    id: "tolstoy",
    source: "partners",
  },
  {
    id: "trellis-law",
    source: "partners",
  },
  {
    id: "trello",
    source: "partners",
  },
  {
    id: "tripo-3d",
    source: "partners",
  },
  {
    id: "unity",
    source: "partners",
  },
  {
    id: "vasara",
    source: "partners",
  },
  {
    id: "virustotal",
    source: "partners",
  },
  {
    id: "whenever",
    source: "partners",
  },
  {
    id: "whywontai",
    source: "partners",
  },
  {
    id: "wispr-flow",
    source: "partners",
  },
  {
    id: "wix",
    source: "partners",
  },
  {
    id: "wixel",
    source: "partners",
  },
  {
    id: "wordpress",
    source: "partners",
  },
  {
    id: "zapier",
    source: "partners",
  },
  {
    id: "zohobooks-antigravity",
    source: "partners",
  },
  {
    id: "zoho-crm-plugin",
    source: "partners",
  },
  {
    id: "zoho-desk-antigravity",
    source: "partners",
  },
  {
    id: "zoho-projects",
    source: "partners",
  },
];
