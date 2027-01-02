import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { Art, Choices, Range } from '@/components/media/Art';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { supabase } from '@/integrations/supabase/client';
import type { Button as Action, Form, Row, Screen, Section } from '@/lib/academy/phone/screen';
import { describedPath, doDescribed, openDescribed } from '@/lib/described';
import { Link, useNavigate, useSearchParams } from '@/lib/router-compat';
import { cn } from '@/lib/utils';

const REFRESH = ['media'];

function Answers({ form, onClose }: { form: Form; onClose: () => void }) {
  const { save, saving } = useSave();
  const [answers, setAnswers] = useState<Record<string, string>>(Object.fromEntries(form.fields.map((field) => [field.key, field.value])));
  const missing = form.fields.some((field) => field.needed && !answers[field.key]?.trim());
  return (
    <Sheet title={form.title} {...(form.note ? { detail: form.note } : {})} onClose={onClose}>
      {form.fields.map((field) => <Field key={field.key} id={field.key} label={field.label} {...(field.hint ? { hint: field.hint } : {})}><Textarea id={field.key} rows={3} {...(field.max ? { maxLength: field.max } : {})} value={answers[field.key]} onChange={(event) => setAnswers({ ...answers, [field.key]: event.target.value })} /></Field>)}
      <Button className="min-h-11 w-full" disabled={saving || missing} onClick={() => void save(() => doDescribed(supabase, form.action, { ...form.fixed, ...answers }), 'Saved', REFRESH).then((saved) => saved && onClose())}>{form.submit}</Button>
    </Sheet>
  );
}

function Actions({ buttons, about = '' }: { buttons: Action[]; about?: string }) {
  const { save, saving } = useSave();
  const navigate = useNavigate();
  const [form, setForm] = useState<Form | null>(null);
  if (buttons.length === 0) return null;
  const name = (button: Action) => (about ? { 'aria-label': `${button.label}, ${about}` } : {});
  const press = async (button: Action) => {
    if (button.form) return setForm(button.form);
    const doing = button.act;
    if (!doing || (doing.confirm && !confirm(doing.confirm))) return;
    const saved = await save(() => doDescribed(supabase, doing.action, doing.fixed), doing.action === 'bring_again' ? 'Asked PlayerData again' : 'Saved', REFRESH);
    // The session is gone, and this page with it.
    if (saved && doing.action === 'remove_session') navigate('/video-numbers', { replace: true });
  };
  return (
    <div className="flex flex-wrap gap-2">
      {buttons.map((button) => button.go
        ? <Button key={button.label} asChild variant="outline" className="min-h-11"><Link to={describedPath(button.go.screen, button.go.id ?? '')} {...name(button)}>{button.label}</Link></Button>
        : <Button key={button.label} variant={button.tone === 'main' ? 'default' : 'outline'} className={cn('min-h-11', button.tone === 'danger' && 'text-destructive')} disabled={saving} {...name(button)} onClick={() => void press(button)}>{button.label}</Button>)}
      {form ? <Answers form={form} onClose={() => setForm(null)} /> : null}
    </div>
  );
}

