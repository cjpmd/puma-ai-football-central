import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod/v4';
import type { Database } from '@/integrations/supabase/types';
import { inWords } from '@/lib/academy/phone/index.server';
import { id, oneOf, perhaps, perhapsDay, perhapsId, refuse, said, ticked } from '@/lib/academy/phone/kit';
import { ask, form, from, maybe, pick, press, row, screen, section, tag, visit, words, type Button, type Done, type Field, type Screen } from '@/lib/academy/phone/screen';
import { joiningDb } from '@/lib/academy/db/joining';
import { weeksDb } from '@/lib/academy/db/weeks';
import { leftOf, leftText, onlyToCheck, partLabel, PRIVACY, stateText, type Joiner, type JoiningAnswers, type JoiningPart } from '@/lib/academy/joining';
import { addDays, dayText } from '@/lib/academy/rules';
import { noticeWaits } from '@/lib/academy/weeks';
import { apiError } from '@/lib/api-route';
import {
  answerPermission, askedOf, familyMeasures, keepVideo, kilometres, loadClubMedia, loadFamilyMedia, loadMediaTeams, loadTeamMedia, NUMBERS_NOTE, owesAnswer, permissionKinds, permissionWords,
  readStart, removeSession, removeVideo, saveClubMedia, saveSharing, saveVideo, shareSession, startText, usualFor, VIDEO_NOTE, type ChildMedia, type MatchVideo, type PermissionState, type TeamMedia,
} from '@/lib/media';
import { nationLabel, nationOf, nations, otherTeamWords } from '@/lib/nations';
import { playerNames } from '@/lib/phone-data.server';
import { familyScreen, performanceActs, performanceScreens } from '@/lib/performance-phone.server';
import { eventFor, firstMatches, keepWaiting, leaveWaiting, loadInbox, problemWords, savePeople, type Inbox } from '@/lib/playerdata';
import { checkTeam } from '@/lib/playerdata.server';
import { supplierLabel } from '@/lib/tracker-file';

/**
 * Video and numbers on the phone, described the way the academy's staff screens are, so a change here reaches installed apps.
 * Everything runs as the person asking, through the same functions as the website. Importing a file is the website's: the file comes from a computer.
 */
type Db = SupabaseClient<Database>;
export interface Asking { supabase: Db; userId: string; today: string }

export const to = (label: string, name: string, thing: string | null = null): Button => ({ label, tone: 'plain', go: { screen: name, id: thing }, form: null, act: null, link: null });
const tick = (key: string, label: string, on: boolean, hint: string | null = null): Field => maybe('tick', key, label, { value: on ? 'yes' : '', hint });
const uuid = (value: string | null | undefined): string => {
  const found = z.uuid().safeParse(value);
  if (!found.success) throw apiError(404, 'Not found');
  return found.data;
};

// ---- Families ----
async function family({ supabase }: Asking) {
  const children = await loadFamilyMedia(supabase);
  const teams = children.length ? await supabase.from('players').select('id, team_id').in('id', children.map((child) => child.player)) : { data: [], error: null };
  if (teams.error) throw teams.error;
  const nameOf = await playerNames(supabase, [...new Set(teams.data.map((player) => player.team_id))]);
  const teamOf = new Map(teams.data.map((player) => [player.id, player.team_id]));
  const shown = children.map((child) => ({ ...child, shown: nameOf({ id: child.player, name: child.name, team_id: teamOf.get(child.player) ?? '' }) }));
  // Two children who would read the same get their whole names, so an answer never goes to the wrong one.
  const same = (a: Child, b: Child) => a.shown.toLowerCase() === b.shown.toLowerCase() && a.name.trim().toLowerCase() !== b.name.trim().toLowerCase();
  return shown.map((child) => (shown.some((other) => same(child, other)) ? { ...child, shown: child.name.trim() } : child));
}
type Child = ChildMedia & { shown: string };

function permissionRow(child: Pick<Child, 'player' | 'shown' | 'self' | 'adult'>, { kind, state, mine }: Omit<ChildMedia['permissions'][number], 'at'>) {
  const { title, detail, no } = permissionWords[kind];
  const theirs = child.adult && !child.self;
  const fixed = { player: child.player, kind };
  const waiting = child.self && !child.adult && mine ? 'Needs a parent too' : theirs ? `Waiting for ${child.shown}` : 'Not answered';
  return row(kind, title, {
    lines: [
      detail,
      theirs && `${child.shown} is an adult, so only they can answer.`,
      !theirs && state === 'no' && mine !== false && (child.self ? 'A parent or carer has said no.' : `Someone else who answers for ${child.shown}, or ${child.shown}, has said no. That stands until they change it.`),
    ],
    tags: [state === 'yes' ? tag('Yes', 'good') : state === 'no' ? tag('No') : tag(waiting, 'warn')],
    buttons: theirs ? [] : [
      mine !== true && (child.self
        ? press('Yes', 'say_yes', { ...fixed, asked: '' }, { tone: 'main' })
        : form('Yes', 'say_yes', title, [ask('tick', 'asked', 'They have been asked, and are happy with this', { hint: `Ask ${child.shown} first.` })], { tone: 'main', submit: 'Say yes', note: detail, fixed })),
      mine !== false && press(mine ? 'Change my answer to no' : 'No', 'say_no', fixed, mine ? { confirm: `Change this to no? ${no}` } : {}),
    ],
  });
}
const watch = (video: Pick<MatchVideo, 'url'>) => visit('Watch', video.url);
const videoLine = (video: Pick<MatchVideo, 'kind' | 'startsAt'>) => words(video.kind === 'match' ? 'Full match' : 'Team clip', video.startsAt && `from ${startText(video.startsAt)}`);

