import { z } from 'zod/v4';
import { availabilityLabel, concussionDates, foodMoments, injuryParts, injuryTypes, momentLabel, painUp, painWord, REPEAT_DAYS, repeatText, samePlaceBefore, stageOf, starterGuides, stepName, wordsToAvoid, type FoodMoment } from '../care';
import type { FoodGuide } from '../db/care';
import type { Injury } from '../db/core';
import { academyTestsList, comparisons, lowerIsBetter, placeLabel, quarterCounts, SMALLEST_GROUP, type Tested } from '../growing';
import { bandLabel, FAST_GROWTH, playDownText, quarterStart, summarise } from '../growth';
import { addDays, dayText } from '../rules';
import { quarterLabels } from '../scouting';
import { act, amount, count, dayAsked, id, ids, inSquad, nameIn, oneOf, people, perhaps, perhapsAmount, perhapsDay, perhapsTime, refuse, said, ticked, type Act, type Named, type Phone } from './kit';
import { ask, form, from, go, maybe, pick, press, row, screen, section, tag, visit, words, type Button, type Screen, type ScreenName } from './screen';

type Screens = Partial<Record<ScreenName, (phone: Phone, id: string | null) => Promise<Screen>>>;

// Growth and load -----------------------------------------------------------
async function growth(phone: Phone): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const { squad, squads } = inSquad(phone, await phone.players());
  const canMeasure = academy.growth_enabled && (access.physio || access.head || access.analyst);
  const nameOf = nameIn(squad);
  const [rows, load, playDowns] = await Promise.all([
    academy.growth_enabled ? db.loadGrowth(academy.id) : [], db.loadLoad(academy.id), academy.growth_enabled ? db.loadPlayDowns(squad.map((player) => player.id)) : [],
  ]);
  const found = squad.map((player) => ({ player, grown: summarise(rows.filter((entry) => entry.player_id === player.id)) }));
  const isDone = (entry: (typeof found)[number]) => !!entry.grown && entry.grown.measuredOn >= quarterStart(today);
  const watch = found.filter((entry) => (entry.grown?.signs ?? 0) >= 2);
  const shared = found.filter((entry) => entry.grown?.percent).sort((a, b) => a.grown!.percent! - b.grown!.percent!);
  const loads = load.filter((entry) => entry.weeks_logged >= 2 && entry.usual_week > 0 && squad.some((player) => player.id === entry.player_id));
  const latest = [...new Map([...playDowns].reverse().map((entry) => [entry.player_id, entry])).values()];
  // Whoever still needs measuring this quarter comes first.
  const queue = [...found].sort((a, b) => Number(isDone(a)) - Number(isDone(b)));
  return screen(!academy.growth_enabled ? 'Growth and load' : watch.length === 0 ? 'Nobody is growing unusually fast' : watch.length === 1 ? 'One player is growing fast' : `${watch.length} players are growing fast`, [
    !academy.growth_enabled && section('Growth is switched off', [], { empty: "Height, weight and growth are health information about children. They can be recorded once the academy's data protection assessment is signed.", buttons: [access.head && go('Go to Settings', 'settings')] }),
    academy.growth_enabled && section('Keep an eye on', watch.map(({ player, grown }) => row(player.id, player.shown, {
      lines: [
        words(`${grown!.percent}% of adult height`, grown!.band && bandLabel[grown!.band].toLowerCase()), grown!.cmPerYear === null ? 'Needs a second reading' : `${grown!.cmPerYear} cm a year`,
        player.change ? `Training changed until ${dayText(player.change.until)}` : 'Training not changed',
      ],
      tags: [grown!.jointPain && tag('Joint pain', 'warn')], buttons: [go('Open', 'player', player.id)],
    })), {
      empty: `Nobody shows two or more of the signs: 86% to 94% of adult height, growing ${FAST_GROWTH} cm a year or more${canMeasure ? ', or pain around a joint' : ''}.`,
      note: "These signs start a conversation with the physio. They don't decide who is picked.",
    }),
    academy.growth_enabled && section('Share of predicted adult height', shared.map(({ player, grown }) => row(player.id, player.shown, {
      lines: [words(`${grown!.percent}%`, bandLabel[grown!.band!].toLowerCase())], bar: { share: Math.max(0, Math.min(1, (grown!.percent! - 80) / 20)), mark: null },
    })), { empty: "No predicted heights yet. Add them with each player's measurement.", note: shared.length ? 'Bars run from 80% to 100%. The growth spurt is from 85% to 96%.' : null }),
    section("This week against each player's usual", loads.map((entry) => {
      const share = entry.this_week / entry.usual_week;
      return row(entry.player_id, nameOf(entry.player_id), { lines: [`${Math.round(share * 100)}% of their usual week`], bar: { share: Math.min(1, share / 2), mark: 0.5 } });
    }), { empty: 'Not enough sessions logged yet. It needs two weeks of history for a player.', note: loads.length ? "The mark is the player's own average week over the last four. It doesn't predict injury." : null }),
    academy.growth_enabled && section('Playing down an age group', latest.map((entry) => {
      const live = entry.expires_on !== null && entry.expires_on >= today;
      return row(entry.id, nameOf(entry.player_id), {
        tags: [entry.status === 'approved' ? tag(live ? `Until ${dayText(entry.expires_on)}` : `Ended ${dayText(entry.expires_on)}`, live ? 'good' : 'bad') : entry.status === 'submitted' ? tag(`Sent ${dayText(entry.submitted_on)}`, 'warn') : tag('Declined')],
        buttons: canMeasure && entry.status === 'submitted' ? [press('Approved today', 'answer_play_down', { id: entry.id, approved: 'yes' }), press('Declined', 'answer_play_down', { id: entry.id }, { confirm: 'Record this application as declined?' })] : [],
      });
    }), {
      empty: academy.book.play_down_by ? 'No applications yet.' : 'Nothing to record here.', note: playDownText(academy.book, today),
      buttons: [canMeasure && !!academy.book.play_down_by && squad.length > 0 && form('Record an application', 'send_play_down', "An application you've sent", [pick('player', 'Player', people(squad))], { submit: 'Record' })],
    }),
  ], {
    detail: academy.growth_enabled ? `${found.filter(isDone).length} of ${count(squad.length, 'player', 'players')} measured this quarter` : null, squads,
    buttons: [canMeasure && squad.length > 0 && form('Record measurements', 'add_measurement', 'Record a measurement', [
      pick('player', 'Player', queue.map((entry) => ({ value: entry.player.id, label: `${entry.player.shown}, ${entry.player.teamName}${isDone(entry) ? ' (done this quarter)' : ''}` })), { value: queue[0]!.player.id }),
      ask('date', 'day', 'Measured on', { value: today }), ask('number', 'height', 'Height, cm'), maybe('number', 'weight', 'Weight, kg'), maybe('number', 'predicted', 'Predicted adult height, cm', { hint: "From the academy's growth screening" }), maybe('tick', 'pain', 'Pain or symptoms around a joint'),
    ], { next: 'player', submit: 'Save and go to the next player', tone: 'main' })],
  });
}

