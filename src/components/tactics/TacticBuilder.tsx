import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';

import { DrillBoardEditor } from '@/components/training/drill-board/DrillBoardEditor';
import { useBoardHistory } from '@/components/training/drill-board/useBoardHistory';
import { useFreeScreen, usePhone } from '@/components/training/drill-board/usePhone';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { logger } from '@/lib/logger';
import { LINES } from '@/lib/tactics';
import type { TacticDraft } from '@/lib/tactics-data';

/** Changes a tactic: the drawing, what it is called, the message and each line's job. On a phone the drawing has the whole screen. */
export function TacticBuilder({ first, save, onLeave, leaveTo }: { first: TacticDraft; save: (draft: TacticDraft) => Promise<void>; onLeave: () => void; leaveTo: string }) {
  const client = useQueryClient();
  const history = useBoardHistory(first.board);
  const [name, setName] = useState(first.name);
  const [message, setMessage] = useState(first.message);
  const [jobs, setJobs] = useState(first.jobs);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [page, setPage] = useState<'draw' | 'words'>('draw');
  const phone = usePhone();
  const free = useFreeScreen(phone);
  const unsaved = touched || history.canUndo;

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  const send = async () => {
    if (!name.trim()) {
      setProblem(true);
      setPage('words');
      setTimeout(() => document.getElementById('tactic-name')?.focus());
      return;
    }
    setSaving(true);
    try {
      await save({ ...first, name, message, jobs, board: history.board });
      toast.success('Tactic saved');
      void client.invalidateQueries({ queryKey: ['tactics'] });
      void client.invalidateQueries({ queryKey: ['match-plan'] });
      void client.invalidateQueries({ queryKey: ['tactic-to-draw'] });
      onLeave();
    } catch (error) {
      logger.error('Tactic failed to save:', error);
      toast.error("The tactic couldn't be saved. Nothing is lost: check your connection and try again.");
      setSaving(false);
    }
  };
  const leave = () => (unsaved ? setLeaving(true) : onLeave());
  const saveWord = saving ? 'Saving…' : 'Save';
  const words = (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="space-y-1.5 text-sm text-muted-foreground">
        <label htmlFor="tactic-name" className="block">Name</label>
        <Input id="tactic-name" className="h-11 text-base font-semibold" value={name} maxLength={120} placeholder="Name this tactic" aria-invalid={problem} aria-describedby={problem ? 'tactic-name-problem' : undefined} onChange={(event) => { setName(event.target.value); setTouched(true); setProblem(false); }} />
        {problem ? <p id="tactic-name-problem" className="text-destructive">Give the tactic a name, then save it.</p> : null}
      </div>
      <label className="block space-y-1.5 text-sm text-muted-foreground">
        <span>Message</span>
        <Textarea rows={2} maxLength={600} value={message} onChange={(event) => { setMessage(event.target.value); setTouched(true); }} />
      </label>
      <div className="grid gap-4 lg:grid-cols-2">
        {LINES.map(({ key, name: title }) => (
          <label key={key} className="block space-y-1.5 text-sm text-muted-foreground">
            <span>{title}: their job</span>
            <Textarea rows={2} maxLength={300} value={jobs[key] ?? ''} onChange={(event) => { setJobs({ ...jobs, [key]: event.target.value }); setTouched(true); }} />
          </label>
        ))}
      </div>
    </section>
  );
  const question = (
    <Dialog open={leaving} onOpenChange={setLeaving}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Leave without saving?</DialogTitle>
          <DialogDescription>Your changes to this tactic will be lost.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Button className="h-11 flex-1" onClick={() => setLeaving(false)}>Keep drawing</Button>
          <Button variant="outline" className="h-11 flex-1" onClick={onLeave}>Leave</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
  const editor = { board: history.board, onChange: history.change, undo: history.undo, redo: history.redo, canUndo: history.canUndo, canRedo: history.canRedo };

  if (phone) {
    const before = (
      <>
        <Button variant="ghost" className="h-11 w-10 shrink-0 p-0" aria-label={`Back to ${leaveTo.toLowerCase()}`} onClick={leave}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></Button>
        {([['draw', 'Draw'], ['words', 'Words']] as const).map(([key, title]) => (
          <button key={key} type="button" aria-pressed={page === key} onClick={() => setPage(key)} className={`h-11 min-w-0 flex-1 rounded-lg px-1 text-sm font-semibold text-white ${page === key ? 'bg-white/20' : 'bg-white/[0.06]'}`}>{title}</button>
        ))}
      </>
    );
    const after = <Button className="ml-1 h-11 shrink-0 px-4" disabled={saving} onClick={() => void send()}>{saveWord}</Button>;
    return createPortal(
      <div className="fixed inset-x-0 top-0 z-50 flex h-dvh flex-col bg-background pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]" style={free}>
        <div className="min-h-0 flex-1">
          {page === 'draw' ? <DrillBoardEditor {...editor} before={before} after={after} /> : (
            <div className="flex h-full flex-col">
              <div className="flex shrink-0 items-center gap-1 px-2 py-2">{before}{after}</div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">{words}</div>
            </div>
          )}
        </div>
        {question}
      </div>,
      document.body,
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" className="-ml-3 h-11" onClick={leave}><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />{leaveTo}</Button>
        <Button className="h-11 px-6" disabled={saving} onClick={() => void send()}>{saveWord}</Button>
      </div>
      <h1 className="text-[40px] uppercase leading-[46px]">{name.trim() || 'New tactic'}</h1>
      <DrillBoardEditor {...editor} />
      {words}
      {question}
    </div>
  );
}
