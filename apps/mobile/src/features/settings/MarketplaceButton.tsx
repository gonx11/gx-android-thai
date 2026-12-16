import { useGT } from "gt-react-native";
import { NativeScrollView } from "../../native/NativeScrollViewMarker";
import { useMemo, useState, useSyncExternalStore } from "react";
import { LegendList } from "@legendapp/list/react-native";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText as Text, AppTextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { Sheet } from "../../components/ui/Sheet";
import { tryOpenExternalUrl } from "../../lib/openExternalUrl";
import { marketCache } from "./marketplace-cache";
import { marketplaceUrl } from "./plugin-marketplace";

type Props = { names: readonly string[] };

export function MarketplaceButton(props: Props) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        label={gt`Plugin catalog`}
        tone="secondary"
        size="compact"
        onPress={() => setOpen(true)}
      />
      {open ? (
        <Sheet title={gt`Plugin catalog`} onClose={() => setOpen(false)}>
          <MarketplaceList {...props} />
        </Sheet>
      ) : null}
    </>
  );
}
export function MarketplaceList({ names }: Props) {
  const gt = useGT();
  const { items, busy, updatedAt, failed } = useSyncExternalStore(
    marketCache.subscribe,
    marketCache.snapshot,
  );
  const [search, setSearch] = useState("");
  const [partners, setPartners] = useState(false);
  const [linkFailed, setLinkFailed] = useState(false);
  const insets = useSafeAreaInsets();
  const stamp = updatedAt
    ? gt`Last sync` + " " + new Date(updatedAt).toLocaleTimeString()
    : gt`Using bundled list`;
  const status = busy
    ? gt`Checking for updates…`
    : linkFailed
      ? gt`Could not open the website`
      : failed
        ? gt`Sync failed` + " · " + stamp
        : stamp;
  const official = useMemo(() => items.filter((x) => x.source === "official").length, [items]);
  const q = search.trim().toLowerCase();
  const sorted = useMemo(
    () =>
      items
        .filter((x) => x.source === (partners ? "partners" : "official"))
        .sort((a, b) => a.id.localeCompare(b.id)),
    [items, partners],
  );
  const visible = useMemo(
    () => (q ? sorted.filter((x) => x.id.toLowerCase().includes(q)) : sorted),
    [q, sorted],
  );
  const matches = useMemo(() => new Set(names.map((n) => n.toLowerCase())), [names]);
  return (
    <View className="flex-1 gap-2 px-4 pt-2">
      <View className="flex-row flex-wrap gap-2">
        <Button
          label={"Google (" + official + ")"}
          tone={!partners ? "primary" : "secondary"}
          size="compact"
          onPress={() => {
            setPartners(false);
            setSearch("");
          }}
        />
        <Button
          label={gt`Partners` + " (" + (items.length - official) + ")"}
          tone={partners ? "primary" : "secondary"}
          size="compact"
          onPress={() => {
            setPartners(true);
            setSearch("");
          }}
        />
      </View>
      <AppTextInput
        value={search}
        onChangeText={setSearch}
        placeholder={gt`Search the catalog`}
        autoCapitalize="none"
        autoCorrect={false}
        className="rounded-xl bg-grouped-card px-3 py-2 text-base text-foreground"
      />
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-xs text-foreground-muted">{status}</Text>
        <Button
          label={gt`Sync now`}
          tone="text"
          size="compact"
          loading={busy}
          disabled={busy}
          onPress={() => {
            setLinkFailed(false);
            void marketCache.refresh(true);
          }}
        />
      </View>
      <Text className="text-xs text-foreground-muted">{gt`Tap to view the official listing. Some plugins only provide skills and have no MCP server.`}</Text>
      <LegendList
        renderScrollComponent={NativeScrollView}
        estimatedItemSize={60}
        recycleItems
        key={String(partners)}
        extraData={matches}
        data={visible}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        keyExtractor={(x) => x.id}
        ListEmptyComponent={
          <Text className="py-4 text-foreground-muted">{gt`No results in this category`}</Text>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="link"
            className="flex-row items-center gap-2 border-b border-border-subtle py-3"
            onPress={async () => {
              setLinkFailed(false);
              if (
                !(await tryOpenExternalUrl(
                  marketplaceUrl + "?plugin=" + encodeURIComponent(item.id),
                ))
              )
                setLinkFailed(true);
            }}
          >
            <Text className="flex-1 text-base font-t3-medium text-foreground">{item.id}</Text>
            <Text className="text-xs text-foreground-muted">
              {matches.has(item.id.toLowerCase()) ? gt`Listed in MCP ·` + " " : ""}
              {gt`View details ↗`}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
