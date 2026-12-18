import { useGT } from "gt-react-native";
import { AutoRichImages, VisibleRichRow } from "./richMediaContext";
import { memo, useEffect, useContext, useState } from "react";
import { Alert, Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Image, type ImageRef } from "expo-image";
import { fetch } from "expo/fetch";
import { AppText as Text } from "../../components/ui/AppText";
import { focusRingStyle } from "../../lib/microInteractions.logic";
import { tryOpenWebLink } from "../../lib/openExternalUrl";
import { keyedItems, phoneModel, imageLink, publicLink, type Media, type Card } from "./richCards";

// Retry a transient GET once within the shared job's existing timeout and concurrency limit.
async function fetchMedia(url: string, signal: AbortSignal) {
  const get = () =>
    fetch(url, {
      signal,
      credentials: "omit",
      redirect: "error",
      headers: { "User-Agent": "T3ThaiRichCards/1.0 (Android; https://github.com/gonx11)" },
    });
  if (signal.aborted) throw Error("Cancelled");
  try {
    const response = await get();
    if (![502, 503, 504].includes(response.status) || response.headers.has("retry-after"))
      return response;
    void response.body?.cancel().catch(() => {});
  } catch (error) {
    if (
      signal.aborted ||
      !(
        error instanceof TypeError ||
        (error instanceof Error &&
          /network request failed|connection (?:lost|reset)|failed to connect|timed out/i.test(
            error.message,
          ))
      )
    )
      throw error;
  }
  if (signal.aborted) throw Error("Cancelled");
  await new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, 650);
    signal.addEventListener("abort", finish, { once: true });
  });
  if (signal.aborted) throw Error("Cancelled");
  return get();
}

export async function read(url: string, signal: AbortSignal, limit: number, json = false) {
  const r = await fetchMedia(url, signal);
  if (signal.aborted) {
    void r.body?.cancel().catch(() => {});
    throw Error();
  }
  const mime = r.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (
    !r.ok ||
    !r.body ||
    r.redirected ||
    Number(r.headers.get("content-length")) > limit ||
    (json
      ? mime !== "application/json"
      : !["image/jpeg", "image/png", "image/webp"].includes(mime ?? ""))
  ) {
    await r.body?.cancel().catch(() => {});
    throw Error();
  }
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (signal.aborted) throw Error();
      if (chunk.done) break;
      if (n + chunk.value.length > limit) throw Error();
      chunks.push(chunk.value);
      n += chunk.value.length;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (!n) throw Error();
  const bytes = new Uint8Array(n);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return { mime, bytes };
}