function childScreen(child: Child): Screen {
  const asked = askedOf(child);
  return screen(child.shown, [
    asked.length > 0 && section('Permission', asked.map((permission) => permissionRow(child, permission)), { note: 'Yes or no is up to your family, and you can change it whenever you like. It never affects who gets picked.' }),
    child.videoOn && section('Video', child.videos.map((video) => row(video.id, video.title, { lines: [videoLine(video)], buttons: [watch(video)] })), { empty: 'Nothing has been shared yet.', note: child.videos.length ? VIDEO_NOTE : null }),
    child.numbersOn && section('Tracker numbers', child.numbers.map((session) => row(session.id, session.label, {
      lines: [
        words(dayText(session.day), session.minutes && `${Math.round(session.minutes)} minutes`),
        ...familyMeasures.map(({ measure, label, text }) => {
          const value = session[measure];
          if (typeof value !== 'number') return null;
          const usual = usualFor(session, measure, child.numbers);
          return `${label}: ${text(value)}${usual ? `, ${usual.words} (${text(Math.round(usual.from * 10) / 10)} to ${text(Math.round(usual.to * 10) / 10)})` : ''}`;
        }),
      ],
      buttons: [to('Open', 'mine', `${session.id}:${child.player}`)],
    })), { empty: 'Nothing has been shared yet.', note: child.numbers.length ? NUMBERS_NOTE : null }),
    !child.videoOn && !child.numbersOn && section(null, [], { empty: "This club isn't using video or trackers in Origin." }),
  ], { detail: child.team });
}

// ---- Staff ----
export async function squadOf({ supabase }: Asking, teamId: string) {
  const [media, team, nameOf] = await Promise.all([loadTeamMedia(supabase, teamId), supabase.from('teams').select('name, clubs!teams_club_id_fkey(nation)').eq('id', teamId).maybeSingle(), playerNames(supabase, [teamId])]);
  if (team.error) throw team.error;
  const names = new Map(media.players.map((player) => [player.id, nameOf(player)]));
  return { media, name: team.data?.name ?? 'Team', nation: nationOf((team.data?.clubs as { nation?: unknown } | null)?.nation), nameOf: (player: string) => names.get(player) ?? 'Former player' };
}
export type Squad = Awaited<ReturnType<typeof squadOf>>;
const OFF = { video: "The club hasn't switched video on. A club administrator can, once its data protection assessment is signed.", numbers: "The club hasn't switched tracker numbers on. A club administrator can, once its data protection assessment is signed." };

function videoForm(label: string, team: string, { media, nation, nameOf }: Squad, video: MatchVideo | null) {
  const refused = media.players.filter((player) => player.filming === 'no').map((player) => nameOf(player.id));
  const canShare = media.shares || (video?.families ?? false);
  // An older video can belong to a match that has dropped off the list. It stays linked.
  const events = [{ value: '', label: 'Not linked to one' }, ...media.events.map((event) => ({ value: event.id, label: `${dayText(event.day)}: ${event.match ? 'v ' : ''}${event.title}` }))];
  if (video?.eventId && !media.events.some((event) => event.id === video.eventId)) events.push({ value: video.eventId, label: 'An earlier match or session' });
  return form(label, 'save_video', video ? 'Change video' : 'Add video', [
    pick('kind', 'What is it?', [{ value: 'clip', label: 'A clip for the team' }, { value: 'match', label: 'A full match' }], { value: video?.kind ?? 'clip' }),
    pick('event', 'Match or session', events, { value: video?.eventId ?? '', needed: false }),
    ask('text', 'title', 'Title', { value: video?.title ?? '', max: 160, hint: "Families may read this. Leave players' names out." }),
    ask('link', 'url', 'Link', { value: video?.url ?? '', max: 500, hint: 'Keep the recording private on Veo or Hudl and add families to the team there. A public link can be watched by anyone who gets hold of it.' }),
    maybe('text', 'start', 'Starts at', { value: video?.startsAt ? startText(video.startsAt) : '', max: 8, hint: "Like 12:30. Shown beside the link; it doesn't move the video." }),
    ask('tick', 'told', 'The other team has agreed to filming', { value: video?.told ? 'yes' : '', hint: otherTeamWords(nation), when: { key: 'kind', is: ['match'] } }),
    ...(refused.length ? [ask('tick', 'looked', "Nobody who isn't to be filmed is in it", { hint: `Check for: ${refused.join(', ')}` })] : []),
    ...(canShare ? [tick('families', 'Show it to families', video?.families ?? false, media.fullMatchesOk && media.sharing.fullMatches ? null : "Full matches aren't open to families, so they would only see a clip.")] : []),
  ], { tone: video ? 'plain' : 'main', note: "Paste the link from wherever the film is. Origin doesn't copy it.", fixed: { team, video: video?.id ?? '', ...(refused.length ? {} : { looked: 'yes' }) } });
}

