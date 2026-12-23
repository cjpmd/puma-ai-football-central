import type { ReactElement } from "react";
import Svg, { Circle, Ellipse, Line, Path, Polygon, Rect } from "react-native-svg";

import { CARD_STYLES } from "@/lib/playerCard";

// The marks of the website's play styles, white on a disc in their group's colour.
const MARKS: Record<string, ReactElement> = {
  acrobatic: (
    <> <Circle cx="13" cy="10" r="3" fill="white" /> <Line x1="13" y1="13" x2="20" y2="20" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="20" y1="20" x2="28" y2="14" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="20" y1="20" x2="14" y2="28" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Circle cx="31" cy="12" r="4" stroke="white" strokeWidth="2" fill="none" /> </>
  ),
  chip_shot: (
    <> <Circle cx="11" cy="28" r="4" stroke="white" strokeWidth="2" fill="none" /> <Path d="M13 25 Q18 10 30 15" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="3,2" /> <Polygon points="30,15 25,11 28,20" fill="white" /> </>
  ),
  dead_ball: (
    <> <Circle cx="20" cy="17" r="7" stroke="white" strokeWidth="2" fill="none" /> <Path d="M20 11 L23 14 L22 18 L18 18 L17 14 Z" fill="white" /> <Circle cx="20" cy="30" r="2.5" fill="white" /> <Line x1="20" y1="27" x2="20" y2="24" stroke="white" strokeWidth="1.5" /> </>
  ),
  finesse_shot: (
    <> <Path d="M9 29 C12 14 24 10 30 13" stroke="white" strokeWidth="3" strokeLinecap="round" /> <Polygon points="30,13 24,10 28,18" fill="white" /> </>
  ),
  game_changer: (
    <Polygon points="20,8 23,16 31,16 25,22 27,30 20,25 13,30 15,22 9,16 17,16" fill="white" />
  ),
  low_driven_shot: (
    <> <Line x1="6" y1="29" x2="34" y2="29" stroke="white" strokeWidth="1.5" opacity="0.5" /> <Circle cx="10" cy="25" r="4" stroke="white" strokeWidth="2" fill="none" /> <Path d="M14 25 L28 25" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Polygon points="28,25 23,22 23,28" fill="white" /> </>
  ),
  power_shot: (
    <Polygon points="22,8 12,22 19,22 18,32 28,18 21,18" fill="white" />
  ),
  precision_header: (
    <> <Ellipse cx="20" cy="26" rx="8" ry="5" fill="white" /> <Circle cx="20" cy="13" r="5" stroke="white" strokeWidth="2.5" fill="none" /> <Line x1="20" y1="18" x2="20" y2="21" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> </>
  ),
  incisive_pass: (
    <> <Rect x="6" y="13" width="5" height="14" rx="2.5" fill="white" opacity="0.6" /> <Rect x="29" y="13" width="5" height="14" rx="2.5" fill="white" opacity="0.6" /> <Path d="M6 20 L18 20" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Path d="M22 20 L31 20" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Polygon points="31,20 26,17 26,23" fill="white" /> </>
  ),
  inventive: (
    <> <Path d="M20 9 C15 9 12 13 12 17 C12 21 15 23 16 25 L24 25 C25 23 28 21 28 17 C28 13 25 9 20 9 Z" fill="white" /> <Rect x="16" y="25" width="8" height="2.5" rx="1" fill="white" /> <Rect x="17.5" y="27.5" width="5" height="2" rx="1" fill="white" /> <Line x1="20" y1="7" x2="20" y2="5" stroke="white" strokeWidth="1.5" /> <Line x1="26" y1="9" x2="27.5" y2="7.5" stroke="white" strokeWidth="1.5" /> <Line x1="14" y1="9" x2="12.5" y2="7.5" stroke="white" strokeWidth="1.5" /> </>
  ),
  long_ball_pass: (
    <> <Path d="M7 30 Q12 10 32 14" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Polygon points="32,14 26,11 26,19" fill="white" /> </>
  ),
  pinged_pass: (
    <> <Line x1="6" y1="16" x2="16" y2="16" stroke="white" strokeWidth="1.5" opacity="0.5" /> <Line x1="6" y1="20" x2="30" y2="20" stroke="white" strokeWidth="3" strokeLinecap="round" /> <Line x1="6" y1="24" x2="16" y2="24" stroke="white" strokeWidth="1.5" opacity="0.5" /> <Polygon points="30,20 25,17 25,23" fill="white" /> </>
  ),
  tiki_taka: (
    <> <Path d="M16 14 C16 11 12 10 10 13 C8 16 11 18 14 17" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none" /> <Polygon points="14,17 10,14 17,14" fill="white" /> <Path d="M24 26 C24 29 28 30 30 27 C32 24 29 22 26 23" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none" /> <Polygon points="26,23 30,26 23,26" fill="white" /> </>
  ),
  whipped_pass: (
    <> <Path d="M8 29 C10 21 16 13 26 11 Q32 10 30 16" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none" /> <Polygon points="30,16 24,11 32,11" fill="white" /> </>
  ),
  first_touch: (
    <> <Path d="M16 8 C14 8 13 10 13 14 L14 22 C14.5 24 18 27 24 27 L26 25 C21 25 18 22 17.5 21 L16.5 14 C16 10 16 8 16 8 Z" fill="white" /> <Circle cx="26" cy="20" r="5" stroke="white" strokeWidth="2.5" fill="none" /> </>
  ),
  press_proven: (
    <> <Path d="M20 8 L30 13 L30 22 C30 27 25 31 20 33 C15 31 10 27 10 22 L10 13 Z" stroke="white" strokeWidth="2.5" fill="none" strokeLinejoin="round" /> <Path d="M13 21 L16 18 L19 21 L24 14" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" /> </>
  ),
  rapid: (
    <> <Line x1="7" y1="20" x2="22" y2="20" stroke="white" strokeWidth="2.5" strokeLinecap="round" opacity="0.5" /> <Line x1="10" y1="14" x2="26" y2="14" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.4" /> <Line x1="10" y1="26" x2="26" y2="26" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.4" /> <Polygon points="33,20 24,15 24,25" fill="white" /> </>
  ),
  technical: (
    <> <Circle cx="20" cy="20" r="6" stroke="white" strokeWidth="2.5" fill="none" /> <Rect x="18.5" y="8" width="3" height="5" rx="1.5" fill="white" /> <Rect x="18.5" y="27" width="3" height="5" rx="1.5" fill="white" /> <Rect x="8" y="18.5" width="5" height="3" rx="1.5" fill="white" /> <Rect x="27" y="18.5" width="5" height="3" rx="1.5" fill="white" /> <Line x1="11" y1="11" x2="15" y2="15" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="29" y1="11" x2="25" y2="15" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="11" y1="29" x2="15" y2="25" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="29" y1="29" x2="25" y2="25" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Circle cx="20" cy="20" r="3" fill="white" /> </>
  ),
  trickster: (
    <> <Path d="M20 20 C16 16 10 14 10 10 C10 7 13 6 16 8 C18 9.5 20 12 20 12" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none" /> <Path d="M20 20 C24 24 30 26 30 30 C30 33 27 34 24 32 C22 30.5 20 28 20 28" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none" /> <Path d="M20 20 C24 16 30 14 30 10 C30 7 27 6 24 8 C22 9.5 20 12 20 12" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.7" /> <Circle cx="20" cy="20" r="2.5" fill="white" /> </>
  ),
  aerial_fortress: (
    <> <Rect x="10" y="10" width="4" height="5" rx="1" fill="white" /> <Rect x="18" y="10" width="4" height="5" rx="1" fill="white" /> <Rect x="26" y="10" width="4" height="5" rx="1" fill="white" /> <Rect x="10" y="14" width="20" height="14" fill="white" /> <Path d="M17 28 L17 23 Q20 21 23 23 L23 28" fill="#1565C0" /> </>
  ),
  anticipate: (
    <> <Path d="M8 20 Q14 12 20 12 Q26 12 32 20 Q26 28 20 28 Q14 28 8 20 Z" stroke="white" strokeWidth="2.5" fill="none" /> <Circle cx="20" cy="20" r="5" fill="white" /> <Circle cx="20" cy="20" r="2.5" fill="#1565C0" /> </>
  ),
  block: (
    <> <Path d="M20 8 L30 12 L30 22 C30 28 25 32 20 34 C15 32 10 28 10 22 L10 12 Z" fill="white" /> <Path d="M20 11 L27 14 L27 22 C27 26 23.5 29 20 31 C16.5 29 13 26 13 22 L13 14 Z" fill="#1565C0" opacity="0.35" /> </>
  ),
  intercept: (
    <> <Path d="M14 30 L14 18 Q14 16 16 16 Q18 16 18 18 L18 22 Q18 20 20 20 Q22 20 22 22 L22 23 Q22 21 24 21 Q26 21 26 23 L26 27 Q27 25 28 26 Q29 27 28 30 C27 33 23 34 19 34 L16 34 C15 34 14 32 14 30 Z" fill="white" /> <Circle cx="28" cy="12" r="4" stroke="white" strokeWidth="2" fill="none" /> <Path d="M28 16 L26 21" stroke="white" strokeWidth="2" strokeLinecap="round" strokeDasharray="2,2" /> </>
  ),
  jockey: (
    <> <Circle cx="12" cy="10" r="3" fill="white" /> <Line x1="12" y1="13" x2="12" y2="23" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="12" y1="23" x2="8" y2="30" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Line x1="12" y1="23" x2="16" y2="30" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Line x1="12" y1="15" x2="8" y2="19" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Line x1="12" y1="15" x2="16" y2="19" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Circle cx="28" cy="10" r="3" fill="white" /> <Line x1="28" y1="13" x2="28" y2="23" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="28" y1="23" x2="24" y2="30" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Line x1="28" y1="23" x2="32" y2="30" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Line x1="28" y1="15" x2="24" y2="19" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Line x1="28" y1="15" x2="32" y2="19" stroke="white" strokeWidth="2" strokeLinecap="round" /> </>
  ),
  slide_tackle: (
    <> <Circle cx="9" cy="12" r="3" fill="white" /> <Path d="M9 15 L22 22" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Path d="M12 16 L22 13" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Path d="M16 21 L10 27 M22 22 L26 29" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Circle cx="30" cy="24" r="5" stroke="white" strokeWidth="2" fill="none" /> </>
  ),
  bruiser: (
    <> <Path d="M13 20 C13 17 14 16 16 16 L24 16 C27 16 28 17 28 20 L28 26 C28 29 26 31 23 31 L17 31 C14 31 13 29 13 26 Z" fill="white" /> <Line x1="17" y1="16" x2="17" y2="13" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="20" y1="16" x2="20" y2="12" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="23" y1="16" x2="23" y2="13" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Path d="M13 22 Q10 21 10 19 Q10 16 13 16" fill="white" /> </>
  ),
  enforcer: (
    <> <Circle cx="20" cy="9" r="3" stroke="white" strokeWidth="2" fill="none" /> <Line x1="20" y1="12" x2="20" y2="30" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="12" y1="16" x2="28" y2="16" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Path d="M12 26 Q12 34 20 32 Q28 34 28 26" stroke="white" strokeWidth="2.5" fill="none" strokeLinecap="round" /> <Circle cx="12" cy="26" r="2.5" fill="white" /> <Circle cx="28" cy="26" r="2.5" fill="white" /> </>
  ),
  long_throw: (
    <> <Circle cx="10" cy="10" r="3" fill="white" /> <Path d="M10 13 L10 22 M10 22 L7 30 M10 22 L13 30" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" /> <Path d="M10 15 L18 10 L30 8" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none" /> <Circle cx="31" cy="8" r="4" stroke="white" strokeWidth="2" fill="none" /> <Path d="M30 12 Q32 20 27 27" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" strokeDasharray="3,2" /> </>
  ),
  quick_step: (
    <> <Ellipse cx="14" cy="26" rx="4" ry="6" fill="white" transform="rotate(15 14 26)" /> <Ellipse cx="26" cy="18" rx="4" ry="6" fill="white" transform="rotate(15 26 18)" /> <Circle cx="11" cy="20" r="1.5" fill="#E53935" /> <Circle cx="14" cy="19" r="1.5" fill="#E53935" /> <Circle cx="17" cy="19" r="1.5" fill="#E53935" /> <Circle cx="23" cy="12" r="1.5" fill="#E53935" /> <Circle cx="26" cy="11" r="1.5" fill="#E53935" /> <Circle cx="29" cy="11" r="1.5" fill="#E53935" /> </>
  ),
  relentless: (
    <> <Circle cx="26" cy="9" r="3" fill="white" /> <Path d="M26 12 L22 22" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Path d="M26 14 L30 18 M23 17 L18 15" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Path d="M22 22 L26 29 M22 22 L16 27" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Line x1="6" y1="16" x2="16" y2="16" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.6" /> <Line x1="6" y1="20" x2="14" y2="20" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.5" /> <Line x1="6" y1="24" x2="14" y2="24" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.4" /> </>
  ),
  cross_claimer: (
    <> <Circle cx="20" cy="14" r="3" fill="white" /> <Path d="M20 17 L20 26" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Path d="M20 26 L15 32 M20 26 L25 32" stroke="white" strokeWidth="2" strokeLinecap="round" /> <Path d="M20 19 L10 13 M20 19 L30 13" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Circle cx="20" cy="8" r="4" stroke="white" strokeWidth="2" fill="none" /> </>
  ),
  deflector: (
    <> <Rect x="19" y="10" width="4" height="20" rx="2" fill="white" /> <Path d="M8 30 L18 18" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Polygon points="18,18 13,19 15,25" fill="white" /> <Path d="M23 14 L33 8" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Polygon points="33,8 28,12 31,17" fill="white" /> </>
  ),
  far_reach: (
    <> <Circle cx="10" cy="12" r="3" fill="white" /> <Path d="M10 15 L12 22 M12 22 L9 30 M12 22 L15 28" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" /> <Path d="M10 17 L32 14" stroke="white" strokeWidth="3" strokeLinecap="round" /> <Circle cx="33" cy="14" r="2.5" fill="white" /> <Circle cx="33" cy="8" r="4" stroke="white" strokeWidth="2" fill="none" /> </>
  ),
  far_throw: (
    <> <Circle cx="9" cy="11" r="3" fill="white" /> <Path d="M9 14 L9 24 M9 24 L6 30 M9 24 L12 30" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" /> <Path d="M11 13 Q18 6 32 18" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none" /> <Polygon points="32,18 27,14 28,21" fill="white" /> <Circle cx="11" cy="13" r="3.5" fill="white" /> </>
  ),
  footwork: (
    <> <Path d="M9 24 Q12 20 16 21 Q18 22 18 26 Q18 30 14 31 Q10 32 9 28 Z" fill="white" /> <Path d="M22 18 Q25 14 29 15 Q31 16 31 20 Q31 24 27 25 Q23 26 22 22 Z" fill="white" /> <Circle cx="20" cy="28" r="2" fill="white" opacity="0.7" /> <Circle cx="26" cy="33" r="1.5" fill="white" opacity="0.5" /> <Circle cx="14" cy="16" r="2" fill="white" opacity="0.7" /> <Circle cx="10" cy="12" r="1.5" fill="white" opacity="0.5" /> </>
  ),
  rush_out: (
    <> <Circle cx="12" cy="10" r="3" fill="white" /> <Path d="M12 13 L16 22 M16 22 L12 29 M16 22 L20 28" stroke="white" strokeWidth="2.5" strokeLinecap="round" fill="none" /> <Path d="M12 15 L18 12 M15 17 L10 20" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none" /> <Path d="M20 20 L33 20" stroke="white" strokeWidth="2.5" strokeLinecap="round" /> <Polygon points="33,20 28,17 28,23" fill="white" /> <Line x1="20" y1="16" x2="28" y2="16" stroke="white" strokeWidth="1.5" opacity="0.5" strokeLinecap="round" /> <Line x1="20" y1="24" x2="28" y2="24" stroke="white" strokeWidth="1.5" opacity="0.5" strokeLinecap="round" /> </>
  ),
};

/** Whether this play style is one of the website's own, drawn here rather than set by an admin. */
export const hasMark = (value: string): boolean => value in MARKS;

export function PlayStyleMark({ value, size = 28 }: { value: string; size?: number }) {
  const style = CARD_STYLES.find((one) => one.value === value);
  const mark = MARKS[value];
  if (!style || !mark) return null;
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <Circle cx={20} cy={20} r={19} fill={style.color} />
      {mark}
    </Svg>
  );
}
