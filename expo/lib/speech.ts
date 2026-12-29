import * as Speech from "expo-speech";

import { saysFor, spoken } from "@/lib/drill-voice";
import type { Say } from "@/lib/use-narration";

let chosen: Promise<string | undefined> | null = null;

/** The best British voice on this phone, then any English one. Better voices can be downloaded in the phone's settings. */
const voice = () =>
  (chosen ??= Speech.getAvailableVoicesAsync()
    .then((voices) => {
      const score = (one: Speech.Voice) => (/^en[-_]GB/i.test(one.language) ? 4 : 0) + (one.quality === Speech.VoiceQuality.Enhanced ? 3 : 0) - (/eloquence|compact/i.test(one.identifier) ? 2 : 0);
      return voices.filter((one) => /^en/i.test(one.language)).sort((a, b) => score(b) - score(a))[0]?.identifier;
    })
    .catch(() => undefined));

/** Says one line, then calls `done`, even if the phone never reports that it has finished. */
export const say: Say = (text, done) => {
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(late);
    done();
  };
  const late = setTimeout(finish, (saysFor(text) * 2 + 3) * 1000);
  void voice().then((best) => {
    if (!over) Speech.speak(spoken(text), { language: "en-GB", ...(best ? { voice: best } : {}), onDone: finish, onError: finish });
  });
  return () => {
    over = true;
    clearTimeout(late);
    void Speech.stop();
  };
};
