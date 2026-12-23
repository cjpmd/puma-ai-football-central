// The one drawing of a football shirt. src/lib/shirt.ts and expo/lib/shirt.ts are the same file, so the website and the
// phone draw the same kit; src/test/shirt.test.ts fails when they differ. Pure data: no React and no platform code.

export type ShirtPattern = "solid" | "stripes" | "hoops" | "halves" | "sash" | "pinstripes" | "band" | "chevron" | "shoulders" | "fade";
export type ShirtCollar = "crew" | "v";
export type ShirtSide = "front" | "back";

export interface ShirtDesign {
  shirtColor: string;
  sleeveColor: string;
  stripeColor: string;
  collarColor: string;
  /** A pattern this build does not know is drawn plain. */
  pattern: string;
  numberColor: string;
  collarStyle: string;
  longSleeves: boolean;
}

/** Every path below is drawn on this grid. */
export const SHIRT_WIDTH = 200;
export const SHIRT_HEIGHT = 240;
/** Turns a left sleeve into the right one. */
export const MIRROR = "translate(200,0) scale(-1,1)";

const brightness = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

/** Black or white, whichever reads better on a colour. */
export const readableOn = (hex: string) => (brightness(hex) > 0.55 ? "#000000" : "#ffffff");

const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;
const across = (xs: number[], w: number) => xs.map((x) => box(x, 0, w, SHIRT_HEIGHT)).join("");

function patternPath(pattern: string, back: boolean): string {
  switch (pattern) {
    case "stripes":
      return across([55.5, 77.5, 111.5, 133.5], 11);
    case "pinstripes":
      return across([53.2, 64.7, 76.2, 87.7, 99.2, 110.7, 122.2, 133.7, 145.2], 1.6);
    case "hoops":
      return [44, 80, 116, 152, 188].map((y) => `M30 ${y}Q100 ${y + 9} 170 ${y}v18Q100 ${y + 27} 30 ${y + 18}Z`).join("");
    case "halves":
      return box(100, 0, 70, SHIRT_HEIGHT);
    case "sash":
      return back ? "M160 22V62L40 190V150Z" : "M40 22V62L160 190V150Z";
    case "band":
      return "M30 84Q100 92 170 84V118Q100 126 30 118Z";
    case "chevron":
      return "M30 66L100 106L170 66V92L100 132L30 92Z";
    case "shoulders":
      return back ? "M30 0H170V48Q100 66 30 48Z" : "M30 0H170V56Q100 78 30 56Z";
    case "fade":
      return box(40, 0, 120, SHIRT_HEIGHT);
    default:
      return "";
  }
}

const BODY = "M74 20C62 28 50 32 40 37C46 58 51 78 51 98C50 134 47 172 46 224Q100 238 154 224C153 172 150 134 149 98C149 78 154 58 160 37C150 32 138 28 126 20";
const NECK = "M74 20Q100 11 126 20C120 44 80 44 74 20Z";

export interface ShirtDrawing {
  body: string;
  sleeve: string;
  cuff: string;
  collar: string;
  /** The inside of the back of the shirt, seen through the neck; empty from behind. */
  neck: string;
  crest: string;
  yoke: string;
  pattern: string;
  /** The pattern colour comes in from nothing at the chest to full at the hem. */
  fades: boolean;
  numberColor: string;
  /** Drawn round the digits where a pattern runs behind them; null when the shirt is plain there. */
  numberOutline: string | null;
}

