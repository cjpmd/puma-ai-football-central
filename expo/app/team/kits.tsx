import { type ReactNode, useEffect, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Svg, { G, Path } from "react-native-svg";

import { SegmentedControl } from "@/components/native";
import { Shirt } from "@/components/Shirt";
import { SetupFrame, SetupLabel, SetupProblem, type TeamSetup, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { tick } from "@/lib/haptics";
import { KIT_COLLAR_CHOICES, KIT_COLOURS, KIT_PARTS, KIT_PATTERN_CHOICES, type KitPart, kitColourName, recolour } from "@/lib/kit";
import { READABLE_WIDTH } from "@/lib/layout";
import type { ShirtSide } from "@/lib/shirt";
import { space, useThemeColors } from "@/lib/theme";

type Design = TeamSetup["kits"][number]["design"];
type Which = "home" | "away" | "training" | "goalkeeper";
type Tab = "pattern" | "colours" | "cut";
const SHORT: Record<Which, string> = { home: "Home", away: "Away", training: "Training", goalkeeper: "Keeper" };
const WHICH = Object.keys(SHORT) as Which[];
const TABS: { value: Tab; label: string }[] = [
  { value: "pattern", label: "Pattern" },
  { value: "colours", label: "Colours" },
  { value: "cut", label: "Cut" },
];
/** The grass a kit is tried on; the pitch's own green. */
const GRASS = "#187a42";

const patternLabel = (value: string) => KIT_PATTERN_CHOICES.find((choice) => choice.value === value)?.label ?? "Plain";

function describe(design: Design, which: Which, side: ShirtSide): string {
  const pattern = design.pattern === "solid" ? "" : `, ${patternLabel(design.pattern).toLowerCase()} pattern in ${kitColourName(design.stripeColor)}`;
  return `${SHORT[which]} kit from the ${side}: ${kitColourName(design.shirtColor)} shirt${pattern}, ${kitColourName(design.shortsColor)} shorts, ${kitColourName(design.socksColor)} socks`;
}

function ShortsAndSocks({ design }: { design: Design }) {
  return (
    <Svg width={72} height={110} viewBox="0 0 84 128" pointerEvents="none">
      <G stroke="#000000" strokeOpacity={0.35}>
        <Path d="M8 4H76L84 56Q66 60 46 57L42 30L38 57Q18 60 0 56Z" fill={design.shortsColor} />
        <Path d="M20 70H36L35 106Q34 118 20 124Q11 126 12 118Q21 112 20 104Z" fill={design.socksColor} />
        <Path d="M48 70H64L63 106Q62 118 48 124Q39 126 40 118Q49 112 48 104Z" fill={design.socksColor} />
      </G>
    </Svg>
  );
}

/** One choice shown as the shirt it would make. */
function Choice({ label, on, onPress, wide, children }: { label: string; on: boolean; onPress: () => void; wide?: boolean; children: ReactNode }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={on}
      accessibilityLabel={label}
      onPress={() => {
        tick();
        onPress();
      }}
      className={wide ? "min-h-[88px] flex-1 flex-row items-center gap-stack rounded-control bg-card p-stack active:opacity-70" : "items-center gap-inline rounded-control bg-card py-stack active:opacity-70"}
      style={{ borderWidth: 2, borderColor: on ? c.primary : "transparent" }}
    >
      {children}
      <Text className={wide ? "flex-1 text-[15px] leading-[20px] text-foreground" : "text-[12px] leading-[16px] text-foreground"} maxFontSizeMultiplier={wide ? undefined : 1.2} numberOfLines={wide ? 2 : 1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The team's four kits: the shirt from the front or back, as it looks on the pitch, and what it is made of. */
export default function KitsScreen() {
  const c = useThemeColors();
  const window = useWindowDimensions();
  const state = useTeamSetup();
  const { change, busy, problem, setProblem, setup } = state;
  const [which, setWhich] = useState<Which>("home");
  const [tab, setTab] = useState<Tab>("pattern");
  const [side, setSide] = useState<ShirtSide>("back");
  const [part, setPart] = useState<KitPart>("shirtColor");
  const [design, setDesign] = useState<Design | null>(null);
  const stored = setup?.kits.find((kit) => kit.key === which)?.design ?? null;

  // Switching kit, or a save coming back, shows what is stored for that kit.
  useEffect(() => {
    setDesign(stored);
  }, [stored]);

  const current = design ?? stored;
  const parts = KIT_PARTS.filter((entry) => entry.key !== "stripeColor" || current?.pattern !== "solid");
  const activePart = parts.some((entry) => entry.key === part) ? part : "shirtColor";
  const changed = current !== null && stored !== null && JSON.stringify(current) !== JSON.stringify(stored);
  const edit = (patch: Partial<Design>) => {
    setProblem(null);
    setDesign((before) => (before ? { ...before, ...patch } : before));
  };
  const save = () => {
    if (!current) return;
    // A pattern or collar newer than this build is drawn plain here, and saved as it is drawn.
    const pattern = KIT_PATTERN_CHOICES.find((choice) => choice.value === current.pattern)?.value ?? "solid";
    const collarStyle = KIT_COLLAR_CHOICES.find((choice) => choice.value === current.collarStyle)?.value ?? "crew";
    void change({ kind: "kit", which, design: { ...current, pattern, collarStyle } }, `${SHORT[which]} kit saved`);
  };

  const inner = Math.min(window.width, READABLE_WIDTH) - space.margin * 2;
  const big = Math.min(214, inner * 0.61);
  const small = Math.min(56, (inner - space.stack * 4) / 5 - 12);

  const header = current ? (
    <View>
      <View className="mt-inset">
        <SegmentedControl options={WHICH.map((value) => ({ label: SHORT[value], value }))} value={which} onChange={setWhich} />
      </View>

      <View className="mt-inset overflow-hidden rounded-card">
        <View className="flex-row justify-between bg-secondary p-inset">
          <View accessible accessibilityRole="image" accessibilityLabel={describe(current, which, side)}>
            <Shirt design={current} width={big} side={side} number={10} />
          </View>
          <View className="flex-1 items-end justify-between">
            <ShortsAndSocks design={current} />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                tick();
                setSide(side === "back" ? "front" : "back");
              }}
              className="min-h-[44px] items-center justify-center rounded-control bg-background px-inset active:opacity-70"
            >
              <Text className="text-[15px] font-semibold leading-[20px] text-foreground" maxFontSizeMultiplier={1.4}>
                {side === "back" ? "Front" : "Back"}
              </Text>
            </Pressable>
          </View>
        </View>
        <View className="p-item" style={{ backgroundColor: GRASS }}>
          <Text className="mb-inline text-[13px] font-semibold leading-[18px] text-white">On the pitch</Text>
          <View className="flex-row justify-around" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {(which === "goalkeeper" ? [1, 12, 13] : [8, 6, 10]).map((number) => (
              <Shirt key={number} design={current} width={64} number={number} />
            ))}
          </View>
        </View>
      </View>

      <View className="mb-inset mt-inset">
        <SegmentedControl options={TABS} value={tab} onChange={setTab} />
      </View>

      {tab === "pattern" ? (
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap justify-between gap-y-stack">
          {KIT_PATTERN_CHOICES.map((choice) => (
            <View key={choice.value} style={{ width: (inner - space.stack * 4) / 5 }}>
              <Choice label={choice.label} on={current.pattern === choice.value} onPress={() => edit({ pattern: choice.value })}>
                <Shirt design={{ ...current, longSleeves: false, pattern: choice.value }} width={small} side="front" />
              </Choice>
            </View>
          ))}
        </View>
      ) : null}

      {tab === "colours" ? (
        <>
          <View accessibilityRole="tablist" className="flex-row flex-wrap gap-stack">
            {parts.map((entry) => {
              const on = entry.key === activePart;
              return (
                <Pressable
                  key={entry.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${entry.label}, ${kitColourName(current[entry.key])}`}
                  onPress={() => {
                    setPart(entry.key);
                    // The number is only on the back.
                    if (entry.key === "numberColor") setSide("back");
                  }}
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
                  onPress={() => edit(recolour(current, activePart, colour.hex))}
                  className="h-[48px] w-[48px] items-center justify-center rounded-full active:opacity-70"
                  style={{ borderWidth: 2, borderColor: on ? c.primary : "transparent" }}
                >
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colour.hex, borderWidth: 1, borderColor: c.border }} />
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      {tab === "cut" ? (
        <View>
          <Text className="mb-stack font-display-semi text-[15px] leading-[20px] text-muted-foreground">COLLAR</Text>
          <View accessibilityRole="radiogroup" className="flex-row gap-stack">
            {KIT_COLLAR_CHOICES.map((choice) => (
              <Choice key={choice.value} wide label={choice.label} on={(current.collarStyle === "v" ? "v" : "crew") === choice.value} onPress={() => edit({ collarStyle: choice.value })}>
                <Shirt design={{ ...current, collarStyle: choice.value }} width={58} side="front" />
              </Choice>
            ))}
          </View>
          <SetupLabel>SLEEVES</SetupLabel>
          <View accessibilityRole="radiogroup" className="flex-row gap-stack">
            {[false, true].map((long) => (
              <Choice key={String(long)} wide label={long ? "Long sleeves" : "Short sleeves"} on={current.longSleeves === long} onPress={() => edit({ longSleeves: long })}>
                <Shirt design={{ ...current, longSleeves: long }} width={58} side="front" />
              </Choice>
            ))}
          </View>
        </View>
      ) : null}

      <SetupProblem problem={problem} />
      <Button className="mt-group min-h-[52px]" disabled={busy || !changed} accessibilityState={{ disabled: busy || !changed }} onPress={save}>
        {busy ? "Saving…" : `Save ${SHORT[which].toLowerCase()} kit`}
      </Button>
    </View>
  ) : undefined;

  return <SetupFrame<never> title="KIT DESIGNS" state={state} what="the team's kits" data={[]} keyOf={() => ""} row={() => <View />} {...(header ? { header } : {})} />;
}
