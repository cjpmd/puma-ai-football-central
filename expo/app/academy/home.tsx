import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { ScreenFailed, SectionView, useDo } from "@/components/academy/Parts";
import { Picks } from "@/components/CareScreen";
import { FormScreen, Heading, Problem } from "@/components/FormScreen";
import { ListSkeleton } from "@/components/ScreenStates";
import { useToast } from "@/components/ui/Toast";
import { useAcademyScreen, useOpen, type Failed } from "@/lib/academy-app";
import { listMyAcademies, type ListMyAcademiesOutput, setAcademyLogo } from "@/lib/api.gen";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { pickPicture } from "@/lib/picture";
import { reasonOrSignal } from "@/lib/problem";
import { symbolProps } from "@/lib/symbols";
import { hairline, useThemeColors } from "@/lib/theme";

/** The academy's logo, or its club's. Whoever runs the academy presses it to choose another. */
function Logo({ academy, onChanged }: { academy: ListMyAcademiesOutput["academies"][number]; onChanged: () => void }) {
  const c = useThemeColors();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!academy.logoUrl && !academy.canChangeLogo) return null;
  const choose = async () => {
    try {
      const photoBase64 = await pickPicture([1, 1], { most: 512, png: true });
      if (!photoBase64) return;
      setBusy(true);
      await setAcademyLogo({ academyId: academy.id, photoBase64 });
      toast.show({ message: "Logo updated" });
      onChanged();
    } catch (error) {
      toast.show({ message: `The logo wasn't saved. ${reasonOrSignal(error)}.` });
    } finally {
      setBusy(false);
    }
  };
  const picture = academy.logoUrl ? (
    <Image source={{ uri: academy.logoUrl }} accessibilityLabel={`${academy.name} logo`} contentFit="contain" transition={200} style={{ width: 64, height: 64 }} />
  ) : (
    <View className="h-[64px] w-[64px] items-center justify-center rounded-control border border-dashed border-border">
      <SymbolView {...symbolProps("plus")} size={20} tintColor={c.primary} />
    </View>
  );
  if (!academy.canChangeLogo) return <View className="mt-item">{picture}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={academy.logoUrl ? "Change the academy's logo" : "Add the academy's logo"} disabled={busy} onPress={() => void choose()} className="mt-item flex-row items-center gap-item active:opacity-60">
      {busy ? <View className="h-[64px] w-[64px] items-center justify-center"><ActivityIndicator color={c.primary} /></View> : picture}
      <Text className="text-[15px] font-semibold leading-[20px] text-primary">{academy.logoUrl ? "Change logo" : "Add your logo"}</Text>
    </Pressable>
  );
}

function Home({ academyId, academies, onChoose, onChanged }: { onChanged: () => void;  academyId: string; academies: ListMyAcademiesOutput["academies"]; onChoose: (id: string) => void }) {
  const c = useThemeColors();
  const { found, failed, load } = useAcademyScreen(academyId, "overview", null);
  const { press, busy, problem } = useDo(academyId, load);
  const open = useOpen(academyId);
  const here = academies.find((academy) => academy.id === academyId);
  return (
    <FormScreen title={(found?.academyName ?? here?.name ?? "Academy").toUpperCase()}>
      {here ? <Logo academy={here} onChanged={onChanged} /> : null}
      {academies.length > 1 ? (
        <View className="mt-group">
          <Picks label="Academy" options={academies.map((academy) => ({ value: academy.id, label: academy.name }))} value={academyId} onChange={onChoose} />
        </View>
      ) : null}
      {found ? (
        <>
          {failed ? <Text className="mt-item text-[15px] leading-[20px] text-destructive">This may be out of date. The latest couldn't be loaded.</Text> : null}
          <Problem>{problem}</Problem>
          <Text accessibilityRole="header" className="mt-group text-[20px] font-semibold leading-[26px] text-foreground">
            {found.screen.title}
          </Text>
          {found.screen.sections.slice(0, 1).map((section) => section.title === null ? <View key="todo" className="-mt-item"><SectionView section={section} busy={busy} press={press} /></View> : null)}
          {found.menu.map((group) => (
            <View key={group.label}>
              <Heading>{group.label.toUpperCase()}</Heading>
              <View className="overflow-hidden rounded-card bg-card">
                {group.areas.map((area, at) => (
                  <Pressable key={area.area} accessibilityRole="button" onPress={() => open(area.area, null)} style={{ borderTopWidth: at ? hairline : 0 }} className="min-h-[52px] flex-row items-center gap-item border-border px-inset active:bg-secondary">
                    <Text className="flex-1 text-[17px] leading-[22px] text-foreground">{area.label}</Text>
                    <SymbolView {...symbolProps("chevron.right")} size={14} tintColor={c.mutedForeground} />
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
          {found.screen.sections.filter((section) => section.title !== null).map((section) => (
            <SectionView key={section.title} section={section} busy={busy} press={press} />
          ))}
        </>
      ) : failed ? (
        <ScreenFailed failed={failed} onRetry={() => void load()} />
      ) : (
        <View className="-mx-margin mt-group"><ListSkeleton hero={false} /></View>
      )}
    </FormScreen>
  );
}

/** The academy for its staff: what needs them today, and every part they can open. */
export default function AcademyHomeScreen() {
  const { academyId } = useLocalSearchParams<{ academyId?: string }>();
  const [academies, setAcademies] = useState<ListMyAcademiesOutput["academies"] | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [picked, setPicked] = useState(academyId ?? "");
  const load = useCallback(async () => {
    try {
      setAcademies((await listMyAcademies()).academies);
      setFailed(null);
    } catch (error) {
      setFailed({ kind: error instanceof BackendUnavailableError ? "unavailable" : "error" });
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const current = picked || academies?.[0]?.id;
  if (current) return <Home key={current} academyId={current} academies={academies ?? []} onChoose={setPicked} onChanged={() => void load()} />;
  return (
    <FormScreen title="ACADEMY">
      {academies ? (
        <Text className="mt-group text-[17px] leading-[24px] text-muted-foreground">You don't have a role in an academy.</Text>
      ) : failed ? (
        <ScreenFailed failed={failed} onRetry={() => void load()} />
      ) : (
        <View className="-mx-margin mt-group"><ListSkeleton hero={false} /></View>
      )}
    </FormScreen>
  );
}
