// The USB companion accepts a single fixed action. No server URLs, session
// data, provider names or sign-in links are passed from the phone.
type OpenRequest = (url: string, options: RequestInit) => Promise<{ status: number }>;
export async function openGonMcp(request: OpenRequest = fetch): Promise<boolean> {
  const stop = new AbortController();
  const timeout = setTimeout(() => stop.abort(), 5000);
  try {
    const response = await request("http://127.0.0.1:38417/t3/mcp", {
      method: "POST",
      headers: { "X-T3-Desktop": "open-mcp" },
      signal: stop.signal,
      credentials: "omit",
      redirect: "error",
    });
    return response.status === 204;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
export function shouldRefreshGateway(
  visible: boolean,
  pending: boolean,
  last: number,
  now: number,
  signingIn = false,
) {
  return visible && !pending && (signingIn || now - last >= 15000 || last > now);
}
export function filterGatewayRows<T extends { readonly name: string }>(
  rows: readonly T[],
  text: string,
): readonly T[] {
  const key = text.trim().toLowerCase();
  return key ? rows.filter((row) => row.name.toLowerCase().includes(key)) : rows;
}

import { isMcpAuthorizationUrl } from "./plugin-marketplace";

export type McpBrowser = "external" | "tab";

export function preferredMcpBrowser(server: string, android: boolean): McpBrowser {
  return android && /(^|[._ -])capcut($|[._ -])/i.test(server) ? "external" : "tab";
}

export async function openMcpAuthorization(
  url: string,
  preferred: McpBrowser,
  launch: (browser: McpBrowser, url: string) => Promise<void>,
  active: () => boolean,
): Promise<boolean> {
  if (!isMcpAuthorizationUrl(url)) return false;
  const alternate = preferred === "external" ? "tab" : "external";
  for (const browser of [preferred, alternate] as const) {
    if (!active()) return false;
    try {
      await launch(browser, url);
      return true;
    } catch {
      // A browser may be unavailable. Never log an authorization URL.
    }
  }
  return false;
}
