const legacyFormats = {
  weather:
    "weather: location, temperature (°C number), condition, url; optional forecast [{day, temperature, condition}]",
  place: "place: title, description, url, optional preview:{wikiTitle} per location",
  comparison: "comparison: title, items (2–8) [{title,highlights:string[],url}]",
  product: "product: title, items (1–8) [{title,description,url, optional price with currency}]",
  table: "table: title, url, columns:string[] (2–8), rows:string[][] (1–30, same width)",
  chart: "chart: title, url, unit, points (1–20) [{label,value:number}]",
  sources: "sources: items (1–8) [{title,url}]",
};
const formats = {
  ...legacyFormats,
  weather:
    legacyFormats.weather +
    ' สำหรับอากาศปัจจุบันให้ตรวจแหล่งข้อมูลสด เช่น Open-Meteo ก่อนตอบ เมื่อยืนยันได้ให้ส่งการ์ด type "weather" โดยใช้ temperature เป็นตัวเลขเดียวตามแหล่งข้อมูล ใส่เวลาท้องถิ่นและชื่อแหล่งข้อมูลใน condition และลิงก์ที่ใช้อ่านจริงใน url ห้ามแปลงช่วงอุณหภูมิเป็นค่าปัจจุบันเอง',
  place:
    "place: title, description, url, optional preview:{wikiTitle} per location (exact Wikipedia article title, e.g. in Thai or English when verified)",
  comparison:
    "comparison: title, items (2–8) [{title,highlights:string[],url, optional preview:{wikiTitle}}] with exact Wikipedia article per model if available",
  product:
    "product: title, items (1–8) [{title,description,url, optional price with currency, optional preview:{wikiTitle}}] with exact Wikipedia article per item if available",
};
const legacyInstructions =
  'ตอบภาษาไทยโดยเคารพรูปแบบที่ผู้ใช้ขอก่อน ถ้ามีข้อมูลยืนยันได้ให้ใช้บล็อก ```t3-card ขึ้นบรรทัดใหม่ตามด้วย JSON {"version":1,"cards":[...]} แล้วปิดด้วย ``` อีกบรรทัด ไม่เกิน 6 การ์ด แต่ละการ์ดมี type และฟิลด์ตามรายการ ใช้ URL ต้นทาง HTTPS ที่ตรวจแล้วเท่านั้น อากาศและราคาต้องตรวจข้อมูลปัจจุบัน ห้ามเดาข้อมูล ราคา หรือรูปภาพ หากยืนยันไม่ได้ให้ใช้ Markdown อธิบายข้อจำกัด';
export const cardInstructions =
  legacyInstructions +
  " ใช้ preview.wikiTitle เฉพาะชื่อบทความที่ตรงกับสถานที่หรือสินค้า ไม่ใส่ชื่อภาพหรือ URL ใน wikiTitle ถ้าไม่แน่ใจให้ละไว้ สรุปสาระที่ต่างจากการ์ดโดยไม่ทวนข้อมูลซ้ำ";
function formatFor(text: string) {
  // A standalone test label can precede a normal question. Keep actual test/code requests intact.
  const prose = text.replace(/^\s*(?:gx\s+)?test[.:]\s+/i, "").replace(/https?:\/\/[^\s]+/gi, " ");
  if (
    text.length > 600 ||
    /^\s*[/@#$!]/.test(text) ||
    /[\n`{}<>]|t3-card|markdown|json|plain text|no cards|ข้อความล้วน|ไม่(ต้อง|เอา|ใช้).*การ์ด|โค้ด|เขียนโปรแกรม|สร้างแอป|พัฒนา|แก้ไข|ดีบัก|เขียนบท|แปลภาษา|ฐานข้อมูล|\b(code|api|sql|fix|test|debug|function|script|css|python|typescript|implement|build)\b/i.test(
      prose,
    )
  )
    return;
  if (/แผนภูมิ|กราฟ|\b(chart|graph)\b/i.test(text)) return formats.chart;
  if (/ตาราง|\btable\b/i.test(text)) return formats.table;
  if (/เปรียบเทียบ|เทียบมือถือ|เทียบรุ่น|เทียบกับ|ต่างกันอย่างไร|\b(compare|vs|versus)\b/i.test(text))
    return formats.comparison;
  if (/สภาพอากาศ|พยากรณ์|อากาศ|อุณหภูมิ|ฝนตก|ฝนจะตก|กี่องศา|\b(weather|forecast)\b/i.test(text))
    return formats.weather;
  if (
    /ขอรูป|ดูรูป|ขอภาพ|แนะนำหาด|แนะนำเกาะ|ท่องเที่ยว|ที่เที่ยว|เที่ยวที่|ทะเล|ชายหาด|ไปเที่ยว|แนะนำสถานที่|\b(beach|travel|destinations?)\b/i.test(
      text,
    )
  )
    return formats.place;
  if (/สินค้า|ซื้อที่ไหน|แนะนำมือถือ|หาซื้อ|เช็กราคา|เช็คราคา|\b(shop|products?)\b/i.test(text))
    return formats.product;
  if (/แหล่งอ้างอิง|แหล่งที่มา|\bsources\b/i.test(text)) return formats.sources;
}
const marker = "\n\n[T3 Thai Rich UI] ";
export function richRequest(
  text: string,
  context?: { readonly records: readonly unknown[] },
  attachments: readonly unknown[] = [],
) {
  if (context?.records.length || attachments.length) return text;
  const format = formatFor(text);
  return format ? text + marker + cardInstructions + "\n" + format : text;
}
export function originalQuestion(text: string) {
  const index = text.lastIndexOf(marker);
  if (index < 0) return text;
  const question = text.slice(0, index);
  const suffix = text.slice(index + marker.length);
  return [legacyInstructions, cardInstructions].some((guide) =>
    [...Object.values(legacyFormats), ...Object.values(formats)].some(
      (format) => suffix === guide + "\n" + format,
    ),
  )
    ? question
    : text;
}
export const allCardInstructions = cardInstructions + "\n" + Object.values(formats).join("\n");
