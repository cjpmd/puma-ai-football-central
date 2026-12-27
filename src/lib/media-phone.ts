import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';

import type { Database } from '@/integrations/supabase/types';
import { oneOf, perhapsDay, perhapsId, refuse, said, ticked } from '@/lib/academy/phone/kit';
import { ask, form, goTo, maybe, pick, press, row, screen, section, tag, visit, words, type Done, type Screen } from '@/lib/academy/phone/screen';
import { addDays, dayText } from '@/lib/academy/rules';
import {
  answerPermission, keepVideo, kilometres, loadClubMedia, loadFamilyMedia, loadMediaTeams, loadTeamMedia, permissionKinds, permissionWords, readStart, removeSession, removeVideo, saveClubMedia, saveSharing,
  saveVideo, shareSession, shownMeasures, startText, usualRange, type ChildMedia, type MatchVideo, type PermissionState, type TeamMedia,
} from '@/lib/media';
import { nationLabel, nationOf, nations, otherTeamWords, type Nation } from '@/lib/nations';
import { loadCaller, playerNames } from '@/lib/phone-data.server';
import { supplierLabel } from '@/lib/tracker-file';

/**
 * Video and tracker numbers on the phone, described here and drawn by the same two screens as the academy. Every read and
 * change goes through `media.ts`, so the database decides who sees what, as it does for the website.
 */
type Db = SupabaseClient<Database>;
export interface Asking { supabase: Db; userId: string; today: string }

const kindText = (video: Pick<MatchVideo, 'kind' | 'startsAt'>) => `${video.kind === 'match' ? 'Full match' : 'Team clip'}${video.startsAt ? `, from ${startText(video.startsAt)}` : ''}`;
const signFirst = "A club administrator can switch it on, once the club's data protection assessment is signed.";

async function clubsRun({ supabase, userId }: Asking): Promise<{ id: string; name: string }[]> {
  const found = await supabase.from('user_clubs').select('role, clubs!user_clubs_club_id_fkey(id, name)').eq('user_id', userId).in('role', ['club_admin', 'club_chair']);
  if (found.error) throw found.error;
  return [...new Map(found.data.flatMap((entry) => (entry.clubs ? [[entry.clubs.id, entry.clubs] as const] : []))).values()].sort((a, b) => a.name.localeCompare(b.name));
}
/** The questions a family is asked: those its club uses, and any already answered, which can always be taken back. */
const questions = (child: ChildMedia) => child.permissions.filter(({ kind, mine, state }) => (kind === 'tracker' ? child.numbersOn : child.videoOn) || mine !== null || state !== 'waiting');
const unanswered = (child: ChildMedia) => (child.adult && !child.self ? 0 : questions(child).filter(({ mine, state }) => mine === null && state === 'waiting').length);

/** Whether to offer the way in, and how many questions are waiting for this person. */
export async function mediaWaiting(asking: Asking): Promise<{ show: boolean; waiting: number }> {
  const [family, teams, clubs] = await Promise.all([loadFamilyMedia(asking.supabase), loadMediaTeams(asking.supabase), clubsRun(asking)]);
  return { show: clubs.length > 0 || teams.length > 0 || family.some((child) => questions(child).length > 0), waiting: family.reduce((sum, child) => sum + unanswered(child), 0) };
}

// Screens ------------------------------------------------------------------------
async function home(asking: Asking): Promise<Screen> {
  const [family, teams, clubs, caller] = await Promise.all([loadFamilyMedia(asking.supabase), loadMediaTeams(asking.supabase), clubsRun(asking), loadCaller(asking.supabase, asking.userId)]);
  const nameOf = familyNames(caller.players, family);
  return screen('Video and numbers', [
    family.length > 0 && section('My family', family.map((child) => {
      const waiting = unanswered(child);
      return row(child.player, nameOf(child), { lines: [child.team], tags: [waiting > 0 && tag(`${waiting} to answer`, 'warn')], buttons: [goTo('Open', 'child', child.player)] });
    })),
    teams.length > 0 && section('Teams', teams.map((team) => row(team.id, team.name, { lines: [team.club], buttons: [goTo('Open', 'team', team.id)] }))),
    clubs.length > 0 && section('Club settings', clubs.map((club) => row(club.id, club.name, { lines: ['Nation, data protection and what teams can use'], buttons: [goTo('Open', 'club', club.id)] }))),
    family.length + teams.length + clubs.length === 0 && section(null, [], { empty: "There's nothing here for your account. It's for families, the people who coach a team and the people who run a club." }),
  ]);
}
/** As the family reads them everywhere else in the app, so two children are never mixed up. */
const familyNames = (players: { id: string; name: string }[], family: ChildMedia[]) => (child: ChildMedia): string => players.find((player) => player.id === child.player)?.name ?? family.find((entry) => entry.player === child.player)!.name;

