import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { foodMoments, momentLabel, starterGuides, wordsToAvoid, type FoodMoment } from '@/lib/academy/care';
import { dayText, localDay } from '@/lib/academy/rules';
import { addFoodDrafts, approveFood, loadFood, removeFood, saveFood, type FoodGuide } from '@/services/academyCareService';

function GuideSheet({ academyId, guide, onClose }: { academyId: string; guide: FoodGuide | null; onClose: () => void }) {
  const { save, saving } = useSave();
  const [moment, setMoment] = useState((guide?.moment ?? 'every_day') as FoodMoment);
  const [title, setTitle] = useState(guide?.title ?? '');
  const [body, setBody] = useState(guide?.body ?? '');
  const avoid = wordsToAvoid(`${title} ${body}`);
  return (
    <Sheet title={guide ? 'Change this guide' : 'New guide'} detail={guide?.approved_on ? 'Changing the words takes its approval away. Families stop seeing it until a nutritionist approves it again.' : 'Families see it once a nutritionist has approved it.'} onClose={onClose}>
      <Field id="f-moment" label="When it's for"><Choice id="f-moment" value={moment} onChange={(value) => setMoment(value as FoodMoment)} options={foodMoments.map((value) => ({ value, label: momentLabel[value] }))} /></Field>
      <Field id="f-title" label="Title"><Input id="f-title" className="h-11 text-base" maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
      <Field id="f-body" label="Guide"><Textarea id="f-body" rows={12} maxLength={6000} value={body} onChange={(event) => setBody(event.target.value)} /></Field>
      {avoid.length ? <p role="alert" className="text-sm text-amber-300">Think again about: {avoid.join(', ')}. Targets, weight and "good or bad" food can harm young players' eating, so keep them out.</p> : null}
      <Button className="min-h-11 w-full" disabled={saving || !title.trim() || !body.trim()} onClick={() => void save(() => saveFood(academyId, guide?.id ?? null, { moment, title, body }), 'Guide saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
      {guide ? <Button variant="ghost" className="min-h-11 w-full text-destructive" disabled={saving} onClick={() => void save(() => removeFood(guide.id), 'Guide removed').then((ok) => ok && onClose())}>Remove this guide</Button> : null}
    </Sheet>
  );
}

function ApproveSheet({ guide, onClose }: { guide: FoodGuide; onClose: () => void }) {
  const { save, saving } = useSave();
  const [name, setName] = useState('');
  const [qualification, setQualification] = useState('');
  const [read, setRead] = useState(false);
  return (
    <Sheet title={`Approve "${guide.title}"`} detail="Families see the nutritionist's name and qualification beside the guide. You'll be asked to check it again in a year." onClose={onClose}>
      <p className="max-h-64 overflow-y-auto whitespace-pre-line rounded-lg bg-secondary p-3 text-sm">{guide.body}</p>
      <Field id="ap-name" label="Nutritionist's name"><Input id="ap-name" className="h-11 text-base" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field id="ap-q" label="Qualification" hint="For example: registered dietitian, or on the Sport and Exercise Nutrition Register"><Input id="ap-q" className="h-11 text-base" maxLength={160} value={qualification} onChange={(event) => setQualification(event.target.value)} /></Field>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={read} onChange={(event) => setRead(event.target.checked)} />They have read this version and it suits our players</label>
      <Button className="min-h-11 w-full" disabled={saving || !name.trim() || !qualification.trim() || !read} onClick={() => void save(() => approveFood(guide, name, qualification), 'Families can now read it').then((ok) => ok && onClose())}>Approve and show families</Button>
    </Sheet>
  );
}

function FoodBody({ academy, access }: AcademyContext) {
  const { save, saving } = useSave();
  const [editing, setEditing] = useState<FoodGuide | 'new' | null>(null);
  const [approving, setApproving] = useState<FoodGuide | null>(null);
  const read = useQuery({ queryKey: ['academy', academy.id, 'food'], queryFn: () => loadFood(academy.id) });
  const writes = access.head || access.nutritionist;
  const today = localDay();
  return (
    <Loaded read={read}>
      {(guides) => {
        const missing = starterGuides.filter((entry) => !guides.some((guide) => guide.moment === entry.moment));
        const sorted = [...guides].sort((a, b) => foodMoments.indexOf(a.moment as FoodMoment) - foodMoments.indexOf(b.moment as FoodMoment));
        return (
          <>
            <PageTitle title="Food" detail="Simple advice for players and families, approved by a nutritionist. No calories, weights or targets." action={writes ? <Button className="min-h-11" onClick={() => setEditing('new')}>Write a guide</Button> : null} />
            {writes && missing.length ? (
              <Panel title="Start from our drafts">
                <p className="text-sm text-muted-foreground">There {missing.length === 1 ? 'is one plain-language draft' : `are ${missing.length} plain-language drafts`} for your nutritionist to correct. Families see nothing until each one is approved.</p>
                <Button variant="outline" className="mt-4 min-h-11" disabled={saving} onClick={() => void save(() => addFoodDrafts(academy.id, missing), 'Drafts added')}>Add {missing.length === 1 ? 'it' : 'them'}</Button>
              </Panel>
            ) : null}
            {sorted.length === 0 ? <Panel><Empty>No guides yet.</Empty></Panel> : null}
            {sorted.map((guide) => (
              <Panel key={guide.id} title={guide.title} action={guide.approved_on ? <Tag tone={guide.review_on && guide.review_on < today ? 'warn' : 'good'}>{guide.review_on && guide.review_on < today ? 'Due another check' : 'Families can see this'}</Tag> : <Tag tone="warn">Draft</Tag>}>
                <p className="text-sm text-muted-foreground">{momentLabel[guide.moment as FoodMoment]}</p>
                <p className="mt-2 max-w-2xl whitespace-pre-line">{guide.body}</p>
                <p className="mt-3 text-xs text-muted-foreground">{guide.approved_on ? `Approved by ${guide.approved_by}, ${guide.approved_qualification}, ${dayText(guide.approved_on, true)}` : `Last changed by ${guide.updated_by_name}, ${dayText(guide.updated_at, true)}`}</p>
                {writes ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {guide.approved_on && !(guide.review_on && guide.review_on < today) ? null : <Button className="min-h-11" onClick={() => setApproving(guide)}>Approve</Button>}
                    <Button variant="outline" className="min-h-11" onClick={() => setEditing(guide)}>Change</Button>
                  </div>
                ) : null}
              </Panel>
            ))}
            {editing ? <GuideSheet academyId={academy.id} guide={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
            {approving ? <ApproveSheet guide={approving} onClose={() => setApproving(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Food() {
  return <AcademyShell area="food">{(context) => <FoodBody {...context} />}</AcademyShell>;
}
