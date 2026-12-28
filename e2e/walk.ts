import { day, email, phone } from "./people";

/** An answer that fits a form's field. */
function answer(f: any): string {
  if (f.value) return f.value;
  const label = f.label.toLowerCase();
  switch (f.kind) {
    case "text": return f.key === "start" ? "1:05" : `${f.label} test`.slice(0, f.max ?? 40);
    case "long": return `Words typed for ${label}`;
    case "number": return ({ predicted: "178", height: "151", weight: "41", hours: "2" } as Record<string, string>)[f.key] ?? "4";
    case "email": return email("scout");
    case "phone": return "01382 000000";
    case "link": return "https://example.com/clip";
    case "date": return day(/due|until|next|review|tell/.test(f.key) ? 20 : -1);
    case "time": return "18:30";
    case "choice": return f.options.find((o: any) => o.value)?.value ?? "";
    case "tick": return "yes";
    case "people": return f.options.slice(0, 2).map((o: any) => o.value).join(",");
    default: return "";
  }
}
const buttons = (s: any) => [...s.buttons, ...s.sections.flatMap((x: any) => [...x.buttons, ...x.rows.flatMap((r: any) => r.buttons)])];

/** Every academy screen each person can open, followed as the phone would, with every form and button on it used once. `leave` keeps what later journeys stand on. */
export async function walkAcademy(A: string, people: string[], leave: string[] = ["change_fixture", "remove_fixture", "change_team", "set_team_staff"]): Promise<{ failures: string[]; screens: number; used: number }> {
  const today = day(0), failures: string[] = [], done = new Set<string>(); let screens = 0;
  const get = (who: string, screen?: string, id: string | null = null) => phone(who, "GET", "academy-app", { academyId: A, today, ...(screen ? { screen, id } : {}) });
  const last = /^(remove|end|cancel|review_sign)/;
  for (let round = 0; round < 3; round++) for (const who of people) {
    const home = await get(who); if (home.status !== 200) { failures.push(`${who}: home ${home.status} ${JSON.stringify(home.body)}`); continue; }
    const queue: [string, string | null][] = home.body.menu.flatMap((m: any) => m.areas.map((a: any) => [a.area, null])); const seen = new Set<string>(); const later: any[] = [];
    for (const b of buttons(home.body.screen)) if (b.go && b.go.screen !== "concern") queue.push([b.go.screen, b.go.id || null]);
    while (queue.length) {
      const [screen, id] = queue.shift()!; if (seen.has(screen + id)) continue; seen.add(screen + id); screens++;
      const r = await get(who, screen, id); if (r.status !== 200) { failures.push(`${who} can't open ${screen}: ${r.status} ${JSON.stringify(r.body)}`); continue; }
      for (const b of buttons(r.body.screen)) { if (b.go && b.go.screen !== "concern") queue.push([b.go.screen, b.go.id || null]); if (b.form || b.act) later.push([screen, b]); }
    }
    later.sort((a, b) => +last.test((a[1].form ?? a[1].act).action) - +last.test((b[1].form ?? b[1].act).action));
    for (const [screen, b] of later) {
      const act = b.form ?? b.act; if (["remove_person", "set_squad", "switch_feature", "remove_team_staff", "create_team", ...leave].includes(act.action)) continue;
      const key = who + act.action + JSON.stringify(Object.keys(act.fixed)) + (act.fixed.on ?? act.fixed.status ?? ""); if (done.has(key)) continue; done.add(key);
      const answers: Record<string, string> = Object.fromEntries((b.form?.fields ?? []).map((f: any) => [f.key, answer(f)]));
      for (const f of b.form?.fields ?? []) if (f.when && !f.when.is.includes(answers[f.when.key])) answers[f.key] = "";
      const r = await phone(who, "POST", "academy-app", { academyId: A, today, action: act.action, answers: { ...answers, ...act.fixed } });
      // The button is there for whoever may have set the change; someone else is told who can end it.
      if (act.action === "end_change" && JSON.stringify(r.body).includes("Only the person who set this")) continue;
      // The same words typed a second time, or a player offered to the squad they are in already: each is refused in as many words.
      if (/already in the calendar|already their main squad|already has a team with that name/.test(JSON.stringify(r.body))) continue;
      if (r.status !== 200) failures.push(`${who} on ${screen}, "${b.label}" [${act.action}]: ${r.status} ${JSON.stringify(r.body)}`);
    }
  }
  return { failures, screens, used: done.size };
}
