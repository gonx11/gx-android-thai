import { expect, it } from "vite-plus/test";
import { keyedItems, imageLink, publicLink, richParts, toolCards } from "./richCards";
const one = { type: "weather", location: "พัทยา", temperature: 0, condition: "ฝนตก" };
const payload = JSON.stringify({ version: 1, cards: [one] });
it("renders only complete frames and preserves prose around them", () => {
  const msg = "ก่อน\n```t3-card\n" + payload + "\n```\nหลัง";
  expect(richParts(msg)).toEqual([{ text: "ก่อน" }, { cards: toolCards(payload) }, { text: "หลัง" }]);
  expect(richParts(msg.slice(0, msg.indexOf(payload) + payload.length))).toBeNull();
  expect(richParts("hello")).toBeNull();
  expect(richParts('{"type":"weather"}')).toBeNull();
  expect(richParts(payload.repeat(1000))).toBeNull();
  expect(richParts("````md\n" + msg + "\n````")).toBeNull();
});
it("handles tool text, structured output and GX weather without executing instructions", () => {
  expect(toolCards({ result: { content: [{ type: "text", text: payload }] } })).toEqual(
    toolCards(one),
  );
  expect(toolCards({ structuredContent: JSON.parse(payload) })).toEqual(toolCards(one));
  expect(
    toolCards({
      schemaVersion: "1.0",
      blocks: [{ type: "weather", data: { ...one, temperature: undefined, currentTemp: 0 } }],
    }),
  ).toEqual(toolCards(one));
  expect(toolCards({ isError: true, result: one })).toBeNull();
  expect(toolCards({ version: 2, cards: [one] })).toBeNull();
  expect(toolCards({ ...one, forecast: [{}] })).toBeNull();
});
it("keeps comparison order, handles missing photos and bounds work", () => {
  const a = {
    title: "A",
    price: "฿20",
    rating: 0,
    preview: { imageUrl: "https://upload.wikimedia.org/a.jpg" },
  };
  const b = { title: "B", highlights: ["เร็ว"] };
  const make = (items: unknown[]) => toolCards({ type: "comparison", items });
  expect(make([a, b])).toMatchObject([
    { items: [{ title: "A", rating: "0", image: a.preview.imageUrl }, { title: "B" }] },
  ]);
  expect(make([a])).toBeNull();
  expect(make(Array.from({ length: 9 }, () => ({ ...a })))).toBeNull();
  expect(toolCards({ type: "place", title: "เกาะล้าน", description: "เดินทางโดยเรือ" })).toMatchObject(
    [{ items: [{ wiki: "เกาะล้าน" }] }],
  );
});
it("rejects unsafe hosts and never auto-fetches an arbitrary URL", () => {
  for (const link of [
    "javascript:x",
    "http://example.org",
    "file:///etc",
    "https://127.1",
    "https://[::1]",
    "https://localhost",
    "https://a.local",
    "https://u:p@example.org",
    "https://a.org:8080/",
  ])
    expect(publicLink(link)).toBeUndefined();
  expect(imageLink("https://upload.wikimedia.org.evil.com/a")).toBeUndefined();
  expect(imageLink("https://example.org/file.jpg")).toBeUndefined();
  expect(publicLink("https://example.org/a")).toBe("https://example.org/a");
});

import { richRequest, originalQuestion } from "./richRequest";
it("adds one format hint for Thai questions and leaves code tasks and overrides alone", () => {
  for (const [q, type] of [
    ["วันนี้อากาศกรุงเทพเป็นอย่างไร", "weather"],
    ["แนะนำทะเลที่เที่ยว", "place"],
    ["เปรียบเทียบมือถือหลายรุ่น", "comparison"],
    ["ขอดูกราฟ", "chart"],
    ["ขอตาราง", "table"],
    ["หาซื้อสินค้า", "product"],
    ["ขอแหล่งอ้างอิง", "sources"],
  ] as const) {
    const sent = richRequest(q);
    expect(sent).toContain(type);
    expect(originalQuestion(sent)).toBe(q);
    expect(richRequest(sent)).toBe(sent);
  }
  for (const q of [
    "แก้โค้ดตาราง",
    "/compact",
    "เขียนโปรแกรมพยากรณ์อากาศ",
    "ขออากาศแบบข้อความล้วน",
    "hello",
    "fix weather API",
    "ทำตารางด้วย SQL",
    "สร้างแอปท่องเที่ยว",
    "รีวิวโค้ดเปรียบเทียบมือถือ",
  ])
    expect(richRequest(q)).toBe(q);
});
it("validates sourced data and keeps incomplete or invalid frames visible as Markdown", () => {
  const url = "https://th.wikipedia.org/wiki/เกาะล้าน";
  const data = [
    { type: "sources", items: [{ title: "เกาะล้าน", url }] },
    { type: "product", items: [{ title: "Xiaomi", url: "https://www.mi.com/th/" }] },
    {
      type: "table",
      title: "เครื่องที่ใช้ทดสอบ",
      columns: ["รุ่น", "ระบบ"],
      rows: [["24075RP89G", "Android"]],
      url: "https://www.mi.com/th/",
    },
    {
      type: "chart",
      title: "ผลทดสอบการซูม",
      points: [
        { label: "ผ่าน", value: 6 },
        { label: "ไม่ผ่าน", value: 0 },
      ],
      url: "https://vitest.dev/",
    },
  ];
  const raw = JSON.stringify({ version: 1, cards: data });
  expect(toolCards({ structuredContent: JSON.parse(raw) })).toHaveLength(4);
  const frame = "~~~t3-card\n" + raw + "\n~~~";
  expect(richParts(frame)).toHaveLength(1);
  for (let i = 0; i < frame.length; i++) expect(richParts(frame.slice(0, i))).toBeNull();
  expect(toolCards({ ...data[2], rows: [["only"]] })).toBeNull();
  expect(toolCards({ ...data[3], points: [{ label: "x", value: Infinity }] })).toBeNull();
  expect(toolCards({ ...data[1], items: [{ title: "x" }] })).toBeNull();
  expect(toolCards({ ...data[0], items: [{ title: "x", url: "file:///bad" }] })).toBeNull();
});

