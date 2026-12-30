import { wholeName } from '@/lib/playerNames';
import { logger } from '@/lib/logger';
import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useHasAcademy } from '@/hooks/useFamily';
import { Link, useSearchParams } from '@/lib/router-compat';
import { childProgressService, type ChildProgressData } from '@/services/childProgressService';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle2, MinusCircle, Trophy, XCircle } from 'lucide-react';
import { parseISO } from 'date-fns';
import { DayBlock, dayWords } from '@/components/events/EventCard';
import { EmptyNote, PageHeader, SectionHeading, Stat } from '@/components/layout/PageHeader';
import { Crest } from '@/components/layout/TeamPicker';
import { toast } from '@/hooks/use-toast';
import { ChildMatchHistory } from '@/components/child-progress/ChildMatchHistory';
import { ChildTrainingProgress } from '@/components/child-progress/ChildTrainingProgress';
import { FamilyPlan } from '@/components/academy/FamilyPlan';
import { ChildCalendarView } from '@/components/child-progress/ChildCalendarView';

type AvailabilityStatus = 'available' | 'unavailable' | 'unknown';

function resolveAvailability(ps: ChildProgressData['performance_summary']): AvailabilityStatus {
  const raw = ps?.availability_status;
  if (!raw) return 'unknown';
  const v = String(raw).toLowerCase();
  if (v === 'available' || v === 'green') return 'available';
  if (v === 'unavailable' || v === 'red') return 'unavailable';
  return 'unknown';
}

