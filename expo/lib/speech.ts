import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from "expo-audio";
import * as Speech from "expo-speech";

import { clipPath, isRecorded, type Line, saysFor, spoken } from "@/lib/drill-voice";
import { apiBaseUrl, isBackendAvailable } from "@/lib/lovable-api";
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
const sayItself: Say = (text, done) => {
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

let player: AudioPlayer | null = null;

/** Plays the recording of a line from the website. If it can't be fetched, the phone says it instead. */
const playClip: Say = (text, done) => {
  const audio = (player ??= createAudioPlayer(null));
  let over = false;
  let stopVoice: (() => void) | null = null;
  // A player can still report the end of the line before this one, so wait until this one is under way.
  let started = false;
  const finish = () => {
    if (over) return;
    tidy();
    done();
  };
  const instead = () => {
    if (over || stopVoice) return;
    clearTimeout(late);
    audio.pause();
    stopVoice = sayItself(text, finish);
  };
  // If nothing has been heard after a few seconds, the connection isn't up to it.
  const late = setTimeout(instead, 5000);
  const listener = audio.addListener("playbackStatusUpdate", (status) => {
    if (status.playing && !status.didJustFinish && !started) {
      started = true;
      clearTimeout(late);
      last = setTimeout(finish, (saysFor(text) * 2 + 3) * 1000);
    }
    if (started && status.didJustFinish) finish();
  });
  let last: ReturnType<typeof setTimeout> | undefined;
  const tidy = () => {
    over = true;
    clearTimeout(late);
    clearTimeout(last);
    listener.remove();
  };
  audio.replace({ uri: apiBaseUrl() + clipPath(text) });
  audio.play();
  return () => {
    tidy();
    audio.pause();
    stopVoice?.();
  };
};

/** How to say a drill's lines: with the recorded voice if they have all been recorded, or the phone's own. */
export function sayerFor(lines: Line[]): Say {
  if (!isRecorded(lines) || !isBackendAvailable()) return sayItself;
  return (text, done) => {
    // Someone who taps the speaker wants to hear it, even with the phone on silent.
    void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "duckOthers" }).catch(() => {});
    return playClip(text, done);
  };
}
