import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Stepper } from "@/components/native";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { changePlayerRecord, getPlayer, type GetPlayerOutput } from "@/lib/api.gen";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

const words = (text: string) => text.replace(/[_-]/g, " ").toUpperCase();

/** Rating a player's attributes, each out of ten. */
export default function PlayerAttributesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [attributes, setAttributes] = useState<GetPlayerOutput["rateable"] | null>(null);
  const [changed, setChanged] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getPlayer({ id })
      .then((player) => {
        // The team's own list, with this player's ratings so far; an older server only knows the ratings.
        if (live) setAttributes(player.rateable.length > 0 ? player.rateable : player.attributes);
      })
      .catch(() => {
        if (live) setProblem("The attributes couldn't be opened. Check your connection and go back to try again.");
      });
    return () => {
      live = false;
    };
  }, [id]);

  const save = async () => {
    const ratings = Object.entries(changed).map(([name, value]) => ({ name, value }));
    if (ratings.length === 0) return router.back();
    setBusy(true);
    setProblem(null);
    try {
      await changePlayerRecord({ playerId: id, change: { kind: "attributes", ratings } });
      toast.show({ message: "Attributes saved" });
      router.back();
    } catch {
      setProblem("The ratings weren't saved. Check your connection and try again.");
      setBusy(false);
    }
  };

  const groups = [...new Set((attributes ?? []).map((attribute) => attribute.group))];
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
    >
      <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
        RATE ATTRIBUTES
      </Text>
      {!attributes ? (
        problem ? (
          <Text className="mt-group text-[17px] leading-[22px] text-destructive">{problem}</Text>
        ) : (
          <View className="-mx-margin mt-group">
            <ListSkeleton hero={false} />
          </View>
        )
      ) : attributes.length === 0 ? (
        <Text className="mt-group text-[17px] leading-[22px] text-muted-foreground">
          The team has every attribute switched off. Switch some on in Team settings, under Player attributes.
        </Text>
      ) : (
        <>
          {groups.map((group) => (
            <View key={group}>
              <Text accessibilityRole="header" className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">
                {words(group)}
              </Text>
              {attributes
                .filter((attribute) => attribute.group === group)
                .map((attribute) => (
                  <Stepper
                    key={attribute.name}
                    label={attribute.name}
                    {...(attribute.value === null && changed[attribute.name] === undefined ? { detail: "Not rated yet" } : {})}
                    value={changed[attribute.name] ?? Math.min(10, Math.max(1, Math.round(attribute.value ?? 5)))}
                    min={1}
                    max={10}
                    onChange={(value) => setChanged((before) => ({ ...before, [attribute.name]: value }))}
                  />
                ))}
            </View>
          ))}
          {problem ? (
            <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
              {problem}
            </Text>
          ) : null}
          <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
            {busy ? "Saving…" : "Save ratings"}
          </Button>
        </>
      )}
    </ScrollView>
  );
}