function Line({ row }: { row: Row }) {
  const leads = row.buttons.find((button) => button.go);
  const words = (
    <>
      <span className="min-w-0 flex-1"><span className="block font-medium">{row.title}</span>{row.lines.map((line) => <span key={line} className="block text-sm text-muted-foreground">{line}</span>)}{row.tags.length ? <span className="mt-1 flex gap-1">{row.tags.map((tag) => <Tag key={tag.text} tone={tag.tone}>{tag.text}</Tag>)}</span> : null}{row.range ? <span className="mt-2 block sm:hidden"><Range {...row.range} /></span> : null}</span>
      {row.range ? <span className="hidden w-[32%] max-w-60 shrink-0 sm:block"><Range {...row.range} /></span> : null}
      {row.bar ? <span aria-hidden="true" className="h-2 w-[32%] max-w-60 shrink-0 overflow-hidden rounded-full bg-secondary"><span className="block h-full rounded-full bg-primary" style={{ width: `${row.bar.share * 100}%` }} /></span> : null}
      {row.value ? <span className="min-w-[5.5rem] shrink-0 whitespace-nowrap text-right font-display text-2xl font-bold tabular-nums">{row.value}</span> : null}
      {leads ? <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" /> : null}
    </>
  );
  const shape = 'flex min-h-14 items-center gap-3 py-2';
  const rest = row.buttons.filter((button) => button !== leads);
  return <li className="border-t border-border first:border-0">{leads?.go ? <Link to={describedPath(leads.go.screen, leads.go.id ?? '')} className={cn(shape, 'hover:bg-secondary/50')}>{words}</Link> : <div className={shape}>{words}</div>}{rest.length ? <div className="pb-3"><Actions buttons={rest} about={row.title} /></div> : null}</li>;
}

function Part({ section }: { section: Section }) {
  const [tab, setTab] = useState(0);
  const here = <T extends { on?: number | undefined }>(all: T[] = []) => all.filter((one) => one.on === undefined || one.on === tab);
  const rows = here(section.rows);
  const art = here(section.art);
  const wide = section.art?.some((one) => one.kind === 'together') || section.rows.length > 20;
  if (!section.title && rows.length + art.length + section.buttons.length === 0 && !section.empty) return <p className="max-w-xl text-sm text-muted-foreground lg:[column-span:all]">{section.note}</p>;
  return (
    <Panel {...(section.title ? { title: section.title } : {})} className={cn('break-inside-avoid', wide && 'lg:[column-span:all]')}>
      <div className="space-y-5">
        {section.tabs ? <Choices label={section.title ?? 'Show'} options={section.tabs} value={tab} onChange={setTab} /> : null}
        {art.map((one, place) => <Art key={`${tab}-${place}`} art={one} />)}
        {rows.length ? <ul>{rows.map((row) => <Line key={row.key} row={row} />)}</ul> : null}
        {rows.length + art.length === 0 && section.empty ? <Empty>{section.empty}</Empty> : null}
        {section.note ? <p className="max-w-xl text-sm text-muted-foreground">{section.note}</p> : null}
        <Actions buttons={section.buttons} />
      </div>
    </Panel>
  );
}

function Shown({ screen, name, id, again }: { screen: Screen; name: string; id: string; again: () => Promise<unknown> }) {
  const begun = useRef('');
  const [said, setSaid] = useState('');
  const first = screen.then;
  useEffect(() => {
    const key = first ? JSON.stringify(first) : '';
    if (!first || begun.current === key) return;
    begun.current = key;
    setSaid('Bringing in the rest from PlayerData…');
    doDescribed(supabase, first.action, first.fixed).then(({ message }) => { setSaid(message === 'Up to date' ? '' : message); return again(); }).catch(() => setSaid("The rest couldn't be brought in from PlayerData. Open this page again to try once more."));
  }, [first, again]);
  return (
    <>
      <PageTitle title={screen.title} detail={screen.detail} />
      <p aria-live="polite" className="text-sm text-muted-foreground">{said}</p>
      <Actions buttons={screen.buttons} />
      <div key={`${name}${id}`} className="gap-4 space-y-4 lg:columns-2">{screen.sections.map((section, place) => <Part key={`${section.title}${place}`} section={section} />)}</div>
    </>
  );
}

/** A match report, one player, a heat map and the rest, as the server describes them. */
export default function Performance() {
  const isMobile = useMobileDetection();
  const navigate = useNavigate();
  const [asked] = useSearchParams();
  const [name, id] = [asked.get('screen') ?? 'report', asked.get('id') ?? ''];
  const read = useQuery({ queryKey: ['media', 'described', name, id], queryFn: () => openDescribed(supabase, name, id) });
  useEffect(() => { window.scrollTo(0, 0); }, [name, id]);
  const body = (
    <div className="space-y-5 pb-10">
      <Button variant="ghost" className="-ml-3 min-h-11" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/video-numbers'))}><ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4" />Back</Button>
      <Loaded read={read}>{(screen) => <Shown screen={screen} name={name} id={id} again={read.refetch} />}</Loaded>
    </div>
  );
  return isMobile ? <MobileLayout headerTitle="Performance">{body}</MobileLayout> : <SafeDashboardLayout>{body}</SafeDashboardLayout>;
}
