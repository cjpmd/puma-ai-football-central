import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';

import { Choice, Field, LoadProblem } from '@/components/academy/parts';
import { SectionHeading } from '@/components/layout/PageHeader';
import { qualificationTone } from '@/components/staff/QualificationList';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { localDay, problemText } from '@/lib/academy/rules';
import { loadMyQualifications, NO_CHECKS_HERE, QUALIFICATION_KINDS, qualificationLine, qualificationProblem, QUALIFICATIONS_WHO, removeMyQualification, saveMyQualification, type QualificationDraft, type QualificationKind } from '@/lib/qualifications';
import { cn } from '@/lib/utils';

const blank: QualificationDraft = { id: null, kind: 'badge', title: '', awardedBy: null, gotOn: null, until: null };

function Form({ start, onClose, onSaved }: { start: QualificationDraft; onClose: () => void; onSaved: (words: string) => void }) {
  const [draft, setDraft] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const set = (patch: Partial<QualificationDraft>) => { setDraft((before) => ({ ...before, ...patch })); setProblem(null); };
  const run = async (work: () => Promise<void>, done: string) => {
    setBusy(true);
    try { await work(); onSaved(done); } catch (error) { setProblem(problemText(error)); setBusy(false); }
  };
  const save = () => {
    const wrong = qualificationProblem(draft, localDay());
    if (wrong) return setProblem(wrong);
    void run(() => saveMyQualification(supabase, draft), start.id ? 'Changed' : 'Added');
  };
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{start.id ? 'Change this' : 'Add a qualification'}</DialogTitle>
          <DialogDescription>{NO_CHECKS_HERE}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save(); }}>
          <Field id="q-kind" label="What is it?"><Choice id="q-kind" value={draft.kind} onChange={(kind) => set({ kind: kind as QualificationKind })} options={[...QUALIFICATION_KINDS]} /></Field>
          <Field id="q-title" label="Name" hint="As it is written on your certificate."><Input id="q-title" className="h-11 text-base" maxLength={120} value={draft.title} onChange={(event) => set({ title: event.target.value })} /></Field>
          <Field id="q-by" label="Who gave it (optional)" hint="Such as an association, college or training company."><Input id="q-by" className="h-11 text-base" maxLength={120} value={draft.awardedBy ?? ''} onChange={(event) => set({ awardedBy: event.target.value || null })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="q-got" label="Day you got it (optional)"><Input id="q-got" type="date" className="h-11 text-base" max={localDay()} value={draft.gotOn ?? ''} onChange={(event) => set({ gotOn: event.target.value || null })} /></Field>
            <Field id="q-until" label="Day it runs out (optional)"><Input id="q-until" type="date" className="h-11 text-base" value={draft.until ?? ''} onChange={(event) => set({ until: event.target.value || null })} /></Field>
          </div>
          {problem ? <p role="alert" className="text-sm text-destructive">{problem}</p> : null}
          <Button type="submit" className="min-h-11 w-full" disabled={busy}>{start.id ? 'Save changes' : 'Add'}</Button>
          {start.id ? (
            sure ? (
              <Button type="button" variant="destructive" className="min-h-11 w-full" disabled={busy} onClick={() => void run(() => removeMyQualification(supabase, start.id!), 'Removed')}>Yes, remove it</Button>
            ) : <Button type="button" variant="ghost" className="min-h-11 w-full text-destructive" disabled={busy} onClick={() => setSure(true)}>Remove</Button>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Your own badges, courses and first aid, on your profile. Shown to staff, and to anyone who added some while they were. */
export function MyQualifications() {
  const { user } = useAuth();
  const client = useQueryClient();
  const [open, setOpen] = useState<QualificationDraft | null>(null);
  const section = useRef<HTMLElement>(null);
  const read = useQuery({
    queryKey: ['my-qualifications', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [items, works] = await Promise.all([loadMyQualifications(supabase), supabase.rpc('works_as_staff')]);
      if (works.error) throw works.error;
      return { items, works: works.data };
    },
  });
  const ready = !!read.data;
  // The Staff page links straight to this part, which isn't drawn until it has been read.
  useEffect(() => { if (ready && window.location.hash === '#qualifications') section.current?.scrollIntoView({ block: 'start' }); }, [ready]);
  if (read.error && !read.data) return <LoadProblem error={read.error} retry={() => void read.refetch()} />;
  if (!read.data || (!read.data.works && read.data.items.length === 0)) return null;
  const { items, works } = read.data;
  return (
    <section ref={section} id="qualifications" aria-label="Your qualifications" className="scroll-mt-24">
      <SectionHeading action={works ? <Button className="min-h-11" onClick={() => setOpen(blank)}><Plus />Add</Button> : null}>Your qualifications</SectionHeading>
      <p className="mb-3 text-[15px] text-muted-foreground">{items.length === 0 ? 'Add your coaching badges, courses, first aid and anything else you have trained in. ' : ''}{QUALIFICATIONS_WHO}</p>
      {items.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => {
            const line = qualificationLine(item, localDay());
            return (
              <li key={item.id} className="flex items-start justify-between gap-3 rounded-lg bg-card p-4">
                <div className="min-w-0 text-[15px] leading-5">
                  <p className="text-[17px] font-semibold leading-[22px] [overflow-wrap:anywhere]">{line.title}</p>
                  <p className="mt-0.5 text-muted-foreground [overflow-wrap:anywhere]">{line.detail}</p>
                  {line.when ? <p className={cn('mt-0.5', qualificationTone[line.state])}>{line.when}</p> : null}
                </div>
                <Button variant="ghost" className="-mr-2 -mt-2 min-h-11 shrink-0" aria-label={`${works ? 'Change' : 'Remove'} ${line.title}`} onClick={() => works ? setOpen(item) : void removeMyQualification(supabase, item.id).then(() => read.refetch(), (error) => toast.error(problemText(error)))}>{works ? 'Change' : 'Remove'}</Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {open ? <Form start={open} onClose={() => setOpen(null)} onSaved={(words) => {
        setOpen(null);
        toast.success(words);
        void client.invalidateQueries({ queryKey: ['my-qualifications'] });
        void client.invalidateQueries({ queryKey: ['squad-staff'] });
        void client.invalidateQueries({ queryKey: ['academy'] });
      }} /> : null}
    </section>
  );
}
