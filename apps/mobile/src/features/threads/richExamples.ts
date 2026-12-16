import { toolCards } from "./richCards";
export const weatherEndpoint =
  "https://api.open-meteo.com/v1/forecast?latitude=12.93&longitude=100.88&current=temperature_2m,relative_humidity_2m&timezone=Asia%2FBangkok";
export function weatherPreview(payload: unknown) {
  if (
    !payload ||
    typeof payload !== "object" ||
    !("current" in payload) ||
    !("current_units" in payload) ||
    !("timezone" in payload) ||
    payload.timezone !== "Asia/Bangkok"
  )
    return null;
  const current = payload.current,
    units = payload.current_units;
  if (
    !units ||
    typeof units !== "object" ||
    !("temperature_2m" in units) ||
    units.temperature_2m !== "°C" ||
    !("relative_humidity_2m" in units) ||
    units.relative_humidity_2m !== "%"
  )
    return null;
  if (
    !current ||
    typeof current !== "object" ||
    !("temperature_2m" in current) ||
    !("relative_humidity_2m" in current) ||
    !("time" in current)
  )
    return null;
  const humidity = current.relative_humidity_2m,
    time = current.time;
  if (
    typeof humidity !== "number" ||
    !Number.isFinite(humidity) ||
    humidity < 0 ||
    humidity > 100 ||
    typeof time !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time)
  )
    return null;
  return toolCards({
    type: "weather",
    location: "พัทยา",
    temperature: current.temperature_2m,
    condition: "ความชื้น " + humidity + "% · " + time.replace("T", " ") + " น. (ไทย) · Open-Meteo",
    url: weatherEndpoint,
  });
}
const phones = [
  { title: "iPhone 16", weight: 170, height: 147.6, url: "https://support.apple.com/th-th/121029" },
  {
    title: "iPhone 16 Plus",
    weight: 199,
    height: 160.9,
    url: "https://support.apple.com/th-th/121030",
  },
  {
    title: "iPhone 16 Pro",
    weight: 199,
    height: 149.6,
    url: "https://support.apple.com/th-th/121031",
  },
];
const items = phones.map(({ title, weight, height, url }) => ({
  title,
  highlights: [weight + " กรัม", "สูง " + height + " มม."],
  url,
}));
const url = "https://www.apple.com/th/iphone/compare/";
export const exampleSet = {
  version: 1,
  cards: [
    {
      type: "place",
      title: "เกาะล้าน",
      description: "เกาะนอกชายฝั่งพัทยา จังหวัดชลบุรี",
      url: "https://th.wikipedia.org/wiki/เกาะล้าน",
      preview: { wikiTitle: "เกาะล้าน" },
    },
    { type: "comparison", title: "เทียบขนาดมือถือ", items },
    {
      type: "chart",
      title: "น้ำหนักเครื่อง",
      unit: "กรัม",
      points: phones.map((p) => ({ label: p.title, value: p.weight })),
      url,
    },
    {
      type: "table",
      title: "ขนาดและน้ำหนัก",
      columns: ["รุ่น", "สูง (มม.)", "น้ำหนัก (กรัม)"],
      rows: phones.map((p) => [p.title, p.height, p.weight]),
      url,
    },
    { type: "product", title: "ดูรายละเอียดสินค้า", items: items.slice(0, 1) },
    {
      type: "sources",
      title: "ข้อมูลจาก Apple",
      items: phones.map(({ title, url }) => ({ title, url })),
    },
  ],
};
