import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import type { Failed } from "./academy-care";
import { changeAcademyGrowing, getAcademyGrowing, type ChangeAcademyGrowingInput, type GetAcademyGrowingOutput } from "./api.gen";
import { homeChanged } from "./freshness";
import { BackendUnavailableError } from "./lovable-api";

export * from "./growing-words";

export type Growing = NonNullable<GetAcademyGrowingOutput["growing"]>;
export type GrowingChange = ChangeAcademyGrowingInput["change"];
export type Practice = NonNullable<Growing["practice"]>;

/** Undefined while loading, null when the player isn't in an academy. Read again each time the screen opens. */
export function useGrowing(playerId: string) {
  const [growing, setGrowing] = useState<Growing | null | undefined>(undefined);
  const [failed, setFailed] = useState<Failed>(null);
  const reload = useCallback(async () => {
    try {
      setGrowing((await getAcademyGrowing({ playerId })).growing);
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
  return { growing, failed, reload };
}
export const sendGrowing = async (playerId: string, change: GrowingChange) => {
  const saved = await changeAcademyGrowing({ playerId, change });
  homeChanged();
  return saved;
};