async function child(asking: Asking, id: string): Promise<Screen> {
  const [family, caller] = await Promise.all([loadFamilyMedia(asking.supabase), loadCaller(asking.supabase, asking.userId)]);
  const found = family.find((entry) => entry.player === id);
  if (!found) throw new Error('not_allowed');
  const name = familyNames(caller.players, family)(found);
  const theirs = found.adult && !found.self;
  const usual = (session: ChildMedia['numbers'][number], measure: (typeof shownMeasures)[number]['measure'], value: number) =>
    usualRange(value, found.numbers.filter((other) => other.id !== session.id && other.supplier === session.supplier).flatMap((other) => other[measure] ?? []));
  return screen(name, [
    section('Permission', questions(found).map(({ kind, state, mine }) => {
      const { title, detail, no } = permissionWords[kind];
      const fixed = { player: found.player, kind };
      const yes = found.self ? press('Yes', 'answer', { ...fixed, agrees: 'yes' }, { tone: 'main' })
        : form('Yes', 'answer', title, [ask('tick', 'asked', `I've asked ${name}, and they're happy with this`)], { fixed: { ...fixed, agrees: 'yes' }, note: detail, submit: 'Yes', tone: 'main' });
      return row(kind, title, {
        lines: [detail, theirs && `${name} is an adult, so only they can answer.`,
          !theirs && state === 'no' && mine !== false && (found.self ? 'A parent or carer has said no.' : `Someone else who answers for ${name}, or ${name}, has said no. That stands until they change it.`)],
        tags: [state === 'yes' ? tag('Yes', 'good') : state === 'no' ? tag('No') : tag(found.self && !found.adult && mine ? 'Needs a parent too' : theirs ? `Waiting for ${name}` : 'Not answered', 'warn')],
        buttons: theirs ? [] : [mine !== true && yes, mine !== false && press(mine === true ? 'Change to no' : 'No', 'answer', { ...fixed, agrees: '' }, mine === true ? { confirm: `Change this to no? ${no}` } : {})],
      });
    }), {
      empty: "This club isn't using video or trackers in Origin.", note: 'Yes or no is up to your family, and you can change it whenever you like. It never affects who gets picked.',
    }),
    found.videoOn && section('Video', found.videos.map((video) => row(video.id, video.title, { lines: [kindText(video)], buttons: [visit('Watch', video.url)] })), {
      empty: 'Nothing has been shared yet.', note: found.videos.length ? "You may need to join the club's team on Veo or Hudl to watch. Other people's children are in these: please don't post or send them on." : null,
    }),
    found.numbersOn && section('Tracker numbers', found.numbers.map((session) => row(session.id, session.label, {
      lines: [words(dayText(session.day), session.minutes ? `${Math.round(session.minutes)} minutes` : null), ...shownMeasures.map(({ measure, label, text }) => {
        const value = session[measure];
        if (value === null || value === undefined) return null;
        const range = usual(session, measure, value);
        return `${label}: ${text(value)}${range ? `, ${range.words} (${text(Math.round(range.from * 10) / 10)} to ${text(Math.round(range.to * 10) / 10)})` : ''}`;
      })],
    })), {
      empty: 'Nothing has been shared yet.',
      note: found.numbers.length ? 'These show how much was done, not how well. A quiet number can come from the position played, the match or a shorter session. Trackers can be a little out.' : null,
    }),
  ], { detail: found.team });
}

