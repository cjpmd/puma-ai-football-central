import { format } from 'date-fns';
import { ChevronDown } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { logger } from '@/lib/logger';
import { shownName } from '@/lib/playerNames';
import { planEnd } from '@/lib/player-plans';
import { cn } from '@/lib/utils';
import { IndividualTrainingService } from '@/services/individualTrainingService';
import type { TrainingPlayer } from './useTrainingPlayers';

const WEEKS = [2, 4, 6, 8];
const FOCUS = ['Ball control', 'First touch', 'Weaker foot', 'Passing', 'Dribbling', 'Shooting', 'Crossing', 'Heading', 'Defending', 'Speed', 'Agility', 'Fitness'];

interface NewPlanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Who a plan can be for. With one, there is nothing to choose. */
  players: TrainingPlayer[];
  onCreated: () => void;
}

/** A new plan: a name, how long and how often. What it is for and when it starts can wait. */
export function NewPlanDialog({ open, onOpenChange, players, onCreated }: NewPlanDialogProps) {
  const { user } = useAuth();
  const [chosen, setChosen] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [weeks, setWeeks] = useState(4);
  const [often, setOften] = useState(2);
  const [objective, setObjective] = useState('');
  const [focus, setFocus] = useState<string[]>([]);
  const [start, setStart] = useState('');
  const [busy, setBusy] = useState(false);
  const only = players.length === 1 ? players[0]! : null;

  useEffect(() => {
    if (!open) return;
    setChosen([]);
    setTitle('');
    setWeeks(4);
    setOften(2);
    setObjective('');
    setFocus([]);
    setStart(format(new Date(), 'yyyy-MM-dd'));
  }, [open]);

  const save = async (event: FormEvent): Promise<unknown> => {
    event.preventDefault();
    const picked = only ? [only] : players.filter((player) => chosen.includes(player.id));
    if (picked.length === 0) return toast.error('Choose at least one player.');
    if (!title.trim()) return toast.error('Give the plan a name.');
    if (!start || !user) return toast.error('Choose the day it starts.');
    setBusy(true);
    // Each player gets a plan of their own: a plan belongs to one player, and so does its progress.
    const saved = await Promise.allSettled(
      picked.map((player) =>
        IndividualTrainingService.createPlan({
          player_id: player.id,
          created_by: user.id,
          ...(player.asCoach ? { coach_id: user.id } : {}),
          title: title.trim(),
          objective_text: objective.trim(),
          plan_type: player.asCoach ? 'coach' : 'self',
          start_date: start,
          end_date: planEnd(start, weeks),
          weekly_sessions: often,
          focus_areas: focus,
          visibility: player.asCoach ? 'teamStaff' : 'coach',
          location_preference: 'home',
          intensity_preference: 3,
        }),
      ),
    );
    setBusy(false);
    const failed = picked.filter((_, index) => saved[index]!.status === 'rejected');
    for (const one of saved) if (one.status === 'rejected') logger.error('Error creating plan:', one.reason);
    if (failed.length < picked.length) onCreated();
    if (failed.length > 0) return toast.error(`Not saved for ${failed.map((player) => shownName(player)).join(', ')}. Try again.`);
    toast.success(picked.length === 1 ? 'Plan started. Add its first session.' : `Plan started for ${picked.length} players.`);
    onOpenChange(false);
    return undefined;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{only ? `New plan for ${shownName(only)}` : 'New plan'}</DialogTitle>
          <DialogDescription>A few sessions to do away from the team.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(event) => void save(event)} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="plan-title">Name</Label>
            <Input id="plan-title" className="h-11" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Weaker foot" autoComplete="off" />
          </div>
          {!only && (
            <fieldset className="space-y-2">
              <div className="flex items-center justify-between">
                <legend className="text-sm font-medium text-white">Players</legend>
                <button type="button" className="min-h-9 px-1 text-sm font-medium text-primary hover:underline" onClick={() => setChosen(chosen.length === players.length ? [] : players.map((player) => player.id))}>
                  {chosen.length === players.length ? 'Clear' : 'Everyone'}
                </button>
              </div>
              <div className="grid max-h-72 grid-cols-1 gap-x-4 overflow-y-auto sm:grid-cols-2">
                {players.map((player) => (
                  <Label key={player.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-normal text-white">
                    <Checkbox checked={chosen.includes(player.id)} onCheckedChange={(on) => setChosen((before) => (on ? [...before, player.id] : before.filter((id) => id !== player.id)))} />
                    {shownName(player)}
                  </Label>
                ))}
              </div>
            </fieldset>
          )}
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-white">How long</legend>
            <div className="grid grid-cols-4 gap-2">
              {WEEKS.map((count) => (
                <button
                  key={count}
                  type="button"
                  aria-pressed={weeks === count}
                  onClick={() => setWeeks(count)}
                  className={cn('min-h-11 rounded-lg text-sm', weeks === count ? 'bg-primary font-semibold text-primary-foreground' : 'bg-white/10 text-white hover:bg-white/15')}
                >
                  {count} weeks
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="plan-often">Sessions a week</Label>
            <Select value={String(often)} onValueChange={(value) => setOften(Number(value))}>
              <SelectTrigger id="plan-often" className="h-11 w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                  <SelectItem key={count} value={String(count)}>
                    {count}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Collapsible>
            <CollapsibleTrigger className="group flex min-h-11 w-full items-center justify-between text-left text-white">
              More details
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-4 pt-2">
              <div className="space-y-2">
                <Label htmlFor="plan-objective">What it is for</Label>
                <Textarea id="plan-objective" value={objective} onChange={(event) => setObjective(event.target.value)} rows={3} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="plan-start">Starts</Label>
                <Input id="plan-start" type="date" className="h-11" value={start} onChange={(event) => setStart(event.target.value)} />
              </div>
              <div role="group" aria-label="Focus" className="flex flex-wrap gap-2">
                {FOCUS.map((area) => {
                  const on = focus.includes(area);
                  return (
                    <button
                      key={area}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setFocus(on ? focus.filter((one) => one !== area) : [...focus, area])}
                      className={cn('min-h-9 rounded-full px-3 text-sm', on ? 'bg-primary font-semibold text-primary-foreground' : 'bg-white/10 text-white hover:bg-white/15')}
                    >
                      {area}
                    </button>
                  );
                })}
              </div>
            </CollapsibleContent>
          </Collapsible>
          <Button type="submit" className="h-11 w-full" disabled={busy}>
            {busy ? 'Saving…' : 'Start plan'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
