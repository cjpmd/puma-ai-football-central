import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, SegmentedControl } from "@/components/native";
import { PlayerPhoto } from "@/components/PlayerPhoto";
import { ListSkeleton } from "@/components/ScreenStates";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { ApiError, getPlayer, savePlayer } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { atTime } from "@/lib/format";
import { readable } from "@/lib/layout";
import { space } from "@/lib/theme";

const two = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

function Label({ children }: { children: string }) {
  return <Text className="mb-stack mt-group font-display-semi text-[15px] leading-[20px] text-muted-foreground">{children}</Text>;
}

/** The staff's form for a new player or a change to one. */
export default function EditPlayerScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id || null;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { team } = useClub();
  const [ready, setReady] = useState(!id);
  const [teamId, setTeamId] = useState(team?.id ?? null);
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [born, setBorn] = useState(() => dayOf(new Date(new Date().getFullYear() - 10, 0, 1)));
  const [position, setPosition] = useState<"outfield" | "goalkeeper">("outfield");
  const [fitness, setFitness] = useState<"green" | "amber" | "red">("green");
  const [membership, setMembership] = useState<"full_squad" | "training" | "trialist">("full_squad");
  const [shirt, setShirt] = useState("");
  const [medicalHidden, setMedicalHidden] = useState(false);
  const [conditions, setConditions] = useState("");
  const [treatment, setTreatment] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    getPlayer({ id })
      .then((player) => {
        if (!live) return;
        if (!player.manage) return setProblem("Only the team's manager and coaches can change a player's details.");
        setTeamId(player.manage.teamId);
        setName(player.name);
        setPhoto(player.photoUrl);
        setNumber(String(player.squadNumber));
        setBorn(player.manage.dateOfBirth);
        setPosition(player.goalkeeper ? "goalkeeper" : "outfield");
        setFitness(player.fitness === "amber" || player.fitness === "red" ? player.fitness : "green");
        setMembership(player.manage.subscriptionType === "training" || player.manage.subscriptionType === "trialist" ? player.manage.subscriptionType : "full_squad");
        setShirt(player.manage.nameOnShirt ?? "");
        setMedicalHidden(player.medicalHidden);
        setConditions(player.medical?.conditions ?? "");
        setTreatment(player.medical?.treatment ?? "");
        setReady(true);
      })
      .catch(() => {
        if (live) setProblem("This player couldn't be opened. Check your connection and go back to try again.");
      });
    return () => {
      live = false;
    };
  }, [id]);

  const save = async () => {
    if (!teamId) return;
    const squadNumber = Number(number);
    if (!name.trim()) return setProblem("Add the player's name.");
    if (number.trim() === "" || !Number.isInteger(squadNumber) || squadNumber < 0 || squadNumber > 999) return setProblem("Add a squad number between 0 and 999.");
    setBusy(true);
    setProblem(null);
    try {
      await savePlayer({
        ...(id ? { id } : {}),
        teamId,
        name,
        squadNumber,
        dateOfBirth: born,
        goalkeeper: position === "goalkeeper",
        fitness,
        subscriptionType: membership,
        nameOnShirt: shirt,
        medicalConditions: conditions,
        medicalTreatment: treatment,
      });
      toast.show({ message: id ? "Player updated" : `${name.trim()} added to the squad` });
      router.back();
    } catch (error) {
      setProblem(error instanceof ApiError && error.status === 403 ? "Only the team's manager and coaches can change its players." : "That wasn't saved. Check your connection and try again.");
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[readable, { paddingTop: space.inset, paddingBottom: insets.bottom + space.group, paddingHorizontal: space.margin }]}
      >
        <Text accessibilityRole="header" className="font-display text-[40px] leading-[46px] text-foreground">
          {id ? "EDIT PLAYER" : "NEW PLAYER"}
        </Text>
        {team && !id ? <Text className="mt-inline text-[15px] leading-[20px] text-muted-foreground">{team.name}</Text> : null}
        {!ready ? (
          problem ? (
            <Text className="mt-group text-[17px] leading-[22px] text-destructive">{problem}</Text>
          ) : (
            <View className="-mx-margin mt-group">
              <ListSkeleton hero={false} />
            </View>
          )
        ) : (
          <>
            {id ? (
              <View className="mt-group flex-row items-center gap-inset">
                <PlayerPhoto playerId={id} name={name.trim() || "Player"} photoUrl={photo} size={84} onChanged={setPhoto} />
                <Text className="flex-1 text-[15px] leading-[20px] text-muted-foreground">Press the photo to change it. It saves straight away.</Text>
              </View>
            ) : null}
            <Label>NAME</Label>
            <Input accessibilityLabel="Name" value={name} onChangeText={setName} placeholder="First and last name" autoCapitalize="words" />
            <Label>SQUAD NUMBER</Label>
            <Input accessibilityLabel="Squad number" value={number} onChangeText={(text) => setNumber(text.replace(/[^0-9]/g, "").slice(0, 3))} placeholder="7" keyboardType="number-pad" />
            <View className="mt-item">
              <DateField label="Date of birth" value={atTime(born, null)} onChange={(d) => setBorn(dayOf(d))} />
            </View>
            <Label>POSITION</Label>
            <SegmentedControl options={[{ label: "Outfield", value: "outfield" }, { label: "Goalkeeper", value: "goalkeeper" }]} value={position} onChange={setPosition} />
            <Label>FIT TO PLAY</Label>
            <SegmentedControl options={[{ label: "Available", value: "green" }, { label: "Doubtful", value: "amber" }, { label: "Not available", value: "red" }]} value={fitness} onChange={setFitness} />
            <Label>MEMBERSHIP</Label>
            <SegmentedControl options={[{ label: "Full squad", value: "full_squad" }, { label: "Training", value: "training" }, { label: "Trialist", value: "trialist" }]} value={membership} onChange={setMembership} />
            <Label>NAME ON SHIRT (OPTIONAL)</Label>
            <Input accessibilityLabel="Name on shirt" value={shirt} onChangeText={setShirt} placeholder="As printed on the kit" autoCapitalize="characters" />
            {medicalHidden ? <Text className="mt-inset text-[15px] leading-[20px] text-muted-foreground">Only staff who look after this player can read or change medical notes.</Text> : <>
            <Label>MEDICAL CONDITIONS</Label>
            <Input accessibilityLabel="Medical conditions" value={conditions} onChangeText={setConditions} placeholder="Asthma, allergies" multiline className="min-h-[72px]" style={{ textAlignVertical: "top" }} />
            <Label>TREATMENT</Label>
            <Input accessibilityLabel="Treatment" value={treatment} onChangeText={setTreatment} placeholder="What to do, where the medication is" multiline className="min-h-[72px]" style={{ textAlignVertical: "top" }} />
            </>}
            {problem ? (
              <Text accessibilityLiveRegion="polite" className="mt-inset text-[15px] leading-[20px] text-destructive">
                {problem}
              </Text>
            ) : null}
            <Button className="mt-group min-h-[52px]" disabled={busy} accessibilityState={{ disabled: busy }} onPress={() => void save()}>
              {busy ? "Saving…" : id ? "Save changes" : "Add player"}
            </Button>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