const videoFields = (media: TeamMedia, nation: Nation | null, nameOf: (player: TeamMedia['players'][number]) => string, video?: MatchVideo) => {
  const refused = media.players.filter((player) => player.filming === 'no');
  return [
    pick('kind', 'What is it?', [{ value: 'clip', label: 'A clip for the team' }, { value: 'match', label: 'A full match' }], { value: video?.kind ?? 'clip' }),
    pick('event', 'Match or session', [{ value: '', label: 'Not linked to one' }, ...media.events.map((entry) => ({ value: entry.id, label: `${dayText(entry.day)}: ${entry.match ? 'v ' : ''}${entry.title}` }))], { value: video?.eventId ?? '', needed: false }),
    ask('text', 'title', 'Title', { max: 160, value: video?.title ?? '', hint: "Families may read this. Leave players' names out." }),
    ask('link', 'url', 'Link', { max: 500, value: video?.url ?? '', hint: 'Keep the recording private on Veo or Hudl and add families to the team there. A public link can be watched by anyone who gets hold of it.' }),
    maybe('text', 'start', 'Starts at', { max: 8, value: video?.startsAt ? startText(video.startsAt) : '', hint: "Like 12:30. Shown beside the link; it doesn't move the video." }),
    maybe('tick', 'told', 'The other team has agreed to filming, or no other team is in it', { value: video?.told ? 'yes' : '', hint: `${otherTeamWords(nation)} A full match needs this.` }),
    ...(refused.length ? [ask('tick', 'looked', "I've checked that nobody who isn't to be filmed is in it", { hint: refused.map(nameOf).join(', ') })] : []),
    ...(media.shares || video?.families ? [maybe('tick', 'families', 'Show it to families', { value: video?.families ? 'yes' : '', hint: media.fullMatchesOk && media.sharing.fullMatches ? 'Every family in the squad.' : "Every family in the squad. Full matches aren't open to families, so they won't see one yet." })] : []),
  ];
};

