import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { addDays, dayText, levelLabel, localDay, type Level } from '@/lib/academy/rules';
import { countGrowth, countParentReviews, toCsv, writtenState, type StandardState } from '@/lib/academy/standards';
import { Link } from '@/lib/router-compat';
import { loadGrowth, loadPlayers, loadReviews, loadStandards, saveEvidence, type Academy, type Evidence, type Standard } from '@/services/academyService';

const stateText: Record<StandardState, { label: string; tone: 'good' | 'plain' | 'warn' | 'bad' }> = {
  current: { label: 'Current', tone: 'good' },
  on_track: { label: 'On track', tone: 'plain' },
  action: { label: 'Needs action', tone: 'bad' },
  none: { label: 'No evidence', tone: 'warn' },
};

function EvidenceSheet({ academy, standard, evidence, onClose }: { academy: Academy; standard: Standard; evidence: Evidence | undefined; onClose: () => void }) {
  const { save, saving } = useSave();
  const { profile } = useAuth();
  const [summary, setSummary] = useState(evidence?.summary ?? '');
  const [owner, setOwner] = useState(evidence?.owner_name ?? '');
  const [until, setUntil] = useState(evidence?.current_until ?? '');
  return (
    <Sheet title={standard.title} {...(evidence ? { detail: `Last changed by ${evidence.updated_by_name}, ${dayText(evidence.updated_at, true)}` } : {})} onClose={onClose}>
      <Field id="e-summary" label="Evidence" hint="What shows this is met, and where the document is kept"><Textarea id="e-summary" rows={3} maxLength={1000} value={summary} onChange={(event) => setSummary(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="e-owner" label="Who looks after it"><Input id="e-owner" className="h-11 text-base" value={owner} onChange={(event) => setOwner(event.target.value)} /></Field>
        <Field id="e-until" label="Good until"><Input id="e-until" type="date" className="h-11 text-base" value={until} onChange={(event) => setUntil(event.target.value)} /></Field>
      </div>
      <Button className="min-h-11 w-full" disabled={saving || !summary.trim()} onClick={() => void save(() => saveEvidence({ academy_id: academy.id, standard_id: standard.id, summary: summary.trim(), owner_name: owner.trim() || null, current_until: until || null }, profile?.name || 'Staff'), 'Evidence saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

function StandardsBody({ academy }: AcademyContext) {
  const [editing, setEditing] = useState<string | null>(null);
  const today = localDay();
  const read = useQuery({
    queryKey: ['academy', academy.id, 'standards', academy.level, academy.standards_season, academy.growth_enabled],
    queryFn: async () => {
      const [found, players] = await Promise.all([loadStandards(academy), loadPlayers(academy.id)]);
      const ids = players.map((player) => player.id);
      const [reviews, growth] = await Promise.all([loadReviews(ids), academy.growth_enabled ? loadGrowth(academy.id) : []]);
      return { ...found, ids, reviews, growth };
    },
  });
  if (academy.framework !== 'cas' || !academy.level) {
    return (
      <>
        <PageTitle title="Standards" />
        <Panel><p className="text-sm">{academy.framework === 'cas' ? "Choose the academy's Club Academy Scotland level to see its standards." : 'The EPPP standards have not been added yet.'}</p><Button asChild variant="outline" className="mt-4 min-h-11"><Link to={areaPath(academy.id, 'settings')}>Go to Settings</Link></Button></Panel>
      </>
    );
  }
  return (
    <Loaded read={read}>
      {({ standards, evidence, ids, reviews, growth }) => {
        const rows = standards.map((standard) => {
          const written = evidence.find((entry) => entry.standard_id === standard.id);
          const counted = standard.measure === 'parent_reviews' ? countParentReviews(ids, reviews, standard.target ?? 2, today) : standard.measure === 'growth' && academy.growth_enabled ? countGrowth(ids, growth, today) : null;
          const state: StandardState = counted?.state ?? (written ? writtenState(written.current_until, today, addDays(today, 30)) : 'none');
          return { standard, written, counted, state };
        });
        const needing = rows.filter((row) => row.state === 'action' || row.state === 'none').length;
        const download = () => {
          const csv = toCsv([
            ['Code', 'Standard', 'Evidence', 'Owner', 'Good until', 'Status'],
            ...rows.map((row) => [row.standard.code, row.standard.title, [row.counted?.text, row.written?.summary].filter(Boolean).join('. '), row.written?.owner_name ?? '', row.written?.current_until ?? '', stateText[row.state].label]),
          ]);
          const url = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' }));
          Object.assign(document.createElement('a'), { href: url, download: `academy-standards-${today}.csv` }).click();
          URL.revokeObjectURL(url);
        };
        return (
          <>
            <PageTitle title={needing === 0 ? 'Every standard has evidence' : `${needing} of ${rows.length} standards need attention`} detail={`${levelLabel[academy.level as Level]}, ${academy.standards_season} criteria`} action={<Button className="min-h-11" onClick={download} disabled={rows.length === 0}>Download evidence</Button>} />
            {academy.level === 'performance' ? <p className="rounded-xl bg-amber-500/20 p-4 text-sm">Only the wellbeing and medical standards are listed for this level so far. Sections 1 to 4 still need adding from the Scottish FA's criteria.</p> : null}
            <Panel>
              {rows.length === 0 ? <Empty>No standards are listed for this level and season yet.</Empty> : (
                <ul className="divide-y divide-border">
                  {rows.map(({ standard, written, counted, state }) => (
                    <li key={standard.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                      <span className="w-10 text-sm tabular-nums text-muted-foreground">{standard.code}</span>
                      <span className="min-w-0 flex-1 basis-56">
                        <span className="block font-medium">{standard.title}</span>
                        <span className="block text-sm text-muted-foreground">{[counted?.text, written?.summary].filter(Boolean).join('. ') || 'Nothing recorded'}{written?.owner_name ? `. ${written.owner_name}` : ''}{written?.current_until ? `, good until ${dayText(written.current_until, true)}` : ''}</span>
                      </span>
                      <Tag tone={stateText[state].tone}>{stateText[state].label}</Tag>
                      <Button variant="outline" size="sm" className="min-h-11" onClick={() => setEditing(standard.id)}>{written ? 'Change' : 'Add evidence'}</Button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted-foreground">Written in our own words from the Scottish FA's {academy.standards_season} minimum criteria, and not every criterion is here. Check the published document before a submission.</p>
            </Panel>
            {editing ? <EvidenceSheet key={editing} academy={academy} standard={standards.find((standard) => standard.id === editing)!} evidence={evidence.find((entry) => entry.standard_id === editing)} onClose={() => setEditing(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Standards() {
  return <AcademyShell area="standards">{(context) => <StandardsBody {...context} />}</AcademyShell>;
}
