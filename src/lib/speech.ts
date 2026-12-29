import { saysFor, spoken } from '@/lib/drill-voice';

/** Whether this browser can read aloud. */
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

/** The most natural British voice there is, then any English one. Names are those of the better voices on each system. */
function voice(): SpeechSynthesisVoice | null {
  const english = window.speechSynthesis.getVoices().filter((one) => /^en/i.test(one.lang));
  const score = (one: SpeechSynthesisVoice) =>
    (/^en[-_]GB/i.test(one.lang) ? 4 : 0) + (/natural|premium|enhanced|neural/i.test(one.name) ? 3 : 0) + (/google|siri|serena|daniel|kate|sonia|ryan|libby/i.test(one.name) ? 2 : 0) - (/compact|eloquence|grandma|grandpa|rocko|shelley|sandy|flo|eddy|reed/i.test(one.name) ? 6 : 0);
  return english.sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Says one line, then calls `done`, even in a browser that never says it has finished. Returns a way to stop it, after which `done` isn't called. */
export function say(text: string, done: () => void): () => void {
  const words = new SpeechSynthesisUtterance(spoken(text));
  const chosen = voice();
  if (chosen) words.voice = chosen;
  words.lang = chosen?.lang ?? 'en-GB';
  words.rate = 0.98;
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(late);
    done();
  };
  const late = setTimeout(finish, (saysFor(text) * 2 + 3) * 1000);
  words.onend = finish;
  words.onerror = finish;
  window.speechSynthesis.speak(words);
  return () => {
    over = true;
    clearTimeout(late);
    window.speechSynthesis.cancel();
  };
}
