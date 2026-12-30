import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TacticStill } from "@/components/DrillDrawing";
import { Toggle } from "@/components/native";
import { ListSkeleton, LoadFailed } from "@/components/ScreenStates";
import { MatchTacticViewer } from "@/components/TacticView";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { changeMatchTactics, type ChangeMatchTacticsInput, getMatchTactics, type GetMatchTacticsOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { reasonOrSignal } from "@/lib/problem";
import { boardOf, type MatchTactic } from "@/lib/tactics";
import { space } from "@/lib/theme";

type Change = ChangeMatchTacticsInput["change"];

function Item({ tactic, first, onChange, onWatch, onDraw, onUp }: { tactic: MatchTactic; first: boolean; onChange: (change: Change) => void; onWatch: () => void; onDraw: () => void; onUp: () => void }) {
  const [message, setMessage] = useState(tactic.message);
  const [writing, setWriting] = useState(false);
  const board = boardOf(tactic.drawing);
  return (
    <View className="gap-item rounded-card bg-card p-inset">
      <Pressable accessibilityRole="button" accessibilityLabel={`Watch ${tactic.name}`} onPress={onWatch} className="flex-row items-center gap-item active:opacity-70">
        {board ? <TacticStill board={board} /> : null}
        <View className="flex-1">
          <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{tactic.name}</Text>
          {writing ? null : <Text className="text-[15px] leading-[20px] text-muted-foreground">{message}</Text>}
        </View>
      </Pressable>
      {writing ? (
        <View className="gap-stack">
          <Field label="Message" value={message} maxLength={600} multiline autoFocus className="min-h-[80px]" textAlignVertical="top" onChangeText={setMessage} />
          <Button onPress={() => { setWriting(false); if (message.trim() !== tactic.message) onChange({ kind: "message", id: tactic.id, message: message.trim() }); }}>Save the message</Button>
        </View>
      ) : null}
      <Toggle label="Share with players and parents" detail={tactic.shared ? "They can see this one" : "Only coaches can see it"} value={tactic.shared} onChange={(shared) => onChange({ kind: "share", id: tactic.id, shared })} />
      <View className="flex-row flex-wrap gap-stack">
        {writing ? null : <Button variant="tinted" onPress={() => setWriting(true)}>Message</Button>}
        <Button variant="tinted" onPress={onDraw}>Change it</Button>
        {first ? null : <Button variant="tinted" onPress={onUp}>Move up</Button>}
        <Button variant="ghost" onPress={() => onChange({ kind: "takeOut", id: tactic.id })}>Take out</Button>
      </View>
    </View>
  );
}

/** A match's tactics. Coaches add, word and share them; players and parents watch the ones that are shared, one at a time. */
export default function MatchTacticsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [plan, setPlan] = useState<GetMatchTacticsOutput | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setPlan(await getMatchTactics({ eventId: id }));
    } catch {
      setFailed(true);
    }
  }, [id]);
  useFocusEffect(useCallback(() => void load(), [load]));

  const change = async (what: Change) => {
    // A switch answers at once; the server's word follows.
    if (what.kind === "share") setPlan((was) => (was ? { ...was, tactics: was.tactics.map((one) => (one.id === what.id ? { ...one, shared: what.shared } : one)) } : was));
    try {
      await changeMatchTactics({ eventId: id, change: what });
    } catch (error) {
      toast.show({ message: `Not saved. ${reasonOrSignal(error)}.` });
    }
    await load();
  };

  if (!plan) return <View className="flex-1 bg-background" style={{ paddingTop: space.inset }}>{failed ? <LoadFailed what="the tactics" unavailable={false} onRetry={() => void load()} /> : <ListSkeleton hero={false} />}</View>;
  const page = [readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }];
  const { tactics } = plan;
  const shared = tactics.filter((one) => one.shared);

  if (!plan.canManage) return <MatchTacticViewer title={plan.title} tactics={tactics} />;
  const up = (index: number) => {
    const ids = tactics.map((one) => one.id);
    ids.splice(index - 1, 0, ...ids.splice(index, 1));
    void change({ kind: "order", ids });
  };
  return (
    <ScrollView key="staff" className="flex-1 bg-background" contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={page}>
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[44px] text-foreground">TACTICS</Text>
      <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">
        {plan.title}. {tactics.length === 0 ? "Add how you want to play. Only coaches see it until you share it." : shared.length === 0 ? "Nothing is shared with players and parents yet." : `${shared.length} of ${tactics.length} shared.${shared.length > 3 ? " Three is usually plenty for players to remember." : ""} The formation shows in a shared tactic, even when the line-up is hidden.`}
      </Text>
      <View className="mt-inset gap-stack">
        <Button className="min-h-[52px]" onPress={() => router.push({ pathname: "/tactics", params: { event: id, team: plan.teamId, format: plan.format, ...(plan.lineupShape ? { shape: plan.lineupShape } : {}) } })}>Add a tactic</Button>
        {shared.length > 0 ? <Button variant="tinted" className="min-h-[52px]" onPress={() => router.push({ pathname: "/match-tactics/watch", params: { event: id } })}>See what players see</Button> : null}
      </View>
      {plan.toRedraw > 0 && plan.lineupShape ? (
        <View className="mt-inset gap-item rounded-card bg-primary/15 p-inset">
          <Text className="text-[15px] leading-[20px] text-foreground">{`Your line-up plays ${plan.lineupShape.replace(/^1-/, "")}. ${plan.toRedraw === 1 ? "One of these is" : `${plan.toRedraw} of these are`} drawn in another shape, so players' names can't go on.`}</Text>
          <Button onPress={() => void change({ kind: "redraw" })}>{`Redraw in ${plan.lineupShape.replace(/^1-/, "")}`}</Button>
        </View>
      ) : null}
      <View className="mt-group gap-item">
        {tactics.map((tactic, index) => (
          <Item key={tactic.id} tactic={tactic} first={index === 0} onChange={(what) => void change(what)} onWatch={() => router.push({ pathname: "/match-tactics/watch", params: { event: id, only: tactic.id } })} onDraw={() => router.push({ pathname: "/tactic-draw", params: { team: plan.teamId, event: id, matchTactic: tactic.id } })} onUp={() => up(index)} />
        ))}
      </View>
      {tactics.length > 0 ? (
        <View className="mt-group gap-stack">
          <Text accessibilityRole="header" className="font-display text-[22px] leading-[28px] text-foreground">WHEN PLAYERS AND PARENTS SEE THEM</Text>
          {plan.fromChoices.flatMap(({ value, label }) => (value === "__unknown__" ? [] : [{ value, label }])).map((one) => (
            <Pressable key={one.value} accessibilityRole="radio" accessibilityState={{ checked: one.value === plan.from }} onPress={() => void change({ kind: "from", from: one.value })} className={`min-h-[52px] justify-center rounded-control px-inset ${one.value === plan.from ? "bg-primary" : "bg-card active:bg-secondary"}`}>
              <Text className={`text-[17px] ${one.value === plan.from ? "font-semibold text-primary-foreground" : "text-foreground"}`}>{one.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}
