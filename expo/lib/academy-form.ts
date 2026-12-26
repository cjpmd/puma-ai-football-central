/** What an academy form holds while it is being filled in, kept free of the phone so it can be tested. */

export interface FormField {
  key: string;
  label: string;
  kind: string;
  value: string;
  needed: boolean;
  options: { value: string; label: string }[];
  when: { key: string; is: string[] } | null;
}
export type Answers = Record<string, string>;

/** Values handed over by the server, whose type allows gaps. */
export type Fixed = Record<string, string | undefined>;
export const settled = (fixed: Fixed): Answers => Object.fromEntries(Object.entries(fixed).filter((entry): entry is [string, string] => entry[1] !== undefined));

export const startingAnswers = (fields: FormField[]): Answers => Object.fromEntries(fields.map((field) => [field.key, field.value]));
export const showing = (field: FormField, answers: Answers): boolean => !field.when || field.when.is.includes(answers[field.when.key] ?? "");
/** What is still missing, in words, or null when it can be sent. */
export function missing(fields: FormField[], answers: Answers): string | null {
  const empty = fields.find((field) => field.needed && showing(field, answers) && !(answers[field.key] ?? "").trim());
  if (!empty) {
    const link = fields.find((field) => field.kind === "link" && (answers[field.key] ?? "").trim() && !answers[field.key]!.trim().startsWith("https://"));
    const amount = fields.find((field) => field.kind === "number" && (answers[field.key] ?? "").trim() && !(Number(answers[field.key]!.replace(",", ".")) >= 0));
    return link ? `${link.label}: the link needs to start with https://` : amount ? `${amount.label} needs to be a number.` : null;
  }
  if (empty.kind === "tick") return `Confirm: ${empty.label.charAt(0).toLowerCase()}${empty.label.slice(1)}.`;
  return `Fill in "${empty.label}" first.`;
}
/** Only what is on show is sent, so a hidden answer can't be saved by accident. */
export const toSend = (fields: FormField[], answers: Answers, fixed: Fixed): Answers => ({
  ...Object.fromEntries(fields.map((field) => [field.key, showing(field, answers) ? (answers[field.key] ?? "").trim() : ""])),
  ...settled(fixed),
});
/** Ready for the next person: their name chosen, the day kept and the rest cleared. */
export function forNext(fields: FormField[], answers: Answers, key: string): Answers {
  const people = fields.find((field) => field.key === key)?.options ?? [];
  const next = people[people.findIndex((option) => option.value === answers[key]) + 1]?.value ?? "";
  return Object.fromEntries(fields.map((field) => [field.key, field.key === key ? next : field.kind === "date" ? (answers[field.key] ?? "") : field.value === answers[field.key] ? field.value : ""]));
}
export const chosen = (value: string): string[] => value.split(",").filter(Boolean);
export const toggled = (value: string, id: string): string => (chosen(value).includes(id) ? chosen(value).filter((entry) => entry !== id) : [...chosen(value), id]).join(",");

/** Stored days and times as the phone's date picker wants them. */
export function asDate(kind: string, value: string): Date {
  const date = new Date();
  if (kind === "time") {
    const [hours, minutes] = (value || "18:00").split(":").map(Number);
    date.setHours(hours ?? 18, minutes ?? 0, 0, 0);
  } else if (value) {
    const [year, month, day] = value.split("-").map(Number);
    date.setFullYear(year!, month! - 1, day!);
  }
  return date;
}
export const asTime = (date: Date): string => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
