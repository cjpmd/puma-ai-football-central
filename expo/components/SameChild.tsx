import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { changeFamily, type GetFamilyOutput } from "@/lib/api.gen";
import { reasonOrSignal } from "@/lib/problem";

const KEY = "origin.not-same-child";

/** Asks a parent whether two players with one name and birthday are the same child. A no is remembered on this phone. */
export function SameChild({ family, onChanged }: { family: GetFamilyOutput; onChanged: () => void }) {
  const toast = useToast();
  const [no, setNo] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((kept) => setNo(kept ? kept.split(",") : []))
      .catch(() => setNo([]));
  }, []);
  const pair = no ? family.alike.find((entry) => !no.includes(`${entry.first}/${entry.second}`)) : undefined;
  if (!pair) return null;
  const where = (id: string) => family.teams.find((team) => team.id === family.players.find((player) => player.id === id)?.teamId)?.name ?? "another team";
  const name = family.players.find((player) => player.id === pair.first)?.name ?? "This player";
  const join = async () => {
    setBusy(true);
    try {
      await changeFamily({ change: { kind: "join", first: pair.first, second: pair.second } });
      toast.show({ message: `${name} is now one child here` });
      onChanged();
    } catch (error) {
      toast.show({ message: `Not saved. ${reasonOrSignal(error)}.` });
    } finally {
      setBusy(false);
    }
  };
  const different = () => {
    const next = [...(no ?? []), `${pair.first}/${pair.second}`];
    setNo(next);
    AsyncStorage.setItem(KEY, next.join(",")).catch(() => undefined);
  };
  return (
    <View className="mt-stack rounded-control bg-card p-inset">
      <Text className="text-[17px] font-semibold leading-[22px] text-foreground">{`Is ${name} one child in two teams?`}</Text>
      <Text className="mt-inline text-[15px] leading-[21px] text-muted-foreground">{`${where(pair.first)} and ${where(pair.second)} each have a player with this name and birthday. Together, they show as one child in your app. Each team still keeps its own records.`}</Text>
      <View className="mt-item flex-row gap-stack">
        <Button className="flex-1" disabled={busy} onPress={() => void join()}>
          Yes, same child
        </Button>
        <Button variant="tinted" className="flex-1" disabled={busy} onPress={different}>
          No
        </Button>
      </View>
    </View>
  );
}