// Late developers -----------------------------------------------------------
async function late(phone: Phone): Promise<Screen> {
  const { academy, db, today } = phone;
  const everyone = await phone.players();
  const { squad, squads } = inSquad(phone, everyone);
  const [ages, grown, futures, groups] = await Promise.all([db.loadAges(academy.id), academy.growth_enabled ? db.loadGrowth(academy.id) : [], db.loadFutures(everyone.map((player) => player.id)), db.loadBandGroups(academy.id, today)]);
  const age = new Map(ages.map((entry) => [entry.player_id, entry]));
  const percent = new Map(everyone.flatMap((player) => { const share = summarise(grown.filter((entry) => entry.player_id === player.id))?.percent; return share ? [[player.id, share] as const] : []; }));
  const byShare = (players: Named[]) => players.filter((player) => percent.has(player.id)).sort((a, b) => percent.get(a.id)! - percent.get(b.id)!);
  const waiting = new Map(futures.map((entry) => [entry.player_id, entry]));
  const counts = quarterCounts(squad.flatMap((player) => age.get(player.id)?.quarter ?? []));
  const quarters = quarterLabels(academy.book);
  const known = counts.reduce((sum, value) => sum + value, 0);
  const futuresFields = (entry?: (typeof futures)[number]) => [
    ask('long', 'why', 'Why wait?', { max: 500, value: entry?.why ?? '' }), ask('long', 'support', 'What will they get?', { max: 500, value: entry?.support ?? '', hint: 'For example: sessions with the squad below, or dual registration' }),
    ask('date', 'review', 'Look again on', { value: entry?.review_on ?? addDays(today, 90) }), maybe('date', 'told', 'Family told on', { value: entry?.family_told_on ?? '' }),
  ];
  const futuresNote = 'For players you mean to be patient with. Only coaches see this list.';
  return screen('Late developers', [
    section('Futures', squad.filter((player) => waiting.has(player.id)).map((player) => {
      const entry = waiting.get(player.id)!;
      return row(player.id, player.shown, {
        lines: [entry.why, entry.support], tags: [entry.review_on < today ? tag('Look again now', 'bad') : tag(`Look again ${dayText(entry.review_on)}`), entry.family_told_on ? tag('Family told', 'good') : tag('Family not told', 'warn')],
        buttons: [form('Change', 'save_futures', `${player.shown}, Futures`, futuresFields(entry), { fixed: { player: player.id, known: 'yes' }, note: futuresNote }), press('Take off the list', 'remove_futures', { player: player.id }, { confirm: `Take ${player.shown} off the Futures list?`, tone: 'danger' })],
      });
    }), {
      empty: "Nobody yet. Use it for players you'd rather wait for than release.",
      buttons: [squad.some((player) => !waiting.has(player.id)) && form('Add a player', 'save_futures', 'Add to Futures', [pick('player', 'Player', people(squad.filter((player) => !waiting.has(player.id)))), ...futuresFields()], { note: futuresNote, tone: 'main' })],
    }),
    section('When they were born', known === 0 ? [] : counts.map((value, at) => row(`q${at}`, quarters[at]!, { lines: [count(value, 'player', 'players')], bar: { share: value / Math.max(...counts), mark: null } })), {
      empty: 'No birth dates are recorded.', note: known ? `${counts[0] + counts[1]} of ${known} were born in the first half of the age group's year. If selection were blind to birth month you'd expect about ${Math.round(known / 2)}.` : null,
    }),
    section('Furthest from their adult height first', byShare(squad).map((player) => row(player.id, player.shown, { lines: [words(`${percent.get(player.id)}% of adult height`, age.has(player.id) && `aged ${age.get(player.id)!.age}`, age.has(player.id) && `born ${quarters[age.get(player.id)!.quarter - 1]}`)] })), {
      empty: academy.growth_enabled ? 'Nobody has a predicted adult height yet. Record measurements first.' : 'This needs growth measurements, which are switched off.',
      buttons: [percent.size > 0 && form('Plan a mixed-age group', 'plan_group', 'Plan a mixed-age group', [
        ask('people', 'players', 'Players', { options: byShare(everyone).map((player) => ({ value: player.id, label: `${player.shown}, ${percent.get(player.id)}%, ${player.teamName}` })), hint: 'Listed from furthest to nearest their adult height. Pick a run of players at a similar stage.' }),
        ask('text', 'title', 'Name families will see', { value: 'Mixed-age session', max: 120, hint: 'Keep growth out of it' }), ask('date', 'day', 'Day', { value: addDays(today, 7) }), maybe('time', 'time', 'Time', { value: '18:00' }), maybe('text', 'place', 'Where', { max: 160 }),
      ], { note: 'Players at a similar stage of growth, whatever their squad. Families see the name, day, time and place.', submit: 'Plan it and show families' })],
    }),
    groups.length > 0 && section('Mixed-age groups coming up', groups.map((group) => row(group.id, group.title, {
      lines: [words(dayText(group.on_day), group.starts_at?.slice(0, 5), group.place), group.academy_band_players.map((entry) => everyone.find((player) => player.id === entry.player_id)?.shown).filter(Boolean).join(', ')],
      buttons: [press('Cancel it', 'cancel_group', { id: group.id }, { confirm: 'Cancel this group? Families will stop seeing it.', tone: 'danger' })],
    }))),
  ], { detail: "Who is being judged against bigger, older players, and what you're doing about it.", squads });
}

