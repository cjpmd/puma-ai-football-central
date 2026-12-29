import { clipPath, isRecorded, type Line, saysFor, spoken } from '@/lib/drill-voice';
import type { Say } from '@/lib/use-narration';

/** Whether this browser has a voice of its own. */
const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

/** The most natural British voice there is, then any English one. Names are those of the better voices on each system. */
function voice(): SpeechSynthesisVoice | null {
  const english = window.speechSynthesis.getVoices().filter((one) => /^en/i.test(one.lang));
  const score = (one: SpeechSynthesisVoice) =>
    (/^en[-_]GB/i.test(one.lang) ? 4 : 0) + (/natural|premium|enhanced|neural/i.test(one.name) ? 3 : 0) + (/google|siri|serena|daniel|kate|sonia|ryan|libby/i.test(one.name) ? 2 : 0) - (/compact|eloquence|grandma|grandpa|rocko|shelley|sandy|flo|eddy|reed/i.test(one.name) ? 6 : 0);
  return english.sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Says one line, then calls `done`, even in a browser that never says it has finished. Returns a way to stop it, after which `done` isn't called. */
function sayItself(text: string, done: () => void): () => void {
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

/** Phones only let sound start by itself on a player that a tap has already started, so one player says every line. */
let player: HTMLAudioElement | null = null;

/** Plays the recording of a line. If it can't be fetched, the browser says it instead. */
function playClip(text: string, done: () => void): () => void {
  const audio = (player ??= new Audio());
  let over = false;
  let stopVoice: (() => void) | null = null;
  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(late);
    done();
  };
  const instead = () => {
    if (over || stopVoice) return;
    clearTimeout(late);
    audio.pause();
    if (canSpeak()) stopVoice = sayItself(text, finish);
    else finish();
  };
  const late = setTimeout(instead, (saysFor(text) * 2 + 6) * 1000);
  audio.onended = finish;
  audio.onerror = instead;
  audio.src = clipPath(text);
  audio.play().catch(instead);
  return () => {
    over = true;
    clearTimeout(late);
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    stopVoice?.();
  };
}

/** How to say a drill's lines: with the recorded voice if they have all been recorded, or the browser's own. Null if it can't be done. */
export function sayerFor(lines: Line[]): Say | null {
  if (!isRecorded(lines)) return canSpeak() ? sayItself : null;
  return (text, done) => {
    // Fetch the next one now, so there's no wait between lines.
    const next = lines[lines.findIndex((line) => line.text === text) + 1];
    if (next?.text) void fetch(clipPath(next.text)).catch(() => {});
    return playClip(text, done);
  };
}
