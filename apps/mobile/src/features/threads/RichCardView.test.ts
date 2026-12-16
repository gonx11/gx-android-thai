import { expect, it, vi } from "vite-plus/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { modelPhoto, RichCards, preview, automaticSource, requestPhoto } from "./RichCardView";
import { toolCards } from "./richCards";
const network = vi.hoisted(() => vi.fn());
vi.mock("expo/fetch", () => ({ fetch: network }));
vi.mock("expo-image", () => ({ Image: "img" }));
const dialog = vi.hoisted(() => ({
  alert: vi.fn(),
  open: vi.fn(async () => true),
  press: undefined as (() => void) | undefined,
}));
const ui = vi.hoisted(() => ({
  mock: ({ children }: { children?: import("react").ReactNode }) => children,
}));
vi.mock("react-native", () => ({
  Pressable: ({
    children,
    accessibilityRole,
    onPress,
  }: {
    children?: import("react").ReactNode;
    accessibilityRole?: string;
    onPress?: () => void;
  }) => {
    if (accessibilityRole === "link") dialog.press = onPress;
    return children;
  },
  ScrollView: ui.mock,
  Modal: ui.mock,
  View: ui.mock,
  Alert: { alert: dialog.alert },
  useWindowDimensions: () => ({ width: 360 }),
}));
vi.mock("../../components/ui/AppText", () => ({ AppText: ui.mock }));
vi.mock("../../lib/openExternalUrl", () => ({ tryOpenWebLink: dialog.open }));
it("shows Thai forecast, place preview and adjacent choices without network requests", () => {
  const cards = toolCards({
    version: 1,
    cards: [
      {
        type: "weather",
        location: "พัทยา",
        temperature: 30,
        condition: "มีเมฆบางส่วน",
        forecast: [
          { day: "พรุ่งนี้", temperature: 31, condition: "แดดออก" },
          { day: "มะรืน", temperature: 29, condition: "ฝนเล็กน้อย" },
        ],
      },
      {
        type: "place",
        title: "เกาะล้าน",
        description: "เกาะนอกชายฝั่งพัทยา เดินทางโดยเรือจากท่าเรือแหลมบาลีฮาย",
        url: "https://th.wikipedia.org/wiki/เกาะล้าน",
        preview: { wikiTitle: "เกาะล้าน" },
      },
      {
        type: "comparison",
        title: "เลือกการเดินทาง",
        items: [
          {
            title: "เรือโดยสาร",
            price: "30 บาท",
            highlights: ["เหมาะกับคนมีเวลา"],
            rating: "4/5",
            preview: { wikiTitle: "Ferry" },
            url: "https://en.wikipedia.org/wiki/Ferry",
          },
          {
            title: "สปีดโบ๊ต",
            price: "150 บาท",
            highlights: ["เน้นความรวดเร็ว"],
            rating: "4.5/5",
            preview: { wikiTitle: "Motorboat" },
            url: "https://en.wikipedia.org/wiki/Motorboat",
          },
        ],
      },
    ],
  });
  if (!cards) throw Error();
  const markup = renderToStaticMarkup(createElement(RichCards, { cards }));
  for (const text of [
    "พัทยา",
    "30°C",
    "พรุ่งนี้",
    "เกาะล้าน",
    "th.wikipedia.org",
    "เรือโดยสาร",
    "สปีดโบ๊ต",
    "4.5/5",
    "ดูภาพประกอบ",
  ])
    expect(markup).toContain(text);
  expect(network).not.toHaveBeenCalled();
});
it("resolves article thumbnails through a bounded request with redirects and credentials disabled", async () => {
  network.mockReset();
  const url = "https://thumb.wikimedia.org/example.jpg";
  network.mockResolvedValueOnce(
    Response.json({ query: { pages: [{ thumbnail: { source: url } }] } }),
  );
  network.mockResolvedValueOnce(
    new Response(new Uint8Array([255, 216, 255]), { headers: { "content-type": "image/jpeg" } }),
  );
  const result = await preview({ wiki: "เกาะล้าน" }, new AbortController().signal);
  expect(result.uri).toBe("data:image/jpeg;base64,/9j/");
  expect(network.mock.calls[0]?.[0]).toContain("https://th.wikipedia.org/w/api.php?");
  expect(network.mock.calls[1]?.[1]).toMatchObject({ redirect: "error", credentials: "omit" });
});
it("does not follow a private destination, accept HTML or download oversized images", async () => {
  network.mockReset();
  network.mockResolvedValueOnce(
    Response.json({ query: { pages: [{ thumbnail: { source: "https://127.0.0.1/private" } }] } }),
  );
  const signal = new AbortController().signal;
  await expect(preview({ wiki: "example" }, signal)).rejects.toThrow();
  expect(network).toHaveBeenCalledTimes(1);
  const image = "https://images.unsplash.com/example";
  network.mockResolvedValueOnce(
    new Response("<script>", { headers: { "content-type": "text/html" } }),
  );
  await expect(preview({ image }, signal)).rejects.toThrow();
  network.mockResolvedValueOnce(
    new Response("x", { headers: { "content-type": "image/png", "content-length": "3000000" } }),
  );
  await expect(preview({ image }, signal)).rejects.toThrow();
});