// Fitness tests -------------------------------------------------------------
async function tests(phone: Phone): Promise<Screen> {
  const { academy, db, today } = phone;
  const everyone = await phone.players();
  const { squad, squads } = inSquad(phone, everyone);
  const [results, ages, grown] = await Promise.all([db.loadTests(academy.id), db.loadAges(academy.id), academy.growth_enabled ? db.loadGrowth(academy.id) : []]);
  const age = new Map(ages.map((entry) => [entry.player_id, entry.age]));
  const band = new Map(everyone.map((player) => [player.id, summarise(grown.filter((entry) => entry.player_id === player.id))?.band ?? null]));
  const names = [...new Set(results.map((entry) => entry.test_name))].sort();
  const preset = Object.fromEntries(academyTestsList.map((entry) => [entry.name, `${entry.name}, ${entry.unit}`]));
  return screen('Fitness tests', names.length === 0 ? [section(null, [], { empty: 'No results yet.' })] : names.map((test) => {
    const lower = lowerIsBetter(test);
    const history = (playerId: string) => results.filter((entry) => entry.test_name === test && entry.player_id === playerId);
    const tested: Tested[] = everyone.filter((player) => history(player.id).length).map((player) => ({ id: player.id, value: history(player.id).at(-1)!.value, band: band.get(player.id) ?? null, age: age.get(player.id) ?? null }));
    return section(test, tested.filter((entry) => squad.some((player) => player.id === entry.id)).map((entry) => {
      const rows = history(entry.id);
      const last = rows.at(-1)!;
      const before = rows.at(-2);
      const change = before ? Math.round((last.value - before.value) * 100) / 100 : null;
      const better = change !== null && change !== 0 && change < 0 === lower;
      const place = comparisons(entry, tested, lower);
      return row(`${test}-${entry.id}`, everyone.find((player) => player.id === entry.id)!.shown, {
        lines: [
          words(`${last.value} ${last.unit ?? ''}`.trim(), dayText(last.test_date), change !== null && (change === 0 ? 'no change' : `${Math.abs(change)} ${last.unit ?? ''} ${better ? 'better' : lower ? 'slower' : 'lower'}`)),
          place.stage && `${placeLabel[place.stage]} of ${place.stageSize} at the same growth stage`, place.age && `${placeLabel[place.age]} of ${place.ageSize} the same age`, !place.stage && !place.age && 'Too few players to compare',
        ],
      });
    }), { empty: 'No results in this squad.' });
  }), {
    detail: `Beside players at the same growth stage as well as the same age, so a smaller player isn't marked down for growing later. Groups need at least ${SMALLEST_GROUP} players.`, squads,
    buttons: [squad.length > 0 && form('Record a test', 'save_tests', 'Record a test', [
      pick('test', 'Test', [...from(preset), { value: 'other', label: 'Another test' }], { value: academyTestsList[0].name }), ask('text', 'name', 'Its name', { max: 80, when: { key: 'test', is: ['other'] } }), maybe('text', 'unit', 'Unit', { max: 12, when: { key: 'test', is: ['other'] } }),
      ask('date', 'day', 'Day', { value: today }), ...squad.map((player) => maybe('number', `p:${player.id}`, player.shown)),
    ], { note: 'Fill in the players who did it and leave the rest empty. Saving the same test and day again corrects it.', submit: 'Save results', tone: 'main' })],
  });
}