type Loaded = { uri: string; native?: ImageRef; host: string; article?: string; file?: string };
const validTitle = (name?: string) => {
  const title = name?.trim().replace(/_/g, " ");
  return title &&
    title.length <= 100 &&
    !/[\u0000-\u001f|<>{}@#:/?\\=]|[a-zA-Z0-9_-]{28,}/.test(title)
    ? title
    : undefined;
};
export function automaticSource(media: Media): Media | null {
  const image = imageLink(media.image);
  const wiki = validTitle(media.wiki);
  // Only Wikimedia receives automatic requests. Other allowed hosts require a tap.
  if (image) {
    const url = new URL(image);
    if (
      !["thumb.wikimedia.org", "upload.wikimedia.org"].includes(url.hostname) ||
      !url.pathname.startsWith("/wikipedia/") ||
      url.search ||
      url.hash
    )
      return wiki ? { wiki } : null;
  }
  if (!image && !wiki) return null;
  return { ...(image ? { image } : {}), ...(wiki ? { wiki } : {}) };
}
async function wikiPage(title: string, language: "en" | "th", signal: AbortSignal) {
  const page =
    "https://" +
    language +
    ".wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageimages%7Clanglinks%7Cpageprops&ppprop=disambiguation&lllang=en&lllimit=1&piprop=thumbnail&pithumbsize=500&titles=" +
    encodeURIComponent(title);
  const meta = await read(page, signal, 64000, true);
  const result = JSON.parse(new TextDecoder().decode(meta.bytes)).query?.pages?.[0];
  if (!result || result.missing || result.pageprops?.disambiguation !== undefined) throw Error();
  const en = result.langlinks?.[0];
  return {
    src: imageLink(result.thumbnail?.source),
    article: validTitle(result.title) ?? title,
    english: en?.lang === "en" ? validTitle(en.title) : undefined,
  };
}
async function picture(src: string, signal: AbortSignal, article?: string): Promise<Loaded> {
  const { bytes, mime } = await read(src, signal, 2000000);
  if (signal.aborted) throw Error();
  let data = "";
  for (let i = 0; i < bytes.length; i += 8192)
    data += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const uri = "data:" + mime + ";base64," + btoa(data);
  // Reuse a bounded decoded image when returning to the thread or opening the viewer.
  const native =
    typeof Image.loadAsync === "function"
      ? await Image.loadAsync({ uri }, { maxWidth: 960, maxHeight: 960 }).catch(() => undefined)
      : undefined;
  if (signal.aborted) throw Error();
  return {
    uri: native ? "" : uri,
    ...(native ? { native } : {}),
    host: new URL(src).hostname,
    ...(article ? { article } : {}),
  };
}
// Match the complete model name before any file suffix. A related model is not an exact match.
export function modelPhoto(pages: unknown, title: string) {
  if (!Array.isArray(pages) || !phoneModel(title)) return;
  const model = title.toLowerCase();
  let best: { src: string; file: string; score: number } | undefined;
  for (const page of pages.slice(0, 18)) {
    if (typeof page?.title !== "string" || !page.title.startsWith("File:")) continue;
    const info = page.imageinfo?.[0];
    const thumb = imageLink(info?.thumburl);
    if (
      !thumb ||
      !/^https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\/thumb\//.test(thumb) ||
      info.mime !== "image/jpeg"
    )
      continue;
    const file = page.title.slice(5);
    const name = file
      .toLowerCase()
      .replace(/\.jpe?g$/, "")
      .replace(/ - [0-9]{1,2}$/, "");
    const score = [
      model,
      "back of " + model,
      "back view of " + model,
      "front of " + model,
      "front view of " + model,
    ].indexOf(name);
    if (score < 0 || (best && score >= best.score)) continue;
    best = { src: thumb, file, score };
  }
  return best;
}
async function modelImage(title: string, signal: AbortSignal) {
  const category = title.charAt(0).toUpperCase() + title.slice(1);
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=categorymembers&gcmtitle=" +
    encodeURIComponent("Category:" + category) +
    "&gcmtype=file&gcmlimit=18&prop=imageinfo&iiprop=url%7Cmime&iiurlwidth=500";
  const meta = await read(url, signal, 72000, true);
  const match = modelPhoto(JSON.parse(new TextDecoder().decode(meta.bytes)).query?.pages, title);
  if (!match || signal.aborted) return;
  return { ...(await picture(match.src, signal, title)), file: match.file };
}
export async function preview(m: Media, signal: AbortSignal): Promise<Loaded> {
  const src = imageLink(m.image);
  const title = validTitle(m.wiki);
  if (src) {
    try {
      return await picture(src, signal);
    } catch (error) {
      if (!title || signal.aborted) throw error;
    }
  }
  if (!title || signal.aborted) throw Error();
  if (phoneModel(title)) {
    try {
      const exact = await modelImage(title, signal);
      if (exact) return exact;
    } catch (e) {
      if (signal.aborted) throw e;
    }
  }
  const lang = /[ก-๙]/.test(title) ? "th" : "en";
  const page = await wikiPage(title, lang, signal);
  const fromArticle = async (entry: Awaited<ReturnType<typeof wikiPage>>) => {
    if (!entry.src || signal.aborted) throw Error();
    if (phoneModel(title) && title.toLowerCase() !== entry.article.toLowerCase())
      throw Error("Different model");
    return picture(entry.src, signal, entry.article);
  };
  try {
    return await fromArticle(page);
  } catch (error) {
    // Follow the Thai article's own language link only, never guess a replacement title.
    if (lang !== "th" || !page.english || signal.aborted || phoneModel(title)) throw error;
    const linked = await wikiPage(page.english, "en", signal);
    if (page.src && page.src === linked.src) throw error;
    return fromArticle(linked);
  }
}

function photoCost(photo: Loaded) {
  const ref = photo.native;
  return ref ? Math.ceil(ref.width * ref.height * ref.scale * ref.scale * 4) : photo.uri.length * 2;
}
const cache = new Map<string, { value: Loaded; until: number; cost: number }>();
const pending = new Map<
  string,
  { controller: AbortController; promise: Promise<Loaded>; users: number }
>();
const queue = new Set<() => void>();
let active = 0;
function drain() {
  while (active < 2 && queue.size) {
    const job = queue.values().next().value;
    if (!job) return;
    queue.delete(job);
    active++;
    job();
  }
}
function schedule(m: Media, controller: AbortController) {
  return new Promise<Loaded>((resolve, reject) => {
    const run = () => {
      controller.signal.removeEventListener("abort", drop);
      // Some native fetches never settle after cancellation. Release the slot exactly once.
      const timer = setTimeout(() => controller.abort(), 12500);
      const finish = () => {
        controller.signal.removeEventListener("abort", cancel);
        clearTimeout(timer);
        active--;
        drain();
      };
      const cancel = () => {
        finish();
        reject(new Error("Photo request cancelled"));
      };
      controller.signal.addEventListener("abort", cancel, { once: true });
      void preview(m, controller.signal).then(
        (value) => {
          if (!controller.signal.aborted) {
            finish();
            resolve(value);
          }
        },
        (error) => {
          if (!controller.signal.aborted) {
            finish();
            reject(error);
          }
        },
      );
    };
    const drop = () => {
      queue.delete(run);
      reject(Error());
    };
    controller.signal.addEventListener("abort", drop, { once: true });
    queue.add(run);
    drain();
  });
}
export function requestPhoto(m: Media) {
  const key = JSON.stringify([m.image, m.wiki]);
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    if (cached.until > Date.now()) {
      cache.set(key, cached);
      return { promise: Promise.resolve(cached.value), release: () => {} };
    }
  }
  let job = pending.get(key);
  if (!job) {
    const controller = new AbortController();
    const promise = schedule(m, controller)
      .then((value) => {
        if (controller.signal.aborted) throw Error();
        cache.set(key, { value, until: Date.now() + 600000, cost: photoCost(value) });
        let size = 0;
        for (const item of cache.values()) size += item.cost;
        for (const [name, item] of cache) {
          if (size <= 12 * 1024 * 1024 && cache.size <= 12) break;
          size -= item.cost;
          cache.delete(name);
        }
        return value;
      })
      .finally(() => {
        if (pending.get(key)?.controller === controller) pending.delete(key);
      });
    job = { controller, promise, users: 0 };
    pending.set(key, job);
  }
  const task = job;
  task.users++;
  let released = false;
  return {
    promise: task.promise,
    release: () => {
      if (released) return;
      released = true;
      if (--task.users === 0 && pending.get(key) === task) {
        pending.delete(key);
        task.controller.abort();
      }
    },
  };
}

