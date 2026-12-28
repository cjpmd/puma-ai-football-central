/** Whether a drill's ages ("Ages 8 to 12", "Ages 11 to adult", or an older "U9") suit an age group. Under 9s are 8 when the season starts. */
export function suitsAge(ages: string | null, group: string): boolean {
  if (!ages || ages === group) return ages === group;
  if (ages === "All Ages") return true;
  const range = /^Ages (\d+) to (\d+|adult)$/.exec(ages);
  if (!range) return false;
  const age = group === "Senior" ? 99 : Number(/^U(\d+)$/.exec(group)?.[1] ?? NaN) - 1;
  return age >= Number(range[1]) && age <= (range[2] === "adult" ? 99 : Number(range[2]));
}
