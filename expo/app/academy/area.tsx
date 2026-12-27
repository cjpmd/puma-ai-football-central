import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { Buttons, ScreenFailed, SectionView, useDo } from "@/components/academy/Parts";
import { Picks } from "@/components/CareScreen";
import { FormScreen, Problem } from "@/components/FormScreen";
import { ListSkeleton } from "@/components/ScreenStates";
import { MEDIA, useAcademyScreen } from "@/lib/academy-app";

/** Any part of the academy, for the staff who work in it, and Video and numbers for everyone. The server says what is on it. */
export default function AcademyAreaScreen() {
  const { academyId, screen, id } = useLocalSearchParams<{ academyId: string; screen: string; id?: string }>();
  const [squad, setSquad] = useState("");
  const { found, failed, load } = useAcademyScreen(academyId, screen, id ?? null, squad);
  const { press, busy, problem } = useDo(academyId, load);
  const shown = found?.screen;
  return (
    <FormScreen title={shown?.title.toUpperCase() ?? (academyId === MEDIA ? "VIDEO AND NUMBERS" : "ACADEMY")}>
      {shown?.detail ? <Text className="mt-stack text-[17px] leading-[24px] text-muted-foreground">{shown.detail}</Text> : null}
      {failed && shown ? <Text className="mt-item text-[15px] leading-[20px] text-destructive">This may be out of date. The latest couldn't be loaded.</Text> : null}
      {shown && shown.squads.length > 0 ? (
        <View className="mt-group">
          <Picks label="Squad" options={shown.squads} value={shown.squad} onChange={setSquad} />
        </View>
      ) : null}
      <Problem>{problem}</Problem>
      {shown ? (
        <>
          <Buttons buttons={shown.buttons} busy={busy} press={press} className="mt-group" />
          {shown.sections.map((section, at) => (
            <SectionView key={section.title ?? at} section={section} busy={busy} press={press} />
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