function teamScreen(team: string, squad: Squad): Screen {
  const { media } = squad;
  const waiting = media.players.filter((player) => player.filming === 'waiting' || player.tracker === 'waiting').length;
  const toCheck = media.videos.filter((video) => video.needsCheck).length;
  const unshared = media.sessions.filter((session) => !session.sharedAt).length;
  return screen(squad.name, [section(null, [
    row('video', 'Video', { lines: [media.videoOn ? `${media.videos.length} ${media.videos.length === 1 ? 'link' : 'links'}` : 'Switched off by the club'], tags: [toCheck > 0 && tag(`${toCheck} to check`, 'warn')], buttons: [to('Open', 'videos', team)] }),
    row('numbers', 'Tracker numbers', { lines: [media.numbersOn ? `${media.sessions.length} ${media.sessions.length === 1 ? 'session' : 'sessions'}` : 'Switched off by the club'], tags: [unshared > 0 && tag(`${unshared} not shared`, 'warn')], buttons: [to('Open', 'sessions', team)] }),
    row('permission', 'Permission', { lines: ["Who can be filmed and who can wear a tracker"], tags: [waiting > 0 && tag(`${waiting} waiting`, 'warn')], buttons: [to('Open', 'permission', team)] }),
    media.manages && row('sharing', 'What families see', { lines: ['Your choices for this team'], buttons: [to('Open', 'sharing', team)] }),
  ].filter((entry) => !!entry))]);
}
function videosScreen({ today }: Asking, team: string, squad: Squad): Screen {
  const { media } = squad;
  if (!media.videoOn) return screen('Video', [section(null, [], { empty: OFF.video })], { detail: squad.name });
  return screen('Video', [section(null, media.videos.map((video) => row(video.id, video.title, {
    lines: [videoLine(video), `Added by ${video.addedBy}. Kept until ${dayText(video.keepUntil, true)}`, video.needsCheck && "A player has since said no to being filmed. If they're in this, delete it here and on Veo or Hudl. If not, open Change and save it again."],
    tags: [video.needsCheck ? tag('Check who is in it', 'warn') : video.families ? tag('Families can see it', 'good') : tag('Staff only')],
    buttons: [
      watch(video),
      media.adds && videoForm('Change', team, squad, video),
      media.adds && video.keepUntil < addDays(today, 45) && press('Keep another year', 'keep_video', { video: video.id }),
      media.adds && press('Delete', 'remove_video', { video: video.id }, { tone: 'danger', confirm: 'Delete this link? The film itself stays on Veo or Hudl until you delete it there.' }),
    ],
  })), { empty: 'No video yet.' })], { detail: squad.name, buttons: [media.adds && videoForm('Add video', team, squad, null)] });
}
export const shareButtons = (media: TeamMedia, session: TeamMedia['sessions'][number]) => [
  media.shares && press(session.sharedAt ? 'Stop sharing' : 'Ready to share', 'share_session', { session: session.id, share: session.sharedAt ? '' : 'yes' }, session.sharedAt ? {} : { tone: 'main', confirm: 'Share this with families? Each sees their own player only.' }),
  media.adds && press('Delete', 'remove_session', { session: session.id }, { tone: 'danger', confirm: `Delete the numbers for ${session.label}?` }),
];
/** Sessions that came from the club's own PlayerData and wait for a coach. */
const inboxOf = async ({ supabase }: Asking, team: string, { media }: Squad): Promise<Inbox | null> => (media.adds && media.numbersOn ? await loadInbox(supabase, team) : null);
/** Saying who each of PlayerData's names is. The whole name and number: the wrong choice gives one player another's numbers. */
function matchForm(team: string, { media }: Squad, people: Inbox['people']): Button {
  const options = [{ value: 'out', label: 'Leave out' }, ...media.players.map((player) => ({ value: player.id, label: `${player.name}${player.number === null ? '' : ` (${player.number})`}` }))];
  const start = firstMatches(people, media.players);
  return form(people.some((person) => !person.checked) ? 'Match' : 'Change', 'match_people', 'Match players', [
    ...[...start].sort((a, b) => Number(!!a.player) - Number(!!b.player)).map((entry) => pick(`m:${entry.id}`, entry.name, options, { value: entry.player, hint: entry.player ? null : entry.why === 'shared' ? 'PlayerData has this name twice. Choose which is which.' : 'No one player has this name.' })),
    ask('tick', 'checked', "I've checked every name"),
  ], { note: "You do this once. After that Origin goes by PlayerData's own record of each player, even if a name changes.", fixed: { team } });
}
const goodRows = (session: Inbox['sessions'][number]) => session.rows.filter((entry) => !entry.problem);
async function waitingScreen(asking: Asking, team: string, squad: Squad, inside: string): Promise<Screen> {
  const { media, nameOf } = squad;
  const session = (await inboxOf(asking, team, squad))?.sessions.find((entry) => entry.id === inside);
  if (!session) throw apiError(404, 'This session has been checked or left out');
  const good = goodRows(session).map((entry) => ({ entry, name: nameOf(entry.player) })).sort((a, b) => a.name.localeCompare(b.name));
  const event = eventFor(session, media.events);
  const found = media.events.find((entry) => entry.id === event);
  const wrong = session.rows.filter((entry) => entry.problem);
  return screen(session.title, [
    wrong.length + session.unmatched > 0 && section('Look at these', [
      ...wrong.map((entry) => row(entry.player, nameOf(entry.player), { lines: [problemWords[entry.problem!](nameOf(entry.player))] })),
      ...(session.unmatched > 0 ? [row('unmatched', `${session.unmatched} not matched yet`, { lines: ['Match them with your players first: go back, then Players.'] })] : []),
    ]),
    section('Players', good.map(({ entry, name }) => row(entry.player, name, { lines: [
      words(entry.distance !== null && kilometres(entry.distance), entry.sprints !== null && `${entry.sprints} ${entry.sprints === 1 ? 'sprint' : 'sprints'}`, entry.topSpeed !== null && `top speed ${entry.topSpeed.toFixed(1)} km/h`),
    ] })), { empty: 'There are no numbers to keep in this one.', note: "Make sure each player's numbers look like theirs: vests get swapped. Families see nothing until it's shared." }),
  ], {
    detail: `${dayText(session.day, true)}, from PlayerData`,
    buttons: [
      good.length > 0 && form('Looks right', 'keep_waiting', 'Keep this session', [
        pick('event', 'Match or session', [{ value: '', label: 'Not on the calendar' }, ...media.events.map((entry) => ({ value: entry.id, label: `${dayText(entry.day)}: ${entry.match ? 'v ' : ''}${entry.title}` }))], { value: event, needed: false }),
        ask('text', 'label', 'What families will see it called', { value: found ? `${found.match ? 'v ' : ''}${found.title}` : session.title, max: 120 }),
      ], { tone: 'main', submit: 'Keep it', fixed: { session: session.id } }),
      press('Leave it out', 'leave_waiting', { session: session.id }, { tone: 'danger', confirm: "Leave this session out? It won't come in again." }),
    ],
  });
}
async function sessionsScreen(asking: Asking, team: string, squad: Squad): Promise<Screen> {
  const { media, name } = squad;
  if (!media.numbersOn) return screen('Tracker numbers', [section(null, [], { empty: OFF.numbers })], { detail: name });
  const inbox = await inboxOf(asking, team, squad);
  const waiting = inbox?.sessions ?? [];
  const toMatch = inbox?.people.filter((person) => !person.checked).length ?? 0;
  const latest = media.sessions[0];
  return screen('Tracker numbers', [!!latest && section(null, [
    row('week', "The team's week", { lines: ['How much was done each day, and over the last six weeks'], buttons: [to('Open', 'week', `${team}:${latest.day}`)] }),
  ]), inbox?.linked && inbox.people.length > 0 && section('PlayerData', [
    row('match', 'Players', { lines: [toMatch > 0 ? 'Their numbers come in once you have said who each one is.' : 'Everybody is matched.'], tags: [toMatch > 0 && tag(`${toMatch} to match`, 'warn')], buttons: [matchForm(team, squad, inbox.people)] }),
  ]), waiting.length > 0 && section('New from PlayerData', waiting.map((session) => row(session.id, session.title, {
    lines: [words(dayText(session.day, true), `${goodRows(session).length} ${goodRows(session).length === 1 ? 'player' : 'players'}`)], tags: [tag('To check', 'warn')], buttons: [to('Open', 'waiting', `${team}:${session.id}`)],
  }))), section(waiting.length > 0 ? 'Checked' : null, media.sessions.map((session) => row(session.id, session.label, {
    lines: [words(dayText(session.day, true), supplierLabel[session.supplier]), `${session.rows.length} ${session.rows.length === 1 ? 'player' : 'players'}`],
    tags: [session.sharedAt ? tag('Shared with families', 'good') : tag('Not shared', 'warn')],
    buttons: [to('Open', 'report', session.id)],
  })), { empty: 'Nothing imported yet.', note: media.adds ? 'To add numbers, open Video and numbers on the website, where you can choose the file from your computer.' : null })], { detail: name, buttons: [inbox?.linked && inbox.working && press('Look for new sessions', 'look_sessions', { team })] });
}
function permissionScreen({ media, name, nameOf }: Squad): Screen {
  const answer = (label: string, state: PermissionState, no: string) => (state === 'yes' ? tag(`${label}: yes`, 'good') : state === 'no' ? tag(no, 'bad') : tag(`${label}: waiting`, 'warn'));
  return screen('Permission', [section(null, media.players.map((player) => row(player.id, nameOf(player.id), { tags: [
    answer('Filming', player.filming, "Don't film"),
    player.tracker === 'yes' && !player.mayTrack ? tag('Tracker: off under 8') : answer('Tracker', player.tracker, 'No tracker'),
    media.positionsOn && player.tracker === 'yes' && answer('Heat maps', player.position, 'No heat maps'),
    player.outside === 'yes' ? tag('Outside the club: ask each time') : player.outside === 'no' && tag('Not outside the club'),
  ] })), { empty: 'No players yet.', note: 'You see the answer, never who gave it or why. It must never affect who plays.' })], { detail: name });
}
function sharingScreen(team: string, { media, name }: Squad): Screen {
  if (!media.manages) throw apiError(403, 'The team manager decides what families see.');
  const now = media.sharing;
  const line = (key: string, title: string, on: boolean, detail: string | null = null) => row(key, title, { lines: [detail], tags: [on ? tag('On', 'good') : tag('Off')] });
  return screen('What families see', [
    section(null, [
      row('who', 'Who can share', { lines: [now.who === 'manager' ? 'Only the team manager' : 'Any of the coaches'] }),
      line('clips', 'Team clips', now.clips), line('full', 'Full matches', now.fullMatches, media.fullMatchesOk ? null : "The club hasn't allowed this."), line('distance', 'Distance', now.distance), line('sprints', 'Sprints', now.sprints),
      line('speed', 'Speed', now.speed, 'Never shown for under-13s.'), ...(media.positionsOn ? [line('positions', 'Heat maps', now.positions)] : []), line('eights', 'Trackers for under-8s', now.underEights),
    ], { note: "A family only ever sees their own player's numbers, and only after they've been shared. A family's no always comes first.", buttons: [form('Change', 'save_sharing', 'What families see', [
      pick('who', 'Who can share with families?', [{ value: 'manager', label: 'Only the team manager' }, { value: 'coaches', label: 'Any of the coaches' }], { value: now.who }),
      tick('clips', 'Team clips', now.clips, 'Clips you mark for families.'), tick('full', 'Full matches', now.fullMatches, media.fullMatchesOk ? 'Matches you mark for families.' : "The club hasn't allowed this, so families won't see them yet."),
      tick('distance', 'Distance', now.distance), tick('sprints', 'Sprints', now.sprints), tick('speed', 'Speed', now.speed, 'Top speed and high-speed distance. Never shown for under-13s.'),
      ...(media.positionsOn ? [tick('positions', 'Heat maps', now.positions, "Each family sees their own player's only.")] : []),
      tick('eights', 'Trackers for under-8s', now.underEights, 'Check that the maker says its tracker suits their age.'),
    ], { fixed: { team } })] }),
    !!media.opened?.length && section('Staff who opened this in the last 60 days', media.opened.map((entry, at) => row(`o${at}`, entry.name, { lines: [`Last on ${dayText(entry.day)}`] }))),
  ], { detail: name });
}