// Injuries ------------------------------------------------------------------
const pastFor = async (phone: Phone, open: Injury[]): Promise<Injury[]> =>
  open.length ? phone.db.loadPastInjuries(open.map((entry) => entry.player_id), addDays(open.reduce((day, entry) => (entry.injury_date < day ? entry.injury_date : day), phone.today), -REPEAT_DAYS - 1)) : [];
async function injuries(phone: Phone): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const players = await phone.players();
  const found = await db.loadInjuries(players.map((player) => player.id));
  const [recovery, past] = await Promise.all([db.loadRecovery(academy.recovery_enabled ? found.map((entry) => entry.id) : []), pastFor(phone, found)]);
  const nameOf = nameIn(players);
  return screen(found.length === 0 ? 'Nobody is injured' : found.length === 1 ? 'One player is injured' : `${found.length} players are injured`, [
    section(null, found.map((entry) => {
      const plan = recovery.plans.find((candidate) => candidate.injury_id === entry.id);
      const up = painUp(recovery.days.filter((day) => day.injury_id === entry.id && day.day >= addDays(today, -28)));
      return row(entry.id, nameOf(entry.player_id), {
        lines: [words(entry.body_part, entry.injury_type.toLowerCase(), dayText(entry.injury_date)), stepName(entry.rtp_phase, entry.injury_type === 'Concussion')],
        tags: [up && tag('Pain is up', 'warn'), samePlaceBefore(entry, past) && tag('Same place as before', 'warn'), academy.recovery_enabled && !plan?.shared_at && tag(plan ? 'Plan not shared' : 'No plan yet')], buttons: [go('Open', 'injury', entry.id)],
      });
    }), { empty: 'Injuries you record stay here until the player is back playing.' }),
    !academy.recovery_enabled && section('Family recovery plans are switched off', [], { empty: 'Once the head of academy switches them on, you can share a plan and exercises, and families can tell you how each day went.', buttons: [access.head && go('Go to Settings', 'settings')] }),
  ], {
    detail: "Only you see this. To tell coaches what to do differently, change the player's training.",
    buttons: [players.length > 0 && form('Record an injury', 'add_injury', 'Record an injury', [
      pick('player', 'Player', people(players)), ask('date', 'day', 'When', { value: today }), pick('part', 'Where', injuryParts.map((value) => ({ value, label: value }))), pick('type', 'Type', injuryTypes.map((value) => ({ value, label: value }))),
      pick('severity', 'Severity', from({ minor: 'Minor', moderate: 'Moderate', severe: 'Severe' }), { value: 'moderate' }), maybe('long', 'notes', 'Notes', { max: 2000 }),
    ], { note: "Only you and the player's family see this. Tell coaches what to change with a training change.", tone: 'main' })],
  });
}

