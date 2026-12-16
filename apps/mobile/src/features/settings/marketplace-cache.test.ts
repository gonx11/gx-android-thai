import { it, expect, vi } from "vite-plus/test";
import { createMarketplaceCache } from "./marketplace-cache";
import { marketplaceUrl } from "./plugin-marketplace";
const html =
  '<article data-plugin-id="one" data-marketplace="antigravity-plugins-official"></article><article data-plugin-id="two" data-marketplace="antigravity-plugins-partners"></article>';
const response = (body = html, url = marketplaceUrl) => ({ ok: true, url, text: async () => body });
it("joins concurrent requests from the two screens and keeps the last complete result", async () => {
  let clock = 100;
  const fetcher = vi.fn(async () => response());
  const cache = createMarketplaceCache(fetcher, () => clock);
  const a = cache.refresh();
  expect(cache.refresh(true)).toBe(a);
  const first = await a;
  expect(first.items.length).toBe(2);
  clock += 200;
  expect(await cache.refresh()).toBe(first);
  expect(fetcher).toHaveBeenCalledTimes(1);
  fetcher.mockResolvedValueOnce(response(html.split("</article>")[0]!));
  expect(await cache.refresh(true)).toEqual({ ...first, failed: true });
  expect((await cache.refresh()).items).toBe(first.items);
  expect(fetcher).toHaveBeenCalledTimes(2);
  clock += 16000;
  expect((await cache.refresh()).failed).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(3);
});
it("rejects off-site content and retries after a hung transport without accepting its late reply", async () => {
  vi.useFakeTimers();
  try {
    let resolve!: (r: ReturnType<typeof response>) => void;
    const fetcher = vi.fn(async () => response());
    fetcher.mockResolvedValueOnce(response(html, "https://example.org/"));
    const cache = createMarketplaceCache(fetcher);
    const saved = cache.peek().items;
    expect((await cache.refresh()).items).toBe(saved);
    fetcher.mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const hung = cache.refresh(true);
    await vi.advanceTimersByTimeAsync(12001);
    expect((await hung).failed).toBe(true);
    const fresh = await cache.refresh(true);
    resolve(response(html.replace("one", "old")));
    await vi.advanceTimersByTimeAsync(1);
    expect(cache.peek()).toBe(fresh);
    expect(fresh.items[0]?.id).toBe("one");
  } finally {
    vi.useRealTimers();
  }
});
it("keeps both mounted catalogs current and stops notifying closed screens", async () => {
  const load = vi.fn(async () => response());
  const cache = createMarketplaceCache(load);
  const first = vi.fn(),
    second = vi.fn();
  const closeFirst = cache.subscribe(first);
  const closeSecond = cache.subscribe(second);
  expect(cache.snapshot().busy).toBe(true);
  closeFirst();
  first.mockClear();
  await cache.refresh();
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalled();
  expect(cache.snapshot()).toEqual({ ...cache.peek(), busy: false });
  expect(cache.snapshot()).toBe(cache.snapshot());
  expect(load).toHaveBeenCalledTimes(1);
  closeSecond();
  second.mockClear();
  await cache.refresh(true);
  expect(second).not.toHaveBeenCalled();
});
