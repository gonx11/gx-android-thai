import { bundledCatalog, marketplaceUrl, parseCatalog } from "./plugin-marketplace";
type CatalogState = { items: typeof bundledCatalog; updatedAt: number; failed: boolean };
type Request = (url: string, init: RequestInit) => Promise<Pick<Response, "ok" | "url" | "text">>;
export function createMarketplaceCache(request: Request, now: () => number = Date.now) {
  let current: CatalogState = { items: bundledCatalog, updatedAt: 0, failed: false };
  const listeners = new Set<() => void>();
  let snapshot = { ...current, busy: false };
  const publish = (busy: boolean) => {
    snapshot = { ...current, busy };
    for (const listener of listeners) listener();
  };
  let nextCheck = 0;
  let running: Promise<CatalogState> | undefined;
  async function sync(): Promise<CatalogState> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("catalog timeout"));
        }, 12000);
      });
      const download = async () => {
        const r = await request(marketplaceUrl, { signal: controller.signal, credentials: "omit" });
        if (!r.ok || (r.url && new URL(r.url).origin !== new URL(marketplaceUrl).origin))
          throw Error();
        return parseCatalog(await r.text());
      };
      const items = await Promise.race([download(), timeout]);
      if (
        !items.some((x) => x.source === "official") ||
        !items.some((x) => x.source === "partners")
      )
        throw Error();
      const updatedAt = now();
      current = { items, updatedAt, failed: false };
      nextCheck = updatedAt + 300000;
    } catch {
      current = { ...current, failed: true };
      nextCheck = now() + 15000;
    } finally {
      clearTimeout(timer);
    }
    return current;
  }
  function refresh(force = false) {
    if (running) return running;
    if (!force && now() < nextCheck && now() >= current.updatedAt) return Promise.resolve(current);
    const request = sync().finally(() => {
      running = undefined;
      publish(false);
    });
    running = request;
    publish(true);
    return request;
  }
  return {
    peek: () => current,
    snapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      void refresh();
      return () => {
        listeners.delete(listener);
      };
    },
    refresh,
  };
}
export const marketCache = createMarketplaceCache((url, options) => fetch(url, options));