// ---- The club ----
async function clubsRun({ supabase, userId }: Asking) {
  const roles = await supabase.from('user_clubs').select('club_id').eq('user_id', userId).in('role', ['club_admin', 'club_chair']);
  if (roles.error) throw roles.error;
  if (roles.data.length === 0) return [];
  const { data, error } = await supabase.from('clubs').select('id, name').in('id', roles.data.map((entry) => entry.club_id)).order('name');
  if (error) throw error;
  return data;
}
async function clubScreen(asking: Asking, club: string): Promise<Screen> {
  const [now, clubs] = await Promise.all([loadClubMedia(asking.supabase, club), clubsRun(asking)]);
  const line = (key: string, title: string, on: boolean) => row(key, title, { tags: [on ? tag('On', 'good') : tag('Off')] });
  return screen(clubs.find((entry) => entry.id === club)?.name ?? 'Club', [section(null, [
    row('nation', 'Nation', { lines: [now.nation ? nationLabel[now.nation] : 'Not chosen'] }),
    row('signed', 'Data protection assessment', { lines: [now.signedOn ? `Signed by ${now.signedBy} on ${dayText(now.signedOn, true)}` : 'Not signed yet. Video and trackers stay off until it is.'] }),
    line('video', 'Match video and team clips', now.videoOn), line('numbers', 'Tracker numbers', now.numbersOn), line('positions', 'Heat maps', now.positionsOn), line('full', 'Families can watch full matches', now.fullMatchesOk),
  ], { buttons: [form('Change', 'save_club', 'Club settings', [
    pick('nation', 'Nation', from(nationLabel, nations), { value: now.nation ?? '', hint: 'Sets the heading limits, and the formats suggested for each age.' }),
    maybe('text', 'by', 'Assessment signed by', { value: now.signedBy ?? '', max: 120, hint: 'Only once the club has a signed data protection assessment that covers this.' }), maybe('date', 'on', 'Signed on', { value: now.signedOn ?? '' }),
    tick('video', 'Match video and team clips', now.videoOn, 'Coaches add links to film that stays on Veo, Hudl or wherever it already is.'),
    tick('numbers', 'Tracker numbers', now.numbersOn, 'Totals from GPS vests. No heart rate or sleep.'),
    tick('positions', 'Heat maps, and our assessment covers where players are on the pitch', now.positionsOn, 'Needs tracker numbers. Each family is asked separately. Turning this off deletes the heat maps held.'),
    tick('full', 'Families can watch full matches', now.fullMatchesOk, 'Each team manager then decides for their own team.'),
  ], { fixed: { club } })] })], { detail: 'Video and numbers' });
}

