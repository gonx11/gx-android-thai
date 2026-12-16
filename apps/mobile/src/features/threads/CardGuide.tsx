import { useGT } from "gt-react-native";
import { useContext } from "react";
import { AutoRichImages } from "./richMediaContext";
import { saveMobilePreferences } from "../../state/preferences";
import { useAtomCommand } from "../../state/use-atom-command";
import { useState, useRef, useEffect } from "react";
import { Pressable, View, Alert } from "react-native";
import { setStringAsync } from "expo-clipboard";
import { AppText as Text } from "../../components/ui/AppText";
import { RichCards, read } from "./RichCardView";
import { toolCards } from "./richCards";

import { allCardInstructions as prompt } from "./richRequest";
import { exampleSet, weatherEndpoint, weatherPreview } from "./richExamples";
const cards = toolCards(exampleSet);
async function fetchWeatherExample(ctrl: AbortController) {
  let fail!: () => void;
  const expired = new Promise<never>((_, reject) => {
    fail = () => reject(new Error("Weather request cancelled"));
  });
  const timer = setTimeout(() => ctrl.abort(), 10000);
  ctrl.signal.addEventListener("abort", fail, { once: true });
  try {
    const { bytes } = await Promise.race([
      read(weatherEndpoint, ctrl.signal, 16384, true),
      expired,
    ]);
    return weatherPreview(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    ctrl.signal.removeEventListener("abort", fail);
  }
}
function WeatherExample() {
  const gt = useGT();
  const [data, setData] = useState<ReturnType<typeof toolCards>>(null);
  const [status, setStatus] = useState<"ready" | "loading" | "failed">("ready");
  const request = useRef<AbortController | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- cancel weather retrieval when the guide closes
  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );
  async function load() {
    if (request.current) return;
    const ctrl = new AbortController();
    request.current = ctrl;
    setStatus("loading");
    setData(null);
    const result = await fetchWeatherExample(ctrl);
    if (ctrl !== request.current) return;
    request.current = null;
    setData(result);
    setStatus(result ? "ready" : "failed");
  }
  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        disabled={status === "loading"}
        onPress={() => void load()}
        className="rounded-xl bg-subtle p-3"
      >
        <Text className="font-semibold">
          {status === "loading" ? gt`Loading…` : gt`Weather in Pattaya · Open-Meteo`}
        </Text>
      </Pressable>
      {status === "failed" ? <Text>{gt`Could not load the weather. Tap to retry.`}</Text> : null}
      {data ? <RichCards cards={data} /> : null}
    </View>
  );
}
export function CardGuide() {
  const gt = useGT();
  const [open, toggle] = useState(false);
  const auto = useContext(AutoRichImages);
  const save = useAtomCommand(saveMobilePreferences);
  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-4">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => toggle(!open)}
        className="gap-1 active:opacity-60"
      >
        <Text className="text-base font-semibold">
          {gt`Chat response cards`} {open ? "−" : "＋"}
        </Text>
        <Text className="text-foreground-muted">{gt`Weather · Places · Comparisons · Products · Charts · Tables · Sources`}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: auto }}
        onPress={() => void save({ autoRichImages: !auto })}
        className="gap-1 rounded-xl bg-subtle p-3"
      >
        <Text className="font-semibold">
          {gt`Load images automatically ·`} {auto ? gt`On` : gt`Off`}
        </Text>
        <Text className="text-xs text-foreground-muted">{gt`Look up article titles to load images from Wikipedia and Wikimedia when a card is visible.`}</Text>
      </Pressable>
      {open && cards ? (
        <View className="gap-2">
          <Text>{gt`For short questions, GX suggests a card format to the agent based on the topic. Ask for plain text to skip cards.`}</Text>
          <Pressable
            accessibilityRole="button"
            className="rounded-xl bg-subtle p-3 active:opacity-60"
            onPress={() =>
              void setStringAsync(prompt)
                .then(() => Alert.alert(gt`Instructions copied`))
                .catch(() => Alert.alert(gt`Could not copy`))
            }
          >
            <Text className="text-center font-semibold">{gt`Copy agent instructions`}</Text>
          </Pressable>
          <Text className="text-foreground-muted">{gt`Examples from real sources · Tap an image to enlarge`}</Text>
          <WeatherExample />
          <RichCards cards={cards} />
        </View>
      ) : null}
    </View>
  );
}
