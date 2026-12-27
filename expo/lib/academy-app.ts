import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Platform } from "react-native";

import { storedDay } from "./academy";
import { settled, type Answers, type Fixed } from "./academy-form";
import { ApiError, BackendUnavailableError } from "./lovable-api";
import { doAcademyAction, doMediaAction, getAcademyScreen, getMediaScreen, listMyAcademies, type ListMyAcademiesOutput, type DoAcademyActionOutput, type GetAcademyScreenOutput } from "./api.gen";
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

/** Video and numbers is drawn by the same screens: it goes in the place of an academy's id and is answered by its own operations. */
export const MEDIA = "media";
async function readScreen(place: string, screen: string, id: string | null, squad: string): Promise<GetAcademyScreenOutput> {
  if (place !== MEDIA) return getAcademyScreen({ academyId: place, today: today(), screen, id, squad });
  const answer = await getMediaScreen({ today: today(), screen, id });
  if (!answer.screen) throw new ApiError(404, "Not found");
  return { academyName: "", menu: [], screen: answer.screen };
}

/** One academy screen, read again each time it is looked at. Nothing is kept on the phone: this is children's information. */
export function useAcademyScreen(academyId: string, screen: string, id: string | null, squad = "") {
  const [found, setFound] = useState<GetAcademyScreenOutput | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [reading, setReading] = useState(true);
  const asked = useRef(0);
  const load = useCallback(async () => {
    const mine = ++asked.current;
    setReading(true);
    try {
      const answer = await readScreen(academyId, screen, id, squad);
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

let media: { userId: string; at: number; show: boolean; waiting: number } | null = null;
/** Whether to offer Video and numbers on the Home tab, and how many questions wait for an answer. Read again at most once a minute. */
export function useMediaWaiting(): { show: boolean; waiting: number } {
  const { session } = useSession();
  const userId = session?.user.id;
  const [, redraw] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!userId || (media?.userId === userId && Date.now() - media.at < 60_000)) return;
      getMediaScreen({ today: today(), check: true })
        .then(({ show, waiting }) => {
          media = { userId, at: Date.now(), show, waiting };
          redraw((count) => count + 1);
        })
        // Without an answer the way in simply isn't offered yet.
        .catch(() => undefined);
    }, [userId]),
  );
  return media && media.userId === userId ? media : { show: false, waiting: 0 };
}

export const act = (academyId: string, action: string, answers: Fixed): Promise<Outcome> =>
  academyId === MEDIA ? doMediaAction({ today: today(), action, answers: settled(answers) }).finally(() => { media = null; }) : doAcademyAction({ academyId, today: today(), action, answers: settled(answers) });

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
  media = null;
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

/** Opens the screen a button leads to. Wellbeing concerns keep their own screen. */
export function useOpen(academyId: string) {
  const router = useRouter();
  return useCallback(
    (screen: string, id: string | null) =>
      screen === "concern" ? router.push({ pathname: "/academy/concern", params: { academyId } }) : router.push({ pathname: "/academy/area", params: { academyId, screen, ...(id ? { id } : {}) } }),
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