const doneWord: Record<string, string> = { all: 'did all of it', some: 'did some of it', none: "didn't do it" };
async function injury(phone: Phone, injuryId: string | null): Promise<Screen> {
  const { academy, db, today } = phone;
  const players = await phone.players();
  const found = (await db.loadInjuries(players.map((player) => player.id))).find((entry) => entry.id === injuryId);
  if (!found) throw refuse('This player is back playing, or the injury was removed.');
  const [recovery, past] = await Promise.all([db.loadRecovery(academy.recovery_enabled ? [found.id] : []), pastFor(phone, [found])]);
  const before = samePlaceBefore(found, past);
  const plan = recovery.plans[0];
  const days = recovery.days.filter((day) => day.day >= addDays(today, -28));
  const who = players.find((player) => player.id === found.player_id);
  const concussion = found.injury_type === 'Concussion';
  const dates = concussionDates(found.injury_date, found.symptom_free_since);
  const step = found.rtp_phase;
  // The database refuses these too. Leaving the button out says why sooner.
  const trainingWaits = concussion && step === 4 && (!dates.fullTraining || dates.fullTraining > today);
  const matchWaits = concussion && step === 5 && (!dates.match || dates.match > today);
  const planButton = (share: boolean): Button => form(plan?.shared_at ? 'Change the plan' : share ? 'Write and share a plan' : plan ? 'Change the draft' : 'Write a draft', 'save_recovery', `Recovery plan for ${who?.shown}`, [
    ask('long', 'summary', "What's wrong and what happens next", { max: 2000, value: plan?.summary ?? '', hint: "Use words they'd use at home." }), maybe('text', 'aim', 'Working towards', { max: 300, value: plan?.aim ?? '', hint: 'For example: jogging without pain' }),
    maybe('date', 'nextOn', 'Next appointment', { value: plan?.next_on ?? '' }), maybe('time', 'nextTime', 'Time', { value: plan?.next_time?.slice(0, 5) ?? '' }), maybe('text', 'nextPlace', 'Where', { max: 200, value: plan?.next_place ?? '' }),
    maybe('text', 'contact', 'Who to ask', { max: 120, value: plan?.contact_name ?? '' }), maybe('phone', 'phone', 'Phone', { max: 40, value: plan?.contact_phone ?? '' }),
  ], { fixed: { id: found.id, ...(share ? { share: 'yes' } : {}) }, note: "Written for the player and their family. Coaches don't see it.", submit: plan?.shared_at ? 'Save. The family sees it straight away' : share ? 'Share with the family' : 'Save as a draft', tone: share ? 'main' : 'plain' });
  return screen(who?.shown ?? 'Injury', [
    before && section(null, [row('before', repeatText(before))]),
    section('Steps back to playing', [row('step', stepName(step, concussion), {
      lines: [step < 5 && `Next: ${stepName(step + 1, concussion).toLowerCase()}`, found.notes], tags: [painUp(days) && tag('Pain is up', 'warn')], bar: { share: (step + 1) / 6, mark: null },
    })], {
      note: concussion ? `${dates.fullTraining && dates.match ? `Earliest full training ${dayText(dates.fullTraining)}. Earliest match ${dayText(dates.match)}.` : 'Full training and matches wait until you record the first day without symptoms.'} A doctor or physio decides, never the dates alone.` : null,
      buttons: [
        step < 5 && !trainingWaits && press('Move to the next step', 'injury_step', { id: found.id, step: String(step + 1) }, { tone: 'main' }),
        step === 5 && !matchWaits && press('Back to playing', 'injury_over', { id: found.id }, { tone: 'main', confirm: `Is ${who?.shown} back playing? This closes the injury.` }),
        step > 0 && press('Go back a step', 'injury_step', { id: found.id, step: String(step - 1) }),
        concussion && form(found.symptom_free_since ? `No symptoms since ${dayText(found.symptom_free_since)}. Change` : 'Record the first day without symptoms', 'symptom_free', 'No symptoms at rest', [ask('date', 'since', 'First day with no symptoms at rest', { value: found.symptom_free_since ?? today })], { fixed: { id: found.id } }),
        concussion && found.symptom_free_since && press('Symptoms are back', 'symptoms_back', { id: found.id }, { confirm: 'Start the count again?', tone: 'danger' }),
      ],
    }),
    academy.availability_enabled && section('What the head of academy sees', [row('ready', availabilityLabel[stageOf(step)], { lines: [found.look_again_on ? `You look at it again on ${dayText(found.look_again_on)}` : 'No day set to look at it again'] })], {
      note: 'Nothing else about the injury.', buttons: [form(found.look_again_on ? 'Change the day' : 'Set the day', 'look_again', 'When you look at it again', [maybe('date', 'day', 'Day', { value: found.look_again_on ?? '', hint: 'The head of academy sees this day.' })], { fixed: { id: found.id } })],
    }),
    academy.recovery_enabled && section('Plan for the family', plan ? [row('plan', plan.summary, {
      lines: [plan.aim && `Working towards: ${plan.aim}`, plan.next_on && `Next appointment ${words(dayText(plan.next_on), plan.next_time?.slice(0, 5), plan.next_place)}`], tags: [plan.shared_at ? tag(`Shared ${dayText(plan.shared_at)}`, 'good') : tag("Draft. The family can't see it", 'warn')],
    })] : [], { empty: 'None yet.', buttons: plan?.shared_at ? [planButton(false)] : [planButton(true), planButton(false)] }),
    plan && section('Exercises', recovery.exercises.map((entry) => row(entry.id, entry.name, {
      lines: [entry.how], buttons: [entry.link && visit('Video', entry.link), press('Stop', 'end_exercise', { id: entry.id }, { confirm: `Stop "${entry.name}"?`, tone: 'danger' })],
    })), { empty: 'None yet.', buttons: [form('Add an exercise', 'add_exercise', 'Add an exercise', [ask('text', 'name', 'Exercise', { max: 160 }), maybe('long', 'how', 'How much, and what to watch for', { max: 1000 }), maybe('link', 'link', 'Link to a video', { max: 500, hint: 'Starts with https://' })], { fixed: { id: found.id }, submit: 'Add' })] }),
    plan?.shared_at && section("What they've told you", days.slice(0, 7).map((day) => row(day.day, dayText(day.day), { lines: [`${painWord(day.pain)} (${day.pain} of 10), ${doneWord[day.done]}`, day.note] })), { empty: 'Nothing logged yet.' }),
  ], { detail: words(found.body_part, found.injury_type.toLowerCase(), dayText(found.injury_date)), buttons: [who && go('Open their record', 'player', who.id)] });
}

