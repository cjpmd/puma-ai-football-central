import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Platform } from "react-native";

import { storedDay } from "./academy";
import { settled, type Answers, type Fixed } from "./academy-form";
import { ApiError, BackendUnavailableError } from "./lovable-api";
import { doAcademyAction, doMediaAction, getAcademyScreen, getMediaScreen, getMediaSummary, listMyAcademies, type GetMediaSummaryOutput, type ListMyAcademiesOutput, type DoAcademyActionOutput, type GetAcademyScreenOutput } from "./api.gen";
import { serverReason } from "./problem";
import { useSession } from "./supabase-auth";

export type AcademyScreen = GetAcademyScreenOutput["screen"];
export type Section = AcademyScreen["sections"][number];
export type Row = Section["rows"][number];
export type Action = Section["buttons"][number];
export type Form = NonNullable<Action["form"]>;
export type Outcome = DoAcademyActionOutput;
export type Words = NonNullable<Outcome["show"]>;
export type Failed = { kind: "error" | "unavailable" } | { kind: "refused"; reason: string };

const today = () => storedDay(new Date());

/** Stands where an academy's id would. Video and numbers is described and drawn the same way, and belongs to no academy. */
export const MEDIA = "media";

/** One academy screen, read again each time it is looked at. Nothing is kept on the phone: this is children's information. */
export function useAcademyScreen(academyId: string, screen: string, id: string | null, squad = "") {
  const [found, setFound] = useState<Pick<GetAcademyScreenOutput, "screen" | "menu" | "academyName"> | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [reading, setReading] = useState(true);
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    setReading(true);
    try {
      const answer = academyId === MEDIA ? { academyName: "", menu: [], ...(await getMediaScreen({ today: today(), screen, id })) } : await getAcademyScreen({ academyId, today: today(), screen, id, squad });
      if (mine !== asked.current) return;
      setFound(answer);
      setFailed(null);
    } catch (error) {
      if (mine !== asked.current) return;
      const refused = error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 401;
      // Something they may no longer see must not stay on the screen.
      if (refused) setFound(null);
      setFailed(refused ? { kind: "refused", reason: `${serverReason(error)}.` } : { kind: error instanceof BackendUnavailableError ? "unavailable" : "error" });
    } finally {
      if (mine === asked.current) setReading(false);
    }
  }, [academyId, screen, id, squad]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { found, failed, reading, load };
}

type Academies = ListMyAcademiesOutput["academies"];
let mine: { userId: string; at: number; academies: Academies } | null = null;
/** The academies this person works in, for the way in on the Home tab. Read again at most once a minute. */
export function useMyAcademies(): Academies {
  const { session } = useSession();
  const userId = session?.user.id;
  const [, redraw] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!userId || (mine?.userId === userId && Date.now() - mine.at < 60_000)) return;
      listMyAcademies()
        .then(({ academies }) => {
          mine = { userId, at: Date.now(), academies };
          redraw((count) => count + 1);
        })
        // Without an answer the way in simply isn't offered yet.
        .catch(() => undefined);
    }, [userId]),
  );
  return mine && mine.userId === userId ? mine.academies : [];
}

let summary: { userId: string; found: GetMediaSummaryOutput } | null = null;
/** Whether Video and numbers is offered on the Home tab, and how many of a family's players still need an answer. */
export function useMediaSummary(): GetMediaSummaryOutput | null {
  const { session } = useSession();
  const userId = session?.user.id;
  const [, redraw] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      getMediaSummary()
        .then((found) => {
          summary = { userId, found };
          redraw((count) => count + 1);
        })
        // Without an answer the way in simply isn't offered yet.
        .catch(() => undefined);
    }, [userId]),
  );
  return summary && summary.userId === userId ? summary.found : null;
}

export const act = (academyId: string, action: string, answers: Fixed): Promise<Outcome> =>
  academyId === MEDIA ? doMediaAction({ today: today(), action, answers: settled(answers) }) : doAcademyAction({ academyId, today: today(), action, answers: settled(answers) });

// The form or words the next screen shows, and what was typed into forms left half done. In memory only.
let handed: { form: Form | null; words: Words | null } = { form: null, words: null };
const drafts = new Map<string, { from: string; answers: Answers }>();
export const handOver = (next: Partial<typeof handed>): void => {
  handed = { form: null, words: null, ...next };
};
export const takeOver = (): typeof handed => handed;
export const letGo = (shown: typeof handed): void => {
  if (handed === shown) handed = { form: null, words: null };
};
const keyOf = (form: Form) => `${form.action} ${JSON.stringify(form.fixed)} ${form.title}`;
const startOf = (form: Form) => JSON.stringify(form.fields.map((field) => [field.key, field.value]));
/** Answers left behind earlier, unless somebody has changed what the form starts from since. */
export const draftFor = (form: Form): Answers | null => {
  const kept = drafts.get(keyOf(form));
  return kept?.from === startOf(form) ? kept.answers : null;
};
export const keepDraft = (form: Form, answers: Answers | null): void => {
  if (answers) drafts.set(keyOf(form), { from: startOf(form), answers });
  else drafts.delete(keyOf(form));
};
/** On signing out: the next person to use this phone finds nothing half written. */
export function forgetAcademy(): void {
  mine = null;
  summary = null;
  drafts.clear();
  handed = { form: null, words: null };
}

/** Asks before something that can't be undone or that leaves a record. */
export function sure(question: string, yes: string, go: () => void): void {
  if (Platform.OS === "web") {
    if ((globalThis as { confirm?: (words: string) => boolean }).confirm?.(question)) go();
  } else {
    Alert.alert(question, undefined, [{ text: "Not now", style: "cancel" }, { text: yes, onPress: go }]);
  }
}

/** Opens the screen a button leads to. Wellbeing concerns and picking a team keep their own screens. */
export function useOpen(academyId: string) {
  const router = useRouter();
  return useCallback(
    (screen: string, id: string | null) =>
      screen === "concern"
        ? router.push({ pathname: "/academy/concern", params: { academyId } })
        : screen === "selection" && id
        ? router.push({ pathname: "/selection/[id]", params: { id } })
        : router.push({ pathname: "/academy/area", params: { academyId, screen, ...(id ? { id } : {}) } }),
    [academyId, router],
  );
}
/** Marks a component as gone, so a slow answer never moves someone who has already left. */
export function useStillHere() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return here;
}
