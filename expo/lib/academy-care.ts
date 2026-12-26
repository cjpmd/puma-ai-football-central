import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import { changeAcademyCare, getAcademyCare, type ChangeAcademyCareInput, type GetAcademyCareOutput } from "./api.gen";
import { homeChanged } from "./freshness";
import { BackendUnavailableError } from "./lovable-api";

export type Care = NonNullable<GetAcademyCareOutput["care"]>;
export type Recovery = Care["recovery"][number];
export type CareChange = ChangeAcademyCareInput["change"];
export type CheckinAnswers = Extract<CareChange, { kind: "checkin" }>;

const steps = ["Rest and treatment", "Moving again", "Running and strength", "Ball work alone", "Training, no contact", "Full training"];
const concussionSteps = ["Rest for a day or two", "Normal daily activity", "Light exercise", "Ball work, no risk to the head", "Training, no contact or heading", "Full training"];
export const stepName = (step: number, concussion: boolean): string => (concussion ? concussionSteps : steps)[Math.min(5, Math.max(0, step))] ?? "";
export const painWord = (pain: number): string => (pain === 0 ? "No pain" : pain <= 3 ? "A little pain" : pain <= 6 ? "Quite sore" : "Very sore");

export const questions = [
  { key: "sleep", ask: "How did you sleep?", low: "Badly", high: "Really well" },
  { key: "energy", ask: "How much energy have you got?", low: "None", high: "Loads" },
  { key: "body", ask: "How does your body feel?", low: "Very sore", high: "Great" },
  { key: "mood", ask: "How are you feeling?", low: "Really low", high: "Happy" },
] as const;

export const momentWords: Record<string, string> = {
  every_day: "Every day", before_training: "Before training", match_day: "Match day", afterwards: "Afterwards", drinks: "Drinks", travel: "Away trips",
  fasting: "Fasting", injured: "While injured", supplements: "Supplements", help: "Worried about eating?",
};

export type Failed = "error" | "unavailable" | null;
/** Undefined while loading, null when the player isn't in an academy. Read again each time the screen opens. */
export function useCare(playerId: string) {
  const [care, setCare] = useState<Care | null | undefined>(undefined);
  const [failed, setFailed] = useState<Failed>(null);
  const reload = useCallback(async () => {
    try {
      setCare((await getAcademyCare({ playerId })).care);
      setFailed(null);
    } catch (error) {
      setFailed(error instanceof BackendUnavailableError ? "unavailable" : "error");
    }
  }, [playerId]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { care, failed, reload };
}
export const sendCare = async (playerId: string, change: CareChange) => {
  const saved = await changeAcademyCare({ playerId, change });
  homeChanged();
  return saved;
};
