import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { KitPreview } from "@/components/KitPreview";
import { MenuButton, SegmentedControl } from "@/components/native";
import { SetupFrame, SetupLabel, SetupProblem, type TeamSetup, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { KIT_COLOURS, KIT_PARTS, KIT_PATTERN_CHOICES, type KitPart, kitColourName } from "@/lib/kit";
import { useThemeColors } from "@/lib/theme";

type Kit = TeamSetup["kits"][number];
type Which = "home" | "away" | "training" | "goalkeeper";
const SHORT: Record<Which, string> = { home: "Home", away: "Away", training: "Training", goalkeeper: "Keeper" };
const WHICH = Object.keys(SHORT) as Which[];

/** The team's four kits, designed part by part: what players wear on the pitch drawings and in line-ups. */
export default function KitsScreen() {
  const c = useThemeColors();
  const state = useTeamSetup();
  const { change, busy, problem, setProblem, setup } = state;
  const [which, setWhich] = useState<Which>("home");
  const [part, setPart] = useState<KitPart>("shirtColor");
  const [design, setDesign] = useState<Kit["design"] | null>(null);
  const stored = setup?.kits.find((kit) => kit.key === which)?.design ?? null;

  // Switching kit, or a save coming back, shows what is stored for that kit.
  useEffect(() => {
    setDesign(stored);
  }, [stored]);

  const current = design ?? stored;
  const parts = KIT_PARTS.filter((entry) => entry.key !== "stripeColor" || current?.pattern !== "solid");
  const activePart = parts.some((entry) => entry.key === part) ? part : "shirtColor";
  const changed = current !== null && stored !== null && JSON.stringify(current) !== JSON.stringify(stored);
  const edit = (patch: Partial<Kit["design"]>) => {
    setProblem(null);
    setDesign((before) => (before ? { ...before, ...patch } : before));
  };

  const header = current ? (
    <View>
      <View className="mt-inset">
        <SegmentedControl options={WHICH.map((value) => ({ label: SHORT[value], value }))} value={which} onChange={setWhich} />
      </View>
      <View className="mt-group">
        <KitPreview design={current} label={SHORT[which]} />
      </View>
      <View className="mt-inset min-h-[48px] flex-row items-center justify-between" style={{ zIndex: 2 }}>
        <Text className="text-[17px] leading-[22px] text-foreground">Shirt pattern</Text>
        <MenuButton
          label={KIT_PATTERN_CHOICES.find((choice) => choice.value === current.pattern)?.label ?? "Plain"}
          actions={KIT_PATTERN_CHOICES.map((choice) => ({ label: choice.label, onPress: () => edit({ pattern: choice.value }) }))}
        />
      </View>
      <SetupLabel>COLOUR OF</SetupLabel>
      <View accessibilityRole="tablist" className="flex-row flex-wrap gap-stack">
        {parts.map((entry) => {
          const on = entry.key === activePart;
          return (
            <Pressable
              key={entry.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${entry.label}, ${kitColourName(current[entry.key])}`}
              onPress={() => setPart(entry.key)}
              className={on ? "min-h-[44px] flex-row items-center gap-stack rounded-control bg-primary px-3 active:opacity-80" : "min-h-[44px] flex-row items-center gap-stack rounded-control bg-secondary px-3 active:opacity-80"}
            >
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: current[entry.key], borderWidth: 1, borderColor: c.border }} />
              <Text className={on ? "text-[15px] font-semibold leading-[20px] text-primary-foreground" : "text-[15px] leading-[20px] text-foreground"}>{entry.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View accessibilityRole="radiogroup" className="mt-inset flex-row flex-wrap gap-stack">
        {KIT_COLOURS.map((colour) => {
          const on = current[activePart] === colour.hex;
          return (
            <Pressable
              key={colour.hex}
              accessibilityRole="radio"
              aria-checked={on}
              accessibilityLabel={colour.name}
              onPress={() =>
                // Sleeves that matched the shirt keep matching it until they are given a colour of their own.
                edit(activePart === "shirtColor" && current.sleeveColor === current.shirtColor ? { shirtColor: colour.hex, sleeveColor: colour.hex } : { [activePart]: colour.hex })
              }
              className="h-[48px] w-[48px] items-center justify-center rounded-full active:opacity-70"
              style={{ borderWidth: 2, borderColor: on ? c.primary : "transparent" }}
            >
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colour.hex, borderWidth: 1, borderColor: c.border }} />
            </Pressable>
          );
        })}
      </View>
      <SetupProblem problem={problem} />
      <Button
        className="mt-group min-h-[52px]"
        disabled={busy || !changed}
        accessibilityState={{ disabled: busy || !changed }}
        onPress={() => void change({ kind: "kit", which, design: { ...current, pattern: KIT_PATTERN_CHOICES.find((choice) => choice.value === current.pattern)?.value ?? "solid" } }, `${SHORT[which]} kit saved`)}
      >
        {busy ? "Saving…" : `Save ${SHORT[which].toLowerCase()} kit`}
      </Button>
    </View>
  ) : undefined;

  return <SetupFrame<never> title="KIT DESIGNS" state={state} what="the team's kits" data={[]} keyOf={() => ""} row={() => <View />} {...(header ? { header } : {})} />;
}
