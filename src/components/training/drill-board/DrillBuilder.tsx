import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';

import { DrillBoardEditor } from '@/components/training/drill-board/DrillBoardEditor';
import { StarterPicker } from '@/components/training/drill-board/StarterPicker';
import { useBoardHistory } from '@/components/training/drill-board/useBoardHistory';
import { useFreeScreen, usePhone } from '@/components/training/drill-board/usePhone';
import { useDrillLibrary } from '@/components/training/drill-library/useDrillLibrary';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import type { Json, Tables } from '@/integrations/supabase/types';
import { type DrillBoard, emptyBoard, equipmentOf, extrasOf } from '@/lib/drill-board';
import { readBoard } from '@/lib/drill-board-schema';
import { agesOf, nameTaken, type StarterDrill, takenMessage } from '@/lib/drill-starters';
import { logger } from '@/lib/logger';

type Saved = Tables<'drills'> & { drill_tag_assignments: { tag_id: string }[] };

const FIELDS = [
  { key: 'description', name: 'What it is for', rows: 2 },
  { key: 'practice_design', name: 'Set-up', rows: 3 },
  { key: 'how_to_play', name: 'How to play', rows: 4 },
  { key: 'coach_tips', name: 'Coaching points, one on each line', rows: 4 },
  { key: 'variations', name: 'Easier and harder, one on each line', rows: 3 },
  { key: 'bring', name: 'Anything else to bring, one on each line', rows: 3 },
] as const;
type Words = Record<(typeof FIELDS)[number]['key'], string>;

const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

/** A drill as it was just saved. */
export type BuiltDrill = Tables<'drills'>;

interface DrillBuilderProps {
  /** A drill to change; none starts a new one. */
  drillId?: string | null | undefined;
  onSaved: (drill: BuiltDrill) => void;
  onLeave: () => void;
  /** Where leaving goes: "Drills", or back to the plan. */
  leaveTo: string;
  /** What the save button says for a drill of the coach's own. */
  saveAs?: string;
  /** Already in a dialog, which has to keep hold of what is in it. */
  inDialog?: boolean;
}

