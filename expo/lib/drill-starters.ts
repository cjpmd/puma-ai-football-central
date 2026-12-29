// Ready-made drills to start from in the builder. Written for Origin, not taken from anyone's library: the ideas are the
// common ones coaches share, the drawings and the words are ours. No heading anywhere, because young players' heading
// practice is limited. A qualified coach should read them before a club relies on them.
// The website and the phone app offer the same ones: src/lib/drill-starters.ts and expo/lib/drill-starters.ts are the same
// file, and a test fails when they differ.
import { type BoardItem, COLOURS, distance, type DrillBoard, emptyBoard, type Move, spotsAfter, STARTERS } from "./drill-board";

export const TOPICS = ["Ball skills", "Warm-up", "1 v 1 and 2 v 1", "Keeping the ball", "Finishing", "Defending", "Building up", "Winning it back", "Small games", "Keepers", "Set pieces"] as const;
export const FORMATS = ["4-a-side", "5-a-side", "7-a-side", "9-a-side", "11-a-side"] as const;
export const AGE_BANDS = [
  { name: "7 and under", from: 5, to: 7 },
  { name: "8 to 11", from: 8, to: 11 },
  { name: "12 to 15", from: 12, to: 15 },
  { name: "16 to adult", from: 16, to: 99 },
] as const;

type Format = (typeof FORMATS)[number];

export interface StarterDrill {
  name: string;
  topic: (typeof TOPICS)[number];
  /** Youngest and oldest; 99 is adults. */
  ages: [number, number];
  formats: Format[];
  minutes: number;
  words: { description: string; practice_design: string; how_to_play: string; coach_tips: string[]; variations: string[] };
  /** What to bring besides what is counted from the drawing, such as cones for the corners of the area. */
  bring: string[];
  board: () => DrillBoard;
}

export interface StarterFilter {
  age: string | null;
  format: string | null;
  topic: string | null;
}

/** The ready-made drills that fit everything chosen; what isn't chosen doesn't matter. */
export function startersFor({ age, format, topic }: StarterFilter): StarterDrill[] {
  const band = AGE_BANDS.find((one) => one.name === age);
  return STARTER_DRILLS.filter((drill) => (!topic || drill.topic === topic) && (!format || (drill.formats as string[]).includes(format)) && (!band || (drill.ages[0] <= band.to && drill.ages[1] >= band.from)));
}

const plain = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * The drill in the library that already has this name, when a coach's drill may not take it: the one it was made from,
 * or any ready-made one. Their own drill keeps its name. Capitals and spaces don't make a name new.
 */
export function nameTaken(name: string, from: { name: string; mine: boolean } | null = null): string | null {
  const same = (other: string) => plain(other) === plain(name);
  if (from && same(from.name)) return from.mine ? null : from.name;
  return STARTER_DRILLS.find((drill) => same(drill.name))?.name ?? null;
}
export const takenMessage = (taken: string) => `"${taken}" is already in the library, and stays as it is. Give yours a new name.`;

export const agesOf = ({ ages: [from, to] }: Pick<StarterDrill, "ages">) => (to >= 99 ? `Ages ${from} to adult` : `Ages ${from} to ${to}`);

interface Sketch {
  size: [number, number];
  half?: true;
  /** Players of each team, as "number:x,y". */
  a: string;
  b?: string;
  n?: string;
  k?: string;
  /** Who has a ball, or where one lies. They are called o1, o2 and so on. */
  balls: string;
  gear?: string[];
  /** What happens, then where people finish ("a1>8,4", or "a1>8,4~2" on a curve) and who gets a ball ("o1>a2"). */
  steps: [string, string][];
}

const pair = (text: string) => text.split(",").map(Number) as [number, number];
const named = (name: string) => COLOURS[["blue", "red", "yellow", "green", "orange"].indexOf(name)]!;

function gearOf(text: string, index: number): BoardItem {
  const [kind = "", ...rest] = text.split(" ");
  const [x, y] = pair(rest[rest.length - 1]!);
  const at = { id: `g${index}`, x, y };
  switch (kind) {
    case "area": {
      const [colour = "", size = "", edge = ""] = rest;
      const [w, h] = size.split("x").map(Number) as [number, number];
      return { ...at, kind, w, h, colour: named(colour), cones: edge === "cones" };
    }
    case "line": {
      const [to = ""] = rest;
      const [ex, ey] = pair(to);
      return { ...at, kind, dx: ex - x, dy: ey - y, colour: "#ffffff", dotted: true };
    }
    case "cone":
      return { ...at, kind, colour: named(rest[0]!) };
    case "goal":
      return { ...at, kind, size: rest[0] as "small" | "youth" | "full", turn: Number(rest[1]) };
    case "ladder":
      return { ...at, kind, turn: Number(rest[0]) };
    default:
      return { ...at, kind: kind as "mannequin" | "pole" | "coach" };
  }
}

/** Turns the short notes below into a drawing. Each move lasts as long as its longest run or pass would take players of that age. */
function draw(sketch: Sketch, oldest: number): DrillBoard {
  const [w, h] = sketch.size;
  const sides = (["a", "b", "n", "k"] as const).flatMap((side, team) =>
    (sketch[side] ?? "").split(" ").filter(Boolean).map((text): BoardItem => {
      const [number = "", at = ""] = text.split(":");
      const [x, y] = pair(at);
      return { id: side + number, kind: "player", team, number: Number(number), x, y };
    }),
  );
  const balls = sketch.balls.split(" ").map((text, index): BoardItem => {
    const holder = sides.find((one) => one.id === text);
    const [x, y] = holder ? [holder.x, holder.y] : pair(text);
    return { id: `o${index + 1}`, kind: "ball", x, y, ...(holder ? { on: text } : {}) };
  });
  let board: DrillBoard = { ...emptyBoard(w, h), pitch: { w, h, lines: sketch.half ? "half" : "none", grid: false }, items: [...(sketch.gear ?? []).map(gearOf), ...sides, ...balls] };
  for (const [index, [note, text]] of sketch.steps.entries()) {
    const before = spotsAfter(board, index);
    const wanted = text.split(" ").map((one) => one.split(">") as [string, string]);
    const moves: Record<string, Move> = {};
    for (const [key, to] of wanted) {
      if (/^[a-z]/.test(to)) continue;
      const [at = "", bend] = to.split("~");
      const [x, y] = pair(at);
      moves[key] = { x, y, ...(bend ? { bend: Number(bend) } : {}) };
    }
    for (const [key, to] of wanted) {
      if (!/^[a-z]/.test(to)) continue;
      const { x, y } = moves[to] ?? before[to]!;
      moves[key] = { x, y, on: to };
    }
    const seconds = Object.entries(moves).map(([key, move]) => distance(before[key]!, move) / (key.startsWith("o") ? (oldest < 12 ? 8 : 12) : oldest < 12 ? 3.5 : 4.8));
    board = { ...board, steps: [...board.steps, { id: `s${index + 1}`, seconds: Math.round(Math.max(1, ...seconds) * 10) / 10, note, moves }] };
  }
  return board;
}

type Words = [description: string, setUp: string, howToPlay: string, points: string[], versions: string[]];

/** Things the set-up needs that aren't drawn as things. Half-pitch drills use the pitch's own lines. */
const BRING: Record<string, string[]> = {
  "Treasure islands": ["16 cones in four colours, 4 for each island"],
  "Cross the river": ["8 cones: 4 for the corners, 4 for the river"],
  "Y passing pattern": ["4 cones, one for each station"],
  "Quick feet, first touch, finish": ["Spare balls for the server", "8 flat cones if you have no ladder"],
  "1 v 1 to two gates": ["4 more cones for the corners", "Spare balls"],
  "2 v 1 to goal": ["4 cones for the corners", "Spare balls"],
  "Turn and finish": ["4 cones for the corners", "Spare balls for the server"],
  "4 v 4 with two end players": ["4 cones for the corners", "Spare balls"],
  "Play through the middle": ["8 cones to mark the three zones", "Spare balls"],
  "Switch it: four small goals": ["4 cones for the corners", "Spare balls"],
  "Shoot, turn, shoot again": ["Spare balls for the server"],
  "Pass, overlap and finish": ["4 more cones for the corners", "Spare balls at the first cone"],
  "Cut it back": ["Spare balls for the passer"],
  "3 v 2 to goal": ["Spare balls at the halfway line"],
  "Guard the castle": ["4 cones for the square"],
  "Press and cover, 2 v 2": ["4 cones for the corners", "Spare balls"],
  "Back four: slide together": ["Spare balls"],
  "Build from the keeper, 7-a-side": ["6 cones: 4 for the corners, 2 for the line", "Spare balls for the keeper"],
  "Build-up from a goal kick, 11-a-side": ["2 cones for the line to reach", "Spare balls for the keeper"],
  "Double passing circuit": ["Spare balls at both starts"],
  "Win it and go, 4 v 4": ["6 cones: 4 for the corners, 2 for halfway", "Spare balls"],
  "Press the full back": ["Spare balls for the keeper"],
  "3 v 3 with four goals": ["4 cones for the corners", "Spare balls"],
  "End-zone game, 5 v 5": ["8 cones: 4 for the corners, 4 for the end zones", "Spare balls"],
  "Keeper: set, save, throw": ["Spare balls for the server"],
  "Short corner": ["Spare balls at the corner"],
  "Give-and-go lane": ["A ball for each pair"],
  "Break out and finish": ["4 cones for the corners", "Spare balls by the square"],
  "Free player in the middle, 4 v 4 + 3": ["4 cones for the corners", "Spare balls at both ends"],
  "Low cross, three runs": ["Spare balls for the passer"],
  "Lay it off, 4 v 4 with target players": ["4 cones for the corners", "Spare balls in both goals"],
  "Attack the box with outside help": ["6 cones: 4 for the corners, 2 for the line", "Spare balls at the start"],
  "Waves, end to end": ["6 cones: 4 for the corners, 2 for halfway", "Spare balls in both goals"],
  "Winner stays on": ["4 cones for the corners", "Spare balls beside each goal"],
  "Keeper starts the counter": ["4 cones for the corners", "Spare balls for the server"],
  "Throw-in: lose your marker": ["Spare balls on the touchline"],
  "Wide free kick: down the side": ["Spare balls at the free kick"],
};

