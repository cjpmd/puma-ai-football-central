/** The website's play styles: a card carries up to three, each drawn as a white mark on its group's colour. */
export const CARD_STYLES = [
  { value: "acrobatic", label: "Acrobatic", group: "Scoring", color: "#F5A623" },
  { value: "chip_shot", label: "Chip Shot", group: "Scoring", color: "#F5A623" },
  { value: "dead_ball", label: "Dead Ball", group: "Scoring", color: "#F5A623" },
  { value: "finesse_shot", label: "Finesse Shot", group: "Scoring", color: "#F5A623" },
  { value: "game_changer", label: "Game Changer", group: "Scoring", color: "#F5A623" },
  { value: "low_driven_shot", label: "Low Driven Shot", group: "Scoring", color: "#F5A623" },
  { value: "power_shot", label: "Power Shot", group: "Scoring", color: "#F5A623" },
  { value: "precision_header", label: "Precision Header", group: "Scoring", color: "#F5A623" },
  { value: "incisive_pass", label: "Incisive Pass", group: "Passing", color: "#00BCD4" },
  { value: "inventive", label: "Inventive", group: "Passing", color: "#00BCD4" },
  { value: "long_ball_pass", label: "Long Ball Pass", group: "Passing", color: "#00BCD4" },
  { value: "pinged_pass", label: "Pinged Pass", group: "Passing", color: "#00BCD4" },
  { value: "tiki_taka", label: "Tiki Taka", group: "Passing", color: "#00BCD4" },
  { value: "whipped_pass", label: "Whipped Pass", group: "Passing", color: "#00BCD4" },
  { value: "first_touch", label: "First Touch", group: "Ball control", color: "#9C27B0" },
  { value: "press_proven", label: "Press Proven", group: "Ball control", color: "#9C27B0" },
  { value: "rapid", label: "Rapid", group: "Ball control", color: "#9C27B0" },
  { value: "technical", label: "Technical", group: "Ball control", color: "#9C27B0" },
  { value: "trickster", label: "Trickster", group: "Ball control", color: "#9C27B0" },
  { value: "aerial_fortress", label: "Aerial Fortress", group: "Defending", color: "#1565C0" },
  { value: "anticipate", label: "Anticipate", group: "Defending", color: "#1565C0" },
  { value: "block", label: "Block", group: "Defending", color: "#1565C0" },
  { value: "intercept", label: "Intercept", group: "Defending", color: "#1565C0" },
  { value: "jockey", label: "Jockey", group: "Defending", color: "#1565C0" },
  { value: "slide_tackle", label: "Slide Tackle", group: "Defending", color: "#1565C0" },
  { value: "bruiser", label: "Bruiser", group: "Physical", color: "#E53935" },
  { value: "enforcer", label: "Enforcer", group: "Physical", color: "#E53935" },
  { value: "long_throw", label: "Long Throw", group: "Physical", color: "#E53935" },
  { value: "quick_step", label: "Quick Step", group: "Physical", color: "#E53935" },
  { value: "relentless", label: "Relentless", group: "Physical", color: "#E53935" },
  { value: "cross_claimer", label: "Cross Claimer", group: "Goalkeeping", color: "#2E7D32" },
  { value: "deflector", label: "Deflector", group: "Goalkeeping", color: "#2E7D32" },
  { value: "far_reach", label: "Far Reach", group: "Goalkeeping", color: "#2E7D32" },
  { value: "far_throw", label: "Far Throw", group: "Goalkeeping", color: "#2E7D32" },
  { value: "footwork", label: "Footwork", group: "Goalkeeping", color: "#2E7D32" },
  { value: "rush_out", label: "Rush Out", group: "Goalkeeping", color: "#2E7D32" },
] as const;

/** The six looks a card can have, by the key it is stored with. Each is drawn by the app: a ground, a light and a metal. */
export const CARD_LOOKS = [
  { id: "goldBallon", name: "Gold", ground: ["#7a5410", "#2a1a04"], light: "#ffd873", metal: "#f4c95d", mark: "rays" },
  { id: "orangeStadium", name: "Floodlight", ground: ["#b34a0a", "#331204"], light: "#ffb35c", metal: "#ff9d3d", mark: "beams" },
  { id: "blueChampions", name: "Night blue", ground: ["#1746b8", "#071338"], light: "#7fb2ff", metal: "#6aa5ff", mark: "rings" },
  { id: "pinkVortex", name: "Pink wave", ground: ["#b01a6d", "#330521"], light: "#ff9ad0", metal: "#ff7abf", mark: "waves" },
  { id: "redCrystal", name: "Ruby", ground: ["#a3142b", "#2e040b"], light: "#ff96a1", metal: "#f26d7d", mark: "facets" },
  { id: "galaxyGems", name: "Galaxy", ground: ["#5a35a8", "#140a30"], light: "#cdb4ff", metal: "#b79aff", mark: "stars" },
] as const;
export type CardLook = (typeof CARD_LOOKS)[number];

export const cardLook = (id: string): CardLook => CARD_LOOKS.find((look) => look.id === id) ?? CARD_LOOKS[0];

/** What each rating's three letters stand for. */
export const RATING_NAMES: Record<string, string> = {
  PAC: "Pace",
  SHO: "Shooting",
  PAS: "Passing",
  DRI: "Dribbling",
  DEF: "Defending",
  PHY: "Physical",
  DIV: "Diving",
  HAN: "Handling",
  KIC: "Kicking",
  REF: "Reflexes",
  SPE: "Speed",
  POS: "Positioning",
};

/** A typed rating as it is saved: 1 to 99, or null when the box was emptied. */
export function ratingFrom(text: string): number | null {
  const value = Number.parseInt(text.replace(/\D/g, ""), 10);
  return Number.isFinite(value) && value > 0 ? Math.min(99, value) : null;
}
