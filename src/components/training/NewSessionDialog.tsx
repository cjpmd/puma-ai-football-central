import { format } from 'date-fns';
import { ChevronDown, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { addSession, type NewSession, type PlayerPlan } from '@/lib/player-plans';
import { DrillPicker } from './drill-library/DrillPicker';

interface NewSessionDialogProps {
  /** The plan it goes in; null keeps the form closed. */
  plan: PlayerPlan | null;
  onClose: () => void;
  onAdded: () => void;
}

/** A new session in a plan: a name, a day, how long and its drills. */
export function NewSessionDialog({ plan, onClose, onAdded }: NewSessionDialogProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [minutes, setMinutes] = useState('20');
  const [drills, setDrills] = useState<{ id: string; name: string }[]>([]);
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState<NewSession['location']>('home');
  const [effort, setEffort] = useState('3');
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const planId = plan?.id ?? null;

  useEffect(() => {
    if (!planId) return;
    setTitle('');
    setDate(format(new Date(), 'yyyy-MM-dd'));
    setMinutes('20');
    setDrills([]);
    setDescription('');
    setLocation('home');
    setEffort('3');
  }, [planId]);

  const save = async (event: FormEvent): Promise<unknown> => {
    event.preventDefault();
    if (!plan) return undefined;
    if (!title.trim()) return toast.error('Give the session a name.');
    if (!date) return toast.error('Choose a day.');
    setBusy(true);
    try {
      await addSession(supabase, plan, { title, date, minutes: Number(minutes), drillIds: drills.map((drill) => drill.id), description, location, effort: Number(effort) });
      toast.success('Session added');
      onAdded();
      onClose();
    } catch (error) {
      logger.error('Error adding a session:', error);
      toast.error("The session wasn't saved. Try again.");
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <>
      <Dialog open={plan !== null} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New session</DialogTitle>
            <DialogDescription>{plan?.title}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void save(event)} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="session-title">Name</Label>
              <Input id="session-title" className="h-11" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Wall passes" autoComplete="off" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="session-day">Day</Label>
                <Input id="session-day" type="date" className="h-11" value={date} onChange={(event) => setDate(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="session-minutes">How long</Label>
                <Select value={minutes} onValueChange={setMinutes}>
                  <SelectTrigger id="session-minutes" className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[10, 15, 20, 30, 45, 60, 90].map((count) => (
                      <SelectItem key={count} value={String(count)}>
                        {count} min
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              {drills.map((drill) => (
                <div key={drill.id} className="flex min-h-11 items-center justify-between gap-3 border-b border-white/10 text-white">
                  {drill.name}
                  <button type="button" aria-label={`Take out ${drill.name}`} onClick={() => setDrills(drills.filter((one) => one.id !== drill.id))} className="flex h-11 w-11 items-center justify-center text-muted-foreground hover:text-white">
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
              <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setPicking(true)}>
                {drills.length > 0 ? 'Add or remove drills' : 'Add drills'}
              </Button>
            </div>
            <Collapsible>
              <CollapsibleTrigger className="group flex min-h-11 w-full items-center justify-between text-left text-white">
                More details
                <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label htmlFor="session-what">What to do</Label>
                  <Textarea id="session-what" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} placeholder="How many, and how long to rest" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="session-where">Where</Label>
                    <Select value={location} onValueChange={(value) => setLocation(value as NewSession['location'])}>
                      <SelectTrigger id="session-where" className="h-11">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="home">At home</SelectItem>
                        <SelectItem value="pitch">On a pitch</SelectItem>
                        <SelectItem value="gym">In the gym</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="session-effort">Effort</Label>
                    <Select value={effort} onValueChange={setEffort}>
                      <SelectTrigger id="session-effort" className="h-11">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {['1', '2', '3', '4', '5'].map((level) => (
                          <SelectItem key={level} value={level}>
                            {level} of 5
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
            <Button type="submit" className="h-11 w-full" disabled={busy}>
              {busy ? 'Saving…' : 'Add session'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <DrillPicker open={picking} onOpenChange={setPicking} picked={drills} onPicked={setDrills} />
    </>
  );
}