// ---- Notices from an academy. They come this way because whoever reads one may have no part in running the academy. ----
async function noticesScreen(asking: Asking): Promise<Screen> {
  const notices = await weeksDb(asking.supabase).loadMyNotices();
  return screen('Notices', [section(null, notices.map((notice) => row(notice.id, notice.title, {
    lines: [notice.academy, dayText(notice.sentAt)], tags: [noticeWaits(notice) && tag(notice.agree && !notice.agreedAt ? 'Needs your answer' : 'New', 'warn')], buttons: [to('Open', 'notice', notice.id)],
  })), { empty: 'Nothing has been sent to you.' })]);
}
async function noticeScreen(asking: Asking, thing: string): Promise<Screen> {
  const db = weeksDb(asking.supabase);
  const notice = (await db.loadMyNotices()).find((entry) => entry.id === thing);
  if (!notice) throw apiError(404, 'This notice has been taken down.');
  // Opening it is reading it.
  if (!notice.readAt) await db.readNotice(notice.id);
  return screen(notice.title, [section(null, [row('words', notice.from, {
    lines: [notice.academy, ...notice.body.split(/\n+/)], tags: [notice.agreedAt && tag(`You agreed on ${dayText(notice.agreedAt)}`, 'good')],
    buttons: [notice.link && visit('Open the document', notice.link), notice.agree && !notice.agreedAt && press('I have read this and agree', 'agree_notice', { id: notice.id }, { tone: 'main' })],
  })])], { detail: dayText(notice.sentAt, true) });
}

