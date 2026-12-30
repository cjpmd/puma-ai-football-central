// Puts the app's own drill and tactic drawing into the front page, which is served without the app.
// Run `bun scripts/gen-front-page.ts` after changing how drills or tactics are drawn, or the ready-made tactics.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const page = join(root, "src/site/front-page.html");
const [START, END] = ["/* app drawing: start */", "/* app drawing: end */"];

const folder = await mkdtemp(join(tmpdir(), "front-page-"));
const entry = join(folder, "entry.ts");
const lib = (name: string) => JSON.stringify(join(root, "src/lib", name));
await Bun.write(
  entry,
  `import { canMove, pathsOf, playerCount, playingTime, spotsAfter, spotsAt, tokenSize } from ${lib("drill-board.ts")};
import { cameraFor, drawingOrder, itemMarks, mineMarks, nameMarks, ON_END, pathMarks, pitchMarks } from ${lib("drill-scene.ts")};
import { buildTactic, dress, lineOf, READY, readyFor } from ${lib("tactics.ts")};
Object.assign(globalThis, {
  Drill: { canMove, pathsOf, playerCount, playingTime, spotsAfter, spotsAt, tokenSize, cameraFor, drawingOrder, itemMarks, mineMarks, nameMarks, ON_END, pathMarks, pitchMarks },
  Tactics: { buildTactic, dress, lineOf, READY, readyFor },
});`,
);
const built = await Bun.build({ entrypoints: [entry], target: "browser", format: "iife", tsconfig: join(root, "tsconfig.json"), minify: { whitespace: true, syntax: true, identifiers: false } } as Parameters<typeof Bun.build>[0]);
await rm(folder, { recursive: true });
if (!built.success) throw new AggregateError(built.logs, "The drawing code didn't build");
const code = (await built.outputs[0]!.text()).trim().replaceAll("</script", "<\\/script");
const now = await Bun.file(page).text();
const [from, to] = [now.indexOf(START), now.indexOf(END)];
if (from < 0 || to < from) throw new Error("The markers are missing from the front page");
await Bun.write(page, `${now.slice(0, from + START.length)}\n${code}\n${now.slice(to)}`);
console.log(`front page drawing: ${Math.round(code.length / 1024)} KB`);