it("keeps a place preview and product visuals when the answer lacks a direct image", () => {
  const item = { title: "iPhone 16", url: "https://support.apple.com/th-th/121029" };
  expect(toolCards({ type: "product", items: [item] })).toMatchObject([
    { items: [{ wiki: "iPhone 16" }] },
  ]);
  expect(
    toolCards({
      type: "place",
      title: "หาดตาแหวน",
      description: "เกาะล้าน",
      url: "https://th.wikipedia.org/wiki/เกาะล้าน",
    }),
  ).toMatchObject([{ items: [{ wiki: "เกาะล้าน" }] }]);
  expect(
    toolCards({ type: "comparison", items: [{ title: "A" }, { title: "B" }] })?.[0],
  ).not.toHaveProperty("items.0.wiki");
});
it("recognizes a weather question with a public endpoint but ignores API code requests", () => {
  const q = "อากาศพัทยา https://api.open-meteo.com/v1/forecast";
  expect(richRequest(q)).toContain("weather:");
  expect(originalQuestion(richRequest(q))).toEqual(q);
  expect(richRequest("fix weather API")).toBe("fix weather API");
  expect(richRequest("ขอรูปเกาะล้าน")).toContain("place:");
});

it("does not paint raw card JSON while streaming and restores an interrupted reply", () => {
  const input = "ก่อน\n~~~t3-card\n" + payload;
  expect(richParts(input, true)).toEqual([{ text: "ก่อน" }, { pending: true }]);
  expect(richParts(input, false)).toBeNull();
  expect(richParts(input + "\n~~~\nหลัง", true)).toEqual([
    { text: "ก่อน" },
    { cards: toolCards(payload) },
    { text: "หลัง" },
  ]);
  expect(richParts("~~~text\n" + input, true)).toBeNull();
});

it("routes the Xiaomi weather prompt and empty composer context without changing code requests", () => {
  const question =
    "GX test. What is the current weather in Pattaya%3F Use a live source if available. Reply in Thai.";
  const sent = richRequest(question);
  expect(sent).toContain("weather:");
  expect(originalQuestion(sent)).toBe(question);
  expect(richRequest(sent)).toBe(sent);
  expect(richRequest(question, { records: [] })).toBe(sent);
  expect(richRequest(question, { records: [{}] })).toBe(question);
  expect(richRequest(question, undefined, [{}])).toBe(question);
  expect(richRequest("พัทยาตอนนี้กี่องศา")).toContain("weather:");
  for (const code of [
    "test weather parser",
    "GX test. fix the weather API",
    "unit test for weather",
    "GX test. weather plain text",
  ]) {
    expect(richRequest(code)).toBe(code);
  }
});

it("preserves card-looking examples inside Markdown indented code blocks", () => {
  const code = ["    ```t3-card", "    " + payload, "    ```"].join("\n");
  expect(richParts(code)).toBeNull();
  expect(richParts(code, true)).toBeNull();
  const normal = "```t3-card\n" + payload + "\n```";
  expect(richParts(normal + "\n\n" + code)).toEqual([
    { cards: toolCards(payload) },
    { text: "\n" + code },
  ]);
});

it("keeps distinct chart selections stable on reordering and duplicate labels", () => {
  const ids = (labels: string[]) => keyedItems(labels, (x) => x).map((row) => row.key);
  const original = ids(["a", "b", "a", "1:a"]);
  expect(new Set(original).size).toBe(4);
  expect(ids(["b", "a", "1:a", "a"])).toEqual([original[1], original[0], original[3], original[2]]);
});
