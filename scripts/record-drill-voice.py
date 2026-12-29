"""Records the ready-made drills in a natural voice, for the speaker button on a drill. Run it after changing a drill's words.

It uses Kokoro (Apache 2.0, free), which runs on your own computer. Set up once:
  pip install kokoro-onnx soundfile
  and download kokoro-v1.0.onnx and voices-v1.0.bin from
  https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
Then: python scripts/record-drill-voice.py <folder with those two files>     (needs bun and ffmpeg)

Only new lines are recorded, and recordings no longer used are removed. To change the voice, change VOICE in drill-voice.ts.
"""
import json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import soundfile
from kokoro_onnx import Kokoro

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
said = json.loads(subprocess.check_output(["bun", "scripts/drill-voice-lines.ts"], cwd=root))
folder = os.path.join(root, "public", "drill-voice", said["voice"])
os.makedirs(folder, exist_ok=True)
have = {name[:-4] for name in os.listdir(folder)}
for old in have - said["clips"].keys():
    os.remove(os.path.join(folder, old + ".mp3"))

kokoro = Kokoro(os.path.join(sys.argv[1], "kokoro-v1.0.onnx"), os.path.join(sys.argv[1], "voices-v1.0.bin"))
missing = sorted(said["clips"].keys() - have)


def record(clip):
    sound, rate = kokoro.create(said["clips"][clip], voice=said["voice"], speed=1.0, lang="en-gb")
    sound = np.concatenate([sound, np.zeros(int(rate * 0.25), dtype=sound.dtype)])
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        soundfile.write(wav.name, sound, rate)
        level = "loudnorm=I=-16:TP=-1.5:LRA=11"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav.name, "-af", level, "-ar", "24000", "-ac", "1", "-b:a", "48k", os.path.join(folder, clip + ".mp3")], check=True)


with ThreadPoolExecutor(2) as pool:
    list(pool.map(record, missing))

listed = f'''// Written by scripts/record-drill-voice.py: the recordings in public/drill-voice. The same file is in src/lib and expo/lib.
export const RECORDED: ReadonlySet<string> = new Set("{" ".join(sorted(said["clips"]))}".split(" "));
'''
for place in ("src", "expo"):
    with open(os.path.join(root, place, "lib", "drill-voice-clips.ts"), "w") as out:
        out.write(listed)
print(f"{len(missing)} recorded, {len(said['clips'])} in all")
