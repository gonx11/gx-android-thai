type Obj = Record<string, unknown>;
const obj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, n = 160) =>
  typeof v === "string" && v.length <= n && !/[\u0000-\u0008\u202a-\u202e\u2066-\u2069]/.test(v)
    ? v.trim()
    : "";
const temp = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= -100 && v <= 100;
export function publicLink(value: unknown): string | undefined {
  const raw = str(value, 2048);
  if (!/^https:\/\//i.test(raw) || /[\s\\\u0000-\u001f]/.test(raw)) return;
  try {
    const u = new URL(raw),
      h = u.hostname.toLowerCase();
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      h.length > 253 ||
      !/^([a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}$/.test(h) ||
      /(^|\.)(localhost|local|lan|internal|home|test|invalid|onion|arpa|nip\.io|sslip\.io)$/.test(h)
    )
      return;
    return u.href;
  } catch {
    return;
  }
}
export function imageLink(v: unknown) {
  const url = publicLink(v);
  return url &&
    [
      "upload.wikimedia.org",
      "thumb.wikimedia.org",
      "images.unsplash.com",
      "images.pexels.com",
      "i.ytimg.com",
      "cdn.pixabay.com",
    ].includes(new URL(url).hostname)
    ? url
    : undefined;
}
export type Media = { url?: string; image?: string; wiki?: string };
export type Option = Media & {
  title: string;
  description: string;
  highlights: string[];
  price: string;
  rating: string;
};
export type Card =
  | ({
      type: "weather";
      location: string;
      temperature: number;
      condition: string;
      icon: string;
      forecast: { day: string; temperature: number; condition: string }[];
    } & Media)
  | { type: "place" | "comparison" | "product"; title: string; items: Option[] }
  | { type: "table"; title: string; columns: string[]; rows: string[][]; url: string }
  | {
      type: "chart";
      title: string;
      unit: string;
      points: { label: string; value: number }[];
      url: string;
    }
  | { type: "sources"; title: string; items: { title: string; url: string }[] };
function media(x: Obj): Media {
  const p = obj(x.preview) ? x.preview : {};
  const url = publicLink(x.url ?? x.link ?? p.url);
  const image = imageLink(x.imageUrl ?? x.image ?? p.imageUrl ?? p.image);
  const wiki = str(x.wikiTitle ?? p.wikiTitle);
  return { ...(url ? { url } : {}), ...(image ? { image } : {}), ...(wiki ? { wiki } : {}) };
}
function articleTitle(url?: string) {
  if (!url) return;
  const parsed = new URL(url);
  if (
    !/^(th|en)(\.m)?\.wikipedia\.org$/.test(parsed.hostname) ||
    !parsed.pathname.startsWith("/wiki/")
  )
    return;
  try {
    return str(decodeURIComponent(parsed.pathname.slice(6)).replace(/_/g, " "));
  } catch {
    return;
  }
}
export function phoneModel(title: string) {
  return /^(?:iPhone|iPad|MacBook|Samsung Galaxy|Google Pixel|Xiaomi|Redmi|OnePlus|Oppo|Vivo|Sony Xperia|Huawei|realme|Nothing Phone)\s+[\w.()+ -]{1,55}$/i.test(
    title,
  );
}
function option(v: unknown, place: boolean, product: boolean): Option | null {
  if (!obj(v)) return null;
  const title = str(v.title ?? v.name),
    description = str(v.description, 800);
  if (!title || (place && !description)) return null;
  const highlights = Array.isArray(v.highlights)
    ? v.highlights
        .slice(0, 6)
        .map((t) => str(t, 180))
        .filter(Boolean)
    : [];
  const display = (x: unknown) =>
    typeof x === "number" && Number.isFinite(x) ? String(x) : str(x, 80);
  const m = media(v);
  if (place && !m.url)
    m.url = publicLink(
      "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(str(v.mapQuery) || title),
    );
  const article = articleTitle(m.url);
  const phone = phoneModel(title);
  if (phone && m.url && !place) m.wiki = title;
  if (!m.wiki) {
    if (article) m.wiki = article;
    else if (place || (m.url && (product || phone))) m.wiki = title;
  }
  return {
    ...m,
    title,
    description,
    highlights,
    price: display(v.price),
    rating: display(v.rating),
  };
}
function card(v: unknown): Card | null {
  if (!obj(v)) return null;
  const x = obj(v.data) ? v.data : v;
  const title = str(v.title);
  if (v.type === "weather") {
    const location = str(x.location) || title,
      temperature = x.temperature ?? x.currentTemp,
      condition = str(x.condition);
    if (!location || !condition || !temp(temperature)) return null;
    const forecast = [];
    if (x.forecast !== undefined) {
      if (!Array.isArray(x.forecast) || x.forecast.length > 10) return null;
      for (const f of x.forecast) {
        if (!obj(f) || !str(f.day) || !temp(f.temperature) || !str(f.condition)) return null;
        forecast.push({
          day: str(f.day),
          temperature: Number(f.temperature),
          condition: str(f.condition),
        });
      }
    }
    return {
      ...media(x),
      type: "weather",
      location,
      temperature: Number(temperature),
      condition,
      icon: str(x.icon, 20),
      forecast,
    };
  }
  if (v.type === "sources") {
    if (!Array.isArray(x.items) || !x.items.length || x.items.length > 8) return null;
    const items = [];
    for (const item of x.items) {
      if (!obj(item)) return null;
      const url = publicLink(item.url);
      if (!url || !str(item.title)) return null;
      items.push({ title: str(item.title), url });
    }
    return { type: "sources", title, items };
  }
  if (v.type === "table" || v.type === "chart") {
    const url = publicLink(x.url);
    if (!title || !url) return null;
    if (v.type === "chart") {
      if (!Array.isArray(x.points) || !x.points.length || x.points.length > 20) return null;
      const points = [];
      for (const p of x.points) {
        if (
          !obj(p) ||
          !str(p.label, 80) ||
          typeof p.value !== "number" ||
          !Number.isFinite(p.value)
        )
          return null;
        points.push({ label: str(p.label, 80), value: p.value });
      }
      return { type: "chart", title, unit: str(x.unit, 32), points, url };
    }
    if (
      !Array.isArray(x.columns) ||
      x.columns.length < 2 ||
      x.columns.length > 8 ||
      !Array.isArray(x.rows) ||
      !x.rows.length ||
      x.rows.length > 30
    )
      return null;
    const columns = x.columns.map((c) => str(c, 80));
    if (!columns.every(Boolean)) return null;
    const rows = [];
    for (const row of x.rows) {
      if (!Array.isArray(row) || row.length !== columns.length) return null;
      const cells = row.map((c) =>
        typeof c === "number" && Number.isFinite(c) ? String(c) : str(c, 240),
      );
      if (!cells.every(Boolean)) return null;
      rows.push(cells);
    }
    return { type: "table", title, columns, rows, url };
  }
  const place = v.type === "place" || v.type === "place_cards" || v.type === "travel";
  const product = v.type === "product";
  if (!place && !product && v.type !== "comparison") return null;
  const raw = x.items ?? (place ? [x] : null);
  if (!Array.isArray(raw) || raw.length < (place || product ? 1 : 2) || raw.length > 8) return null;
  const items = raw.map((i) => option(i, place, product)).filter((i): i is Option => !!i);
  return items.length === raw.length && (!product || items.every((item) => item.url))
    ? { type: place ? "place" : product ? "product" : "comparison", title, items }
    : null;
}
function decode(input: unknown, depth = 0): Card[] | null {
  if (depth > 4) return null;
  if (typeof input === "string") {
    if (input.length > 65536) return null;
    const raw = input
      .trim()
      .replace(/^\x60{3}(?:json|t3-card|gon-ui|a2ui)\s*\n([\s\S]+)\n\x60{3}$/i, "$1");
    if (!raw.startsWith("{")) return null;
    try {
      return decode(JSON.parse(raw), depth + 1);
    } catch {
      return null;
    }
  }
  if (!obj(input) || input.isError === true) return null;
  if (input.version !== undefined && input.version !== 1) return null;
  if (input.schemaVersion !== undefined && input.schemaVersion !== "1.0") return null;
  const group = input.cards ?? input.blocks;
  if (group !== undefined) {
    if (!Array.isArray(group) || !group.length || group.length > 6) return null;
    const cards = group.map(card).filter((c): c is Card => !!c);
    return cards.length === group.length ? cards : null;
  }
  const c = card(input);
  if (c) return [c];
  const nested = input.structuredContent ?? input.result ?? input.output ?? input.card;
  if (nested !== undefined) return decode(nested, depth + 1);
  if (
    Array.isArray(input.content) &&
    input.content.length === 1 &&
    obj(input.content[0]) &&
    input.content[0].type === "text"
  )
    return decode(input.content[0].text, depth + 1);
  return null;
}
export function toolCards(input: unknown) {
  try {
    return decode(input);
  } catch {
    return null;
  }
}
export type Part = { text: string } | { cards: Card[] } | { pending: true };
export function richParts(text: string, streaming = false): Part[] | null {
  if (text.length > 65536) return null;
  const raw = text.trim();
  if (raw.startsWith("{")) {
    const cards = toolCards(raw);
    if (cards) return [{ cards }];
  }
  if (!raw.includes("\x60\x60\x60") && !raw.includes("~~~")) return null;
  const lines = text.split("\n"),
    parts: Part[] = [];
  let start = 0,
    opened = -1,
    language = "",
    marker = "",
    count = 0;
  for (let i = 0; i < lines.length; i++) {
    // Markdown treats four columns of indentation as code, not a fence.
    if (/^(?: {4}| {0,3}\t)/.test(lines[i]!)) continue;
    const line = lines[i]!.trim();
    if (opened < 0) {
      const match = /^(\x60{3,}|~{3,})(.*)$/.exec(line);
      if (match) {
        opened = i;
        marker = match[1]!;
        language = match[2]!.trim().toLowerCase();
      }
    } else if (line.startsWith(marker) && line.split(marker[0]!).join("") === "") {
      if (["json", "t3-card", "gon-ui", "a2ui"].includes(language)) {
        const cards = toolCards(lines.slice(opened + 1, i).join("\n"));
        if (cards) {
          count += cards.length;
          if (count > 6) return null;
          const before = lines.slice(start, opened).join("\n");
          if (before.trim()) parts.push({ text: before });
          parts.push({ cards });
          start = i + 1;
        }
      }
      opened = -1;
    }
  }
  if (streaming && opened >= 0 && language === "t3-card") {
    const before = lines.slice(start, opened).join("\n");
    if (before.trim()) parts.push({ text: before });
    parts.push({ pending: true });
    return parts;
  }
  if (!count) return null;
  const tail = lines.slice(start).join("\n");
  if (tail.trim()) parts.push({ text: tail });
  return parts;
}

// Preserve item identity across streamed updates, including repeated labels.
export function keyedItems<T>(items: readonly T[], identity: (item: T) => string) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const id = identity(item);
    const occurrence = seen.get(id) ?? 0;
    seen.set(id, occurrence + 1);
    return { item, key: String(occurrence) + ":" + id };
  });
}