// Food ----------------------------------------------------------------------
async function food(phone: Phone): Promise<Screen> {
  const { academy, access, db, today } = phone;
  const guides = await db.loadFood(academy.id);
  const writes = access.head || access.nutritionist;
  const missing = starterGuides.filter((entry) => !guides.some((guide) => guide.moment === entry.moment));
  const fields = (guide?: FoodGuide) => [
    pick('moment', "When it's for", from(momentLabel, foodMoments), { value: guide?.moment ?? 'every_day' }), ask('text', 'title', 'Title', { max: 160, value: guide?.title ?? '' }),
    ask('long', 'body', 'Guide', { max: 6000, value: guide?.body ?? '', hint: 'No calories, weights, targets or "good and bad" food. They can harm young players\' eating.' }),
  ];
  const old = (guide: FoodGuide) => !!guide.review_on && guide.review_on < today;
  return screen('Food', [
    writes && missing.length > 0 && section('Start from our drafts', [], { empty: `There ${missing.length === 1 ? 'is one plain-language draft' : `are ${missing.length} plain-language drafts`} for your nutritionist to correct. Families see nothing until each one is approved.`, buttons: [press(missing.length === 1 ? 'Add it' : 'Add them', 'add_food_drafts', {})] }),
    section(null, [...guides].sort((a, b) => foodMoments.indexOf(a.moment as FoodMoment) - foodMoments.indexOf(b.moment as FoodMoment)).map((guide) => row(guide.id, guide.title, {
      lines: [momentLabel[guide.moment as FoodMoment], guide.body, guide.approved_on ? `Approved by ${guide.approved_by}, ${guide.approved_qualification}, ${dayText(guide.approved_on, true)}` : `Last changed by ${guide.updated_by_name}, ${dayText(guide.updated_at, true)}`],
      tags: [guide.approved_on ? (old(guide) ? tag('Due another check', 'warn') : tag('Families can see this', 'good')) : tag('Draft', 'warn')],
      buttons: writes ? [
        (!guide.approved_on || old(guide)) && form('Approve', 'approve_food', `Approve "${guide.title}"`, [
          ask('text', 'name', "Nutritionist's name", { max: 120 }), ask('text', 'qualification', 'Qualification', { max: 160, hint: 'For example: registered dietitian, or on the Sport and Exercise Nutrition Register' }), ask('tick', 'read', 'They have read this version and it suits our players'),
        ], { fixed: { id: guide.id, readAt: guide.updated_at }, note: "Families see the nutritionist's name and qualification beside the guide. You'll be asked to check it again in a year.", submit: 'Approve and show families', tone: 'main' }),
        form('Change', 'save_food', 'Change this guide', fields(guide), { fixed: { id: guide.id }, note: guide.approved_on ? 'Changing the words takes its approval away. Families stop seeing it until a nutritionist approves it again.' : 'Families see it once a nutritionist has approved it.' }),
        press('Remove', 'remove_food', { id: guide.id }, { confirm: `Remove "${guide.title}"?`, tone: 'danger' }),
      ] : [],
    })), { empty: 'No guides yet.' }),
  ], { detail: 'Simple advice for players and families, approved by a nutritionist.', buttons: [writes && form('Write a guide', 'save_food', 'New guide', fields(), { note: 'Families see it once a nutritionist has approved it.', tone: 'main' })] });
}

