import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { SetupFrame, SetupLabel, SetupProblem, type TeamSetup, useTeamSetup } from "@/components/TeamSetup";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, splitTeam } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { serverReason } from "@/lib/problem";

/** Splitting a team in two: name the new team and choose the players who move to it. */
export default function SplitTeamScreen() {
  const router = useRouter();
  const toast = useToast();
  const { team, refresh } = useClub();
  const state = useTeamSetup();
  const { setup, teamName } = state;
  const [name, setName] = useState("");
  const [moving, setMoving] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const players = setup?.players ?? [];
  const staying = players.length - moving.length;
  const ready = name.trim().length > 0 && moving.length > 0 && staying > 0;

  const split = async () => {
    if (!team) return;
    setBusy(true);
    setProblem(null);
    try {
      const made = await splitTeam({ teamId: team.id, name: name.trim(), playerIds: moving });
      await refresh();
      toast.show({ message: `${made.name} made with ${made.moved} ${made.moved === 1 ? "player" : "players"}. Switch to it from the Me tab.` });
      router.back();
    } catch (error) {
      setAsking(false);
      setProblem(
        error instanceof ApiError && error.status === 403
          ? "Only the team's manager, its club's admins or a global admin can split it."
          : error instanceof ApiError && (error.status === 400 || error.status === 404)
            ? `${serverReason(error)}.`
            : "The team wasn't split. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View className="mb-inset">
      <Text className="mt-stack text-[17px] leading-[22px] text-muted-foreground">
        This makes a second team with the same kit, settings and staff as {teamName || "this team"}, and moves the players you choose to it. Past events and results stay with {teamName || "this team"}.
      </Text>
      <SetupLabel>NEW TEAM</SetupLabel>
      <Input
        accessibilityLabel="New team name"
        placeholder="New team name"
        value={name}
        onChangeText={(text) => {
          setProblem(null);
          setName(text);
        }}
        autoCapitalize="words"
      />
      <SetupLabel>{moving.length === 0 ? "WHO MOVES" : `WHO MOVES · ${moving.length} OF ${players.length}`}</SetupLabel>
    </View>
  );

  const footer = (
    <View className="mt-inset">
      <SetupProblem problem={problem} />
      {players.length > 0 && moving.length > 0 && staying === 0 ? <Text className="text-[15px] leading-[20px] text-muted-foreground">Leave at least one player in {teamName || "this team"}.</Text> : null}
      {asking ? (
        <View>
          <Text className="mt-stack text-[17px] leading-[22px] text-foreground">
            Make {name.trim()} and move {moving.length} {moving.length === 1 ? "player" : "players"} to it? This can't be undone from the app.
          </Text>
          <View className="mt-item flex-row gap-stack">
            <Button variant="tinted" className="min-h-[52px] flex-1" disabled={busy} onPress={() => setAsking(false)}>
              Not now
            </Button>
            <Button className="min-h-[52px] flex-1" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void split()}>
              {busy ? "Splitting…" : "Split the team"}
            </Button>
          </View>
        </View>
      ) : (
        <Button className="mt-item min-h-[52px]" disabled={!ready} accessibilityState={{ disabled: !ready }} onPress={() => setAsking(true)}>
          Split the team
        </Button>
      )}
    </View>
  );

  return (
    <SetupFrame<TeamSetup["players"][number]>
      title="SPLIT THE TEAM"
      state={state}
      what="the team's players"
      data={players}
      keyOf={(player) => player.id}
      header={header}
      footer={footer}
      empty="The team has no players to move yet."
      row={(player) => {
        const on = moving.includes(player.id);
        return (
          <Pressable
            accessibilityRole="checkbox"
            aria-checked={on}
            accessibilityLabel={player.name}
            disabled={busy}
            onPress={() => {
              setAsking(false);
              setMoving((before) => (on ? before.filter((id) => id !== player.id) : [...before, player.id]));
            }}
            className="min-h-[52px] flex-row items-center gap-item py-2 active:bg-secondary"
          >
            <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{player.name}</Text>
            <Text className={on ? "text-[15px] font-semibold leading-[20px] text-primary" : "text-[15px] leading-[20px] text-muted-foreground"}>{on ? "Moves" : "Stays"}</Text>
          </Pressable>
        );
      }}
    />
  );
}