function AvailabilityBadge({ status }: { status: AvailabilityStatus }) {
  if (status === 'available') {
    return (
      <Badge variant="outline" className="gap-1 border-success text-success bg-success/10">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Available
      </Badge>
    );
  }
  if (status === 'unavailable') {
    return (
      <Badge variant="outline" className="gap-1 border-destructive text-destructive bg-destructive/10">
        <XCircle className="h-3.5 w-3.5" />
        Unavailable
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1 text-muted-foreground">
      <MinusCircle className="h-3.5 w-3.5" />
      No status
    </Badge>
  );
}

const ChildProgress = () => {
  const { user } = useAuth();
  const [children, setChildren] = useState<ChildProgressData[]>([]);
  const [selectedChild, setSelectedChild] = useState<ChildProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [params] = useSearchParams();
  const [tab, setActiveTab] = useState(params.get('tab') === 'academy' ? 'academy' : 'overview');
  const hasAcademy = useHasAcademy(selectedChild?.id);
  // A brother or sister outside the academy has no such tab, so changing child goes back to the overview.
  const activeTab = tab === 'academy' && !hasAcademy ? 'overview' : tab;

  useEffect(() => {
    if (user?.id) {
      loadChildrenData();
    }
  }, [user?.id]);

  const loadChildrenData = async () => {
    try {
      setLoading(true);
      const childrenData = await childProgressService.getChildrenForParent(user!.id);
      setChildren(childrenData);
      if (childrenData.length > 0) {
        setSelectedChild((before) => childrenData.find((child) => child.id === (before?.id ?? params.get('child'))) ?? childrenData[0]!);
      }
    } catch (error) {
      logger.error('Error loading children data:', error);
      toast({
        title: 'Error',
        description: 'Failed to load child progress data',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-muted-foreground">Loading child progress...</div>
        </div>
      </DashboardLayout>
    );
  }

  if (children.length === 0) {
    return (
      <DashboardLayout>
        <EmptyNote title="No player linked yet" action={<Button variant="outline" onClick={() => void loadChildrenData()}>Look again</Button>}>Ask the coach for your player's code, then add it under Your details.</EmptyNote>
      </DashboardLayout>
    );
  }

  const availability = selectedChild ? resolveAvailability(selectedChild.performance_summary) : 'unknown';
  const stats = selectedChild?.stats;
  // Goals, saves and the rest are only worth a box once there is one.
  const some = (label: string, value: number | undefined, tone?: 'good' | 'warn') => (value ? <Stat key={label} label={label} value={value} {...(tone ? { tone } : {})} /> : null);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {selectedChild && stats ? (
          <>
            <PageHeader
              title={wholeName(selectedChild)}
              asWritten
              lead={<Crest name={wholeName(selectedChild)} src={selectedChild.photo} size={64} />}
              detail={[selectedChild.teamName, selectedChild.squadNumber ? `No. ${selectedChild.squadNumber}` : null, selectedChild.age ? `Age ${selectedChild.age}` : null].filter(Boolean).join(' · ')}
              actions={
                <>
                  {availability !== 'unknown' ? <AvailabilityBadge status={availability} /> : null}
                  {children.length > 1 ? (
                    <div role="group" aria-label="Which player" className="flex flex-wrap rounded-lg bg-card p-1">
                      {children.map((child) => <Button key={child.id} size="sm" variant={selectedChild.id === child.id ? 'default' : 'ghost'} aria-pressed={selectedChild.id === child.id} onClick={() => setSelectedChild(child)}>{wholeName(child)}</Button>)}
                    </div>
                  ) : null}
                </>
              }
            />

            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList>
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="matches">Matches</TabsTrigger>
                <TabsTrigger value="training">Training</TabsTrigger>
                <TabsTrigger value="calendar">Calendar</TabsTrigger>
                {hasAcademy ? <TabsTrigger value="academy">Academy</TabsTrigger> : null}
              </TabsList>

              <TabsContent value="overview" className="mt-5 space-y-8">
                <section aria-label="This season">
                  <SectionHeading action={<Link to="/players" className="rounded text-[15px] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">Player card</Link>}>This season</SectionHeading>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-3">
                    <Stat label="Games" value={stats.totalGames} />
                    <Stat label="Minutes" value={Math.round(stats.totalMinutes)} />
                    {some('Goals', stats.totalGoals)}
                    {some('Assists', stats.totalAssists)}
                    {some('Saves', stats.totalSaves)}
                    {some('Captain', stats.captainGames)}
                    {some('Player of the match', stats.playerOfTheMatchCount, 'good')}
                    <Stat label="Own training done" value={`${stats.trainingCompletionRate}%`} />
                  </div>
                </section>

                <section aria-label="Coming up">
                  <SectionHeading action={<Link to="/calendar" className="rounded text-[15px] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">Full schedule</Link>}>Coming up</SectionHeading>
                  {selectedChild.upcomingActivities.length > 0 ? (
                    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {selectedChild.upcomingActivities.slice(0, 6).map((activity) => {
                        const day = parseISO(activity.date.slice(0, 10));
                        return (
                          <li key={activity.id} className="flex items-center gap-3 rounded-lg bg-card p-3">
                            <DayBlock date={day} />
                            <span className={`w-1 self-stretch rounded-full ${activity.type === 'training' ? 'bg-border' : 'bg-primary'}`} />
                            <span className="min-w-0">
                              <span className="block truncate text-[17px] font-semibold leading-[22px]">{activity.title}</span>
                              <span className="block text-[15px] leading-5">{[dayWords(day), activity.time?.slice(0, 5)].filter(Boolean).join(' at ')}</span>
                              {activity.location ? <span className="block truncate text-[13px] leading-[18px] text-muted-foreground">{activity.location}</span> : null}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : <EmptyNote title="Nothing coming up">Matches and training appear here when the coach adds them.</EmptyNote>}
                </section>

                {selectedChild.recentAchievements.length > 0 ? (
                  <section aria-label="Lately">
                    <SectionHeading>Lately</SectionHeading>
                    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {selectedChild.recentAchievements.map((achievement, index) => (
                        <li key={index} className="flex items-center gap-3 rounded-lg bg-card p-3">
                          <Trophy className="h-6 w-6 shrink-0 text-success" aria-hidden />
                          <span className="min-w-0">
                            <span className="block text-[17px] font-semibold leading-[22px]">{achievement.title}</span>
                            <span className="block text-[13px] leading-[18px] text-muted-foreground">{[achievement.description, achievement.date].filter(Boolean).join(' · ')}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </TabsContent>

              <TabsContent value="matches" className="mt-5"><ChildMatchHistory child={selectedChild} /></TabsContent>
              <TabsContent value="training" className="mt-5"><ChildTrainingProgress child={selectedChild} /></TabsContent>
              <TabsContent value="calendar" className="mt-5"><ChildCalendarView child={selectedChild} /></TabsContent>
              <TabsContent value="academy" className="mt-5"><FamilyPlan key={selectedChild.id} player={{ id: selectedChild.id, label: wholeName(selectedChild) }} /></TabsContent>
            </Tabs>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
};

export default ChildProgress;
