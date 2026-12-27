import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Loaded, PageTitle, Panel, Tag } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { addDays, dayText, localDay, stageLabel, type Stage } from '@/lib/academy/rules';
import { isEarly, matchLimit, nextFor, notReadyText, scoutMissing, tellFamilyBy, underText } from '@/lib/academy/scouting';
import { cn } from '@/lib/utils';
import { loadOpenSessions, loadNeeds, loadScouts, loadVisits } from '@/services/academyScoutingService';
import { loadProspects, type Academy, type Prospect, type ScoutReport, type TrialMatch } from '@/services/academyService';
import { AddPlayer, PlayerSheet } from './RecruitPlayer';
import { Balance, EarlyYears, Needs, Scouts, Visits } from './RecruitPlans';

const views = { players: 'Players', visits: 'Visits', early: 'Early years', needs: 'Squad needs', scouts: 'Scouts', balance: 'Who are we missing?' } as const;
type View = keyof typeof views;

function Players({ academy, prospects, reports, matches, head, onOpen }: { academy: Academy; prospects: Prospect[]; reports: ScoutReport[]; matches: TrialMatch[]; head: boolean; onOpen: (id: string) => void }) {
  const [stage, setStage] = useState('');
  const [age, setAge] = useState('');
  const today = localDay();
  const older = prospects.filter((row) => !isEarly(row.age_group, academy.book));
  const ages = [...new Set(older.map((row) => row.age_group))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  const shown = older.filter((row) => (stage ? row.stage === stage : row.stage !== 'not_now') && (!age || row.age_group === age));
  return (
    <Panel>
      <div className="mb-4 grid max-w-xl gap-3 sm:grid-cols-2">
        <div><label htmlFor="stage" className="sr-only">Stage</label><Choice id="stage" value={stage} onChange={setStage} placeholder="Everyone we're following" options={(Object.keys(stageLabel) as Stage[]).map((value) => ({ value, label: stageLabel[value] }))} /></div>
        <div><label htmlFor="age" className="sr-only">Age group</label><Choice id="age" value={age} onChange={setAge} placeholder="Every age" options={ages.map((value) => ({ value, label: underText(value) }))} /></div>
      </div>
      {shown.length === 0 ? <Empty>Nobody here yet.</Empty> : (
        <ul className="divide-y divide-border">
          {shown.map((row) => {
            const mine = reports.filter((report) => report.prospect_id === row.id);
            const played = matches.filter((match) => match.prospect_id === row.id && match.kind === 'match').length;
            const limit = matchLimit(academy, academy.book, row.age_group);
            const tellBy = head ? tellFamilyBy(row) : null;
            return (
              <li key={row.id}>
                <button type="button" onClick={() => onOpen(row.id)} className="flex min-h-14 w-full flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-left hover:bg-accent">
                  <span className="min-w-0 flex-1 basis-60">
                    <span className="block font-medium">{row.name}</span>
                    <span className="block text-xs text-muted-foreground">{[underText(row.age_group), row.position, row.current_club].filter(Boolean).join(', ')}</span>
                    {head ? <span className="mt-0.5 block text-sm">{nextFor(row, mine, today, academy.book).text}</span> : null}
                  </span>
                  <span className="text-sm text-muted-foreground">{mine.length} {mine.length === 1 ? 'report' : 'reports'}</span>
                  <Tag tone={row.stage === 'trial' && limit !== null && played >= limit - 1 ? 'warn' : 'plain'}>{row.stage === 'trial' ? `Trial, ${played}${limit === null ? '' : ` of ${limit}`} matches` : stageLabel[row.stage as Stage]}</Tag>
                  {tellBy && tellBy <= addDays(today, 7) ? <Tag tone={tellBy < today ? 'bad' : 'warn'}>Tell the family by {dayText(tellBy)}</Tag> : null}
                  {row.decision_on ? <span className="text-sm">Decide by {dayText(row.decision_on)}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function RecruitmentBody({ academy, access }: AcademyContext) {
  const { user, profile } = useAuth();
  const [view, setView] = useState<View>('players');
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const { head, leads } = access;
  const me = user?.id ?? '';
  const read = useQuery({
    queryKey: ['academy', academy.id, 'recruitment', me],
    queryFn: async () => {
      const [followed, visits, scouts, needs, sessions] = await Promise.all([loadProspects(academy.id), loadVisits(academy.id), loadScouts(academy.id), loadNeeds(academy.id), head ? loadOpenSessions(academy.id) : []]);
      return { ...followed, visits, scouts, needs, sessions };
    },
  });
  const open = (Object.keys(views) as View[]).filter((key) => head || key === 'players' || key === 'visits' || key === 'needs');
  return (
    <Loaded read={read}>
      {({ prospects, reports, matches, visits, scouts, needs, sessions }) => {
        const mine = scouts.find((scout) => scout.user_id === me);
        const cleared = !!mine?.cleared;
        const chosen = prospects.find((row) => row.id === openId);
        return (
          <>
            <PageTitle title="Recruitment" detail={head ? (academy.book.academy_consent ? "Never contact another academy's player without its written consent." : 'Never contact a player registered with another academy.') : "You see the players you added, reported on or were sent to watch. You don't see other scouts' reports."} action={head || cleared ? <Button className="min-h-11" onClick={() => setAdding(true)}>Add a player</Button> : undefined} />
            {!head && !cleared ? <p role="status" className="rounded-xl bg-amber-500/20 p-4 text-sm text-amber-200">You can't scout yet. Still needed: {(mine ? scoutMissing(mine, localDay(), academy.book) : ['your checks']).join(', ')}. Speak to the head of academy.</p> : null}
            <div role="group" aria-label="Recruitment" className="-mx-1 flex gap-1 overflow-x-auto px-1">
              {open.map((key) => <button key={key} type="button" aria-pressed={key === view} onClick={() => setView(key)} className={cn('min-h-11 shrink-0 rounded-lg px-3 text-sm', key === view ? 'bg-secondary font-semibold text-secondary-foreground' : 'text-muted-foreground hover:bg-accent')}>{views[key]}</button>)}
            </div>
            {view === 'players' ? <Players academy={academy} prospects={prospects} reports={reports} matches={matches} head={head} onOpen={setOpenId} /> : null}
            {view === 'visits' ? <Visits academy={academy} visits={visits} scouts={scouts} prospects={prospects} head={head} leads={leads} me={me} myName={profile?.name || 'You'} cleared={cleared} /> : null}
            {view === 'early' && head ? <EarlyYears academy={academy} sessions={sessions} prospects={prospects} onOpen={setOpenId} /> : null}
            {view === 'needs' ? <Needs academy={academy} needs={needs} prospects={prospects} head={head} /> : null}
            {view === 'scouts' && head ? <Scouts academy={academy} scouts={scouts} me={me} /> : null}
            {view === 'balance' && head ? <Balance book={academy.book} prospects={prospects} matches={matches} /> : null}
            {adding ? <AddPlayer academy={academy} onClose={() => setAdding(false)} /> : null}
            {chosen ? <PlayerSheet key={chosen.id} academy={academy} prospect={chosen} reports={reports.filter((report) => report.prospect_id === chosen.id)} days={matches.filter((match) => match.prospect_id === chosen.id)} head={head} mayReport={head || cleared} onClose={() => setOpenId(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Recruitment() {
  return <AcademyShell area="recruitment">{(context) => (context.academy.book.recruitment_ready ? <RecruitmentBody {...context} /> : <><PageTitle title="Recruitment" /><Panel><p className="text-sm">{notReadyText(context.academy.book)}</p></Panel></>)}</AcademyShell>;
}
