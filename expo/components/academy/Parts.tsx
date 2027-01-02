import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";

import { Art, Choices, Range } from "@/components/academy/Art";
import { Heading } from "@/components/FormScreen";
import { LoadFailed } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { act, handOver, sure, useOpen, useStillHere, type Action, type Failed, type Row, type Section } from "@/lib/academy-app";
import type { Fixed } from "@/lib/academy-form";
import { reasonOrSignal } from "@/lib/problem";
import { shareTable } from "@/lib/save-file";
import { symbolProps } from "@/lib/symbols";
import { hairline, useThemeColors } from "@/lib/theme";

const body = "text-[17px] leading-[22px] text-foreground";
const small = "text-[15px] leading-[21px] text-muted-foreground";

/** What the buttons on an academy screen do: open something, fill in a form, or save straight away. */
export function useDo(academyId: string, reload: () => Promise<void>) {
  const router = useRouter();
  const open = useOpen(academyId);
  const toast = useToast();
  const here = useStillHere();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const run = async (action: string, fixed: Fixed) => {
    setBusy(true);
    setProblem(null);
    try {
      const done = await act(academyId, action, fixed);
      if (!here.current) return;
      toast.show({ message: done.message });
      if (done.table) await shareTable(done.table.title, done.table.csv);
      if (done.show) {
        handOver({ words: done.show });
        router.push({ pathname: "/academy/form", params: { academyId } });
      } else if (done.go?.id) open(done.go.screen, done.go.id);
      // Finished with this person or thing: back to the list it came from.
      else if (done.go && router.canGoBack()) router.back();
      else await reload();
    } catch (error) {
      if (here.current) setProblem(`Not saved. ${reasonOrSignal(error)}.`);
    } finally {
      if (here.current) setBusy(false);
    }
  };
  const press = (button: Action) => {
    if (button.go) return open(button.go.screen, button.go.id);
    if (button.link) return void Linking.openURL(button.link).catch(() => setProblem("That link couldn't be opened."));
    if (button.form) {
      handOver({ form: button.form });
      return router.push({ pathname: "/academy/form", params: { academyId } });
    }
    const doing = button.act;
    if (!doing) return undefined;
    if (doing.confirm) return sure(doing.confirm, button.label, () => void run(doing.action, doing.fixed));
    return void run(doing.action, doing.fixed);
  };
  return { press, busy, problem };
}
type Press = ReturnType<typeof useDo>["press"];

const toneText: Record<string, string> = { good: "text-success", warn: "text-foreground", bad: "text-destructive", plain: "text-muted-foreground" };
const toneGround: Record<string, string> = { good: "bg-success/15", warn: "bg-primary/20", bad: "bg-destructive/15", plain: "bg-secondary" };
function Tags({ tags }: { tags: Row["tags"] }) {
  return tags.length === 0 ? null : (
    <View className="mt-stack flex-row flex-wrap gap-stack">
      {tags.map((tag) => (
        <View key={tag.text} className={`rounded-control px-stack py-inline ${toneGround[tag.tone] ?? "bg-secondary"}`}>
          <Text className={`text-[13px] font-semibold leading-[18px] ${toneText[tag.tone] ?? "text-foreground"}`}>{tag.text}</Text>
        </View>
      ))}
    </View>
  );
}

function Bar({ share, mark }: { share: number; mark: number | null }) {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden className="mt-stack h-[8px] rounded-full bg-secondary">
      <View className="h-full rounded-full bg-primary" style={{ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` }} />
      {mark === null ? null : <View className="absolute -bottom-[3px] -top-[3px] w-[2px] bg-foreground" style={{ left: `${mark * 100}%` }} />}
    </View>
  );
}

function RowButton({ button, about, busy, press }: { button: Action; about: string; busy: boolean; press: Press }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${button.label}, ${about}`}
      disabled={busy}
      onPress={() => press(button)}
      className={`min-h-[44px] items-center justify-center rounded-control px-item active:opacity-70 ${button.tone === "main" ? "bg-primary" : button.tone === "danger" ? "" : "bg-primary/15"} ${busy ? "opacity-50" : ""}`}
    >
      <Text className={`text-[15px] font-semibold leading-[20px] ${button.tone === "main" ? "text-primary-foreground" : button.tone === "danger" ? "text-destructive" : "text-primary"}`}>{button.label}</Text>
    </Pressable>
  );
}