export function drawShirt(design: ShirtDesign, side: ShirtSide): ShirtDrawing {
  const back = side === "back";
  const plainBehind = ["solid", "pinstripes", "shoulders", "fade"].includes(design.pattern) || patternPath(design.pattern, back) === "";
  // A number in the shirt's own colour could not be read at all.
  const lost = Math.abs(brightness(design.numberColor) - brightness(design.shirtColor)) < 0.12;
  return {
    body: BODY + (back ? "Q100 11 74 20Z" : "C120 44 80 44 74 20Z"),
    sleeve: design.longSleeves
      ? "M40 37C25 44 18 62 13 104C8 144 7 178 9 212Q21 218 33 213C36 176 44 132 51 98C51 78 46 58 40 37Z"
      : "M40 37C26 43 17 60 6 106Q22 119 43 117C46 109 49 103 51 98C51 78 46 58 40 37Z",
    cuff: design.longSleeves ? "M9 204V212Q21 218 33 213L34 205Q21 210 9 204Z" : "M8 98L6 106Q22 119 43 117L46 109Q25 111 8 98Z",
    collar: back
      ? "M71 22L75 19Q100 10 125 19L129 22Q100 34 71 22Z"
      : design.collarStyle === "v"
        ? "M70 22L75 19Q82 38 100 50Q118 38 125 19L130 22Q122 46 100 60Q78 46 70 22Z"
        : "M70 22L75 19C81 42 119 42 125 19L130 22C124 52 76 52 70 22Z",
    neck: back ? "" : NECK,
    crest: back ? "" : "M120 66h16v10q0 8 -8 12q-8 -4 -8 -12Z",
    yoke: back ? "M44 42Q100 58 156 42" : "",
    pattern: patternPath(design.pattern, back),
    fades: design.pattern === "fade",
    numberColor: lost ? readableOn(design.shirtColor) : design.numberColor,
    numberOutline: plainBehind ? null : design.shirtColor,
  };
}

/** Folds and creases, laid over the cloth: dark ones first on each side, then the light on the chest. */
export const BODY_FOLDS: { d: string; light?: boolean; strength: number }[] = [
  { d: "M51 96C70 104 84 122 90 146C76 128 62 118 50 114Z", strength: 0.12 },
  { d: "M149 96C130 104 116 122 110 146C124 128 138 118 150 114Z", strength: 0.12 },
  { d: "M47 168C62 172 74 184 80 206C68 192 58 186 46 186Z", strength: 0.11 },
  { d: "M153 160C138 170 126 186 122 210C134 192 144 184 154 182Z", strength: 0.1 },
  { d: "M94 176C98 196 97 214 92 234L106 234C106 212 102 194 94 176Z", strength: 0.07 },
  { d: "M62 40C70 62 70 88 62 100C60 80 56 60 50 42Z", light: true, strength: 0.09 },
];
export const SLEEVE_FOLDS: { d: string; strength: number }[] = [
  { d: "M50 98C40 88 32 84 20 86C32 90 40 98 44 112Z", strength: 0.16 },
  { d: "M45 60C36 66 28 78 24 92C34 80 42 74 49 72Z", strength: 0.12 },
];
export const HEM = "M46 217Q100 231 154 217";

type Stop = { at: number; color: "#000000" | "#ffffff"; opacity: number };
/** Shading across the body, down the body and along a sleeve, as gradients in grid units. */
export const SHADE_ACROSS: Stop[] = [
  { at: 0, color: "#000000", opacity: 0.34 },
  { at: 0.16, color: "#000000", opacity: 0.07 },
  { at: 0.36, color: "#ffffff", opacity: 0.13 },
  { at: 0.6, color: "#000000", opacity: 0 },
  { at: 0.84, color: "#000000", opacity: 0.1 },
  { at: 1, color: "#000000", opacity: 0.4 },
];
export const SHADE_DOWN: Stop[] = [
  { at: 0.05, color: "#ffffff", opacity: 0.12 },
  { at: 0.3, color: "#ffffff", opacity: 0 },
  { at: 1, color: "#000000", opacity: 0.22 },
];
export const SHADE_SLEEVE: Stop[] = [
  { at: 0, color: "#000000", opacity: 0.2 },
  { at: 0.4, color: "#ffffff", opacity: 0.14 },
  { at: 1, color: "#000000", opacity: 0.34 },
];