import { exampleSet, weatherPreview } from "./richExamples";
it("renders every sourced example without prefetching and rejects incomplete weather", () => {
  const cards = toolCards(exampleSet);
  if (!cards) throw Error();
  const markup = renderToStaticMarkup(createElement(RichCards, { cards }));
  for (const label of [
    "ขนาดและน้ำหนัก",
    "น้ำหนักเครื่อง",
    "iPhone 16 Plus",
    "ดูรายละเอียดสินค้า",
    "ข้อมูลจาก Apple",
  ])
    expect(markup).toContain(label);
  expect(weatherPreview({})).toBeNull();
});

it("looks up an English article only when linked from the Thai page and uses the exact thumbnail", async () => {
  network.mockReset();
  const image =
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/A_beach_on_Koh_Samet_on_a_sunny_day.jpg/960px-A_beach_on_Koh_Samet_on_a_sunny_day.jpg";
  network.mockResolvedValueOnce(
    Response.json({
      query: { pages: [{ title: "เกาะเสม็ด", langlinks: [{ lang: "en", title: "Ko Samet" }] }] },
    }),
  );
  network.mockResolvedValueOnce(
    Response.json({ query: { pages: [{ title: "Ko Samet", thumbnail: { source: image } }] } }),
  );
  network.mockResolvedValueOnce(
    new Response(new Uint8Array([255, 216, 255]), { headers: { "content-type": "image/jpeg" } }),
  );
  expect((await preview({ wiki: "เกาะเสม็ด" }, new AbortController().signal)).host).toBe(
    "thumb.wikimedia.org",
  );
  expect(network.mock.calls[1]?.[0]).toContain("en.wikipedia.org");
  expect(network.mock.calls[2]?.[0]).toBe(image);
});