async function team(asking: Asking, id: string): Promise<Screen> {
  const [media, about, shownAs] = await Promise.all([loadTeamMedia(asking.supabase, id), aboutTeam(asking, id), playerNames(asking.supabase, [id])]);
  const nameOf = (player: { id: string; name: string }) => shownAs({ ...player, team_id: id });
  const soon = addDays(asking.today, 45);
  const refused = media.players.some((player) => player.filming === 'no') ? 'yes' : '';
  return screen('Video and numbers', [
    section('Match video and clips', media.videoOn ? media.videos.map((video) => row(video.id, video.title, {
      lines: [`${kindText(video)}. Added by ${video.addedBy}. Kept until ${dayText(video.keepUntil, true)}`,
        video.needsCheck && "A player has since said no to being filmed. If they're in this, delete it here and on Veo or Hudl. If not, open Change and save it again."],
      tags: [video.needsCheck ? tag('Check who is in it', 'warn') : video.families ? tag('Families can see it', 'good') : tag('Staff only')],
      buttons: [visit('Watch', video.url), ...(media.adds ? [
        form('Change', 'save_video', 'Change video', videoFields(media, about.nation, nameOf, video), { fixed: { team: id, id: video.id, refused } }),
        video.keepUntil < soon && press('Keep another year', 'keep_video', { id: video.id }),
        press('Delete', 'remove_video', { id: video.id }, { tone: 'danger' as const, confirm: 'Delete this link? The film itself stays on Veo or Hudl until you delete it there.' }),
      ] : [])],
    })) : [], {
      empty: media.videoOn ? 'No video yet.' : `The club hasn't switched video on. ${signFirst}`,
      buttons: [media.videoOn && media.adds && form('Add video', 'save_video', 'Add video', videoFields(media, about.nation, nameOf), { fixed: { team: id, id: '', refused }, tone: 'main', note: "Paste the link from Veo, Hudl or wherever the film is. Origin doesn't copy it." })],
    }),
    section('Tracker numbers', media.numbersOn ? media.sessions.map((session) => row(session.id, session.label, {
      lines: [`${dayText(session.day, true)}, ${supplierLabel[session.supplier]}. Imported by ${session.importedBy}`], tags: [session.sharedAt ? tag('Shared with families', 'good') : tag('Not shared', 'warn')], buttons: [goTo('Open', 'session', `${id}.${session.id}`)],
    })) : [], {
      empty: media.numbersOn ? 'Nothing imported yet.' : `The club hasn't switched tracker numbers on. ${signFirst}`, note: media.numbersOn && media.adds ? "Import a session on the website, where the supplier's file is easier to check against the squad." : null,
    }),
    section('Permission', media.players.map((player) => row(player.id, nameOf(player), { lines: [player.number !== null && `Number ${player.number}`], tags: answered(player) })), {
      empty: 'No players yet.', note: 'Families answer under Video and numbers. You see the answer, never who gave it or why. It must never affect who plays.',
    }),
    media.manages && section('What families see', [], {
      empty: `${sharedNow(media)} A family only ever sees their own player's numbers, and only after they've been shared. A family's no always comes first.`,
      buttons: [form('Change what families see', 'save_sharing', 'What families see', [
        pick('who', 'Who can share with families?', [{ value: 'manager', label: 'Only the team manager' }, { value: 'coaches', label: 'Any of the coaches' }], { value: media.sharing.who }),
        maybe('tick', 'clips', 'Team clips', { value: on(media.sharing.clips), hint: 'Clips you mark for families.' }),
        ...(media.fullMatchesOk || media.sharing.fullMatches ? [maybe('tick', 'fullMatches', 'Full matches', { value: on(media.sharing.fullMatches), hint: 'Matches you mark for families.' })] : []),
        maybe('tick', 'distance', 'Distance', { value: on(media.sharing.distance) }), maybe('tick', 'sprints', 'Sprints', { value: on(media.sharing.sprints) }),
        maybe('tick', 'speed', 'Speed', { value: on(media.sharing.speed), hint: 'Top speed and high-speed distance. Never shown for under-13s.' }),
        maybe('tick', 'underEights', 'Trackers for under-8s', { value: on(media.sharing.underEights), hint: 'Off to begin with. Check that the maker says its tracker suits their age.' }),
      ], { fixed: { team: id } })],
    }),
    media.opened !== null && media.opened.length > 0 && section('Staff who opened this in the last 60 days', media.opened.map((entry, at) => row(`o${at}`, entry.name, { lines: [`Last on ${dayText(entry.day)}`] }))),
  ], { detail: about.name });
}
const on = (value: boolean) => (value ? 'yes' : '');
const answered = (player: TeamMedia['players'][number]) => {
  const say = (what: string, state: PermissionState, no: string) => (state === 'yes' ? tag(`${what}: yes`, 'good') : state === 'no' ? tag(no, 'bad') : tag(`${what}: waiting`, 'warn'));
  return [say('Filming', player.filming, "Don't film"), player.tracker === 'yes' && !player.mayTrack ? tag('Tracker: off under 8') : say('Tracker', player.tracker, 'No tracker'), player.outside === 'yes' ? tag('Outside the club: ask each time') : say('Outside the club', player.outside, 'Not outside the club')];
};
const sharedNow = ({ sharing, fullMatchesOk }: TeamMedia) => {
  const open = [sharing.clips && 'team clips', sharing.fullMatches && fullMatchesOk && 'full matches', sharing.distance && 'distance', sharing.sprints && 'sprints', sharing.speed && 'speed'].filter(Boolean);
  return `Open to families: ${open.length ? open.join(', ') : 'nothing'}.`;
};
async function aboutTeam({ supabase }: Asking, id: string): Promise<{ name: string; nation: Nation | null }> {
  const found = await supabase.from('teams').select('name, clubs!teams_club_id_fkey(nation)').eq('id', id).maybeSingle();
  if (found.error) throw found.error;
  return { name: found.data?.name ?? '', nation: nationOf(found.data?.clubs?.nation) };
}