const drill = (name: string, topic: StarterDrill["topic"], ages: [number, number], formats: Format[], minutes: number, sketch: Sketch | (() => DrillBoard), [description, practice_design, how_to_play, coach_tips, variations]: Words): StarterDrill => ({
  name, topic, ages, formats, minutes,
  words: { description, practice_design, how_to_play, coach_tips, variations },
  bring: BRING[name] ?? [],
  board: typeof sketch === "function" ? sketch : () => draw(sketch, ages[1]),
});

const from = (name: string) => STARTERS.find((one) => one.name === name)!.board;

export const STARTER_DRILLS: StarterDrill[] = [
  /* ---------- ball skills ---------- */
  drill("Treasure islands", "Ball skills", [5, 7], ["4-a-side"], 8, {
    size: [24, 18], a: "1:8,8 2:12,5 3:16,7 4:8,12 5:12,13 6:16,12", balls: "a1 a2 a3 a4 a5 a6",
    gear: ["area red 5x5 1,1", "area blue 5x5 18,1", "area yellow 5x5 1,12", "area green 5x5 18,12", "coach 12,17"],
    steps: [
      ["Everyone sails their ball round the sea, looking for space.", "a1>10,6 a2>15,3 a3>14,9 a4>8,9 a5>9,14 a6>13,12"],
      ["The coach shouts two islands: red and green!", "a1>4.5,2.5 a2>2.5,4.5 a4>4.8,5 a3>19.5,13.5 a5>19.5,16 a6>22,14.5"],
      ["Back out to sea, with a new way to move the ball.", "a1>9,4 a2>7,8 a4>10,10 a3>15,9 a5>13,14 a6>17,12"],
    ],
  }, ["Lots of touches, turning and looking up, inside a story.", "A 24 × 18 m sea with a coloured island in each corner. One ball each.", "Players dribble anywhere in the sea.\nThe coach calls one or two islands and everyone dribbles there and stops the ball dead.\nBack out to sea, and call again.", ["Little touches, so the ball stays close.", "Look up for a gap before you go.", "Stop it with the bottom of your foot."], ["Easier: call one island and give them longer.", "Harder: only the weaker foot, or do a turn before leaving the island.", "More fun: the coach is a pirate who tries to touch the balls."]]),

  drill("Cross the river", "Ball skills", [5, 9], ["4-a-side", "5-a-side"], 10, {
    size: [24, 16], a: "1:3,3 2:3,8 3:3,13", b: "1:11,5 2:13,11", balls: "a1 a2 a3", gear: ["area blue 6x16 9,0"],
    steps: [
      ["Dribble up to the bank and look for a gap.", "a1>7,2.5 a2>7.5,8 a3>7,13"],
      ["Go! The two crocodiles can only move in the river.", "a1>16.5,1.8 a3>16.5,14 a2>12.3,7.9 b1>11.5,4.2 b2>13,11"],
      ["Everyone across. Stop the ball on the far bank.", "a1>21,3 a2>21,8 a3>21,13"],
    ],
  }, ["Dribbling past someone, and choosing when to go.", "24 × 16 m, with a 6 m river across the middle. A ball for each player. Two crocodiles without a ball stay in the river.", "Dribblers try to reach the other bank with the ball.\nA crocodile who wins a ball swaps places with that player.\nOnce everyone is over, come back the other way.", ["Wait for the gap, then be quick.", "Move the crocodile one way and go the other.", "Keep your body between them and the ball."], ["Easier: one crocodile, or a wider river.", "Harder: three crocodiles, or 10 seconds to cross.", "For older players: cross in pairs with one ball."]]),

  drill("Gate hunters", "Ball skills", [6, 11], ["4-a-side", "5-a-side", "7-a-side"], 10, {
    size: [26, 20], a: "1:3,6 2:14,6 3:23.5,7 4:9,17.5", balls: "a1 a2 a3 a4",
    gear: ["cone red 5,5", "cone red 5,7", "cone blue 13,3", "cone blue 15,3", "cone yellow 21,6", "cone yellow 21,8", "cone orange 8,15", "cone orange 10,15", "cone green 17,14", "cone green 17,16"],
    steps: [
      ["Dribble through the nearest gate. One point.", "a1>8,6 a2>14,1 a3>19,7 a4>9,12"],
      ["Head up: which gate is free?", "a1>14,14.5 a2>20,3 a3>11,8 a4>4,9.5"],
      ["Never the same gate twice in a row.", "a1>20,15.5 a2>24,4 a3>2,5.3 a4>4,14"],
    ],
  }, ["Dribbling with your head up, and changing direction.", "Scatter a gate for every player, plus one or two spare. Each gate is two cones 2 m apart.", "Score by dribbling through a gate under control.\nNot the same gate twice in a row.\nPlay for 60 seconds, then try to beat your own score.", ["Glance up every few touches.", "Slow down into the gate, speed up out of it.", "If a gate is busy, turn and find another."], ["Easier: wider gates.", "Harder: weaker foot only, or a turn inside the gate.", "In pairs: score by passing through a gate to your partner."]]),

  /* ---------- warm-ups ---------- */
  drill("Follow your pass", "Warm-up", [9, 99], ["7-a-side", "9-a-side", "11-a-side"], 8, {
    size: [18, 16], a: "1:3,2 2:15,2 3:15,14 4:3,14 5:1,4", balls: "a1", gear: ["area orange 12x12 cones 3,2"],
    steps: [
      ["1 passes to 2 and follows it.", "o1>a2 a1>12.6,3 a5>3,2"],
      ["2 takes it across their body and passes on.", "o1>a3 a2>14.5,11.4 a1>15,2"],
      ["Same again: pass, then move.", "o1>a4 a3>5.6,13.6 a2>15,14"],
      ["Back to the start, where 5 is waiting.", "o1>a5 a4>3,4.8 a3>3,14"],
    ],
  }, ["A gentle start that wakes up first touch and passing.", "A 12 m square with a player on each cone and one more at the start. One ball for five players.", "Pass to the next cone and jog after your pass.\nReceive on the foot furthest from the passer.\nChange direction every two minutes.", ["Be side-on before the ball comes.", "Pass to the foot they will play with next.", "Say what you want: \"turn\", \"set\" or \"time\"."], ["Easier: take two or three touches.", "Harder: one touch, or a second ball once it is smooth.", "Livelier: sprint the last 3 m to the next cone."]]),

  drill("Y passing pattern", "Warm-up", [11, 99], ["9-a-side", "11-a-side"], 10, {
    size: [26, 16], a: "1:3,8 2:11,8 3:22,3 4:22,13", balls: "a1", gear: ["mannequin 13.5,8"],
    steps: [
      ["2 comes short and gets it from 1.", "a2>8.5,8 o1>a2"],
      ["2 sets it back.", "a1>4.5,9 o1>a1"],
      ["1 goes long to 3, and 2 spins round the mannequin.", "o1>a3 a3>19,4 a2>14,10.8~-1"],
      ["3 sets it to 2, the third player.", "a2>17,8 o1>a2"],
      ["2 plays wide to 4. Next time, go the other side.", "o1>a4"],
    ],
  }, ["Timing of runs, and setting the ball for a third player.", "Four stations in a Y, with a mannequin behind the middle player. Put two players at the first station to keep it flowing.", "Play the pattern to one side, then the other.\nMove on one station after each pass.\n4 dribbles back to the start.", ["Come short late and fast, not early and slow.", "Set the ball softly, so it can be hit first time.", "Start the spin as soon as you have set it."], ["Easier: take two touches everywhere.", "Harder: one touch for the set and the final pass.", "Game-like: a passive defender in place of the mannequin."]]),

  drill("Quick feet, first touch, finish", "Warm-up", [9, 15], ["5-a-side", "7-a-side", "9-a-side"], 10, {
    size: [26, 16], a: "1:4,5 2:15,13 3:2,8", k: "1:23,8", balls: "a2", gear: ["ladder 0 8,5", "goal youth 180 25.5,8"],
    steps: [
      ["1 goes through the ladder on light feet.", "a1>11.5,5"],
      ["2 passes into the space in front of 1.", "a1>16,6.5 o1>a1"],
      ["Two touches at most, then finish.", "o1>25.5,6.6 k1>23,7.8"],
    ],
  }, ["Raises the pulse and ends with a shot.", "A ladder, a server with the balls, and a goal with a keeper. No ladder? Use eight flat cones.", "Go through the ladder, run on to the pass and finish.\nThe shooter becomes the server, and the server joins the line.\nSwap sides halfway.", ["Light and quick through the ladder, with arms working.", "First touch out of your feet, towards goal.", "Pick your corner, then watch the ball."], ["Easier: no keeper.", "Harder: finish first time.", "Competitive: two lines race to the same ball."]]),

  drill("Give-and-go lane", "Warm-up", [9, 99], ["5-a-side", "7-a-side", "9-a-side", "11-a-side"], 8, {
    size: [28, 14], a: "1:2.5,4 2:2.5,11", balls: "a1", gear: ["mannequin 10,5", "mannequin 17,9.5", "cone blue 1,4", "cone blue 1,11", "cone blue 27,4", "cone blue 27,11"],
    steps: [
      ["1 dribbles at the first mannequin while 2 keeps level.", "a1>6.5,4.5 a2>7.5,10.5"],
      ["Give it to 2...", "o1>a2"],
      ["...and go round the back to get it again.", "a1>13.5,4.6~-1.6 o1>a1 a2>11,11"],
      ["Now 2 gives and goes. First, 1 plays it over.", "o1>a2 a2>13,10"],
      ["Quick pass inside, and 2 runs round the outside.", "a1>17,4 o1>a1 a2>15.5,12.6"],
      ["Return it into 2's run.", "a2>21,10.5 o1>a2 a1>21,4"],
      ["Out over the line, and the next pair are already going.", "a1>25.5,4 a2>25.5,10.8"],
    ],
  }, ["Give-and-go passes at a jog, then at match speed.", "A 28 × 14 m lane with two mannequins. Pairs wait at one end with a ball. Set up two lanes for a full squad.", "Work up the lane as a pair, with a give-and-go round each mannequin.\nJog back down the outside and swap sides.\nTwo minutes gently, then build up to full speed.", ["Pass, then move straight away. Don't watch it.", "Return the ball in front of your partner.", "Go close to the mannequin, so a real defender couldn't turn."], ["Easier: two or three touches, and walk the first go.", "Harder: one touch for every return pass.", "Livelier: two lanes race, best of five."]]),

  /* ---------- 1 v 1 and 2 v 1 ---------- */
  drill("1 v 1 to two gates", "1 v 1 and 2 v 1", [7, 13], ["4-a-side", "5-a-side", "7-a-side"], 12, {
    size: [18, 12], a: "1:3,6", b: "1:13,6", balls: "b1", gear: ["cone red 17,1.5", "cone red 17,4", "cone blue 17,8", "cone blue 17,10.5"],
    steps: [
      ["The defender passes in, and it's live.", "o1>a1"],
      ["Attack at speed, towards one gate.", "a1>9,4 b1>11.5,4.6"],
      ["Slow down, move the defender, then change direction.", "a1>11.5,8~0.6 b1>13.2,6"],
      ["Accelerate through the other gate.", "a1>17,9.3 b1>15.4,7.4"],
    ],
  }, ["Beating a defender with a change of direction and speed.", "An 18 × 12 m pitch with two gates behind the defender. Set up several, so nobody waits long.", "The defender passes to the attacker and closes down.\nThe attacker scores by dribbling through either gate.\nIf the defender wins it, they dribble over the attacker's line.\nSwap roles each time.", ["Run at the defender, not away from them.", "Sell one gate, then go to the other.", "Defenders: arrive quickly, then slow down and stay side-on."], ["Easier: move the gates further apart.", "Harder: six seconds to score.", "Next step: make it 2 v 2 on a wider pitch."]]),

  drill("2 v 1 to goal", "1 v 1 and 2 v 1", [8, 13], ["5-a-side", "7-a-side", "9-a-side"], 12, {
    size: [28, 18], a: "1:4,6 2:4,13", b: "1:16,9", k: "1:25,9", balls: "a1", gear: ["goal youth 180 27.5,9"],
    steps: [
      ["1 drives at the defender. 2 stays wide.", "a1>12,6.5 a2>12,13.5 b1>14.8,7.6"],
      ["The defender steps out, so pass.", "a2>18.5,12.5 o1>a2 b1>14.8,8.6"],
      ["Finish early, low into the corner.", "o1>27.5,10.9 k1>25,9"],
    ],
  }, ["Making the most of an extra player: when to pass and when to keep it.", "28 × 18 m with a goal and keeper. Attackers in pairs. Defenders take turns.", "The pair attack the goal against one defender.\nIf the defender commits to the ball, pass. If they drop off, shoot.\nThe defender scores by dribbling out over the attackers' line.", ["Make the defender decide.", "Stay wide enough that one defender can't cover both of you.", "Pass in front of your partner, not behind."], ["Easier: the defender starts further back.", "Harder: a second defender chases from behind.", "Next step: 3 v 2 with offside."]]),

  drill("Turn and finish", "1 v 1 and 2 v 1", [12, 99], ["9-a-side", "11-a-side"], 12, {
    size: [30, 20], a: "8:5,10 9:16,10", b: "4:18.8,10", k: "1:27,10", balls: "a8", gear: ["goal youth 180 29.5,10"],
    steps: [
      ["9 comes short. The defender follows.", "a9>12.5,8.5 b4>15.2,9"],
      ["8 passes into the foot away from the defender.", "o1>a9"],
      ["Roll the defender and drive at goal.", "a9>20,5~-1.2 b4>20,7.8 k1>27,8.2"],
      ["Shoot across the keeper.", "o1>29.5,11.4"],
    ],
  }, ["A striker receiving with a defender tight behind them.", "30 × 20 m with a goal and keeper. One server, one striker and one defender.", "The striker moves short to receive.\nTurn if the defender is too tight or too far away. Set it back to the server if neither is on.\nPlay on until there is a shot or the defender clears it.", ["Move away first, then come short.", "Feel where the defender is before the ball arrives.", "Use your arm for balance, never to push."], ["Easier: the defender starts 3 m away.", "Harder: two touches to turn, one to shoot.", "Next step: a second attacker runs beyond."]]),

  /* ---------- keeping the ball ---------- */
  drill("First rondo, 4 v 1", "Keeping the ball", [8, 12], ["5-a-side", "7-a-side"], 10, {
    size: [14, 14], a: "1:2,7 2:7,2 3:12,7 4:7,12", b: "1:7,7", balls: "a1", gear: ["area orange 10x10 cones 2,2"],
    steps: [
      ["Pass round the outside.", "o1>a2 b1>5.4,4.6"],
      ["Slide along your side to help.", "o1>a3 b1>9,4.8 a1>2,5.5 a4>8.6,12"],
      ["Always two passes to choose from.", "o1>a4 b1>9.6,9 a2>5.5,2"],
    ],
  }, ["A first rondo: pass, move to help, keep it.", "A 10 m square with a player on each side and one defender in the middle.", "The four outside keep the ball.\nMove along your own side to give an angle.\nWhoever loses it swaps with the defender. Swap after a minute anyway.", ["Move as soon as you have passed.", "Stand where the defender isn't blocking you.", "Firm passes along the ground."], ["Easier: a 12 m square, or the defender walks.", "Harder: two touches.", "Next step: 5 v 2."]]),

  drill("Rondo, 5 v 2", "Keeping the ball", [10, 99], ["7-a-side", "9-a-side", "11-a-side"], 12, from("Rondo, 5 v 2"), ["Quick passing round two defenders, and passes that split them.", "A 12 m square with five players on the edge and two defenders inside.", "The outside players keep the ball.\nA pass between the two defenders is worth two points.\nWhen it is lost, the last two to touch it go in.", ["Open up so you can see both defenders.", "Draw them in with short passes, then find the far side.", "Defenders: one presses, the other covers the gap."], ["Easier: a bigger square, or three touches.", "Harder: one or two touches.", "Winning it back: defenders score by dribbling out."]]),

  drill("Two-square rondo", "Keeping the ball", [12, 99], ["9-a-side", "11-a-side"], 15, {
    size: [30, 16], a: "1:2,8 2:7,3 3:12,8 4:7,13", b: "1:6,6.8 2:8.6,9.4", n: "1:18,8 2:23,3 3:28,8 4:23,13", balls: "a1", gear: ["area blue 10x10 cones 2,3", "area yellow 10x10 cones 18,3"],
    steps: [
      ["Blue draw both defenders in.", "o1>a2 b1>6.2,5.2"],
      ["Find the player nearest the other square.", "o1>a3 b2>9.8,8.6"],
      ["Switch it across.", "o1>n1"],
      ["The defenders sprint over and it starts again.", "o1>n2 b1>19.8,6 b2>22,8.6"],
    ],
  }, ["Attracting defenders, then playing away from them.", "Two 10 m squares with a 6 m gap. Four players on each, and two defenders.", "Make four passes in one square, then switch to the other.\nBoth defenders run across and press again.\nIf they win it, they swap with the two who lost it.", ["Know your way out before the ball comes.", "Pass across the gap firmly and along the ground.", "The far square: get ready while the ball travels."], ["Easier: switch whenever you like.", "Harder: switch within six passes, two touches each.", "Tougher to defend: a third defender waits in the gap."]]),

  drill("4 v 4 with two end players", "Keeping the ball", [11, 99], ["7-a-side", "9-a-side", "11-a-side"], 16, {
    size: [36, 24], a: "1:9,6 2:9,18 3:19,5 4:20,19", b: "1:13,8 2:13,16 3:24,9 4:26,15", n: "1:1,12 2:35,12", balls: "n1",
    steps: [
      ["Start from one end player.", "o1>a1 b1>11.4,8"],
      ["Pressed? Go across.", "o1>a2 b2>11.6,16"],
      ["Now forward, past the press.", "a4>22,20.5 o1>a4 b4>25.4,18"],
      ["Reach the far end player for a point.", "o1>n2"],
    ],
  }, ["Keeping the ball with a purpose: getting it from one end to the other.", "36 × 24 m. Two teams of four, and a neutral at each end who plays for whoever has the ball.", "Take the ball from one end player to the other for a point.\nKeep it and go back the other way for another.\nEnd players have two touches and can't be tackled.", ["Make the pitch big when you have it, small when you don't.", "Look forward first.", "Support underneath the ball as well as ahead of it."], ["Easier: add a neutral in the middle.", "Harder: three touches for everyone.", "Game-like: swap the end players for goals with keepers."]]),

  drill("Play through the middle", "Keeping the ball", [12, 99], ["9-a-side", "11-a-side"], 16, {
    size: [36, 20], a: "1:5,4 2:5,16 3:9.5,10 4:2,10", b: "1:18,6 2:18,14 3:7,7", n: "1:31,5 2:31,15 3:34,10", balls: "a4", gear: ["line 12,20 12,0", "line 24,20 24,0"],
    steps: [
      ["Keep it in the first zone against one presser.", "o1>a2 b3>5.8,12.4"],
      ["Set it to 3, facing forward.", "o1>a3 b3>7,12.6"],
      ["The gap opens, so split the two in the middle.", "o1>n3"],
      ["One of them follows, and the far zone keeps it.", "o1>n2 b1>28.5,9"],
    ],
  }, ["Seeing and playing the pass that breaks a line.", "36 × 20 m in three zones. Four players at one end, three at the other, two defenders in the middle and one who presses.", "Make at least three passes, then play through the middle zone along the ground.\nOne middle defender follows the ball in and presses. The first presser drops into the middle.\nTen passes through and swap roles.", ["Move the ball to move the defenders.", "Disguise it: look one way, pass the other.", "Receivers: show in the gap, not behind a defender."], ["Easier: one defender in the middle.", "Harder: two-touch, or a time limit.", "Next step: let one player drop into the middle to link."]]),

  drill("Switch it: four small goals", "Keeping the ball", [9, 16], ["7-a-side", "9-a-side"], 16, {
    size: [36, 26], a: "1:10,13 2:15,5 3:15,21 4:23,13", b: "1:17,8.4 2:21.5,8 3:28,6 4:28,14", balls: "a2",
    gear: ["goal small 180 35.5,5", "goal small 180 35.5,21", "goal small 0 0.5,5", "goal small 0 0.5,21"],
    steps: [
      ["This side is crowded. Come back out.", "o1>a1 b1>13.6,10.8"],
      ["Switch to the free side.", "a3>18,21.5 o1>a3 b4>27,16.8"],
      ["Drive into the space.", "a3>27,22 b4>30,19"],
      ["Finish in the open goal.", "o1>35.5,21"],
    ],
  }, ["Spotting where the space is and moving the ball there quickly.", "36 × 26 m with a small goal in each corner. 4 v 4, no keepers.", "Each team attacks the two goals at one end.\nIf one side is blocked, switch to the other.\nA goal straight after a switch counts double.", ["Check your shoulder before you receive.", "Two or three quick passes beat one slow one.", "Stay wide on the far side, even when the ball isn't there."], ["Easier: add a neutral who plays for the team with the ball.", "Harder: score within 10 seconds of a switch.", "For 5-a-side: 3 v 3 on 28 × 20 m."]]),

  drill("Break out and finish", "Keeping the ball", [11, 99], ["7-a-side", "9-a-side", "11-a-side"], 16, {
    size: [44, 26], a: "2:3,13 6:10,6 8:17,13 3:10,20 9:28,10", b: "4:8.5,11.5 5:12,15 6:31,13", k: "1:41,13", balls: "a2", gear: ["area orange 14x14 cones 3,6", "goal youth 180 43.5,13"],
    steps: [
      ["Keep it in the square, four against two.", "o1>a6 b4>8.8,9.2 b5>11.5,13"],
      ["After four passes, the way out is open.", "o1>a8 b5>13.8,14.5"],
      ["Out to the striker, and two players break with it.", "a9>27,9 o1>a9 a8>23,15 a6>20,4 b6>29.6,11.2"],
      ["Set it back to a runner.", "a8>28,18 o1>a8 a6>30,6 b6>31,13.5"],
      ["Drive at the last defender.", "a8>34,18.5 b6>32.8,15.6 a6>35,8"],
      ["Slide it across to the free player.", "a6>38,9.5 o1>a6 k1>41,14.6"],
      ["Tap it in, and start again in the square.", "o1>43.5,11 k1>41.2,13"],
    ],
  }, ["Keeping the ball under pressure, then breaking forward together at the right moment.", "44 × 26 m. A 14 m square at one end, with four against two. A striker and a defender wait outside it, and there's a goal with a keeper.", "Make four passes in the square, then find the striker.\nTwo of the four break out to join in: three against one.\nIf the two win the ball, they dribble out of the square for a point.\nSwap the defenders after three goes.", ["Know where the striker is before the fourth pass.", "Break as the ball travels, one each side.", "Striker: come off the defender, then set it softly."], ["Easier: three passes, or a bigger square.", "Harder: one of the two in the square chases back.", "Next step: six seconds to score once the ball leaves the square."]]),

  drill("Free player in the middle, 4 v 4 + 3", "Keeping the ball", [13, 99], ["9-a-side", "11-a-side"], 18, {
    size: [34, 28], a: "3:9,3 2:9,25 11:25,3 7:25,25", b: "4:12,10 6:12,18 8:22,10 10:22,18", n: "4:2,14 6:17,14 9:32,14", balls: "n4",
    steps: [
      ["Yellow 4 starts it, out to one side.", "o1>a3 b4>9.4,7.4 b6>11,14 b8>20.5,9"],
      ["Yellow 6 slips into the gap behind the press.", "n6>15.5,10.8 o1>n6"],
      ["Turn, and out to the far side.", "o1>a7 b10>23,16"],
      ["Up to the far end. One point.", "o1>n9 b10>25,20.5 b8>25.5,11"],
      ["Keep it, and come back the other way.", "a11>26,4 o1>a11 n6>17,14 b10>23,17"],
    ],
  }, ["Using a spare player between the lines to get from one end to the other.", "34 × 28 m. Blue play down the sides, red play inside. Three yellows play for whoever has the ball: one at each end and one in the middle.", "Move the ball from one end yellow to the other for a point.\nGo through the middle yellow on the way and it's worth two.\nIf red win it, the teams swap jobs straight away: red spread to the sides, blue come inside.", ["Middle player: look over your shoulder, then move where they can't see you.", "Stay wide, so the middle stays open.", "When it's lost, the nearest player presses at once."], ["Easier: make it wider, or give the middle player as many touches as they like.", "Harder: two touches, and one for the yellows.", "Next step: put a goal and keeper at each end."]]),

  /* ---------- finishing ---------- */
  drill("Shoot, turn, shoot again", "Finishing", [8, 13], ["5-a-side", "7-a-side", "9-a-side"], 10, {
    size: [24, 18], a: "1:7,9 2:11,15.5", k: "1:20.8,9", balls: "a1 a2", gear: ["goal youth 180 23.5,9"],
    steps: [
      ["1 pushes the ball out of their feet.", "a1>12.5,8.4"],
      ["First shot, low to one side.", "o1>23.5,7.6 k1>20.8,7.8"],
      ["React! 2 passes in the second ball.", "a1>15,11 o2>a1 k1>20.8,9.4"],
      ["Second shot, early.", "o2>23.5,10.6 k1>20.8,8.8"],
    ],
  }, ["Finishing, then being ready for the next chance.", "A goal with a keeper, a line of shooters and a server at the side with spare balls.", "Dribble a few steps and shoot.\nTurn straight away for a second ball from the server and shoot again.\nShooter becomes server. Swap the server's side halfway.", ["Head steady, strike through the middle of the ball.", "Low and in the corner beats hard and high.", "Don't watch the first shot: move for the second."], ["Easier: a still ball, or no keeper.", "Harder: second shot first time, or with the weaker foot.", "Competitive: two goals, two teams, first to 10."]]),

  drill("Pass, overlap and finish", "Finishing", [11, 99], ["7-a-side", "9-a-side", "11-a-side"], 12, from("Pass, overlap and finish"), ["Combining with a teammate to get someone free for a shot.", "36 × 24 m with a goal and keeper, and a mannequin for the defender. A line of players at each cone.", "6 passes to 10 and overlaps.\n10 dribbles inside, then slides the ball into 6's run.\n6 finishes. The two swap lines.", ["Overlap at full speed, and call for it.", "10: dribble inside to make the space outside.", "Pass so they can shoot without breaking stride."], ["Easier: a longer first dribble, so there's more time.", "Harder: a real defender in place of the mannequin.", "Mix it up: 10 can shoot instead."]]),

  drill("Cut it back", "Finishing", [12, 99], ["9-a-side", "11-a-side"], 15, {
    size: [50, 64], half: true, a: "8:12,42 7:24,57 9:28,30 10:22,20", b: "4:38,36 5:38,25", k: "1:47,32", balls: "a8", gear: ["goal full 180 50,32"],
    steps: [
      ["8 plays it down the side for 7.", "a7>34,60 o1>a7 a9>33,31 a10>25,24"],
      ["7 gets to the byline. 9 runs near post and 10 holds back.", "a7>46,54 a9>43.5,30 a10>34,33 b4>43,40 b5>45,25 k1>47.6,35.6"],
      ["Cut it back behind the defenders.", "o1>a10"],
      ["Side foot, low, into the corner.", "o1>50,29 k1>47,32"],
    ],
  }, ["Getting to the byline and finding the player arriving late.", "Half a pitch. A wide player, a passer, two runners, two defenders and a keeper. Scale it down for 9-a-side.", "Play the wide player in behind.\nOne runner attacks the near post, the other stops near the edge of the box.\nThe wide player pulls it back along the ground.\nSwap sides every five goes.", ["Wide player: look up before the last touch.", "Runners: go late and at different speeds.", "The second runner stops when the defenders keep going."], ["Easier: defenders walk, or start without them.", "Harder: a third defender tracks the late runner.", "Mix it up: play it across the six-yard box instead."]]),

  drill("3 v 2 to goal", "Finishing", [12, 99], ["9-a-side", "11-a-side"], 15, from("3 v 2 to goal"), ["Attacking quickly with an extra player.", "Half a pitch, three attackers, two defenders and a keeper. Groups wait at the halfway line.", "The three attack at speed and must finish within 10 seconds.\nNormal offside.\nIf the defenders win it, they pass into a target on halfway.", ["Run at a defender to pin them.", "Wide players: hold your width until the pass.", "Pass early enough for a first-time shot."], ["Easier: 3 v 1.", "Harder: a third defender chases back.", "Next step: the defenders counter-attack to goals on halfway."]]),

  drill("Low cross, three runs", "Finishing", [11, 99], ["7-a-side", "9-a-side", "11-a-side"], 15, {
    size: [50, 64], half: true, a: "2:16,52 7:26,58 9:27,36 10:24,25 11:28,12", b: "5:40,34", k: "1:47,32", balls: "a2", gear: ["goal full 180 50,32"],
    steps: [
      ["2 plays it down the side for 7.", "a7>36,59 o1>a7 a9>33,37"],
      ["Three runs: near post, far post and the edge of the box.", "a7>43,56.5 a9>42.5,37 a11>42,21 a10>34,30 b5>42.5,32.6 k1>48.4,34.4"],
      ["Low and hard across the goal. 9 lets it run.", "a11>45.5,26 o1>a11 b5>43,31"],
      ["11 arrives on time and side-foots it in.", "o1>50,29.6 k1>48,32"],
    ],
  }, ["Filling the box with three different runs, and a low cross that reaches them.", "Half a pitch. A passer and a winger on one side, three runners in the middle, one defender and a keeper. Scale it down for smaller games.", "The winger crosses along the ground, first or second touch.\nOne runner goes near post, one far post, one stops at the edge of the box.\nSwap runs every go, and swap sides halfway.", ["Runners: wait, then sprint. Too early is worse than too late.", "Winger: look up before your last touch, then pick a gap, not a player.", "Everyone expects it to reach them."], ["Easier: no defender, or stop the ball before you shoot.", "Harder: a second defender, and one-touch finishes only.", "Mix it up: any goal from the edge of the box counts double."]]),

  drill("Lay it off, 4 v 4 with target players", "Finishing", [11, 99], ["7-a-side", "9-a-side", "11-a-side"], 16, {
    size: [36, 26], a: "6:9,8 8:12,18 7:19,5 10:20,20", b: "5:16,12 4:24,12 6:22.5,8 8:17,23", n: "1:28.5,9 2:7.5,14", k: "1:1.8,13 12:34.2,13", balls: "a6", gear: ["goal youth 0 0.5,13", "goal youth 180 35.5,13"],
    steps: [
      ["Move it until there's a way in to the target.", "o1>a8 b5>14.5,14.8 b4>25.5,14.5"],
      ["In to the target, who has one touch.", "o1>n1 a7>22.5,4 a10>24,19"],
      ["Set it for a runner, not back to the passer.", "a7>27.5,5 o1>a7 b6>25,8"],
      ["Finish first time.", "o1>35.5,11 k12>34,13"],
    ],
  }, ["Playing into a target player and arriving for the lay-off.", "36 × 26 m with a goal and keeper at each end. 4 v 4, and a target player near each goal who can't be tackled.", "Each team attacks one goal.\nPlay in to your target, who sets the ball first time.\nA goal from a lay-off is worth two.\nChange the target players every three minutes.", ["Start your run as the ball goes in, not after the lay-off.", "Pass in firmly, to the foot nearer the goal.", "Arrive from the side, so you can see the ball and the goal."], ["Easier: the target has two touches.", "Harder: the passer can't be the one who shoots.", "Next step: a defender marks each target from behind."]]),

  drill("Attack the box with outside help", "Finishing", [12, 99], ["9-a-side", "11-a-side"], 18, {
    size: [40, 40], a: "6:8,20 10:18,13 9:28,22 11:20,29", b: "8:13,15 6:20,20 4:31,18 5:31,26", n: "2:26,2 3:26,38", k: "1:37.5,20", balls: "a6", gear: ["goal full 180 39.5,20", "line 24,40 24,0"],
    steps: [
      ["6 draws the first defender in.", "a6>10,22 b8>12.6,19"],
      ["Out to the helper, who can't be tackled.", "o1>n3 a9>29,20.5 b5>30,29.5"],
      ["Now attack the box: near, far and middle.", "a9>34,24 a10>28,11 a11>24,30 b4>34,19.2 b5>32,33 b6>27,21"],
      ["A low cross, pulled back to the far side.", "a10>32,13 o1>a10 k1>37.8,18.8"],
      ["Finish first time.", "o1>39.5,17 k1>37.8,18.3"],
    ],
  }, ["Making and using an extra player out wide to get shots in the box.", "40 × 40 m with one goal and a keeper. 4 v 4 inside, with a yellow helper on each side who plays for the attacking team. A dotted line shows where the final third starts.", "The attacking team builds up and tries to score.\nThe helpers have two touches and stay outside.\nIf the defenders win it, they score by dribbling over the end line opposite the goal.\nTwo-minute turns, then swap.", ["Pull them to one side, then attack from the other.", "Get at least two players in the box before the cross.", "Defenders: see the ball and your player at the same time."], ["Easier: a helper can come inside to make it 5 v 4.", "Harder: score within 10 seconds of crossing the dotted line.", "Next step: attackers have to react to a second ball as soon as the first is dead."]]),

  /* ---------- defending ---------- */
  drill("Guard the castle", "Defending", [5, 8], ["4-a-side", "5-a-side"], 8, {
    size: [16, 16], a: "1:3,3 2:13,3 3:8,14", b: "1:8,6", balls: "a1", gear: ["area red 5x5 5.5,5.5", "pole 8,8"],
    steps: [
      ["Pass round the castle. The guard moves with the ball.", "o1>a2 b1>9.8,6.4"],
      ["Quick! The other side.", "o1>a3 b1>8.2,9.8"],
      ["Where's the gap?", "o1>a1 b1>6.4,9"],
      ["Now! Knock on the castle door.", "o1>8,8"],
    ],
  }, ["Staying between the ball and what you're protecting.", "A pole or tall cone in the middle of a 5 m square. Three attackers outside it and one guard.", "Attackers pass or dribble round the square, then try to hit the castle.\nOnly the guard can go inside.\nSwap the guard after every hit, or every minute.", ["Guard: small quick steps, always facing the ball.", "Get in line between the ball and the castle.", "Attackers: pass quickly and the gap will come."], ["Easier for the guard: a smaller square.", "Harder for the guard: four attackers.", "More fun: two castles and two guards."]]),

  drill("Press and cover, 2 v 2", "Defending", [10, 99], ["7-a-side", "9-a-side", "11-a-side"], 14, {
    size: [24, 16], a: "1:3,5 2:3,11", b: "1:20,5 2:20,11", balls: "a1", gear: ["line 2,16 2,0", "line 22,16 22,0"],
    steps: [
      ["Nearest defender presses. The other covers behind.", "a1>8,5 b1>10.8,5.4 b2>13,8.8"],
      ["The ball moves, so the jobs swap.", "a2>8,12 o1>a2 b2>10.6,11 b1>13,8"],
      ["Show them down the side.", "a2>13,14.4 b2>14.6,12.2 b1>13.4,9.6"],
      ["No way through. Nick it.", "o1>b2"],
    ],
  }, ["Defending as a pair: one goes to the ball, the other covers.", "24 × 16 m with a line to defend at each end. 2 v 2.", "Attackers score by dribbling over the far line.\nIf defenders win it, they attack the other line.\nPlay for 60 seconds, then the next pairs go on.", ["Close down fast, then slow down over the last two steps.", "Side-on, and show them where you want them to go.", "Cover: close enough to help, deep enough to see."], ["Easier for defenders: a narrower pitch.", "Harder for defenders: a wider pitch, or 3 v 2.", "Next step: small goals in place of the lines."]]),

  drill("Back four: slide together", "Defending", [13, 99], ["11-a-side"], 15, {
    size: [50, 64], half: true, a: "2:36,12 4:36,26 5:36,38 3:36,52", n: "7:20,10 8:18,25 10:18,39 11:20,54", k: "1:46,32", balls: "n8", gear: ["goal full 180 50,32"],
    steps: [
      ["Ball goes wide. 2 goes out, the rest slide across.", "o1>n7 a2>25,13 a4>32,21 a5>34,31 a3>35,42 k1>46,30"],
      ["Back inside. 4 steps up and 2 drops in.", "o1>n8 a4>25,26 a2>31,15 a5>31,35 a3>33,46 k1>46,31"],
      ["Across again. 5 steps up and 4 covers.", "o1>n10 a5>25,38 a4>30,29 a3>31,50 a2>33,20 k1>46,33"],
      ["Wide on the far side. 3 goes, everyone slides.", "o1>n11 a3>26,51 a5>32,43 a4>34,33 a2>35,22 k1>46,34"],
    ],
  }, ["A back four moving as one: who presses, who covers, how far to slide.", "Half a pitch. Four players pass along a line about 18 m in front of the back four. Keeper in goal.", "Start at walking pace. The four pass sideways and don't attack.\nThe nearest defender presses, the others slide across and cover.\nOnce it looks right, let the four attack.", ["Move while the ball travels, not when it arrives.", "Keep the same gaps, as if joined by a rope.", "The keeper and centre backs do the talking."], ["Easier: stop after each pass to check positions.", "Harder: add a striker making runs, with offside.", "For 9-a-side: a back three against three passers."]]),

  /* ---------- building up ---------- */
  drill("Build from the keeper, 7-a-side", "Building up", [9, 13], ["7-a-side", "9-a-side"], 15, {
    size: [40, 30], a: "2:9,6 3:9,24 4:14,15 5:25,6", b: "1:15.5,9.5 2:15.5,20.5 3:23,15", k: "1:3,15", balls: "k1", gear: ["goal youth 0 0.5,15", "line 30,30 30,0"],
    steps: [
      ["The defenders split wide, and the keeper picks one.", "a2>8,4 a3>8,26 o1>a2 b1>11,6.2"],
      ["Pressed? Back to the keeper.", "o1>k1 b1>7.4,11"],
      ["Round to the free side.", "o1>a3 b2>11.4,23.4"],
      ["4 shows in the space that's left.", "a4>17,18 o1>a4 b3>20.5,20"],
      ["Find 5 running over the dotted line.", "a5>32,7 o1>a5"],
    ],
  }, ["Playing out from the back calmly, with the keeper as an extra player.", "40 × 30 m with a goal at one end and a dotted line to reach. A keeper and four against three.", "The keeper starts every time.\nGet the ball over the dotted line under control for a point.\nIf the three win it, they can shoot.", ["Split wide straight away, side-on to the pitch.", "The keeper is always a safe pass.", "If the short pass isn't on, go longer. That's fine too."], ["Easier: only two press.", "Harder: a fourth presser, or eight seconds to get out.", "Next step: attack a goal at the far end."]]),

  // The passing pattern is one Chris asked for from a coaching book (SoccerTutor, De Zerbi practices, no. 15). Drawing and words are ours.
  drill("Double passing circuit", "Building up", [13, 99], ["9-a-side", "11-a-side"], 15, {
    size: [48, 34], a: "1:31,31 2:33,18 3:46.6,14 4:37,1 5:29,14 6:28,33 7:17,3 8:15,16 9:1.4,20 10:11,33 11:19,20 12:20,1", balls: "a1 a7", gear: ["cone red 33.8,31.8", "cone yellow 14.2,2.2", "cone red 30.4,18.6", "cone yellow 17.6,15.4", "cone red 37.6,4.2", "cone yellow 10.4,29.8", "cone red 32,14.6", "cone yellow 16,19.4", "mannequin 43.6,15", "mannequin 4.4,19"],
    steps: [
      ["1 and 7 pass to the middle player, who checks away first, then comes to meet it.", "a2>31,21 o1>a2 a8>17,13 o2>a8"],
      ["Straight back, first time, as 1 and 7 move off at an angle.", "a1>35.5,27 o1>a1 a7>12.5,7 o2>a7"],
      ["Out to the wide player, who comes short of the mannequin.", "a3>45,18 o1>a3 a9>3,16 o2>a9"],
      ["Inside again to the middle player, who has turned to help.", "a2>36.5,18 o1>a2 a8>11.5,16 o2>a8"],
      ["Round the outside of the mannequin to get it back.", "a3>40.8,10.4~-2.4 a1>33,18 o1>a3 a9>7.2,23.6~-2.4 a7>15,16 o2>a9"],
      ["On to the player at the far end.", "a4>34.5,3 a2>42,19 o1>a4 a10>13.5,31 a8>6,15 o2>a10"],
      ["Set it inside to the last player in the box.", "a5>31,12 a3>39.5,6 a2>46.6,14 a6>31,31 o1>a5 a11>17,22 a9>8.5,28 a8>1.4,20 a12>17,3 o2>a11"],
      ["Across to the other start, where the next player is waiting.", "a5>24.5,6 a4>32,7.5 a3>37,1 o1>a12 a11>23.5,28 a10>16,26.5 a9>11,33 o2>a6"],
      ["Everyone has moved on one place. Go again.", "a5>20,1 a4>29,14 a11>28,33 a10>19,20"],
    ],
  }, ["Quick one-touch passing through a box of four midfielders, with everyone moving at once.", "48 × 34 m. The same five stations on each side, turned to face each other: a start, two in the middle, one out wide by a mannequin and one at the far end.\n12 players: one on each station and a spare at both starts. One ball on each side.", "Start both balls together.\nPlay a one-two with the middle player, then pass wide.\nThe wide player plays inside, runs round the mannequin and gets it back.\nPass to the far end, inside to the last player, then across to the other start.\nMove on one station after your part. The last player joins the line at the other start.", ["Check away from the ball first, then come to meet it.", "Be side-on, so you can see the next pass before the ball comes.", "One touch, along the ground, to the foot they'll play with next.", "Keep both balls at the same speed. If one side is ahead, wait at the start."], ["Easier: two touches, or only one ball until the pattern is learned.", "Harder: weaker foot only, or race the other side to three laps.", "Game-like: replace the mannequins with defenders who can step in.", "Smaller group: 6 players on one side, with the last pass going back to the start."]]),

  drill("Build-up from a goal kick, 11-a-side", "Building up", [14, 99], ["11-a-side"], 18, {
    size: [50, 64], half: true, a: "4:41,22 5:41,42 6:32,32 2:33,6 3:33,58 8:22,20", b: "9:36,27 10:26,36 7:29,14 11:29,50", k: "1:47,32", balls: "k1", gear: ["goal full 180 50,32", "line 12,64 12,0"],
    steps: [
      ["Keeper to 4. The striker presses.", "o1>a4 b9>37.4,24.6"],
      ["Into 6, who has a player on their back.", "o1>a6 b10>28.6,33"],
      ["6 bounces it out to 5, the free player.", "o1>a5 a8>23,30"],
      ["Out to the full back, high and wide.", "a3>27,59 o1>a3 b11>25,53.5 a8>19,40"],
      ["8 has made the run. Over the line.", "a8>10,46 o1>a8"],
    ],
  }, ["Finding the free player when the other team presses with four.", "Half a pitch. A keeper, a back four and two midfielders build towards a line, against four pressers.", "Start with a goal kick each time.\nGet the ball over the dotted line by a pass or a dribble for a point.\nIf the pressers win it, they have eight seconds to score.", ["One-touch sets turn a marked player into a good option.", "Full backs: high enough to stretch them, close enough to reach.", "Move the ball to draw the press, then play round it."], ["Easier: three pressers.", "Harder: a fifth presser marks 8.", "For 9-a-side: take out one midfielder and one presser."]]),

  /* ---------- winning it back ---------- */
  drill("Win it and go, 4 v 4", "Winning it back", [11, 99], ["7-a-side", "9-a-side", "11-a-side"], 16, {
    size: [40, 30], a: "1:8,10 2:9,20 3:15.5,14 4:23,8", b: "1:12.5,7 2:12.5,23 3:20.5,15 4:23,23", k: "1:3,15 12:37,15", balls: "b1", gear: ["goal youth 0 0.5,15", "goal youth 180 39.5,15", "line 20,30 20,0"],
    steps: [
      ["3 reads the pass and steps in.", "a3>17,11.4 o1>a3"],
      ["First look is forward.", "a4>27,8 o1>a4 b3>21.5,12.6"],
      ["Drive, with someone running to support.", "a4>32.5,10 a3>27,18 b3>28.6,13 k12>37,13"],
      ["Square it.", "a3>32,18.4 o1>a3"],
      ["Finish before they get back.", "o1>39.5,13.6"],
    ],
  }, ["What to do in the first few seconds after winning the ball.", "40 × 30 m with two goals and keepers, and a halfway line. 4 v 4.", "A normal game, with one extra rule.\nA goal within eight seconds of winning the ball counts double.\nPlay three-minute games with a proper rest between.", ["Win it, look forward, then decide.", "If forward isn't on, keep it. Don't force it.", "The team that loses it: nearest player presses at once."], ["Easier: no time limit.", "Harder: five seconds.", "Bigger groups: 5 v 5 or 6 v 6 on a larger pitch."]]),

  drill("Press the full back", "Winning it back", [14, 99], ["11-a-side"], 18, {
    size: [50, 64], half: true, a: "9:33,32 11:24,12 7:24,52 10:21,32", b: "4:40,23 5:40,41 2:34,8 3:34,56 6:27,32", k: "1:47,32", balls: "k1", gear: ["goal full 180 50,32"],
    steps: [
      ["9 runs in a curve to block the pass across.", "o1>b4 a9>37.6,28~-1 a11>28,14"],
      ["That's the signal. The pass goes wide and everyone jumps.", "o1>b2 b4>42.4,21 a11>30.6,10.8 a9>37,18.6 a10>23.4,28.6 a7>27,42"],
      ["Nowhere to go. 11 wins it.", "o1>a11 a9>42.4,28.4"],
      ["Straight to 9.", "o1>a9"],
      ["Score while they're out of shape.", "o1>50,29.6"],
    ],
  }, ["Pressing together on a signal, not one at a time.", "Half a pitch. A keeper, back four and midfielder try to play out against four pressers.", "The keeper starts.\nThe pressers wait, and go together when the ball is played to a full back.\nWin it and score within eight seconds.\nThe other team scores by reaching halfway under control.", ["The striker's run cuts the pitch in half.", "Winger: arrive as the ball arrives.", "Everyone else moves up, or there's a hole in the middle."], ["Easier: walk through the first few.", "Harder: add a second midfielder for the team building up.", "Other signals to try: a bad touch, or a slow back pass."]]),

  drill("Waves, end to end", "Winning it back", [12, 99], ["9-a-side", "11-a-side"], 16, {
    size: [50, 32], a: "7:16,7 9:17,16 11:16,25 4:7,11 5:7,21", b: "4:34,12 5:34,20 9:44,29", k: "1:2,16 12:48,16", balls: "a9", gear: ["goal youth 0 0.5,16", "goal youth 180 49.5,16", "line 25,32 25,0"],
    steps: [
      ["Blue break, three against two.", "a9>26,16 a7>28,6 a11>28,26 b4>35,13.5 b5>35.5,19"],
      ["Draw a defender, then slide it wide.", "a11>37,26 o1>a11 b5>39.5,20 b4>38.5,15 a9>33,14 a7>37,6"],
      ["Shoot early. This time the keeper has it.", "k12>48,17.5 o1>k12"],
      ["Straight out to the fresh red, and it's on the other way.", "b9>36,30 o1>b9 b4>30,9.5 b5>31,20 a4>10,12 a5>11,21"],
      ["Red have three, and only the two who were waiting can stop them.", "b9>22,26 b5>20,17 b4>21,7 a4>12.5,12 a5>14,22 a9>33,2 a7>38,2 a11>40,29.5"],
      ["A quick finish, and the next blue wave goes.", "o1>b5 a5>15.5,20.5 b9>15,28 b4>14,6"],
      ["Three seconds to breathe. Then blue again.", "o1>0.5,14.2 k1>2,16.5"],
    ],
  }, ["Attacking and defending at speed, and switching between them the moment the ball changes hands.", "50 × 32 m with a goal and keeper at each end. Blue start with three, red with two. More of each wait beside their own goal.", "Three attack two.\nWhen the ball is saved, won or goes out, the two defenders and one fresh teammate attack the other way.\nTwo waiting blues defend. The first three jog off round the outside.\nKeep going in waves for four minutes, then rest.", ["First look is forward.", "Attack in three lanes, so two can't cover you.", "Defenders: slow them down and wait for help."], ["Easier: start with 3 v 1.", "Harder: eight seconds for every attack, or one attacker chases back.", "For fewer players: 2 v 1 waves on 36 × 24 m."]]),

  /* ---------- small games ---------- */
  drill("3 v 3 with four goals", "Small games", [5, 9], ["4-a-side", "5-a-side"], 14, {
    size: [24, 18], a: "1:6,9 2:8,4 3:8,14", b: "1:13,9 2:15,5 3:15,13", balls: "a1", gear: ["goal small 0 0.5,4", "goal small 0 0.5,14", "goal small 180 23.5,4", "goal small 180 23.5,14"],
    steps: [
      ["Dribble forward and see who comes.", "a1>9.6,8.4 b1>11.8,8.8"],
      ["Pass to a friend in space.", "a3>13,15 o1>a3 b3>15.2,12.6"],
      ["Go round the outside.", "a3>18.6,15 b3>18,12.4"],
      ["Goal!", "o1>23.5,14"],
    ],
  }, ["A real game with lots of touches and two ways to score.", "24 × 18 m with two small goals at each end. No keepers.", "Each team attacks the two goals at one end.\nIf the ball goes out, dribble or pass it in.\nShort games of three or four minutes, then mix up the teams.", ["Let them play, and praise a brave dribble.", "If one goal is blocked, try the other.", "Ask, don't tell: \"Where was the space?\""], ["Easier: bigger goals, or 2 v 2.", "Harder: everyone must cross halfway before a goal counts.", "Uneven numbers: let one player join whoever has the ball."]]),

  drill("End-zone game, 5 v 5", "Small games", [8, 14], ["5-a-side", "7-a-side", "9-a-side"], 16, {
    size: [40, 26], a: "1:9,13 2:13,5 3:13,21 4:20.5,10.5 5:27,6", b: "1:17,13 2:23,16 3:30,9 4:31,18 5:18,20", balls: "a1", gear: ["line 6,26 6,0", "line 34,26 34,0"],
    steps: [
      ["Make the pitch wide.", "o1>a3 b5>17,20.6 b1>14.5,12.2"],
      ["Inside to 4, who's looking forward.", "a4>20,8.4 o1>a4 b1>16.8,9.4"],
      ["5 runs into the end zone to meet the pass.", "a5>36,5 o1>a5 b3>32.6,8"],
    ],
  }, ["Passing forward into space, and timing the run to meet it.", "40 × 26 m with a 6 m zone at each end. 5 v 5.", "Score by passing to a teammate running into the end zone.\nNobody can wait in there: arrive with the ball.\nAfter a point, the other team starts from their own zone.", ["Look for the furthest pass first.", "Run when the passer looks up.", "Weight the pass so they don't have to stop."], ["Easier: dribbling into the zone counts too.", "Harder: three touches at most.", "For 4-a-side: 3 v 3 on 28 × 20 m."]]),

  drill("Winner stays on", "Small games", [8, 15], ["4-a-side", "5-a-side", "7-a-side", "9-a-side"], 14, {
    size: [24, 20], a: "1:6,6 2:6,14", b: "1:15,8 2:17,14", n: "1:21.5,2 2:21.5,18", balls: "a1 22.8,4.5", gear: ["goal small 0 0.5,10", "goal small 180 23.5,10"],
    steps: [
      ["1 takes on the first defender.", "a1>11,6 b1>13.4,7 a2>12,15 b2>16,12.4"],
      ["Pass, before the cover gets across.", "a2>17,16 o1>a2 b2>17.4,12.4"],
      ["Goal! Blue stay on.", "o1>23.5,10"],
      ["Red run off. Yellow come straight on with a new ball.", "b1>10.5,18.8 b2>15,18.8 n1>18.5,6 o2>n1 n2>19.5,13.5 a1>8,7 a2>8,13"],
    ],
  }, ["Fast 2 v 2 games where every goal matters.", "24 × 20 m with a small goal at each end. Teams of two. Waiting pairs stand beside the goal they'll defend, with spare balls.", "First goal wins and the winners stay on.\nThe next pair come on straight away with a new ball. No waiting.\nOne point for every game you win. After three in a row, take a rest and keep your points.", ["Be first to react when the new ball comes in.", "One goes at the defender, the other finds a space.", "Lost it? Win it back before you run back."], ["Easier: bigger goals, or a neutral who helps whoever has the ball.", "Harder: 30 seconds a game. If nobody scores, both pairs go off.", "For older players: 3 v 3 on 30 × 24 m."]]),

  /* ---------- keepers and set pieces ---------- */
  drill("Keeper: set, save, throw", "Keepers", [9, 99], ["5-a-side", "7-a-side", "9-a-side", "11-a-side"], 10, {
    size: [20, 16], a: "1:7,8 2:4,14", k: "1:16,8", balls: "a1", gear: ["goal youth 180 19.5,8", "cone yellow 16,4.5", "cone yellow 16,11.5"],
    steps: [
      ["Shuffle to the cone, feet never crossing.", "k1>16,5.6"],
      ["Back and set. Feet still as the shot is struck.", "k1>16,8"],
      ["The save.", "k1>15.6,9 o1>k1"],
      ["Up quickly and throw it wide.", "o1>a2"],
    ],
  }, ["The keeper's whole job in one go: move, set, save, start the attack.", "A goal, two cones to shuffle between, a server and a target player out wide.", "Shuffle to a cone and back, then face a shot from about 9 m.\nThrow or roll the ball to the target.\nSix goes, then rest or swap keepers.", ["Stop moving just before the shot.", "Hands behind the ball, body behind the hands.", "Step towards the target as you throw."], ["Easier: shots straight at the keeper, along the ground.", "Harder: a second shot straight after the first.", "Game-like: the target moves, and the keeper picks the moment."]]),

  drill("Keeper starts the counter", "Keepers", [11, 99], ["7-a-side", "9-a-side", "11-a-side"], 14, {
    size: [44, 28], a: "7:20,3 10:20,12", b: "4:30,9", n: "11:20,25", k: "1:3,14", balls: "n11", gear: ["goal youth 0 0.5,14", "goal small 180 43.5,6", "goal small 180 43.5,22"],
    steps: [
      ["The server lifts one in. The keeper comes and claims it.", "k1>6,15.5 o1>k1"],
      ["Run to the edge of the area. Head up: who's free?", "k1>10,13 a7>26,3.5 a10>21,14.5 b4>29.5,8.5"],
      ["Throw it low, in front of the runner.", "a7>32,4 o1>a7 b4>33.6,8.4 a10>27,16.5"],
      ["Two against one, going forward fast.", "a7>35.5,4.6 a10>33,18 b4>34,8.6"],
      ["Across to the free player.", "a10>37,20 o1>a10 b4>34,10"],
      ["Into the open goal. How long did that take?", "o1>43.5,22"],
    ],
  }, ["A keeper's first pass after a catch, and turning a save into an attack.", "44 × 28 m. A goal and keeper at one end, two small goals at the other. A server out wide with the balls, two attackers and one defender.", "The server lifts a ball into the area and the keeper catches it.\nThe keeper throws or rolls it out within four seconds.\nThe two attackers have eight seconds to score.\nIf the defender wins it, they can shoot at the keeper.", ["Catch first, then look. Don't throw to where someone was.", "Step towards your target and follow through.", "Roll it if it's near, throw it if it's far."], ["Easier: serve it along the ground, and no defender.", "Harder: a second defender, or the keeper has only three seconds.", "With two keepers: they take turns, and count goals from their throws."]]),

  drill("Short corner", "Set pieces", [12, 99], ["9-a-side", "11-a-side"], 12, {
    size: [50, 64], half: true, a: "7:49,62.5 8:41,57 9:36,27 10:33,38 11:36,18", b: "2:42,50 4:43,35 5:43,25", k: "1:47.6,32", balls: "a7", gear: ["goal full 180 50,32"],
    steps: [
      ["Short to 8, and a defender has to come out.", "a8>40,58 o1>a8 b2>41,53.4"],
      ["7 runs round the back and gets it again.", "a7>46.6,52~2 o1>a7"],
      ["Runners go: near, far and the edge.", "a9>45.6,30 a11>45,20 a10>37.4,39 b4>45.6,38 k1>47.8,33.4"],
      ["Pull it back low to 10.", "o1>a10"],
      ["First-time finish.", "o1>50,29.2"],
    ],
  }, ["A corner kept on the ground that creates a 2 v 1.", "Half a pitch, a corner taker, a helper, three runners, three defenders and a keeper.", "Play it short, then give it straight back.\nCarry it into the box and pull it back along the ground.\nIf nobody comes out to the short pass, drive straight in.", ["The helper comes short late, so defenders react late.", "Runners wait for the second pass before going.", "Keep one or two players back in case it breaks down."], ["Easier: walk it through without defenders.", "Harder: a fourth defender on the edge.", "Mix it up: have two routines and a signal for each."]]),

  drill("Throw-in: lose your marker", "Set pieces", [8, 14], ["5-a-side", "7-a-side", "9-a-side"], 8, {
    size: [24, 18], a: "2:8,17.5 7:12,12 10:5,9", b: "3:14,13.5 6:7.5,8.5", balls: "a2", gear: ["line 24,17 0,17"],
    steps: [
      ["7 runs away from the ball, and the marker follows.", "a7>15.5,7.5 b3>15,10.2"],
      ["Then turns and comes back short. Throw to feet.", "a7>11.5,13.5 o1>a7 b3>13.6,11.2"],
      ["First time back to the thrower, who has stepped on.", "a2>7.5,15.5 o1>a2 b6>6.8,11.6"],
      ["10 has gone the other way. Off you go.", "a10>14,4 o1>a10 b3>14,9"],
    ],
  }, ["Keeping the ball from a throw-in, with one run to make space and one to use it.", "24 × 18 m beside a touchline. A thrower and two teammates against two markers. Small-sided teams who play kick-ins can use a pass instead.", "7 runs away, then comes back for the ball.\nGive it straight back to the thrower, who looks for 10.\nThree passes in a row is a point.\nSwap roles after every two throws.", ["Run away as if you mean it. Then change direction sharply.", "Throw to the foot furthest from the marker.", "Thrower: you're free, so step on and ask for it."], ["Easier: only one marker.", "Harder: a third marker stands in front of the thrower.", "In a game: every throw-in has to use one of these runs."]]),

  drill("Wide free kick: down the side", "Set pieces", [12, 99], ["9-a-side", "11-a-side"], 10, {
    size: [50, 64], half: true, a: "10:36,52 7:32,57 9:40,40 5:39,32 4:40,24 8:32,34", b: "6:44,49 5:43.5,36.4 3:43.5,27.6", k: "1:47.5,33", balls: "a10", gear: ["goal full 180 50,32"],
    steps: [
      ["7 runs past the ball while everyone looks at 10.", "a7>41,57.5"],
      ["10 rolls it down the side instead of crossing.", "a7>45,57 o1>a7 b6>45.6,52.4"],
      ["Three run in and take the defenders with them. 8 waits.", "a9>42.8,41.6 a5>44,28.6 a4>44.5,21 b5>45,37.9 b3>46.8,26 a8>37.5,34 k1>47.5,34.5"],
      ["Low, back to 8 on the edge of the box.", "o1>a8"],
      ["8 shoots early, through the gap.", "o1>50,30 k1>48,33"],
    ],
  }, ["A wide free kick that pulls defenders towards goal and leaves someone free on the edge.", "Half a pitch. Two players at the ball, three runners, one waiting at the edge of the box. Three defenders and a keeper to start with.", "Walk it through twice, then do it at speed.\n7 runs over the ball, and 10 plays it into their path.\nThree attack the goal and 8 stays back for the pass.\nMirror it from the other side.", ["Everyone sells the cross. Look at the far post.", "8: don't move early, or they'll follow you.", "Agree a signal, and use it once a game."], ["Easier: no defenders in the box.", "Harder: add defenders until the numbers are level.", "Plan B: if nobody follows 7, 7 crosses low."]]),
];
