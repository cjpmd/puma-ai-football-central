import { useState } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SetupFrame, SetupLabel, SetupProblem, type TeamSetup, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { sizesTable, sizeTotals } from "@/lib/kit";
import { shareTable } from "@/lib/save-file";

type Player = TeamSetup["players"][number];
const CELL = 92;
const NAME = 132;
const HEAD = 52;
const ROW = 52;

/** What every player takes in every kit item, on one table: read across for a player, down for an order. */
export default function KitSizesScreen() {
  const state = useTeamSetup();
  const insets = useSafeAreaInsets();
  const { setup, change, busy, problem, setProblem, teamName } = state;
  const [search, setSearch] = useState("");
  const [picking, setPicking] = useState<{ player: Player; item: string } | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  const everyone = [...(setup?.players ?? [])].sort((a, b) => a.squadNumber - b.squadNumber);
  const players = everyone.filter((player) => `${player.squadNumber} ${player.name}`.toLowerCase().includes(search.trim().toLowerCase()));
  // The team's own items first, then any a player has a size for that the team no longer lists.
  const listed = (setup?.kitItems ?? []).filter((item) => item.kitType !== "coaching").map((item) => item.name);
  const items = [...new Set([...listed, ...everyone.flatMap((player) => player.kitSizes.map((entry) => entry.item))])];
  const sizeOf = (player: Player, item: string) => player.kitSizes.find((entry) => entry.item === item)?.size ?? null;
  const choices = picking ? (setup?.kitItems.find((item) => item.name === picking.item)?.sizes ?? []) : [];
  const totals = sizeTotals(everyone, items);

  const share = async () => {
    const table = sizesTable(everyone, items);
    setExportFailed(false);
    try {
      await shareTable(`${teamName || "Team"} kit sizes`, table);
    } catch {
      setExportFailed(true);
    }
  };

  const pick = (size: string | null) => {
    if (!picking) return;
    void change({ kind: "playerKitSize", playerId: picking.player.id, item: picking.item, size }, `${picking.player.name}: ${picking.item} ${size ?? "cleared"}`).then((ok) => ok && setPicking(null));
  };

  const table =
    items.length === 0 ? (
      <Text className="mt-item text-[17px] leading-[22px] text-muted-foreground">Add the team's kit items first. Each one becomes a column here.</Text>
    ) : (
      <View className="mt-item flex-row overflow-hidden rounded-control bg-card">
        <View style={{ width: NAME }} className="border-r border-border">
          <View style={{ height: HEAD }} className="justify-center bg-secondary px-item">
            <Text className="text-[13px] font-semibold leading-[16px] text-muted-foreground">Player</Text>
          </View>
          {players.map((player) => (
            <View key={player.id} style={{ height: ROW }} className="flex-row items-center gap-stack border-t border-border px-item">
              <Text maxFontSizeMultiplier={1.2} className="w-[24px] font-display text-[17px] leading-[20px] text-primary" style={{ fontVariant: ["tabular-nums"] }}>
                {player.squadNumber}
              </Text>
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} className="flex-1 text-[15px] leading-[20px] text-foreground">
                {player.name}
              </Text>
            </View>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ flexGrow: 1 }}>
          <View className="flex-1">
            <View style={{ height: HEAD }} className="flex-row bg-secondary">
              {items.map((item) => (
                <View key={item} style={{ minWidth: CELL }} className="flex-1 items-center justify-center px-1">
                  <Text maxFontSizeMultiplier={1.2} numberOfLines={2} className="text-center text-[13px] font-semibold leading-[16px] text-muted-foreground">
                    {item}
                  </Text>
                </View>
              ))}
            </View>
            {players.map((player) => (
              <View key={player.id} style={{ height: ROW }} className="flex-row border-t border-border">
                {items.map((item) => {
                  const size = sizeOf(player, item);
                  const on = picking?.player.id === player.id && picking.item === item;
                  return (
                    <Pressable
                      key={item}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${player.name}, ${item}, ${size ?? "no size"}. Change`}
                      onPress={() => {
                        setProblem(null);
                        setPicking(on ? null : { player, item });
                      }}
                      style={{ minWidth: CELL }}
                      className="flex-1 items-center justify-center active:bg-secondary"
                    >
                      <View className={`min-w-[44px] items-center rounded-full px-[10px] py-[4px] ${on ? "bg-primary" : size ? "bg-secondary" : ""}`}>
                        <Text maxFontSizeMultiplier={1.2} className={`text-[15px] leading-[20px] ${on ? "font-semibold text-primary-foreground" : size ? "text-foreground" : "text-muted-foreground"}`}>
                          {size ?? "–"}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    );

  // Over the foot of the screen, so it is in reach whichever row was tapped.
  const picker = picking ? (
    <Modal transparent animationType="fade" onRequestClose={() => setPicking(null)}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close the sizes" onPress={() => setPicking(null)} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)" }} />
      <View className="rounded-t-card bg-card px-margin pt-inset" style={{ paddingBottom: insets.bottom + 16 }}>
        <Text className="text-[17px] font-semibold leading-[22px] text-foreground">
          {picking.player.name}, {picking.item}
        </Text>
        {choices.length > 0 ? (
          <View className="mt-stack flex-row flex-wrap gap-stack">
            {choices.map((size) => {
              const on = sizeOf(picking.player, picking.item) === size;
              return (
                <Pressable
                  key={size}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: busy }}
                  disabled={busy}
                  onPress={() => pick(size)}
                  className={`min-h-[44px] min-w-[52px] items-center justify-center rounded-control px-3 ${on ? "bg-primary" : "bg-secondary active:bg-border"}`}
                >
                  <Text className={on ? "text-[15px] font-semibold text-primary-foreground" : "text-[15px] text-foreground"}>{size}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">This item has no sizes to choose from. Add them under Kit items and sizes.</Text>
        )}
        <SetupProblem problem={problem} />
        <View className="mt-stack flex-row gap-stack">
          {sizeOf(picking.player, picking.item) ? (
            <Button variant="ghost" className="flex-1" disabled={busy} onPress={() => pick(null)}>
              Clear
            </Button>
          ) : null}
          <Button variant="ghost" className="flex-1" onPress={() => setPicking(null)}>
            Close
          </Button>
        </View>
      </View>
    </Modal>
  ) : null;

  const header = (
    <View>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">Tap a size to change it.</Text>
      <Input className="mt-inset" accessibilityLabel="Find a player" value={search} onChangeText={setSearch} placeholder="Find a player" autoCorrect={false} />
      {table}
      {picker}
      {players.length === 0 && items.length > 0 ? <Text className="mt-item text-[15px] leading-[20px] text-muted-foreground">No player matches that.</Text> : null}
    </View>
  );

  const footer =
    items.length > 0 ? (
      <View>
        <SetupLabel>TO ORDER</SetupLabel>
        <View className="gap-stack">
          {totals.map((entry) => (
            <View key={entry.item} className="rounded-control bg-card p-item">
              <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{entry.item}</Text>
              <Text className="mt-inline text-[15px] leading-[21px] text-muted-foreground">
                {[...entry.sizes.map(({ size, count }) => `${count} × ${size}`), entry.unset > 0 ? `${entry.unset} not set` : null].filter(Boolean).join(", ")}
              </Text>
            </View>
          ))}
        </View>
        <Button className="mt-inset min-h-[52px]" onPress={() => void share()}>
          {Platform.OS === "web" ? "Download as a spreadsheet" : "Share the sizes"}
        </Button>
        {exportFailed ? <SetupProblem problem="The sizes couldn't be shared. Try again." /> : null}
      </View>
    ) : undefined;

  return <SetupFrame<never> title="SQUAD SIZES" state={state} what="the squad's sizes" data={[]} keyOf={() => ""} row={() => <View />} header={header} {...(footer ? { footer } : {})} />;
}