export const bodyScreens: Screens = { growth, late, tests, injuries, injury, food };

const step = z.string().transform(Number).pipe(z.number().int().min(0).max(5));
export const bodyActs = {
  add_measurement: act(z.object({ player: id, day: dayAsked, height: amount.pipe(z.number().max(250)), weight: perhapsAmount, predicted: perhapsAmount, pain: ticked }), async ({ db }, input) => {
    if (input.predicted !== null && input.predicted < input.height) throw refuse("The predicted height is below today's height. Check both.");
    await db.addMeasurement({ player_id: input.player, measured_on: input.day, height_cm: input.height, weight_kg: input.weight, predicted_adult_cm: input.predicted, joint_pain: input.pain });
    return 'Measurement saved';
  }),
  send_play_down: act(z.object({ player: id }), async ({ db, today }, input) => { await db.submitPlayDown(input.player, today); return 'Application recorded'; }),
  answer_play_down: act(z.object({ id, approved: ticked }), async ({ db, today }, input) => { await db.answerPlayDown(input.id, input.approved ? today : null); return input.approved ? 'Approval recorded' : 'Recorded as declined'; }),
  save_futures: act(z.object({ player: id, known: ticked, why: said(500), support: said(500), review: dayAsked, told: perhapsDay }), async ({ db }, input) => {
    await db.saveFutures(!input.known, input.player, { why: input.why, support: input.support, review_on: input.review, family_told_on: input.told });
    return 'Saved';
  }),
  remove_futures: act(z.object({ player: id }), async ({ db }, input) => { await db.removeFutures(input.player); return 'Taken off the list'; }),
  plan_group: act(z.object({ players: ids, title: said(120), day: dayAsked, time: perhapsTime, place: perhaps(160) }), async ({ db, academy }, input) => {
    await db.planBandGroup(academy.id, { title: input.title, day: input.day, time: input.time ?? '', place: input.place ?? '', playerIds: input.players });
    return 'Group planned';
  }),
  cancel_group: act(z.object({ id }), async ({ db }, input) => { await db.removeBandGroup(input.id); return 'Group cancelled'; }),
  save_tests: act(z.object({ test: said(80), name: perhaps(80), unit: perhaps(12), day: dayAsked }).catchall(z.string()), async ({ db }, input) => {
    const preset = academyTestsList.find((entry) => entry.name === input.test);
    const name = preset?.name ?? input.name;
    if (!name) throw refuse('Give the test a name.');
    const written = Object.entries(input).filter(([key, value]) => key.startsWith('p:') && String(value).trim()).map(([key, value]) => [key.slice(2), Number(String(value).replace(',', '.'))] as const);
    if (written.length === 0) throw refuse('Add at least one result.');
    if (written.some(([, value]) => !(value > 0))) throw refuse('Results need to be numbers above zero.');
    await db.saveTests(input.day, name, preset?.unit ?? input.unit ?? '', Object.fromEntries(written));
    return `${count(written.length, 'result', 'results')} saved`;
  }),
  add_injury: act(z.object({ player: id, day: dayAsked, part: oneOf(injuryParts), type: oneOf(injuryTypes), severity: oneOf(['minor', 'moderate', 'severe']), notes: perhaps(2000) }), async ({ db }, input) => {
    await db.addInjury({ player_id: input.player, injury_date: input.day, body_part: input.part, injury_type: input.type, severity: input.severity, notes: input.notes });
    return 'Injury recorded';
  }),
  injury_step: act(z.object({ id, step }), async ({ db }, input) => { await db.moveInjury(input.id, { rtp_phase: input.step }); return 'Step changed'; }),
  injury_over: act(z.object({ id }), async ({ db }, input) => { await db.moveInjury(input.id, { resolved_at: new Date().toISOString() }); return { message: 'Back to playing', go: { screen: 'injuries' as const, id: '' } }; }),
  symptom_free: act(z.object({ id, since: dayAsked }), async ({ db }, input) => { await db.setSymptomFree(input.id, input.since); return 'Saved'; }),
  look_again: act(z.object({ id, day: perhapsDay }), async ({ db }, input) => { await db.setLookAgain(input.id, input.day); return 'Saved'; }),
  symptoms_back: act(z.object({ id }), async ({ db }, input) => { await db.setSymptomFree(input.id, null); return 'The count starts again'; }),
  save_recovery: act(z.object({ id, share: ticked, summary: said(2000), aim: perhaps(300), nextOn: perhapsDay, nextTime: perhapsTime, nextPlace: perhaps(200), contact: perhaps(120), phone: perhaps(40) }), async ({ db }, input) => {
    const plan = (await db.loadRecovery([input.id])).plans[0];
    const sharing = input.share && !plan?.shared_at;
    await db.saveRecoveryPlan(!plan, {
      injury_id: input.id, summary: input.summary, aim: input.aim, next_on: input.nextOn, next_time: input.nextOn ? input.nextTime : null, next_place: input.nextPlace, contact_name: input.contact, contact_phone: input.phone,
      shared_at: plan?.shared_at ?? (sharing ? new Date().toISOString() : null),
    });
    return sharing ? 'Plan shared with the family' : 'Plan saved';
  }),
  add_exercise: act(z.object({ id, name: said(160), how: perhaps(1000), link: z.union([z.literal(''), z.string().trim().startsWith('https://').max(500)]).default('') }), async ({ db }, input) => { await db.addExercise(input.id, input.name, input.how ?? '', input.link); return 'Exercise added'; }),
  end_exercise: act(z.object({ id }), async ({ db }, input) => { await db.endExercise(input.id); return 'Exercise stopped'; }),
  add_food_drafts: act(z.object({}), async ({ db, academy }) => {
    const guides = await db.loadFood(academy.id);
    await db.addFoodDrafts(academy.id, starterGuides.filter((entry) => !guides.some((guide) => guide.moment === entry.moment)));
    return 'Drafts added';
  }),
  save_food: act(z.object({ id: z.uuid().optional(), moment: oneOf(foodMoments), title: said(160), body: said(6000) }), async ({ db, academy }, input) => {
    await db.saveFood(academy.id, input.id ?? null, { moment: input.moment, title: input.title, body: input.body });
    const avoid = wordsToAvoid(`${input.title} ${input.body}`);
    // Saved as a draft either way: the nutritionist decides, and is told what to look at.
    return avoid.length ? { message: 'Guide saved', show: { title: 'Think again about some words', lines: [avoid.join(', ')], body: 'Targets, weight and "good or bad" food can harm young players\' eating, so keep them out. The guide is saved as a draft.' } } : 'Guide saved';
  }),
  approve_food: act(z.object({ id, readAt: z.string(), name: said(120), qualification: said(160), read: ticked }), async ({ db, academy }, input) => {
    if (!input.read) throw refuse('The nutritionist needs to have read this version.');
    const guide = (await db.loadFood(academy.id)).find((entry) => entry.id === input.id);
    if (!guide) throw new Error('not_allowed');
    // Approves the words that were on the screen, not any written since.
    await db.approveFood({ ...guide, updated_at: input.readAt }, input.name, input.qualification);
    return 'Families can now read it';
  }),
  remove_food: act(z.object({ id }), async ({ db }, input) => { await db.removeFood(input.id); return 'Guide removed'; }),
} satisfies Record<string, Act>;