/** One imported session. The team comes with it, because the database is asked for a team and not a session. */
async function session(asking: Asking, both: string): Promise<Screen> {
  const [team = '', id = ''] = both.split('.');
  if (!z.uuid().safeParse(team).success) throw new Error('not_allowed');
  const [media, shownAs] = await Promise.all([loadTeamMedia(asking.supabase, team), playerNames(asking.supabase, [team])]);
  const found = media.sessions.find((entry) => entry.id === id);
  if (!found) throw new Error('not_allowed');
  const names = new Map(media.players.map((player) => [player.id, shownAs({ ...player, team_id: team })]));
  const rows = [...found.rows].map((entry) => ({ ...entry, name: names.get(entry.player) ?? 'Former player' })).sort((a, b) => a.name.localeCompare(b.name));
  return screen(found.label, [
    section(null, rows.map((entry) => row(entry.player, entry.name, { lines: [words(entry.minutes != null && `${Math.round(entry.minutes)} minutes`, entry.distance != null && kilometres(entry.distance)),
      words(...shownMeasures.filter(({ measure }) => measure !== 'distance' && entry[measure] != null).map(({ measure, label, text }) => `${label.toLowerCase()} ${text(entry[measure]!)}`))] })), {
      empty: "Nobody's numbers are left in this session.", note: "Suppliers count sprints and high speed differently, so don't compare one make with another. These say how much was done. They don't say who should play.",
    }),
  ], {
    detail: `${dayText(found.day, true)}, ${supplierLabel[found.supplier]}. ${found.sharedAt ? 'Shared with families.' : 'Not shared with families.'}`,
    buttons: [media.shares && press(found.sharedAt ? 'Stop sharing' : 'Share with families', 'share_session', { id: found.id, share: on(!found.sharedAt) }, found.sharedAt ? {} : { tone: 'main', confirm: 'Share this session? Each family sees their own player only.' }),
      media.adds && press('Delete', 'remove_session', { id: found.id }, { tone: 'danger', confirm: `Delete the numbers for ${found.label}?` })],
  });
}

async function club(asking: Asking, id: string): Promise<Screen> {
  const [media, about] = await Promise.all([loadClubMedia(asking.supabase, id), asking.supabase.from('clubs').select('name').eq('id', id).maybeSingle()]);
  const state = (is: boolean) => (is ? tag('On', 'good') : tag('Off'));
  return screen('Club settings', [
    section(null, [
      row('nation', 'Where the club plays', { lines: ['Sets the heading limits, and the formats suggested for each age.'], tags: [media.nation ? tag(nationLabel[media.nation]) : tag('Not chosen', 'warn')] }),
      row('signed', 'Data protection assessment', { lines: [media.signedOn ? `Signed by ${media.signedBy}, ${dayText(media.signedOn, true)}` : 'Video and tracker numbers of players stay off until the club has a signed assessment that covers them.'], tags: [media.signedOn ? tag('Recorded', 'good') : tag('Needed first', 'warn')] }),
      row('video', 'Match video and team clips', { lines: ['Coaches add links to film that stays on Veo, Hudl or wherever it already is.'], tags: [state(media.videoOn)] }),
      row('numbers', 'Tracker numbers', { lines: ['Coaches import the summary file from GPS vests. No location trails, heart rate or sleep.'], tags: [state(media.numbersOn)] }),
      row('full', 'Families can watch full matches', { lines: ['Each team manager then decides for their own team. Off, families see clips only.'], tags: [state(media.fullMatchesOk)] }),
    ], { buttons: [form('Change', 'save_club', 'Club settings', [
      pick('nation', 'Nation', nations.map((value) => ({ value, label: nationLabel[value] })), { value: media.nation ?? '' }),
      maybe('text', 'signedBy', 'Assessment signed by', { max: 120, value: media.signedBy ?? '' }), maybe('date', 'signedOn', 'Signed on', { value: media.signedOn ?? '' }),
      maybe('tick', 'videoOn', 'Match video and team clips', { value: on(media.videoOn) }), maybe('tick', 'numbersOn', 'Tracker numbers', { value: on(media.numbersOn) }), maybe('tick', 'fullMatchesOk', 'Families can watch full matches', { value: on(media.fullMatchesOk) }),
    ], { fixed: { club: id }, tone: 'main', note: 'Video and numbers need the assessment first: who signed it, and when.' })] }),
  ], { detail: about.data?.name ?? null });
}