function Builder({ drill, first, starter = null, starterTags = [], onSaved, onLeave, leaveTo, saveAs = 'Save', inDialog = false }: Omit<DrillBuilderProps, 'drillId'> & { drill: Saved | null; first: DrillBoard; starter?: StarterDrill | null; starterTags?: string[] }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  // Only the person who made a drill can change it; anyone else saves their own copy.
  const mine = !!drill && drill.created_by === user?.id;
  const history = useBoardHistory(first);
  const { board } = history;
  const [name, setName] = useState(drill?.name ?? starter?.name ?? '');
  const [minutes, setMinutes] = useState((drill?.duration_minutes ?? starter?.minutes)?.toString() ?? '');
  const [words, setWords] = useState<Words>({
    description: drill?.description ?? starter?.words.description ?? '',
    practice_design: drill?.practice_design ?? starter?.words.practice_design ?? '',
    how_to_play: drill?.how_to_play ?? starter?.words.how_to_play ?? '',
    coach_tips: (drill?.coach_tips ?? starter?.words.coach_tips ?? []).join('\n'),
    variations: (drill?.variations ?? starter?.words.variations ?? []).join('\n'),
    // The rest of the kit is counted from the drawing, so only what can't be drawn is written.
    bring: (drill ? extrasOf(drill.equipment ?? [], drill.board === null ? null : first) : (starter?.bring ?? [])).join('\n'),
  });
  const [tags, setTags] = useState<string[]>(drill?.drill_tag_assignments.map((one) => one.tag_id) ?? starterTags);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nameProblem, setNameProblem] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const phone = usePhone();
  const free = useFreeScreen(phone);
  const [page, setPage] = useState<'draw' | 'words'>('draw');
  const unsaved = touched || history.canUndo;
  const top = useRef<HTMLDivElement>(null);
  // The list of drills it was picked from can be long, and whatever scrolls stays where it was.
  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start' });
  }, []);

  const known = useQuery({
    queryKey: ['drill-tags'],
    queryFn: async () => {
      const { data, error } = await supabase.from('drill_tags').select('*').order('name');
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  const save = async () => {
    // What it was made from stays in the library as it is, so this one needs a name of its own.
    const taken = nameTaken(name, drill && { name: drill.name, mine });
    const problem = !name.trim() ? 'Give the drill a name first.' : taken ? takenMessage(taken) : null;
    setNameProblem(problem);
    if (problem) {
      toast.error(problem);
      // On a phone the name is with the words.
      setPage('words');
      setTimeout(() => {
        const box = document.getElementById('drill-name') as HTMLInputElement | null;
        box?.focus();
        box?.select();
      });
      return;
    }
    if (!user) return;
    setSaving(true);
    try {
      const row = {
        name: name.trim(),
        duration_minutes: Number.parseInt(minutes, 10) || null,
        description: words.description.trim() || null,
        practice_design: words.practice_design.trim() || null,
        how_to_play: words.how_to_play.trim() || null,
        coach_tips: lines(words.coach_tips),
        variations: lines(words.variations),
        equipment: [...equipmentOf(board), ...lines(words.bring)],
        board: board as unknown as Json,
      };
      const wrote = mine
        ? await supabase.from('drills').update(row).eq('id', drill.id).select('*').single()
        : await supabase.from('drills').insert({ ...row, created_by: user.id, ...(starter ? { age_group: agesOf(starter) } : {}), ...(drill ? { age_group: drill.age_group, difficulty_level: drill.difficulty_level, player_tips: drill.player_tips } : {}) }).select('*').single();
      if (wrote.error) throw wrote.error;
      const id = wrote.data.id;
      const before = mine ? drill.drill_tag_assignments.map((one) => one.tag_id) : [];
      const gone = before.filter((tag) => !tags.includes(tag));
      const added = tags.filter((tag) => !before.includes(tag));
      const cut = gone.length ? await supabase.from('drill_tag_assignments').delete().eq('drill_id', id).in('tag_id', gone) : null;
      const put = added.length ? await supabase.from('drill_tag_assignments').insert(added.map((tag) => ({ drill_id: id, tag_id: tag }))) : null;
      if (cut?.error || put?.error) {
        logger.error('Drill subjects failed to save:', cut?.error ?? put?.error);
        toast.warning("The drill is saved, but its subjects aren't. Open it and save again.");
      } else toast.success('Drill saved');
      void queryClient.invalidateQueries({ queryKey: ['drills'] });
      void queryClient.invalidateQueries({ queryKey: ['drill-library'] });
      void queryClient.invalidateQueries({ queryKey: ['drill-library-browser'] });
      void queryClient.invalidateQueries({ queryKey: ['drill-to-draw'] });
      onSaved(wrote.data);
    } catch (error) {
      logger.error('Drill failed to save:', error);
      toast.error("The drill couldn't be saved. Nothing is lost: check your connection and try again.");
      setSaving(false);
    }
  };

  const leave = () => (unsaved ? setLeaving(true) : onLeave());
  const saveWord = saving ? 'Saving…' : mine || !drill ? saveAs : 'Save my copy';
  const before = (
    <>
      <Button variant="ghost" className="h-11 w-10 shrink-0 p-0" aria-label={`Back to ${leaveTo.toLowerCase()}`} onClick={leave}><ArrowLeft className="h-5 w-5" aria-hidden="true" /></Button>
      {([['draw', 'Draw'], ['words', 'Words']] as const).map(([key, title]) => (
        <button key={key} type="button" aria-pressed={page === key} onClick={() => setPage(key)} className={`h-11 min-w-0 flex-1 rounded-lg px-1 text-sm font-semibold text-white ${page === key ? 'bg-white/20' : 'bg-white/[0.06]'}`}>{title}</button>
      ))}
    </>
  );
  const after = <Button className="ml-1 h-11 shrink-0 px-4" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : mine || !drill ? 'Save' : 'Save copy'}</Button>;
  const nameField = (
    <div className="min-w-52 flex-1 space-y-1.5 text-sm text-muted-foreground">
      <label htmlFor="drill-name" className="block">Drill name</label>
      <Input id="drill-name" className="h-11 text-base font-semibold" value={name} maxLength={120} placeholder="Name this drill" aria-invalid={!!nameProblem} aria-describedby="drill-name-help" onChange={(event) => { setName(event.target.value); setTouched(true); setNameProblem(null); }} />
      <p id="drill-name-help" className={nameProblem ? 'text-destructive' : 'text-muted-foreground'}>
        {nameProblem ?? ((drill && !mine) || starter ? 'You are making your own version, so give it a new name. The original stays in the library.' : null)}
      </p>
    </div>
  );
  const drawing = (
      <DrillBoardEditor board={board} onChange={history.change} undo={history.undo} redo={history.redo} canUndo={history.canUndo} canRedo={history.canRedo} before={before} after={after} />
  );
  const inWords = (
      <section className="space-y-4 rounded-xl border border-white/10 bg-white/[0.06] p-4">
        <h2 className="font-semibold text-white">In words</h2>
        <p className="text-sm text-muted-foreground">Everyone with a team on Origin can find this drill, so use shirt numbers and never children's names.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {FIELDS.map((field) => (
            <label key={field.key} className="block space-y-1.5 text-sm text-muted-foreground">
              <span>{field.name}</span>
              <Textarea rows={field.rows} value={words[field.key]} onChange={(event) => { setWords({ ...words, [field.key]: event.target.value }); setTouched(true); }} />
            </label>
          ))}
          <label className="block space-y-1.5 text-sm text-muted-foreground">
            <span>Minutes</span>
            <Input type="number" inputMode="numeric" min={1} max={120} className="h-11 w-28" value={minutes} onChange={(event) => { setMinutes(event.target.value); setTouched(true); }} />
          </label>
        </div>
        {known.data?.length ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Subjects">
            {known.data.map((tag) => {
              const on = tags.includes(tag.id);
              return (
                <button key={tag.id} type="button" aria-pressed={on} onClick={() => { setTags(on ? tags.filter((one) => one !== tag.id) : [...tags, tag.id]); setTouched(true); }} className={`min-h-11 rounded-full border px-4 text-sm font-medium text-white ${on ? 'border-white bg-white/25' : 'border-white/15 bg-white/[0.06] hover:bg-white/15'}`}>
                  {tag.name}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>
  );
  const question = (
      <Dialog open={leaving} onOpenChange={setLeaving}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Leave without saving?</DialogTitle>
            <DialogDescription>Your changes to this drill will be lost.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button className="h-11 flex-1" onClick={() => setLeaving(false)}>Keep drawing</Button>
            <Button variant="outline" className="h-11 flex-1" onClick={onLeave}>Leave</Button>
          </div>
        </DialogContent>
      </Dialog>
  );

  // On a phone the drawing has the whole screen, and the words are a page of their own.
  if (phone) {
    const screen = (
      <div className="fixed inset-x-0 top-0 z-50 flex h-dvh flex-col bg-[#120b1f] pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]" style={free}>
        <div className="min-h-0 flex-1">
          {page === 'draw' ? (
            drawing
          ) : (
            <div className="flex h-full flex-col">
              <div className="flex shrink-0 items-center gap-1 px-2 py-2">{before}{after}</div>
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                {nameField}
                {inWords}
              </div>
            </div>
          )}
        </div>
        {question}
      </div>
    );
    // At the end of the page it covers the app's own menu, and its questions still open over it.
    return inDialog ? screen : createPortal(screen, document.body);
  }

  return (
    <div ref={top} className="scroll-mt-24 space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <Button variant="ghost" className="mt-6 h-11 px-3" onClick={leave}>
          <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
          {leaveTo}
        </Button>
        {nameField}
        <Button className="mt-6 h-11 px-6" disabled={saving} onClick={() => void save()}>
          {saveWord}
        </Button>
      </div>

      {drawing}

      {inWords}

      {question}
    </div>
  );
}

/** Draws a drill: pick something to start from, or change one that is there. Used as a page and inside a session plan. */
export function DrillBuilder({ drillId: id = null, ...rest }: DrillBuilderProps) {
  const [started, setStarted] = useState<{ board: DrillBoard; starter: StarterDrill | null; tags: string[] } | null>(null);
  const library = useDrillLibrary(!id);
  const found = useQuery({
    queryKey: ['drill-to-draw', id],
    enabled: !!id,
    // Coming back to the window must not swap the drill under someone who is drawing it.
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase.from('drills').select('*, drill_tag_assignments(tag_id)').eq('id', id!).maybeSingle();
      if (error) throw error;
      return data as Saved | null;
    },
  });

  if (id) {
    if (found.isLoading) return <LoadingSpinner size="md" message="Opening the drill..." />;
    const drawn = readBoard(found.data?.board);
    // Never open an unreadable drawing as a blank one: saving would wipe it.
    if (!found.data || (found.data.board !== null && !drawn)) {
      return (
        <div className="space-y-3 text-white">
          <p>{found.data ? 'This drawing was made with a newer version of Origin. Refresh the page and try again.' : "This drill couldn't be opened. It may have been removed, or the connection dropped."}</p>
          <Button className="h-11" onClick={rest.onLeave}>Go back</Button>
        </div>
      );
    }
    return <Builder key={id} drill={found.data} first={drawn ?? emptyBoard()} {...rest} />;
  }
  if (started) return <Builder drill={null} first={started.board} starter={started.starter} starterTags={started.tags} {...rest} />;
  return (
    <div className="space-y-4">
      <Button variant="ghost" className="-ml-3 h-11" onClick={rest.onLeave}>
        <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
        {rest.leaveTo}
      </Button>
      <h1 className="text-[40px] uppercase leading-[46px]">Draw a drill</h1>
      <p className="text-muted-foreground">Start with an empty area, or pick a drill and make it yours.</p>
      <StarterPicker onPick={(board, starter) => setStarted({
          board,
          starter,
          // A version of a ready-made drill keeps its types, so it is found under them.
          tags: library.data?.find((one) => !one.created_by && one.name === starter?.name)?.tags.map((tag) => tag.id) ?? [],
        })} />
    </div>
  );
}
