import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { DayBlock, ScoreMark } from '@/components/events/EventCard';
import { EmptyNote, SectionHeading, Stat } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';
import { everyRow } from '@/lib/every-row';
import { headlineOf, kindOf, scoresOf } from '@/lib/event-scores';
import { logger } from '@/lib/logger';
import { matchTeamNames } from '@/lib/match-teams';
import { useNavigate } from '@/lib/router-compat';
import { PostGameAnalysisService } from '@/services/postGameAnalysisService';
import type { DatabaseEvent } from '@/types/event';
import { parseISO } from 'date-fns';
import { AnalyticsEventDetails } from './AnalyticsEventDetails';
import { PerformanceAnalytics } from './PerformanceAnalytics';
import { TrainingRecommendationsCard } from './TrainingRecommendationsCard';

const AT_ONCE = 12;

/** A team's results: the season in numbers, what the match reports keep saying, then every match, newest first. */
export function ResultsSummary({ selectedTeamId }: { selectedTeamId: string }) {
  const navigate = useNavigate();
  const [kind, setKind] = useState('all');
  const [side, setSide] = useState('all');
  const [most, setMost] = useState(AT_ONCE);
  const [open, setOpen] = useState<string | null>(null);
  const read = useQuery({
    queryKey: ['team-results', selectedTeamId],
    enabled: !!selectedTeamId,
    queryFn: async () => {
      const events = (await everyRow((from, to) => supabase.from('events').select('id, team_id, date, title, opponent, event_type, is_home, scores, created_at, updated_at').eq('team_id', selectedTeamId).not('scores', 'is', null).order('date', { ascending: false }).order('id').range(from, to))) as DatabaseEvent[];
      const called = events.length ? await matchTeamNames(events.map((event) => event.id)).catch((error) => { logger.error('Team names were not read:', error); return []; }) : [];
      const names: Record<string, Record<string, string>> = {};
      for (const row of called) if (row.category_name) (names[row.event_id] ??= {})[String(row.team_number)] = row.category_name;
      return events.map((event) => ({ event, scores: scoresOf(event, names[event.id]) })).filter((result) => result.scores.length > 0);
    },
  });
  const insight = useQuery({
    queryKey: ['team-insight', selectedTeamId],
    enabled: !!read.data?.length,
    queryFn: async () => {
      const [trends, recent, drills] = await Promise.all([
        PostGameAnalysisService.getPerformanceTrends(selectedTeamId, 60),
        PostGameAnalysisService.getTeamPerformanceHistory(selectedTeamId, 30),
        PostGameAnalysisService.getRecommendedDrillsFromChallenges(selectedTeamId, { recentGames: 3, maxRecommendations: 8 }),
      ]);
      return { trends: { ...trends, recentGamesCount: recent.length }, drills };
    },
  });

  if (read.isPending) return <div className="grid grid-cols-3 gap-3 lg:grid-cols-6" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-20 rounded-lg" />)}</div>;
  if (read.isError) return <EmptyNote title="The results didn't load" action={<Button variant="outline" onClick={() => void read.refetch()}>Try again</Button>}>Check your connection.</EmptyNote>;
  if (read.data.length === 0) return <EmptyNote title="No results yet">Scores appear here once a match report has been filled in.</EmptyNote>;

  const kinds = [...new Set(read.data.map(({ event }) => event.event_type))];
  const sides = [...new Set(read.data.flatMap(({ scores }) => scores.flatMap((score) => score.name ?? [])))].sort();
  const shown = read.data
    .filter(({ event }) => kind === 'all' || event.event_type === kind)
    .map((result) => ({ ...result, scores: result.scores.filter((score) => side === 'all' || score.name === side) }))
    .filter(({ scores }) => scores.length > 0);
  const every = shown.flatMap(({ scores }) => scores);
  const count = (outcome: string) => every.filter((score) => score.outcome === outcome).length;
  const scored = every.reduce((sum, score) => sum + score.ours, 0), conceded = every.reduce((sum, score) => sum + score.theirs, 0);
  const says = insight.data && (insight.data.trends.improvingAreas.length || insight.data.trends.persistentChallenges.length || insight.data.trends.recentPositives.length || insight.data.drills.length);
  return (
    <div className="space-y-8">
      <section aria-label="Results">
        <SectionHeading
          action={kinds.length > 1 || sides.length > 1 ? (
            <div className="flex gap-2">
              {kinds.length > 1 ? (
                <Select value={kind} onValueChange={setKind}>
                  <SelectTrigger className="w-44" aria-label="Kind of match"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">All matches</SelectItem>{kinds.map((entry) => <SelectItem key={entry} value={entry}>{kindOf(entry)}</SelectItem>)}</SelectContent>
                </Select>
              ) : null}
              {sides.length > 1 ? (
                <Select value={side} onValueChange={setSide}>
                  <SelectTrigger className="w-44" aria-label="Which side of the squad"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="all">Every side</SelectItem>{sides.map((entry) => <SelectItem key={entry} value={entry}>{entry}</SelectItem>)}</SelectContent>
                </Select>
              ) : null}
            </div>
          ) : null}
        >
          Results
        </SectionHeading>
        <div className="grid grid-cols-3 gap-3 lg:grid-cols-6">
          <Stat label="Played" value={every.length} />
          <Stat label="Won" value={count('win')} tone="good" />
          <Stat label="Drawn" value={count('draw')} />
          <Stat label="Lost" value={count('loss')} tone="bad" />
          <Stat label="Goals for" value={scored} />
          <Stat label="Goals against" value={conceded} />
        </div>
        <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.slice(0, most).map(({ event, scores }) => (
            <li key={event.id}>
              <button type="button" onClick={() => setOpen(event.id)} className="flex h-full w-full items-center gap-3 rounded-lg bg-card p-3 text-left transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                <DayBlock date={parseISO(event.date.slice(0, 10))} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-semibold leading-[22px]">{headlineOf(event)}</span>
                  <span className="block text-[13px] leading-[18px] text-muted-foreground">{kindOf(event.event_type)}</span>
                </span>
                <span className="space-y-1">
                  {scores.map((score) => <span key={score.teamNumber} className="flex items-center justify-end gap-3">{scores.length > 1 && score.name ? <span className="text-[13px] text-muted-foreground">{score.name}</span> : null}<ScoreMark score={score} large={scores.length === 1} /></span>)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {shown.length > most ? <Button variant="outline" className="mt-4" onClick={() => setMost((now) => now + AT_ONCE)}>Show more ({shown.length - most} left)</Button> : null}
      </section>

      {says ? (
        <section aria-label="From the match reports">
          <SectionHeading>From the match reports</SectionHeading>
          <div className="grid gap-4 lg:grid-cols-2">
            <PerformanceAnalytics teamId={selectedTeamId} data={insight.data.trends} />
            <TrainingRecommendationsCard recommendations={insight.data.drills} loading={false} onCreateTrainingSession={() => navigate('/training')} />
          </div>
        </section>
      ) : null}
      {open ? <AnalyticsEventDetails eventId={open} open onOpenChange={(next) => { if (!next) setOpen(null); }} /> : null}
    </div>
  );
}