// ---- The joining form, for whoever answers for a player. Each part is saved by itself. ----
/** Two players who read the same are told apart by their whole names, which a family's own pages show anyway. */
const joinerName = (joiner: Joiner) => joiner.name.trim();
const firstWord = (joiner: Joiner) => joinerName(joiner).split(/\s+/)[0] ?? joinerName(joiner);
function joiningForm(joiner: Joiner, answers: JoiningAnswers, part: JoiningPart, again: boolean) {
  const label = again ? 'Look and change' : 'Fill in';
  const extras = { tone: again ? ('plain' as const) : ('main' as const), fixed: { player: joiner.player } };
  const name = firstWord(joiner);
  if (part === 'details') {
    return form('Something is wrong', 'joining_details', 'What should it say?', [ask('long', 'wrong', 'What should it say?', { value: answers.wrong ?? '', max: 500 })], { fixed: { player: joiner.player }, submit: 'Send', note: 'Staff will put it right.' });
  }
  if (part === 'contacts') {
    return form(label, 'joining_contacts', partLabel.contacts, [
      ask('text', 'oneName', 'Call first', { value: answers.oneName ?? answers.myName ?? '', max: 120, hint: 'Their full name.' }),
      ask('phone', 'onePhone', 'Their phone', { value: answers.onePhone ?? answers.myPhone ?? '', max: 40 }),
      maybe('text', 'oneWho', `Who they are to ${name}`, { value: answers.oneWho ?? '', max: 60, hint: 'Such as mum or carer.' }),
      maybe('text', 'twoName', "If they don't answer", { value: answers.twoName ?? '', max: 120 }),
      maybe('phone', 'twoPhone', "The second person's phone", { value: answers.twoPhone ?? '', max: 40 }),
      maybe('text', 'twoWho', `Who the second person is to ${name}`, { value: answers.twoWho ?? '', max: 60, hint: 'Such as gran or neighbour.' }),
    ], { ...extras, note: PRIVACY.contacts });
  }
  if (part === 'health') {
    return form(label, 'joining_health', partLabel.health, [
      maybe('long', 'conditions', 'Conditions and allergies', { value: answers.conditions ?? '', max: 2000 }),
      maybe('long', 'treatment', 'Medicines and what to do', { value: answers.treatment ?? '', max: 2000, hint: 'Include doses, and where they are kept.' }),
      maybe('tick', 'nothing', 'There is nothing to tell you', { value: again && !answers.conditions && !answers.treatment ? 'yes' : '', hint: 'Only if both boxes above are empty.' }),
      maybe('long', 'dietary', 'Food needs', { value: answers.dietary ?? '', max: 1000 }),
      pick('urgent', joiner.self ? 'If you need urgent treatment and nobody can be reached, may staff agree to it?' : `If ${name} needs urgent treatment and nobody can reach you, may staff agree to it?`,
        [{ value: 'yes', label: 'Yes, they may agree' }, { value: 'no', label: 'No, keep trying me' }], { value: answers.treatmentOk === null ? '' : answers.treatmentOk ? 'yes' : 'no' }),
    ], { ...extras, note: PRIVACY.health });
  }
  return form(label, 'joining_kit', partLabel.kit, answers.kit.map((item) => {
    const sizes = [...new Set([...item.sizes, ...(item.size ? [item.size] : [])])];
    return item.sizes.length ? pick(`k:${item.name}`, item.name, [{ value: '', label: 'Not sure yet' }, ...sizes.map((value) => ({ value, label: value }))], { value: item.size ?? '', needed: false }) : maybe('text', `k:${item.name}`, item.name, { value: item.size ?? '', max: 40 });
  }), extras);
}
/** What was said, so a family can see it without opening the form. */
function saidLines(answers: JoiningAnswers, part: JoiningPart): (string | null)[] {
  if (part === 'details') return [answers.born ? `Born ${dayText(answers.born, true)}` : 'No birthday added yet', answers.wrong && `You told staff: ${answers.wrong}`];
  if (part === 'contacts') return [answers.oneName && words(answers.oneName, answers.onePhone), answers.twoName && words(answers.twoName, answers.twoPhone)];
  if (part === 'kit') return [words(...answers.kit.map((item) => item.size && `${item.name} ${item.size}`))];
  return [];
}
function joinerScreen(joiner: Joiner): Screen {
  const { answers } = joiner;
  const about = { detail: words(joiner.team, joiner.academy) };
  if (!joiner.mayAnswer || !answers) return screen(joinerName(joiner), [section(null, [], { empty: joiner.self ? 'Your parent or carer fills this in for you.' : `${firstWord(joiner)} is an adult, so only they can fill this in.` })], about);
  const left = leftOf(joiner);
  const asked = joiner.parts.filter((entry) => entry.part !== 'permission' && entry.part !== 'documents');
  return screen(joinerName(joiner), [
    section(left.length ? leftText(left.length) : "That's everything. Thank you.", asked.map(({ part, state }) => row(part, part === 'details' ? joinerName(joiner) : partLabel[part], {
      lines: saidLines(answers, part), tags: [tag(stateText[state], state === 'done' ? 'good' : 'warn')],
      buttons: [part === 'details' && state !== 'done' && press('This is right', 'joining_right', { player: joiner.player }, { tone: 'main' }), joiningForm(joiner, answers, part, state !== 'todo')],
    })), { note: 'Each part is saved as you go.', buttons: [onlyToCheck(joiner) && press('Nothing has changed', 'joining_same', { player: joiner.player }, { tone: 'main', confirm: 'Is everything here still right for this season?' })] }),
    section('Permission', answers.permissions.map((permission) => permissionRow({ player: joiner.player, shown: firstWord(joiner), self: joiner.self, adult: joiner.self }, permission)), { note: 'Yes or no is up to your family, and you can change it whenever you like. It never affects who gets picked.' }),
    answers.documents.length > 0 && section('To read and agree', answers.documents.map((item) => row(item.id, item.title, {
      lines: item.body.split(/\n+/), tags: [item.agreed ? tag('Agreed', 'good') : tag('Needs your answer', 'warn')],
      buttons: [item.link && visit('Open the document', item.link), !item.agreed && press('I have read this and agree', 'agree_notice', { id: item.id }, { tone: 'main' })],
    }))),
  ], about);
}
async function joiningScreen(asking: Asking, thing: string | null): Promise<Screen> {
  const joiners = await joiningDb(asking.supabase).loadMyJoining();
  const chosen = thing ? joiners.find((entry) => entry.player === thing) : joiners.length === 1 ? joiners[0] : undefined;
  if (chosen) return joinerScreen(chosen);
  return screen('Joining form', [section(null, joiners.map((joiner) => row(joiner.player, joinerName(joiner), { lines: [joiner.team], tags: [leftOf(joiner).length > 0 && tag(leftText(leftOf(joiner).length), 'warn')], buttons: [to('Open', 'joining', joiner.player)] })), { empty: "There's no joining form for you." })]);
}