function Photo({
  media,
  title,
  compact = false,
}: {
  media: Media;
  title: string;
  compact?: boolean;
}) {
  const gt = useGT();
  const visible = useContext(VisibleRichRow);
  const enabled = useContext(AutoRichImages);
  const [attempt, retry] = useState(0);

  const [failed, fail] = useState(false);
  const [open, show] = useState(false);
  const [focused, setFocused] = useState(false);
  const automatic = enabled ? automaticSource(media) : null;
  const image = attempt ? media.image : automatic?.image;
  const wiki = attempt ? media.wiki : automatic?.wiki;
  const [photo, set] = useState<Loaded | null>(() => {
    if (!enabled) return null;
    const hit = cache.get(JSON.stringify([image, wiki]));
    return hit && hit.until > Date.now() ? hit.value : null;
  });
  const shouldLoad = visible && Boolean(image || wiki) && !photo && !failed;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a recycled row releases its share of the bounded image request
  useEffect(() => {
    if (!shouldLoad) return;
    let closed = false;
    let release: (() => void) | undefined;
    const hit = cache.get(JSON.stringify([image, wiki]));
    const start = setTimeout(
      () => {
        const job = requestPhoto({ ...(image ? { image } : {}), ...(wiki ? { wiki } : {}) });
        release = job.release;
        void job.promise.then(
          (value) => {
            if (!closed) set(value);
          },
          () => {
            if (!closed) fail(true);
          },
        );
      },
      attempt || (hit && hit.until > Date.now()) ? 0 : 180,
    );
    return () => {
      closed = true;
      clearTimeout(start);
      release?.();
    };
  }, [shouldLoad, image, wiki, attempt]);
  if (!media.image && !validTitle(media.wiki)) return null;
  const height = failed ? 66 : compact ? 124 : 184;
  const caption = photo?.file
    ? "Wikimedia Commons · " + photo.article
    : photo?.article
      ? "Wikipedia · " + photo.article
      : photo?.host;
  const isLoading = !photo && !failed && Boolean(automatic || attempt);
  const placeholder = failed ? "โหลดภาพไม่ได้ · ลองอีกครั้ง" : isLoading ? "กำลังโหลดรูป…" : "ดูภาพประกอบ";
  return (
    <View style={{ gap: 5 }}>
      <Pressable
        focusable={!shouldLoad}
        accessibilityRole="button"
        accessibilityLabel={photo ? "ขยายภาพ " + title : placeholder + " " + title}
        disabled={shouldLoad}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPress={() => {
          if (photo) show(true);
          else {
            fail(false);
            retry((x) => x + 1);
          }
        }}
        className="rounded-2xl overflow-hidden bg-subtle active:opacity-80"
        style={[
          {
            height: photo || automatic || attempt ? height : 62,
            alignItems: "center",
            justifyContent: "center",
          },
          focusRingStyle(focused, shouldLoad, 16),
        ]}
      >
        {photo ? (
          <Image
            source={photo.native ?? { uri: photo.uri }}
            contentFit={compact ? "contain" : "cover"}
            cachePolicy="memory"
            transition={0}
            style={{ width: "100%", height: "100%" }}
            onError={() => {
              cache.delete(JSON.stringify([image, wiki]));
              set(null);
              fail(true);
            }}
          />
        ) : isLoading ? (
          <View className="w-full items-center justify-center gap-2 px-6">
            <View className="h-3 w-2/3 rounded-full bg-subtle-strong opacity-75" />
            <View className="h-2.5 w-1/2 rounded-full bg-subtle-strong opacity-60" />
            <Text className="px-2 text-center text-sm text-foreground-muted">{placeholder}</Text>
          </View>
        ) : (
          <Text className="px-2 text-center text-sm text-foreground-muted">{placeholder}</Text>
        )}
        {photo ? (
          <View
            style={{
              position: "absolute",
              right: 9,
              bottom: 8,
              paddingVertical: 4,
              paddingHorizontal: 9,
              borderRadius: 16,
              backgroundColor: "#101927b8",
            }}
          >
            <Text style={{ color: "white", fontSize: 12 }}>{gt`⤢ Enlarge`}</Text>
          </View>
        ) : null}
      </Pressable>
      {photo?.file ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => {
            const url =
              "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(photo.file!);
            Alert.alert(gt`View the source and image license?`, url, [
              { text: gt`Cancel` },
              { text: gt`Open`, onPress: () => void tryOpenWebLink(url) },
            ]);
          }}
        >
          <Text className="text-xs text-foreground-muted">{gt`Image from Commons · Source ↗`}</Text>
        </Pressable>
      ) : photo || automatic || attempt ? (
        <Text numberOfLines={1} className="text-xs text-foreground-muted">
          {caption ?? (media.image ? new URL(media.image).hostname : gt`Wikipedia`)}
        </Text>
      ) : null}
      {photo && open ? (
        <Modal visible transparent onRequestClose={() => show(false)} animationType="fade">
          <Pressable
            accessibilityLabel={gt`Close image`}
            accessibilityRole="button"
            style={{ flex: 1, backgroundColor: "#07111cf5", justifyContent: "center" }}
            onPress={() => show(false)}
          >
            <Image
              source={photo.native ?? { uri: photo.uri }}
              contentFit="contain"
              cachePolicy="memory"
              style={{ height: "72%" }}
            />
            <Text style={{ color: "white", textAlign: "center", padding: 20 }}>{title} · ปิด ×</Text>
            <Text style={{ color: "#d1dfed", textAlign: "center" }}>{caption}</Text>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}
function Source({ url, label }: { url: string | undefined; label?: string }) {
  const gt = useGT();
  const [focused, setFocused] = useState(false);
  const link = publicLink(url);
  if (!link) return null;
  const host = new URL(link).hostname;
  return (
    <Pressable
      focusable
      accessibilityRole="link"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={() =>
        Alert.alert(
          gt`Open an external website?`,
          link,
          [
            { text: gt`Cancel` },
            {
              text: gt`Open`,
              onPress: () =>
                void tryOpenWebLink(link).then((ok) => {
                  if (!ok) Alert.alert(gt`Could not open the link`);
                }),
            },
          ],
          { cancelable: true },
        )
      }
      className="rounded-xl bg-subtle px-3 py-3 active:opacity-60"
      style={focusRingStyle(focused, false, 12)}
    >
      <Text numberOfLines={2} className="font-semibold">
        {label ? label + " · " : ""}
        {host} ↗
      </Text>
    </Pressable>
  );
}
function symbol(s: string) {
  if (/storm|ฟ้าร้อง|พายุ/i.test(s)) return "⛈️";
  if (/rain|ฝน/i.test(s)) return "🌧️";
  if (/cloud|เมฆ/i.test(s)) return "☁️";
  if (/snow|หิมะ/i.test(s)) return "❄️";
  if (/sun|clear|แดด|แจ่มใส/i.test(s)) return "☀️";
  return "🌡️";
}
function DataTable({ card }: { card: Extract<Card, { type: "table" }> }) {
  const gt = useGT();
  const [expanded, setExpanded] = useState(false);
  const [focused, setFocused] = useState(false);
  const rows = expanded ? card.rows : card.rows.slice(0, 5);
  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-3">
      <Text className="text-lg font-semibold">{card.title}</Text>
      <ScrollView horizontal nestedScrollEnabled>
        <View>
          {keyedItems([card.columns, ...rows], (row) => JSON.stringify(row)).map(
            ({ item: row, key }, i) => (
              <View
                key={key}
                className={
                  i === 0 ? "flex-row rounded-lg bg-subtle" : "flex-row border-b border-border"
                }
              >
                {keyedItems(row, (cell) => String(cell)).map(({ item: cell, key: cellKey }) => (
                  <Text
                    selectable
                    key={cellKey}
                    style={{ width: 134, padding: 9, fontWeight: i === 0 ? "700" : "400" }}
                  >
                    {cell}
                  </Text>
                ))}
              </View>
            ),
          )}
        </View>
      </ScrollView>
      {card.rows.length > 5 ? (
        <Pressable
          focusable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={focusRingStyle(focused, false, 12)}
          className="rounded-xl bg-subtle p-3 active:opacity-70"
          onPress={() => setExpanded(!expanded)}
        >
          <Text>{expanded ? gt`Show less` : "ดูทั้งหมด " + card.rows.length + " แถว"}</Text>
        </Pressable>
      ) : null}
      <Source url={card.url} />
    </View>
  );
}
function BarChart({ card }: { card: Extract<Card, { type: "chart" }> }) {
  const gt = useGT();
  const [selection, select] = useState<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const points = keyedItems(card.points, (point) => point.label);
  const chosen = points.some((point) => point.key === selection) ? selection : null;
  const values = card.points.map((p) => p.value);
  const norm = Math.max(...values.map(Math.abs)) || 1;
  const lo = Math.min(0, ...values) / norm,
    hi = Math.max(0, ...values) / norm;
  const range = hi - lo || 1,
    zero = -lo / range;
  return (
    <View className="gap-2 rounded-2xl border border-border bg-card p-3">
      <Text className="text-lg font-semibold">{card.title}</Text>
      {points.map(({ item: { label, value }, key }) => {
        const length = Math.abs(value / norm) / range;
        return (
          <Pressable
            key={key}
            focusable
            accessibilityRole="button"
            accessibilityHint={gt`แตะเพื่อเน้นแท่งข้อมูลนี้`}
            accessibilityState={{ selected: chosen === key }}
            onFocus={() => setFocusedKey(key)}
            onBlur={() => setFocusedKey((prev) => (prev === key ? null : prev))}
            onPress={() => select(chosen === key ? null : key)}
            style={focusRingStyle(focusedKey === key, false, 10)}
            className="gap-1 rounded-[10px] px-1 py-2 active:opacity-75"
          >
            <View className="flex-row flex-wrap justify-between gap-1">
              <Text>{label}</Text>
              <Text className="font-semibold">
                {value} {card.unit}
              </Text>
            </View>
            <View className="h-3 overflow-hidden rounded-md bg-subtle">
              <View
                style={{
                  height: 12,
                  left: (100 * Math.max(0, value < 0 ? zero - length : zero) + "%") as `${number}%`,
                  width: (100 * length + "%") as `${number}%`,
                  backgroundColor: value < 0 ? "#dc7346" : "#2987ce",
                  opacity: chosen === null || chosen === key ? 1 : 0.32,
                }}
              />
            </View>
          </Pressable>
        );
      })}
      <Source url={card.url} />
    </View>
  );
}
function Tile({ card: c }: { card: Card }) {
  const gt = useGT();
  const { width } = useWindowDimensions();
  const [paneWidth, setPaneWidth] = useState(0);
  if (c.type === "chart") return <BarChart card={c} />;
  if (c.type === "table") return <DataTable card={c} />;
  if (c.type === "sources")
    return (
      <View className="gap-2">
        <Text className="text-base font-semibold">{c.title || gt`Sources`}</Text>
        {keyedItems(c.items, (item) => item.url).map(({ item, key }) => (
          <Source key={key} url={item.url} label={item.title} />
        ))}
      </View>
    );
  if (c.type === "weather")
    return (
      <View style={{ backgroundColor: "#123757", borderRadius: 22, padding: 18, gap: 10 }}>
        <Text style={{ color: "#cdeaff", fontSize: 17, fontWeight: "600" }}>{c.location}</Text>
        <Text style={{ color: "white", fontSize: 36, fontWeight: "700" }}>
          {symbol(c.icon + " " + c.condition)} {c.temperature}°C
        </Text>
        <Text style={{ color: "white", fontSize: 16 }}>{c.condition}</Text>
        <Photo media={c} title={c.location} />
        {keyedItems(c.forecast, (f) => f.day).map(({ item: f, key }) => (
          <View
            key={key}
            style={{
              flexDirection: "row",
              gap: 6,
              flexWrap: "wrap",
              paddingTop: 9,
              borderTopWidth: 1,
              borderColor: "#ffffff33",
            }}
          >
            <Text style={{ color: "white", flex: 1, minWidth: 60 }}>{f.day}</Text>
            <Text style={{ color: "#cdeaff", flex: 2, minWidth: 80 }}>
              {symbol(f.condition)} {f.condition}
            </Text>
            <Text style={{ color: "white" }}>{f.temperature}°C</Text>
          </View>
        ))}
        <Source url={c.url} />
      </View>
    );
  const compare =
    (paneWidth || width) >= 310 &&
    (c.type === "comparison" || (c.type === "product" && c.items.length > 1));
  const tiles = keyedItems(c.items, (item) =>
    JSON.stringify([item.title, item.image, item.wiki]),
  ).map(({ item, key }) => (
    <View
      key={key}
      style={
        compare
          ? { width: Math.min(238, Math.max(148, ((paneWidth || width) - 12) / 2)) }
          : undefined
      }
      className="gap-3 rounded-2xl border border-border bg-card p-3"
    >
      <Text className="text-lg font-semibold">{item.title}</Text>
      <Photo media={item} title={item.title} compact={c.type !== "place"} />
      {item.description ? (
        <Text selectable className="text-foreground-secondary">
          {item.description}
        </Text>
      ) : null}
      {keyedItems(item.highlights, (h) => h).map(({ item: h, key }) => (
        <Text key={key}>• {h}</Text>
      ))}
      <View style={{ flex: 1 }} />
      {item.price || item.rating ? (
        <Text className="font-semibold">
          {[item.price, item.rating && "★ " + item.rating].filter(Boolean).join("  ·  ")}
        </Text>
      ) : null}
      <Source url={item.url} />
    </View>
  ));
  return (
    <View
      className="gap-2"
      onLayout={
        c.type === "comparison" || (c.type === "product" && c.items.length > 1)
          ? (event) => setPaneWidth(Math.floor(event.nativeEvent.layout.width))
          : undefined
      }
    >
      {c.title && c.title !== c.items[0]?.title ? (
        <Text className="text-lg font-semibold">{c.title}</Text>
      ) : null}
      {compare ? (
        <ScrollView
          horizontal
          nestedScrollEnabled
          contentContainerStyle={{ gap: 10, paddingBottom: 7 }}
        >
          {tiles}
        </ScrollView>
      ) : (
        tiles
      )}
    </View>
  );
}
export const RichCards = memo(function RichCards({ cards }: { cards: Card[] }) {
  return (
    <View className="my-2 w-full gap-3">
      {keyedItems(cards, (c) =>
        JSON.stringify([c.type, c.type === "weather" ? [c.location, c.image, c.wiki] : c.title]),
      ).map(({ item: c, key }) => (
        <Tile key={key} card={c} />
      ))}
    </View>
  );
});