it("limits preview work to two requests, shares a request and reuses its result", async () => {
  network.mockReset();
  const base = "https://thumb.wikimedia.org/wikipedia/commons/thumb/";
  const first = { image: base + "a.jpg" },
    second = { image: base + "b.jpg" },
    third = { image: base + "c.jpg" };
  const response = () =>
    new Response(new Uint8Array([255, 216, 255]), { headers: { "content-type": "image/jpeg" } });
  let resolve!: (response: Response) => void;
  network.mockImplementationOnce(
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  network.mockImplementation(async () => response());
  const a = requestPhoto(first),
    shared = requestPhoto(first),
    b = requestPhoto(second),
    c = requestPhoto(third);
  expect(shared.promise).toBe(a.promise);
  expect(network).toHaveBeenCalledTimes(2);
  a.release();
  resolve(response());
  await Promise.all([shared.promise, b.promise, c.promise]);
  shared.release();
  b.release();
  c.release();
  const again = requestPhoto(first);
  expect((await again.promise).uri).toBe("data:image/jpeg;base64,/9j/");
  expect(network).toHaveBeenCalledTimes(3);
  again.release();
});
it("does not automatically contact other hosts or send private-looking page titles", () => {
  expect(automaticSource({ image: "https://images.pexels.com/a.jpg" })).toBeNull();
  expect(
    automaticSource({ image: "https://upload.wikimedia.org/wikipedia/a.jpg?query=1" }),
  ).toBeNull();
  expect(automaticSource({ wiki: "https://example.org/" })).toBeNull();
  expect(automaticSource({ wiki: "contact@example.org" })).toBeNull();
  expect(automaticSource({ wiki: "เกาะล้าน" })).toEqual({ wiki: "เกาะล้าน" });
});
it("aborts a pending thumbnail only after the last reader releases it", async () => {
  network.mockReset();
  let aborted = false;
  network.mockImplementationOnce(
    (_url: string, options: RequestInit) =>
      new Promise((_resolve, reject) => {
        options.signal?.addEventListener(
          "abort",
          () => {
            aborted = true;
            reject(Error());
          },
          { once: true },
        );
      }),
  );
  const a = requestPhoto({ wiki: "Ko Samui" }),
    b = requestPhoto({ wiki: "Ko Samui" });
  a.release();
  expect(aborted).toBe(false);
  b.release();
  await expect(a.promise).rejects.toThrow();
  expect(aborted).toBe(true);
});

it("matches an exact device photo and never substitutes a sibling model", () => {
  const thumburl =
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/af/Back_of_iPhone_16_Plus.jpg/500px-Back_of_iPhone_16_Plus.jpg";
  const page = {
    title: "File:Back of iPhone 16 Plus.jpg",
    imageinfo: [{ thumburl, mime: "image/jpeg" }],
  };
  expect(modelPhoto([page], "iPhone 16 Plus")?.src).toBe(thumburl);
  expect(modelPhoto([page], "iPhone 16")).toBeUndefined();
  expect(modelPhoto([page], "iPhone 16 Pro")).toBeUndefined();
  expect(
    modelPhoto([{ ...page, title: "File:Camera button of iPhone 16 Plus.jpg" }], "iPhone 16 Plus"),
  ).toBeUndefined();
});
it("keeps an ambiguous model redirect out of the preview", async () => {
  network.mockReset();
  network.mockResolvedValueOnce(Response.json({ query: { pages: [] } })).mockResolvedValueOnce(
    Response.json({
      query: {
        pages: [
          {
            title: "IPhone 16",
            thumbnail: {
              source:
                "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/IPhone_16_Vector.svg/960px-IPhone_16_Vector.svg.png",
            },
          },
        ],
      },
    }),
  );
  await expect(preview({ wiki: "iPhone 16 Plus" }, new AbortController().signal)).rejects.toThrow(
    "Different model",
  );
  expect(network).toHaveBeenCalledTimes(2);
});

it("frees both photo slots if native fetch ignores cancellation", async () => {
  vi.useFakeTimers();
  network.mockReset();
  const first = Promise.withResolvers<Response>();
  network
    .mockImplementationOnce(() => first.promise)
    .mockImplementationOnce(() => first.promise)
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  const tasks = ["เกาะช้าง", "เกาะเต่า", "เกาะพะงัน"].map((wiki) => requestPhoto({ wiki }));
  const results = Promise.allSettled(tasks.map((task) => task.promise));
  try {
    expect(network).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(13000);
    expect(network).toHaveBeenCalledTimes(3);
  } finally {
    first.reject(new Error("transport closed"));
    await results;
    tasks.forEach((task) => task.release());
    vi.useRealTimers();
  }
});

it("falls back to the linked English page if a Thai thumbnail no longer exists", async () => {
  const base = "https://upload.wikimedia.org/wikipedia/commons/thumb/";
  network.mockReset();
  network
    .mockResolvedValueOnce(
      Response.json({
        query: {
          pages: [
            {
              title: "เกาะล้าน",
              thumbnail: { source: base + "missing.jpg" },
              langlinks: [{ lang: "en", title: "Ko Lan" }],
            },
          ],
        },
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(
      Response.json({
        query: { pages: [{ title: "Ko Lan", thumbnail: { source: base + "island.jpg" } }] },
      }),
    )
    .mockResolvedValueOnce(
      new Response(new Uint8Array([255, 216, 255]), { headers: { "content-type": "image/jpeg" } }),
    );
  const result = await preview({ wiki: "เกาะล้าน" }, new AbortController().signal);
  expect(result.article).toBe("Ko Lan");
  expect(network.mock.calls[3]?.[0]).toBe(base + "island.jpg");
});

it("retries a transient image failure once for two viewers without caching the failure", async () => {
  vi.useFakeTimers();
  network.mockReset();
  network
    .mockRejectedValueOnce(new TypeError("network interrupted"))
    .mockResolvedValueOnce(
      new Response(new Uint8Array([255, 216, 255]), { headers: { "content-type": "image/jpeg" } }),
    );
  const media = { image: "https://upload.wikimedia.org/wikipedia/commons/thumb/retry-shared.jpg" };
  const a = requestPhoto(media),
    b = requestPhoto(media);
  const results = Promise.allSettled([a.promise, b.promise]);
  try {
    await vi.advanceTimersByTimeAsync(1200);
    expect((await results).map((x) => x.status)).toEqual(["fulfilled", "fulfilled"]);
    expect(network).toHaveBeenCalledTimes(2);
  } finally {
    a.release();
    b.release();
    vi.useRealTimers();
  }
});

it("cancels a delayed retry when the last visible card leaves", async () => {
  vi.useFakeTimers();
  network.mockReset();
  network.mockRejectedValueOnce(new TypeError("network interrupted"));
  const task = requestPhoto({ wiki: "เกาะลันตา" });
  const finished = Promise.allSettled([task.promise]);
  try {
    await vi.advanceTimersByTimeAsync(5);
    task.release();
    await vi.advanceTimersByTimeAsync(13000);
    expect(network).toHaveBeenCalledOnce();
    expect((await finished)[0]?.status).toBe("rejected");
  } finally {
    task.release();
    vi.useRealTimers();
  }
});

it("allows Android Back on the source prompt and opens a URL only after confirmation", () => {
  dialog.press = undefined;
  dialog.open.mockClear();
  dialog.alert.mockClear();
  const url = "https://api.open-meteo.com/";
  const cards = toolCards({
    version: 1,
    cards: [{ type: "place", title: "พัทยา", description: "จังหวัดชลบุรี", url }],
  });
  if (!cards) throw Error();
  renderToStaticMarkup(createElement(RichCards, { cards }));
  const press = dialog.press as (() => void) | undefined;
  expect(press).toBeTypeOf("function");
  press?.();
  expect(dialog.alert).toHaveBeenCalledWith(expect.any(String), url, expect.any(Array), {
    cancelable: true,
  });
  const buttons = dialog.alert.mock.calls[0]?.[2];
  expect(buttons[0].onPress).toBeUndefined();
  expect(dialog.open).not.toHaveBeenCalled();
  buttons[1].onPress();
  expect(dialog.open).toHaveBeenCalledExactlyOnceWith(url);
});