// ---- The way in ----
const usesIt = (child: ChildMedia) => child.videoOn || child.numbersOn || child.permissions.some(({ mine }) => mine !== null);
/** Whether to offer the way in, by the website's rule, and how many of a family's players still need an answer. */
export async function mediaSummary(asking: Asking): Promise<{ shown: boolean; waiting: number; notices: number; newNotices: number; joining: { player: string; name: string; left: number }[] }> {
  const [children, teams, clubs, sent, joiners] = await Promise.all([loadFamilyMedia(asking.supabase), loadMediaTeams(asking.supabase), clubsRun(asking), weeksDb(asking.supabase).loadMyNotices(), joiningDb(asking.supabase).loadMyJoining()]);
  return {
    joining: joiners.filter((joiner) => leftOf(joiner).length > 0).map((joiner) => ({ player: joiner.player, name: firstWord(joiner), left: leftOf(joiner).length })),
    notices: sent.length, newNotices: sent.filter(noticeWaits).length, shown: teams.length > 0 || clubs.length > 0 || children.some(usesIt), waiting: children.filter(owesAnswer).length };
}
async function home(asking: Asking): Promise<Screen> {
  const [children, teams, clubs] = await Promise.all([family(asking), loadMediaTeams(asking.supabase), clubsRun(asking)]);
  if (children.length === 1 && teams.length + clubs.length === 0) return childScreen(children[0]!);
  if (teams.length === 1 && children.length + clubs.length === 0) return teamScreen(teams[0]!.id, await squadOf(asking, teams[0]!.id));
  return screen('Video and numbers', [
    children.length > 0 && section('Your family', children.map((child) => row(child.player, child.shown, { lines: [child.team], tags: [owesAnswer(child) && tag('Answer needed', 'warn')], buttons: [to('Open', 'child', child.player)] }))),
    teams.length > 0 && section('Your teams', teams.map((team) => row(team.id, team.name, { lines: [team.club], buttons: [to('Open', 'team', team.id)] }))),
    clubs.length > 0 && section('Clubs you run', clubs.map((club) => row(club.id, club.name, { lines: ['Nation, assessment and what teams can use'], buttons: [to('Open', 'club', club.id)] }))),
    children.length + teams.length + clubs.length === 0 && section(null, [], { empty: "There's nothing here for your account. It's for families, the people who coach a team and the people who run a club." }),
  ]);
}

export async function showMedia(asking: Asking, name: string, thing: string | null): Promise<Screen> {
  try {
    if (name === 'home') return await home(asking);
    if (name === 'joining') return await joiningScreen(asking, thing);
    if (name === 'notices') return await noticesScreen(asking);
    if (name === 'notice') return await noticeScreen(asking, uuid(thing));
    if (name === 'club') return await clubScreen(asking, uuid(thing));
    if (name === 'child') {
      const child = (await family(asking)).find((entry) => entry.player === thing);
      if (!child) throw new Error('not_allowed');
      return childScreen(child);
    }
    if (name === 'mine') {
      const [session, player] = (thing ?? '').split(':');
      const child = (await family(asking)).find((entry) => entry.player === player);
      if (!child) throw new Error('not_allowed');
      return await familyScreen(asking, uuid(session), child.player, child.shown, false);
    }
    if (Object.hasOwn(performanceScreens, name)) return await performanceScreens[name]!(asking, thing ?? '');
    const [team, inside] = (thing ?? '').split(':');
    const draw: Record<string, (squad: Squad) => Screen | Promise<Screen>> = {
      team: (squad) => teamScreen(team!, squad), videos: (squad) => videosScreen(asking, team!, squad), sessions: (squad) => sessionsScreen(asking, team!, squad), waiting: (squad) => waitingScreen(asking, team!, squad, uuid(inside)), session: () => performanceScreens['report']!(asking, uuid(inside)),
      permission: permissionScreen, sharing: (squad) => sharingScreen(team!, squad),
    };
    if (!Object.hasOwn(draw, name)) throw apiError(404, 'Not found');
    return await draw[name]!(await squadOf(asking, uuid(team)));
  } catch (error) {
    throw inWords(error);
  }
}

