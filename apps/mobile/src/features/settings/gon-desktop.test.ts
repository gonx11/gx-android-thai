import { it, expect } from "vite-plus/test";
import { openGonMcp, shouldRefreshGateway, filterGatewayRows } from "./gon-desktop";
it("only posts the fixed command to USB", async () => {
  let target = "";
  await expect(
    openGonMcp(async (url, init) => {
      target = url;
      expect(init.method).toBe("POST");
      expect(init.credentials).toBe("omit");
      expect(init.redirect).toBe("error");
      expect(init.body).toBeUndefined();
      return { status: 204 };
    }),
  ).resolves.toBe(true);
  expect(target).toBe("http://127.0.0.1:38417/t3/mcp");
});
it("does not report success when unavailable or redirected", async () => {
  for (const status of [200, 302, 403, 409, 500])
    expect(await openGonMcp(async () => ({ status }))).toBe(false);
  expect(
    await openGonMcp(async () => {
      throw Error();
    }),
  ).toBe(false);
});
it("skips hidden, pending and redundant refreshes", () => {
  expect(shouldRefreshGateway(false, false, 0, 60000)).toBe(false);
  expect(shouldRefreshGateway(true, true, 0, 60000)).toBe(false);
  expect(shouldRefreshGateway(true, false, 100, 1100)).toBe(false);
  expect(shouldRefreshGateway(true, false, 0, 20000)).toBe(true);
  expect(shouldRefreshGateway(true, false, 100, 1200, true)).toBe(true);
});
it("searches existing configured servers without altering their order", () => {
  const servers = [{ name: "canva" }, { name: "capcut" }, { name: "notion" }];
  expect(filterGatewayRows(servers, "  CAP ")).toEqual([servers[1]]);
  expect(filterGatewayRows(servers, " ")).toBe(servers);
  expect(filterGatewayRows(servers, "xyz")).toEqual([]);
});

import { openMcpAuthorization, preferredMcpBrowser } from "./gon-desktop";
it("opens CapCut in the full Android browser and falls back on launch failure", async () => {
  expect(preferredMcpBrowser("CapCut", true)).toBe("external");
  expect(preferredMcpBrowser("canva", true)).toBe("tab");
  expect(preferredMcpBrowser("CapCut", false)).toBe("tab");
  const attempts: string[] = [];
  const run = async (browser: string) => {
    attempts.push(browser);
    if (browser === "external") throw new Error("no handler");
  };
  expect(await openMcpAuthorization("https://www.capcut.com/", "external", run, () => true)).toBe(
    true,
  );
  expect(attempts).toEqual(["external", "tab"]);
  expect(await openMcpAuthorization("http://example.org/", "tab", run, () => true)).toBe(false);
  expect(await openMcpAuthorization("https://www.capcut.com/", "tab", run, () => false)).toBe(
    false,
  );
  expect(attempts).toHaveLength(2);
});
