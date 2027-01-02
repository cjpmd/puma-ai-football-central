import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Circle, G, Path, Polyline, Rect, Text as SvgText } from "react-native-svg";

import type { Row, Section } from "@/lib/academy-app";
import { ACROSS, BANDS, choiceOf, inPart, LINES, middle, mostIn, MOST, PITCH, shades, thirds, TINTS, UP, type Pair, type Shown } from "@/lib/ground";
import { useThemeColors } from "@/lib/theme";

/** What the performance screens draw. The website's is `src/components/media/Art.tsx`: a kind added here is added there. */
type Drawn = NonNullable<Section["art"]>[number];
type Together = NonNullable<Drawn["together"]>;
const note = "text-[13px] leading-[18px] text-muted-foreground";
const figure = "font-display text-foreground";
const hidden = { accessible: false, importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true } as const;

/** This time against a player's own usual. Never a colour for good or bad. */
export function Range({ at, from, to }: NonNullable<Row["range"]>) {
  return (
    <View {...hidden} className="h-[18px]">
      <View className="absolute left-0 right-0 top-[5px] h-[8px] rounded-full bg-secondary" />
      <View className="absolute top-[5px] h-[8px] rounded-full bg-primary/50" style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />
      <View className="absolute top-0 h-[18px] w-[5px] rounded-full bg-foreground" style={{ left: `${at * 100}%`, marginLeft: -2 }} />
    </View>
  );
}

const WIDE = PITCH.width / ACROSS;
const HIGH = PITCH.length / UP;
const place = (square: number) => ({ x: (square % ACROSS) * WIDE + 0.12, y: Math.floor(square / ACROSS) * HIGH + 0.12, width: WIDE - 0.24, height: HIGH - 0.24, rx: 0.6 });

function Grass({ words, children }: { words: string; children: React.ReactNode }) {
  const c = useThemeColors();
  return (
    <View>
      <Text {...hidden} className={`mb-stack text-center ${note}`}>Attacking this way ↑</Text>
      <View accessible accessibilityRole="image" accessibilityLabel={words} className="overflow-hidden rounded-control bg-background" style={{ width: "100%", aspectRatio: (PITCH.width + 3) / (PITCH.length + 3) }}>
        <Svg width="100%" height="100%" viewBox={`-1.5 -1.5 ${PITCH.width + 3} ${PITCH.length + 3}`}>
          {children}
          <Path d={LINES} fill="none" stroke={c.foreground} strokeOpacity={0.55} strokeWidth={0.35} />
        </Svg>
      </View>
    </View>
  );
}

function Figures({ facts }: { facts: { value: string; label: string }[] }) {
  return (
    <View className="flex-row gap-item">
      {facts.map((fact) => (
        <View key={fact.label} accessible className="flex-1">
          <Text className={`${figure} text-[30px] leading-[36px]`} adjustsFontSizeToFit numberOfLines={1}>{fact.value}</Text>
          <Text className={note}>{fact.label}</Text>
        </View>
      ))}
    </View>
  );
}

function Heat({ squares, words }: { squares: number[]; words: string }) {
  const c = useThemeColors();
  const share = thirds(squares);
  return (
    <View className="gap-item">
      <Grass words={words}>
        {shades(squares).map((shade, square) => (shade ? <Rect key={square} {...place(square)} fill={c.primary} opacity={shade} /> : null))}
      </Grass>
      <View {...hidden} className="flex-row items-center justify-center gap-stack">
        <Text className={note}>Less time</Text>
        <View className="flex-row gap-[2px]">{[0.2, 0.45, 0.7, 1].map((shade) => <View key={shade} className="h-[10px] w-[18px] bg-primary" style={{ opacity: shade }} />)}</View>
        <Text className={note}>More time</Text>
      </View>
      <Figures facts={["Attacking third", "Middle third", "Defending third"].map((label, part) => ({ value: `${share[part]}%`, label }))} />
    </View>
  );
}

