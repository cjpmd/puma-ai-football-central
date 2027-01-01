import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { dayText } from '@/lib/academy/rules';
import { audiences, audienceWords, reachedText, stillToHear, type NoticeAudience, type Reached, type SentNotice } from '@/lib/academy/weeks';
import { shownName } from '@/lib/playerNames';
import { loadCoachedSquads, type CoachedSquad } from '@/services/academyCurriculumService';
import { loadReached, loadSentNotices, sendNotice, takeDownNotice } from '@/services/academyWeeksService';

function WriteSheet({ academyId, squads, leads, onClose }: { academyId: string; squads: CoachedSquad[]; leads: boolean; onClose: () => void }) {
  const { save, saving } = useSave();
  const [audience, setAudience] = useState<NoticeAudience>('families');
  const [all, setAll] = useState(leads);
  const [chosen, setChosen] = useState<string[]>(squads.length === 1 && !leads ? [squads[0]!.id] : []);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [agree, setAgree] = useState(false);
  const badLink = !!link.trim() && !/^https:\/\/\S+$/.test(link.trim());
  const ready = title.trim() && body.trim() && !badLink && (all || chosen.length > 0);
  return (
    <Sheet title="Write a notice" detail="It goes to whole squads, never to one child. Nobody can reply to it here." onClose={onClose}>
      {leads ? <Field id="n-who" label="Who it's for"><Choice id="n-who" value={audience} options={audiences.map((value) => ({ value, label: audienceWords[value] }))} onChange={(value) => setAudience(value as NoticeAudience)} /></Field> : null}
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Squads</legend>
        {leads ? <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="h-5 w-5" checked={all} onChange={(event) => setAll(event.target.checked)} />The whole academy</label> : null}
        {all ? null : <div className="grid sm:grid-cols-2">{squads.map((squad) => <label key={squad.id} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={chosen.includes(squad.id)} onChange={(event) => setChosen((now) => (event.target.checked ? [...now, squad.id] : now.filter((id) => id !== squad.id)))} />{squad.name}</label>)}</div>}
      </fieldset>
      <Field id="n-title" label="Title"><Input id="n-title" className="h-11 text-base" maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
      <Field id="n-body" label="Notice" hint="Everyone it goes to can read it, so don't name a child or say anything about their health."><Textarea id="n-body" rows={6} maxLength={4000} value={body} onChange={(event) => setBody(event.target.value)} /></Field>
      <Field id="n-link" label="Link to a document, if there is one" hint={badLink ? 'A link has to start with https://' : 'Such as your code of conduct on the club website.'}><Input id="n-link" type="url" className="h-11 text-base" maxLength={500} value={link} onChange={(event) => setLink(event.target.value)} /></Field>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={agree} onChange={(event) => setAgree(event.target.checked)} />Ask each person to say they agree</label>
      <Button className="min-h-11 w-full" disabled={saving || !ready} onClick={() => void save(() => sendNotice(academyId, { audience, squads: all ? [] : chosen, title, body, link: link || null, agree }), 'Notice sent', ['academy']).then((ok) => ok && onClose())}>{saving ? 'Sending…' : 'Send'}</Button>
      <p className="text-xs text-muted-foreground">It shows on people's Home page. No alert is sent to phones yet, so ring anyone who needs to know today.</p>
    </Sheet>
  );
}

const names = (rows: Reached[]) => rows.map((row) => (row.squad ? `${shownName({ id: row.key, name: row.name })}, ${row.squad}` : row.name));
function NoticeSheet({ notice, onClose }: { notice: SentNotice; onClose: () => void }) {
  const { save, saving } = useSave();
  const [sure, setSure] = useState(false);
  const read = useQuery({ queryKey: ['academy', 'notice', notice.id], queryFn: () => loadReached(notice.id) });
  return (
    <Sheet title={notice.title} detail={`${notice.from}, ${dayText(notice.sentAt, true)}`} onClose={onClose}>
      <p className="whitespace-pre-wrap text-sm">{notice.body}</p>
      {notice.link ? <a href={notice.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center break-all text-sm underline underline-offset-4">{notice.link}</a> : null}
      <Loaded read={read}>
        {(rows) => {
          const { waiting, unlinked } = stillToHear(rows, notice.agree);
          return (
            <div className="space-y-3 border-t border-border pt-4 text-sm">
              <p className="font-medium">{reachedText(notice)}</p>
              {waiting.length ? <div><p className="text-muted-foreground">{notice.agree ? 'Still to agree' : 'Still to read it'}</p><ul className="mt-1 max-h-48 overflow-y-auto">{names(waiting).map((name, at) => <li key={waiting[at]!.key}>{name}</li>)}</ul></div> : null}
              {unlinked.length ? <div><p className="text-warning">Nobody in the family is on Origin, so tell them another way</p><ul className="mt-1 max-h-48 overflow-y-auto">{names(unlinked).map((name, at) => <li key={unlinked[at]!.key}>{name}</li>)}</ul></div> : null}
            </div>
          );
        }}
      </Loaded>
      {notice.takenDown ? null : <Button variant={sure ? 'destructive' : 'outline'} className="min-h-11 w-full" disabled={saving} onClick={() => (sure ? void save(() => takeDownNotice(notice.id), 'Taken down').then((ok) => ok && onClose()) : setSure(true))}>{sure ? 'Yes, take it down for everyone' : 'Take it down'}</Button>}
    </Sheet>
  );
}

function NoticesBody({ academy, access }: AcademyContext) {
  const [writing, setWriting] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'notices'],
    queryFn: async () => {
      const [notices, squads] = await Promise.all([loadSentNotices(academy.id), loadCoachedSquads(academy.id)]);
      return { notices, squads };
    },
  });
  return (
    <Loaded read={read}>
      {({ notices, squads }) => {
        const notice = notices.find((entry) => entry.id === open);
        return (
          <>
            <PageTitle title="Notices" detail="News and documents for families and staff, and who has read them." action={<Button className="min-h-11" disabled={squads.length === 0 && !access.leads} onClick={() => setWriting(true)}>Write a notice</Button>} />
            <Panel>
              {notices.length === 0 ? <Empty>Nothing sent yet.</Empty> : (
                <ul className="divide-y divide-border">
                  {notices.map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                      <span className="min-w-0 flex-1 basis-56"><span className="block text-base font-medium">{entry.title}</span><span className="block text-muted-foreground">{dayText(entry.sentAt)}. {audienceWords[entry.audience]}, {entry.squads.length ? entry.squads.join(', ') : 'whole academy'}</span><span className="block text-muted-foreground">{reachedText(entry)}</span></span>
                      {entry.takenDown ? <Tag>Taken down</Tag> : null}
                      <Button variant="outline" size="sm" className="min-h-11" aria-label={`Open ${entry.title}`} onClick={() => setOpen(entry.id)}>Open</Button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            {writing ? <WriteSheet academyId={academy.id} squads={squads} leads={access.leads} onClose={() => setWriting(false)} /> : null}
            {notice ? <NoticeSheet notice={notice} onClose={() => setOpen(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Notices() {
  return <AcademyShell area="notices">{(context) => <NoticesBody {...context} />}</AcademyShell>;
}