// Barlow Condensed Bold's figures (SIL Open Font License) as outlines, 1000 units to the em: a number looks the same on
// every platform, whichever fonts its SVG renderer can reach.
const DIGITS: { width: number; d: string }[] = [
  { width: 453, d: "M30 -191V-509Q30 -600 84 -656Q138 -711 226 -711Q284 -711 329 -686Q374 -661 398 -615Q423 -569 423 -509V-191Q423 -131 398 -85Q374 -39 329 -14Q284 11 226 11Q138 11 84 -44Q30 -100 30 -191ZM282 -183V-517Q282 -550 266 -570Q251 -590 226 -590Q201 -590 186 -570Q171 -550 171 -517V-183Q171 -150 186 -130Q201 -110 226 -110Q251 -110 266 -130Q282 -150 282 -183Z" },
  { width: 284, d: "M115 -700H236Q241 -700 244 -696Q248 -693 248 -688V-12Q248 -7 244 -4Q241 0 236 0H119Q114 0 110 -4Q107 -7 107 -12V-558Q107 -562 102 -562L25 -553H23Q12 -553 12 -564L9 -650Q9 -660 18 -664L100 -697Q108 -700 115 -700Z" },
  { width: 438, d: "M200 -121H409Q414 -121 418 -118Q421 -114 421 -109V-12Q421 -7 418 -4Q414 0 409 0H39Q34 0 30 -4Q27 -7 27 -12V-113Q27 -122 32 -128Q72 -181 88 -200Q176 -313 213 -371Q267 -457 267 -516Q267 -550 254 -568Q240 -587 217 -587Q194 -587 180 -568Q166 -550 167 -521V-480Q167 -475 164 -472Q160 -468 155 -468H36Q31 -468 28 -472Q24 -475 24 -480V-527Q28 -609 83 -658Q138 -708 223 -708Q307 -708 358 -655Q410 -602 410 -515Q410 -463 394 -416Q377 -369 340 -315Q312 -274 244 -187L197 -127Q195 -125 196 -123Q197 -121 200 -121Z" },
  { width: 436, d: "M404 -222Q404 -178 400 -147Q392 -75 344 -34Q297 8 217 8Q134 8 82 -36Q30 -80 26 -153Q23 -180 23 -211Q23 -223 35 -223H152Q164 -223 164 -211Q164 -188 167 -168Q170 -142 183 -128Q196 -113 217 -113Q237 -113 250 -127Q263 -141 267 -165Q270 -200 270 -237Q270 -284 265 -311Q261 -334 248 -346Q236 -359 217 -359Q202 -359 187 -346Q181 -342 179 -342Q175 -342 170 -347L110 -408Q106 -412 106 -417Q106 -421 109 -425L230 -574Q232 -576 231 -578Q230 -580 227 -580H47Q42 -580 38 -584Q35 -587 35 -592V-688Q35 -693 38 -696Q42 -700 47 -700H391Q396 -700 400 -696Q403 -693 403 -688V-588Q403 -580 398 -573L286 -432Q285 -430 285 -428Q285 -426 287 -426Q331 -422 362 -386Q392 -350 399 -296Q404 -258 404 -222Z" },
  { width: 484, d: "M470 -292V-189Q470 -184 466 -180Q463 -177 458 -177H427Q422 -177 422 -172V-12Q422 -7 418 -4Q415 0 410 0H293Q288 0 284 -4Q281 -7 281 -12V-172Q281 -177 276 -177H26Q21 -177 18 -180Q14 -184 14 -189V-271Q14 -280 16 -286L149 -690Q152 -700 162 -700H289Q295 -700 298 -696Q301 -693 299 -686L179 -310Q178 -304 183 -304H276Q281 -304 281 -309V-413Q281 -418 284 -422Q288 -425 293 -425H410Q415 -425 418 -422Q422 -418 422 -413V-309Q422 -304 427 -304H458Q463 -304 466 -300Q470 -297 470 -292Z" },
  { width: 439, d: "M416 -218Q416 -185 413 -155Q409 -78 358 -35Q308 8 223 8Q143 8 94 -32Q45 -72 35 -151L32 -179Q32 -191 44 -191H161Q173 -191 174 -179Q174 -173 176 -163Q185 -113 223 -113Q243 -113 256 -126Q268 -140 272 -164Q275 -190 275 -219Q275 -240 271 -270Q267 -293 254 -305Q242 -317 223 -317Q185 -317 174 -282Q171 -271 161 -271H43Q38 -271 34 -274Q31 -278 31 -283V-688Q31 -693 34 -696Q38 -700 43 -700H396Q401 -700 404 -696Q408 -693 408 -688V-591Q408 -586 404 -582Q401 -579 396 -579H177Q172 -579 172 -574V-406Q172 -403 174 -402Q176 -401 178 -404Q195 -421 218 -430Q241 -439 267 -439Q331 -439 370 -397Q408 -355 412 -280Q416 -242 416 -218Z" },
  { width: 440, d: "M417 -218Q417 -196 415 -158Q412 -79 361 -36Q310 8 225 8Q145 8 96 -32Q46 -72 37 -151Q33 -172 33 -206L31 -529Q31 -611 84 -660Q136 -708 223 -708Q304 -708 356 -659Q407 -610 407 -529V-499Q407 -494 404 -490Q400 -487 395 -487H278Q273 -487 270 -490Q266 -494 266 -499V-521Q266 -548 253 -566Q240 -584 223 -584Q201 -584 187 -566Q173 -549 173 -521V-420Q173 -417 175 -416Q177 -416 179 -418Q212 -446 254 -446Q324 -446 366 -400Q409 -354 413 -277Q417 -253 417 -218ZM274 -228Q274 -255 270 -290Q267 -313 255 -326Q243 -339 224 -339Q204 -339 192 -326Q179 -312 176 -288Q173 -249 173 -228Q173 -204 176 -166Q179 -140 192 -126Q204 -112 224 -112Q244 -112 256 -127Q269 -142 272 -169Q274 -217 274 -228Z" },
  { width: 407, d: "M83 -14 246 -573Q248 -579 242 -579H132Q127 -579 127 -574V-539Q127 -534 124 -530Q120 -527 115 -527H25Q20 -527 16 -530Q13 -534 13 -539L14 -688Q14 -693 18 -696Q21 -700 26 -700H385Q390 -700 394 -696Q397 -693 397 -688V-586Q397 -582 395 -572L230 -10Q227 0 217 0H93Q87 0 84 -4Q81 -8 83 -14Z" },
  { width: 440, d: "M341 -362Q374 -341 390 -303Q410 -260 410 -202Q410 -156 394 -110Q373 -55 327 -24Q281 8 220 8Q159 8 113 -23Q67 -54 46 -110Q30 -151 30 -202Q30 -258 48 -300Q62 -338 99 -361Q105 -364 99 -367Q64 -391 49 -427Q30 -471 30 -520Q30 -574 49 -613Q70 -660 116 -686Q161 -713 220 -713Q278 -713 323 -688Q368 -662 390 -614Q410 -572 410 -520Q410 -471 391 -428Q376 -392 340 -369Q336 -365 341 -362ZM169 -507Q169 -484 176 -461Q180 -441 192 -429Q203 -417 220 -417Q237 -417 249 -430Q261 -442 265 -462Q271 -482 271 -506Q271 -532 264 -550Q259 -569 248 -580Q236 -592 220 -592Q203 -592 192 -580Q180 -569 175 -548Q169 -530 169 -507ZM271 -211Q271 -241 265 -263Q260 -285 248 -298Q237 -310 220 -310Q202 -310 190 -297Q178 -284 174 -261Q169 -238 169 -213Q169 -185 173 -165Q177 -141 189 -127Q201 -113 220 -113Q239 -113 252 -128Q264 -142 267 -167Q271 -193 271 -211Z" },
  { width: 435, d: "M212 8Q130 8 79 -40Q28 -89 28 -171V-201Q28 -206 32 -210Q35 -213 40 -213H157Q162 -213 166 -210Q169 -206 169 -201V-179Q169 -152 182 -134Q194 -116 212 -116Q234 -116 248 -134Q261 -151 261 -179V-279Q261 -282 259 -282Q257 -283 255 -281Q223 -254 181 -254Q111 -254 68 -300Q26 -346 21 -423Q18 -450 18 -482Q18 -504 20 -542Q23 -621 74 -664Q125 -708 210 -708Q290 -708 340 -668Q389 -628 398 -549Q402 -517 402 -494L403 -171Q404 -89 352 -40Q299 8 212 8ZM261 -472Q261 -509 259 -534Q256 -560 244 -574Q231 -588 211 -588Q191 -588 178 -573Q166 -558 163 -531Q161 -507 161 -472Q161 -449 164 -410Q168 -387 180 -374Q192 -361 211 -361Q230 -361 242 -374Q255 -388 259 -412Q261 -438 261 -472Z" },
];

/** Where each figure of a squad number goes on the back of the shirt, centred between the sleeves. */
export function shirtNumber(value: number | string | null | undefined): { d: string; transform: string; scale: number }[] {
  const figures = [...String(value ?? "")].flatMap((figure) => (/\d/.test(figure) ? [DIGITS[Number(figure)]!] : []));
  if (figures.length === 0) return [];
  const width = figures.reduce((sum, figure) => sum + figure.width, 0);
  const scale = Math.min(0.098, 88 / width);
  let x = 100 - (width * scale) / 2;
  return figures.map((figure) => {
    const placed = { d: figure.d, transform: `translate(${x.toFixed(2)},138) scale(${scale.toFixed(4)})`, scale };
    x += figure.width * scale;
    return placed;
  });
}