const screens: Record<string, (asking: Asking, id: string) => Promise<Screen>> = { home, child, team, session, club };
export async function mediaScreen(asking: Asking, name: string, id: string | null): Promise<Screen> {
  const draw = Object.hasOwn(screens, name) ? screens[name] : undefined;
  if (!draw || (name !== 'home' && !(name === 'session' ? id : z.uuid().safeParse(id).success))) throw refuse("This version of the app can't open that. Update it and try again.");
  return draw(asking, id ?? '');
}

// What the buttons do --------------------------------------------------------------
type Outcome = Pick<Done, 'message'> & Partial<Done>;
interface Act { takes: z.ZodType; run: (asking: Asking, answers: unknown) => Promise<Outcome> }
const act = <T extends z.ZodType>(takes: T, run: (asking: Asking, answers: z.output<T>) => Promise<string | Outcome>): Act => ({
  takes, run: async (asking, answers) => { const said = await run(asking, answers as z.output<T>); return typeof said === 'string' ? { message: said } : said; },
});
const id = z.uuid();
export const mediaActs: Record<string, Act> = {
  answer: act(z.object({ player: id, kind: oneOf(permissionKinds), agrees: ticked, asked: ticked }), async ({ supabase }, input) => {
    await answerPermission(supabase, input.player, input.kind, input.agrees, input.asked);
    return input.agrees ? 'Saved: yes' : 'Saved: no';
  }),
  save_video: act(z.object({ team: id, id: perhapsId, kind: oneOf(['match', 'clip']), event: perhapsId, title: said(160), url: said(500), start: z.string().default(''), told: ticked, looked: ticked, refused: ticked, families: ticked }), async ({ supabase }, input) => {
    const startsAt = readStart(input.start);
    if (startsAt === undefined) throw refuse('Write the start like 12:30, or leave it empty.');
    if (input.refused && !input.looked) throw refuse("Check first that nobody who isn't to be filmed is in it.");
    if (input.kind === 'match' && !input.told) throw refuse('Settle filming with the other team first, then tick the box.');
    await saveVideo(supabase, input.team, input.id, { kind: input.kind, eventId: input.event, title: input.title, url: input.url, startsAt, told: input.told, families: input.families });
    return 'Video saved';
  }),
  keep_video: act(z.object({ id }), async ({ supabase }, input) => { await keepVideo(supabase, input.id); return 'Kept for another year'; }),
  remove_video: act(z.object({ id }), async ({ supabase }, input) => { await removeVideo(supabase, input.id); return 'Link deleted'; }),
  share_session: act(z.object({ id, share: ticked }), async ({ supabase }, input) => {
    await shareSession(supabase, input.id, input.share);
    return input.share ? 'Shared. Each family sees their own player only.' : 'Families can no longer see it';
  }),
  // Its own screen has nothing left to show, so back to the team.
  remove_session: act(z.object({ id }), async ({ supabase }, input) => { await removeSession(supabase, input.id); return { message: 'Deleted', go: { screen: 'team', id: '' } }; }),
  save_sharing: act(z.object({ team: id, who: oneOf(['manager', 'coaches']), clips: ticked, fullMatches: ticked, distance: ticked, sprints: ticked, speed: ticked, underEights: ticked }), async ({ supabase }, { team, ...sharing }) => { await saveSharing(supabase, team, sharing); return 'Saved'; }),
  save_club: act(z.object({ club: id, nation: oneOf(nations), signedBy: z.string().trim().max(120).default(''), signedOn: perhapsDay, videoOn: ticked, numbersOn: ticked, fullMatchesOk: ticked }), async ({ supabase }, { club, ...next }) => {
    await saveClubMedia(supabase, club, { ...next, signedBy: next.signedBy || null });
    return 'Club settings saved';
  }),
};