export function RowView({ row, first, busy, press }: { row: Row; first: boolean; busy: boolean; press: Press }) {
  const c = useThemeColors();
  // A row that leads somewhere is pressed as a whole. Anything else it can do sits below it.
  const leads = row.buttons.find((button) => button.go);
  const others = row.buttons.filter((button) => button !== leads);
  // One short thing to do sits beside the words, which keeps long lists short.
  const beside = !leads && others.length === 1 && others[0]!.label.length <= 14 ? others[0]! : null;
  const rest = beside ? [] : others;
  const words = (
    <>
      <View className="flex-1">
        <Text className="text-[17px] font-semibold leading-[23px] text-foreground">{row.title}</Text>
        {row.lines.map((line, at) => (
          <Text key={at} className={`mt-[2px] ${small}`}>
            {line}
          </Text>
        ))}
        <Tags tags={row.tags} />
        {row.bar ? <Bar {...row.bar} /> : null}
        {row.range ? <View className="mt-stack"><Range {...row.range} /></View> : null}
      </View>
      {row.value ? <Text className="font-display text-[24px] leading-[30px] text-foreground">{row.value}</Text> : null}
      {leads ? <SymbolView {...symbolProps("chevron.right")} size={14} tintColor={c.mutedForeground} /> : null}
      {beside ? <RowButton button={beside} about={row.title} busy={busy} press={press} /> : null}
    </>
  );
  return (
    <View className="border-border" style={{ borderTopWidth: first ? 0 : hairline }}>
      {leads ? (
        <Pressable accessibilityRole="button" onPress={() => press(leads)} className="min-h-[56px] flex-row items-center gap-item px-inset py-item active:bg-secondary">
          {words}
        </Pressable>
      ) : (
        <View accessible={others.length === 0} className="min-h-[56px] flex-row items-center gap-item px-inset py-item">
          {words}
        </View>
      )}
      {rest.length ? (
        <View className="flex-row flex-wrap gap-stack px-inset pb-item">
          {rest.map((button) => (
            <RowButton key={button.label} button={button} about={row.title} busy={busy} press={press} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const variantOf = { main: "default", plain: "tinted", danger: "ghost" } as const;
export function Buttons({ buttons, busy, press, className = "mt-item" }: { buttons: Action[]; busy: boolean; press: Press; className?: string }) {
  return buttons.length === 0 ? null : (
    <View className={`gap-stack ${className}`}>
      {buttons.map((button) => (
        <Button key={button.label} variant={variantOf[button.tone as keyof typeof variantOf] ?? "tinted"} className="min-h-[50px]" disabled={busy} onPress={() => press(button)}>
          {button.label}
        </Button>
      ))}
    </View>
  );
}

const PAGE = 30;
export function SectionView({ section, busy, press }: { section: Section; busy: boolean; press: Press }) {
  const [shown, setShown] = useState(PAGE);
  const [tab, setTab] = useState(0);
  const here = <T extends { on?: number | undefined }>(all: T[] = []) => all.filter((one) => one.on === undefined || one.on === tab);
  const rows = here(section.rows);
  const art = here(section.art);
  return (
    <View className={section.title ? "" : "mt-group"}>
      {section.title ? <Heading>{section.title.toUpperCase()}</Heading> : null}
      {section.tabs ? <View className="mb-item"><Choices label={section.title ?? "Show"} options={section.tabs} value={tab} onChange={setTab} /></View> : null}
      {art.length ? (
        <View className="mb-stack gap-group rounded-card bg-card px-inset py-item">
          {art.map((one, at) => <Art key={`${tab}-${at}`} art={one} />)}
        </View>
      ) : null}
      {rows.length ? (
        <View className="overflow-hidden rounded-card bg-card">
          {rows.slice(0, shown).map((row, at) => (
            <RowView key={row.key} row={row} first={at === 0} busy={busy} press={press} />
          ))}
        </View>
      ) : section.empty && !art.length ? (
        <Text className={body}>{section.empty}</Text>
      ) : null}
      {rows.length > shown ? (
        <Button variant="ghost" className="mt-stack" onPress={() => setShown((now) => now + PAGE)}>
          {`Show more, ${rows.length - shown} left`}
        </Button>
      ) : null}
      {section.note ? <Text className="mt-stack text-[13px] leading-[18px] text-muted-foreground">{section.note}</Text> : null}
      <Buttons buttons={section.buttons} busy={busy} press={press} />
    </View>
  );
}

export function ScreenFailed({ failed, onRetry }: { failed: Failed; onRetry: () => void }) {
  return failed.kind === "refused" ? <Text className={`mt-group ${body}`}>{failed.reason}</Text> : <View className="-mx-margin mt-group"><LoadFailed what="this" unavailable={failed.kind === "unavailable"} onRetry={onRetry} /></View>;
}