export function Choices({ label, options, value, onChange }: { label: string; options: string[]; value: number; onChange: (next: number) => void }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} className="flex-row flex-wrap gap-stack">
      {options.map((option, at) => (
        <Pressable key={option} accessibilityRole="tab" accessibilityState={{ selected: at === value }} onPress={() => onChange(at)} className={`min-h-[44px] grow items-center justify-center rounded-control px-item ${at === value ? "bg-primary" : "bg-secondary"}`}>
          <Text className={`text-[15px] font-semibold leading-[20px] ${at === value ? "text-primary-foreground" : "text-foreground"}`}>{option}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Up to four players on one pitch, each in a colour of their own. */
function Side({ title, players, part, places, chosen, onChoose }: { title: string; players: Shown[]; part: number; places: boolean; chosen: string[]; onChoose: (next: string[]) => void }) {
  const c = useThemeColors();
  const on = chosen.flatMap((id) => players.find((player) => player.id === id) ?? []);
  const grids = on.map((player) => inPart(player, part));
  return (
    <View className="gap-item">
      {title ? <Text accessibilityRole="header" className={`${figure} text-[22px] leading-[28px]`}>{title.toUpperCase()}</Text> : null}
      <View className="flex-row flex-wrap gap-stack">
        {players.map((player) => {
          const at = chosen.indexOf(player.id);
          const full = at < 0 && chosen.length >= MOST;
          return (
            <Pressable key={player.id} accessibilityRole="button" accessibilityState={{ selected: at >= 0, disabled: full }} accessibilityLabel={`${player.shown}, ${player.detail}`} disabled={full}
              onPress={() => onChoose(at >= 0 ? chosen.filter((id) => id !== player.id) : [...chosen, player.id])}
              className="min-h-[44px] flex-row items-center gap-stack rounded-control border-2 bg-secondary px-item" style={{ borderColor: at >= 0 ? TINTS[at] : "transparent", opacity: full ? 0.4 : 1 }}>
              <Text className="font-display text-[18px] leading-[24px]" style={{ color: at >= 0 ? TINTS[at] : c.mutedForeground }}>{player.number}</Text>
              <Text className="text-[15px] font-semibold leading-[20px] text-foreground">{player.shown}</Text>
            </Pressable>
          );
        })}
      </View>
      <Grass words={`Where ${on.map((player) => player.shown).join(", ") || "nobody"} spent the match.`}>
        {mostIn(grids).map(({ who, shade, both }, square) => shade ? (
          <G key={square}>
            <Rect {...place(square)} fill={TINTS[who] ?? c.primary} opacity={places ? shade * 0.35 : shade * 0.85} />
            {both && !places ? <Circle cx={place(square).x + WIDE / 2 - 0.12} cy={place(square).y + HIGH / 2 - 0.12} r={0.55} fill={c.foreground} /> : null}
          </G>
        ) : null)}
        {places ? on.map((player, at) => {
          const spot = middle(grids[at]!);
          return spot ? (
            <G key={player.id}>
              <Circle cx={spot.x * PITCH.width} cy={spot.y * PITCH.length} r={4} fill={TINTS[at]} />
              <SvgText x={spot.x * PITCH.width} y={spot.y * PITCH.length + 1.6} textAnchor="middle" fontSize={4.4} fontWeight="700" fill={c.background}>{player.number}</SvgText>
            </G>
          ) : null;
        }) : null}
      </Grass>
    </View>
  );
}

const far = (value: number | null) => (value === null ? "–" : value >= 1000 ? `${(value / 1000).toFixed(1)} km` : `${Math.round(value)} m`);
const many = (value: number | null, unit = "") => (value === null ? "–" : `${value}${unit}`);
function TogetherView({ data }: { data: Together }) {
  const [sides, setSides] = useState(data.start);
  const [part, setPart] = useState(0);
  const [places, setPlaces] = useState(false);
  const found = sides.map((side) => choiceOf(data.players.filter((player) => side.includes(player.id)), data.pairs as Pair[], part, data.parts.length));
  type One = (typeof found)[number];
  const facts: [string, (one: One) => string][] = [
    ["Of the pitch covered", (one) => many(one.covered, "%")], ["Shared by two or more", (one) => many(one.shared, "%")], ["Apart on average", (one) => many(one.apart, " m")],
    ["Distance, added up", (one) => far(one.distance)], ["High speed, added up", (one) => far(one.highSpeed)], ["Sprints, added up", (one) => many(one.sprints)], ["Fastest", (one) => (one.topSpeed === null ? "–" : `${one.topSpeed.toFixed(1)} km/h`)],
  ];
  return (
    <View className="gap-group">
      <Choices label="Part of the match" options={["Whole", ...data.parts]} value={part} onChange={setPart} />
      <Choices label="What to show" options={["Where they played", "Average place"]} value={places ? 1 : 0} onChange={(next) => setPlaces(next === 1)} />
      {sides.map((side, index) => (
        <Side key={index} title={data.sides === 2 ? (["First", "Second"][index] ?? "") : ""} players={data.players} part={part} places={places} chosen={side} onChoose={(next) => setSides(sides.map((one, other) => (other === index ? next : one)))} />
      ))}
      {places ? null : <Text className={note}>Each square has the colour of whoever spent most time there. A dot means another of them used it too.</Text>}
      {data.sides === 1 ? (
        <>
          <Figures facts={facts.slice(0, 3).map(([label, value]) => ({ label, value: value(found[0]!) }))} />
          <View>
            <Text accessibilityRole="header" className={`${figure} mb-stack text-[22px] leading-[28px]`}>WHAT EACH BROUGHT</Text>
            {data.players.filter((player) => sides[0]!.includes(player.id)).map((player) => (
              <View key={player.id} accessible className="min-h-[56px] flex-row items-center gap-item border-t border-border py-stack">
                <View className="h-[14px] w-[14px] rounded-[4px]" style={{ backgroundColor: TINTS[sides[0]!.indexOf(player.id)] }} />
                <View className="flex-1">
                  <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{player.shown}</Text>
                  <Text className={note}>{player.detail}</Text>
                </View>
                <Text className="text-right text-[15px] leading-[21px] text-foreground">{`${far(player.distance)}\n${far(player.highSpeed)} fast, ${many(player.sprints)} sprints`}</Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <View>
          <View {...hidden} className="flex-row pb-stack"><Text className={`flex-1 ${note}`}>Added up</Text><Text className={`w-[84px] text-right ${note}`}>First</Text><Text className={`w-[84px] text-right ${note}`}>Second</Text></View>
          {facts.map(([label, value]) => (
            <View key={label} accessible accessibilityLabel={`${label}. First: ${value(found[0]!)}. Second: ${value(found[1]!)}`} className="min-h-[44px] flex-row items-center border-t border-border">
              <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">{label}</Text>
              {found.map((one, at) => <Text key={at} className="w-[84px] text-right text-[17px] font-semibold leading-[22px] text-foreground">{value(one)}</Text>)}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function Art({ art }: { art: Drawn }) {
  const c = useThemeColors();
  if (art.kind === "big" && art.big) {
    return (
      <View accessible accessibilityLabel={`${art.words} ${art.note ?? ""}`} className="gap-stack">
        <View className="flex-row items-end justify-between">
          <View>
            <Text className="text-[15px] leading-[20px] text-muted-foreground">{art.big.label}</Text>
            <Text className={`${figure} text-[72px] leading-[76px]`}>{art.big.value}<Text className="text-[30px] text-muted-foreground"> {art.big.unit}</Text></Text>
          </View>
          <Text className="max-w-[45%] pb-stack text-right text-[15px] font-semibold leading-[20px] text-foreground">{art.big.said}</Text>
        </View>
        {art.range ? <Range {...art.range} /> : null}
        {art.note ? <Text className={note}>{art.note}</Text> : null}
      </View>
    );
  }
  if (art.kind === "facts" && art.facts) return <Figures facts={art.facts} />;
  if (art.kind === "bars" && art.groups) {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={art.words} className="flex-row gap-item">
        {art.groups.map((group) => (
          <View key={group.label} className="flex-1">
            <View className="h-[132px] flex-row items-end gap-[4px]">
              {group.bars.map((bar, at) => (
                <View key={at} className="flex-1 items-center justify-end gap-[3px]">
                  <Text className="text-[12px] leading-[16px] text-foreground" numberOfLines={1}>{bar.text}</Text>
                  <View className="w-full max-w-[48px] rounded-t-[5px] bg-primary" style={{ height: Math.round(bar.share * 108) }} />
                </View>
              ))}
            </View>
            <View className="flex-row gap-[4px] border-t border-border pt-[6px]">
              {group.label ? <Text className={note}>{group.label}</Text> : group.bars.map((bar, at) => <Text key={at} className="flex-1 text-center text-[11px] leading-[15px] text-muted-foreground">{bar.label}</Text>)}
            </View>
          </View>
        ))}
      </View>
    );
  }
  if (art.kind === "line" && art.line) {
    const { points, low, high, from, to } = art.line;
    const spots = points.map((point, at) => [8 + (at * 334) / Math.max(1, points.length - 1), 92 - point * 84] as const);
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={art.words}>
        <View style={{ width: "100%", aspectRatio: 3.5 }}>
          <Svg width="100%" height="100%" viewBox="0 0 350 100">
            {low !== null && high !== null ? <Rect x={0} y={92 - high * 84} width={350} height={Math.max(2, (high - low) * 84)} rx={6} fill={c.primary} opacity={0.22} /> : null}
            <Polyline points={spots.map((spot) => spot.join(",")).join(" ")} fill="none" stroke={c.primary} strokeWidth={2.5} strokeLinejoin="round" />
            {spots.map(([x, y], at) => <Circle key={at} cx={x} cy={y} r={at === spots.length - 1 ? 6 : 4} fill={at === spots.length - 1 ? c.foreground : c.primary} />)}
          </Svg>
        </View>
        <View className="flex-row justify-between"><Text className={note}>{from}</Text><Text className={note}>{to}</Text></View>
      </View>
    );
  }
  if (art.kind === "split" && art.split) {
    return (
      <View accessible accessibilityLabel={art.words} className="gap-stack">
        <View className="h-[28px] flex-row gap-[2px] overflow-hidden rounded-control">{art.split.map((part, at) => <View key={part.label} style={{ flex: part.share, backgroundColor: BANDS[at] }} />)}</View>
        {art.split.map((part, at) => (
          <View key={part.label} className="min-h-[28px] flex-row items-center gap-item">
            <View className="h-[14px] w-[14px] rounded-[4px] border border-primary/50" style={{ backgroundColor: BANDS[at] }} />
            <Text className="flex-1 text-[15px] leading-[20px] text-foreground">{part.label}</Text>
            <Text className="text-[15px] leading-[20px] text-foreground">{part.text}</Text>
          </View>
        ))}
      </View>
    );
  }
  if (art.kind === "heat" && art.heat) return <Heat squares={art.heat.squares} words={art.words} />;
  if (art.kind === "together" && art.together) return <TogetherView data={art.together} />;
  return null;
}