// ---- What the buttons do. The database decides whether this person may. ----
const act = <T extends z.ZodType>(takes: T, run: (asking: Asking, answers: z.output<T>) => Promise<string | Partial<Done> & { message: string }>) => ({ takes, run: run as (asking: Asking, answers: unknown) => Promise<string | Partial<Done> & { message: string }> });
const permission = { player: id, kind: oneOf(permissionKinds) };
/** A name from PlayerData for each choice on the matching form. */
const MATCH = 'm:';
const acts: Record<string, ReturnType<typeof act>> = {
  look_sessions: act(z.object({ team: id }), async ({ supabase }, { team }) => {
    const { arrived, more } = await checkTeam(supabase, team, true);
    return `${arrived === 0 ? 'Nothing new' : `${arrived} new ${arrived === 1 ? 'session' : 'sessions'}`}${more ? '. There are more: look again' : ''}`;
  }),
  match_people: act(z.looseObject({ team: id, checked: ticked }), async ({ supabase }, { team, checked, ...chosen }) => {
    if (!checked) throw refuse('Check every name first, then tick the box.');
    const people = Object.entries(chosen).filter(([key]) => key.startsWith(MATCH)).map(([key, player]) => ({ id: key.slice(MATCH.length), player: player === 'out' ? null : String(player) }));
    if (people.some(({ player }) => player === '')) throw refuse('Choose who each one is, or leave them out.');
    await savePeople(supabase, team, people);
    await checkTeam(supabase, team, true);
    return 'Players matched';
  }),
  joining_right: act(z.object({ player: id }), async ({ supabase }, input) => { await joiningDb(supabase).saveJoining(input.player, { part: 'details', wrong: '' }); return 'Thank you'; }),
  joining_details: act(z.object({ player: id, wrong: said(500) }), async ({ supabase }, input) => { await joiningDb(supabase).saveJoining(input.player, { part: 'details', wrong: input.wrong }); return 'Sent to staff'; }),
  joining_contacts: act(z.object({ player: id, oneName: said(120), onePhone: said(40), oneWho: z.string().max(60).default(''), twoName: z.string().max(120).default(''), twoPhone: z.string().max(40).default(''), twoWho: z.string().max(60).default('') }), async ({ supabase }, { player, ...input }) => {
    await joiningDb(supabase).saveJoining(player, { part: 'contacts', ...input });
    return 'Saved';
  }),
  joining_health: act(z.object({ player: id, conditions: z.string().max(2000).default(''), treatment: z.string().max(2000).default(''), dietary: z.string().max(1000).default(''), nothing: ticked, urgent: oneOf(['yes', 'no']) }), async ({ supabase }, { player, urgent, ...input }) => {
    // Something written beats the tick: an allergy must never be lost to it.
    await joiningDb(supabase).saveJoining(player, { part: 'health', ...input, nothing: input.nothing && !input.conditions.trim() && !input.treatment.trim(), treatmentOk: urgent === 'yes' });
    return 'Saved';
  }),
  joining_kit: act(z.looseObject({ player: id }), async ({ supabase }, { player, ...sizes }) => {
    await joiningDb(supabase).saveJoining(player, { part: 'kit', sizes: Object.fromEntries(Object.entries(sizes).filter(([key]) => key.startsWith('k:')).map(([key, value]) => [key.slice(2), String(value)])) });
    return 'Saved';
  }),
  joining_same: act(z.object({ player: id }), async ({ supabase }, input) => { await joiningDb(supabase).saveJoining(input.player, { part: 'same' }); return 'Thank you'; }),
  agree_notice: act(z.object({ id }), async ({ supabase }, input) => { await weeksDb(supabase).readNotice(input.id, true); return 'Thank you'; }),
  say_yes: act(z.object({ ...permission, asked: ticked }), async ({ supabase }, input) => { await answerPermission(supabase, input.player, input.kind, true, input.asked); return 'Saved: yes'; }),
  say_no: act(z.object(permission), async ({ supabase }, input) => { await answerPermission(supabase, input.player, input.kind, false, false); return 'Saved: no'; }),
  save_video: act(z.object({ team: id, video: perhapsId, kind: oneOf(['clip', 'match']), event: perhapsId, title: said(160), url: said(500), start: z.string().max(8).default(''), told: ticked, looked: ticked, families: ticked }), async ({ supabase }, input) => {
    const startsAt = readStart(input.start);
    if (startsAt === undefined) throw refuse('Write the start as minutes and seconds, like 12:30.');
    if (!input.looked) throw refuse("Check first that nobody who isn't to be filmed is in it.");
    await saveVideo(supabase, input.team, input.video, { eventId: input.event, kind: input.kind, title: input.title, url: input.url, startsAt, told: input.told, families: input.families });
    return 'Video saved';
  }),
  keep_video: act(z.object({ video: id }), async ({ supabase }, input) => { await keepVideo(supabase, input.video); return 'Kept for another year'; }),
  remove_video: act(z.object({ video: id }), async ({ supabase }, input) => { await removeVideo(supabase, input.video); return 'Link deleted'; }),
  share_session: act(z.object({ session: id, share: ticked }), async ({ supabase }, input) => { await shareSession(supabase, input.session, input.share); return input.share ? 'Shared. Each family sees their own player only.' : 'Families can no longer see it'; }),
  // An empty place to go sends the phone back to the list.
  remove_session: act(z.object({ session: id }), async ({ supabase }, input) => { await removeSession(supabase, input.session); return { message: 'Deleted', go: { screen: 'sessions', id: '' } }; }),
  keep_waiting: act(z.object({ session: id, event: perhapsId, label: said(120) }), async ({ supabase }, input) => { const kept = await keepWaiting(supabase, input.session, input.event, input.label); return { message: 'Checked. Not shared yet.', go: kept ? { screen: 'report', id: kept } : { screen: 'sessions', id: '' } }; }),
  leave_waiting: act(z.object({ session: id }), async ({ supabase }, input) => { await leaveWaiting(supabase, input.session); return { message: 'Left out', go: { screen: 'sessions', id: '' } }; }),
  save_sharing: act(z.object({ team: id, who: oneOf(['manager', 'coaches']), clips: ticked, full: ticked, distance: ticked, sprints: ticked, speed: ticked, eights: ticked, positions: ticked.nullish() }), async ({ supabase }, input) => {
    await saveSharing(supabase, input.team, { who: input.who, clips: input.clips, fullMatches: input.full, distance: input.distance, sprints: input.sprints, speed: input.speed, underEights: input.eights, positions: input.positions ?? false });
    return 'Saved';
  }),
  save_club: act(z.object({ club: id, nation: oneOf(nations), by: perhaps(120), on: perhapsDay, video: ticked, numbers: ticked, full: ticked, positions: ticked }), async ({ supabase }, input) => {
    await saveClubMedia(supabase, input.club, { nation: input.nation, videoOn: input.video, numbersOn: input.numbers, fullMatchesOk: input.full, positionsOn: input.numbers && input.positions, signedOn: input.on, signedBy: input.by });
    return 'Club settings saved';
  }),
};
export async function doMedia(asking: Asking, name: string, answers: Record<string, string>): Promise<Done> {
  const found = Object.hasOwn(acts, name) ? acts[name] : Object.hasOwn(performanceActs, name) ? performanceActs[name] : undefined;
  if (!found) throw apiError(404, "This version of the app can't do that. Update it and try again.");
  const parsed = found.takes.safeParse(answers);
  if (!parsed.success) throw apiError(400, 'Something is missing or too long. Check the form.');
  try {
    const outcome = await found.run(asking, parsed.data);
    return { show: null, fill: null, go: null, table: null, ...(typeof outcome === 'string' ? { message: outcome } : outcome) };
  } catch (error) {
    throw inWords(error);
  }
}
