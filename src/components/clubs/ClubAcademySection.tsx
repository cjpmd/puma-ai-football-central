import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Choice, Field, LoadProblem, Panel, Sheet, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthorization } from '@/contexts/AuthorizationContext';
import { supabase } from '@/integrations/supabase/client';
import { levelName, levelsOf } from '@/lib/academy/rules';
import { Link, useNavigate } from '@/lib/router-compat';
import { bookLabel } from '@/lib/academy/scouting';
import { createAcademy, loadRulebooks } from '@/services/academyService';
import type { UserGroupTier } from '@/types/index';

interface Props {
  clubId: string;
  clubName: string;
  userGroupTier: UserGroupTier | undefined;
}

function CreateSheet({ clubId, clubName, onClose }: { clubId: string; clubName: string; onClose: () => void }) {
  const navigate = useNavigate();
  const { save, saving } = useSave();
  const [name, setName] = useState(`${clubName} Academy`);
  const [framework, setFramework] = useState('');
  const [level, setLevel] = useState('');
  const books = useQuery({ queryKey: ['academy', 'rulebooks'], queryFn: loadRulebooks });
  const book = books.data?.find((entry) => entry.framework === framework);
  const levels = book ? levelsOf(book) : [];
  const create = async () => {
    let id = '';
    const ok = await save(async () => { id = await createAcademy(clubId, name, framework, level || null); }, 'Academy created');
    if (ok) navigate(`/academy/${id}/settings`);
  };
  return (
    <Sheet title={`Create an academy for ${clubName}`} detail="You'll choose its squads and staff next. You start as its administrator." onClose={onClose}>
      <Field id="ac-name" label="Name"><Input id="ac-name" className="h-11 text-base" value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field id="ac-framework" label="Rules it follows" hint="By association, not address: a Welsh club in the English leagues follows the English rules.">
        <Choice id="ac-framework" value={framework} onChange={(value) => { setFramework(value); setLevel(''); }} placeholder="Choose" options={(books.data ?? []).map((book) => ({ value: book.framework, label: bookLabel(book) }))} />
      </Field>
      {books.error ? <LoadProblem error={books.error} retry={() => void books.refetch()} /> : null}
      {book && levels.length > 0 ? <Field id="ac-level" label={book.level_label!} hint="The association's letter to the club says which">
        <Choice id="ac-level" value={level} onChange={setLevel} placeholder="Choose" options={levels} />
      </Field> : null}
      <Button className="min-h-11 w-full" disabled={saving || !name.trim() || !framework || (levels.length > 0 && !level)} onClick={() => void create()}>{saving ? 'Creating…' : 'Create academy'}</Button>
    </Sheet>
  );
}

export function ClubAcademySection({ clubId, clubName, userGroupTier }: Props) {
  const { user } = useAuth();
  const { isGlobalAdmin } = useAuthorization();
  const [creating, setCreating] = useState(false);
  const books = useQuery({ queryKey: ['academy', 'rulebooks'], queryFn: loadRulebooks });
  const read = useQuery({
    queryKey: ['academy', 'club', clubId, user?.id],
    queryFn: async () => {
      const [academy, roles] = await Promise.all([
        supabase.from('academies').select('id, name, level, framework').eq('club_id', clubId).maybeSingle(),
        // The same rows the database goes by when it decides who may create one.
        supabase.from('user_clubs').select('role').eq('club_id', clubId).eq('user_id', user!.id).in('role', ['club_admin', 'club_chair']),
      ]);
      if (academy.error) throw academy.error;
      if (roles.error) throw roles.error;
      return { academy: academy.data, runsClub: roles.data.length > 0 };
    },
    enabled: !!user?.id,
  });
  if (read.error) return <LoadProblem error={read.error} retry={() => void read.refetch()} />;
  if (!read.data) return <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>;
  const { academy } = read.data;
  const book = books.data?.find((entry) => entry.framework === academy?.framework);
  const isClubAdmin = isGlobalAdmin || read.data.runsClub;
  if (academy) {
    return (
      <Panel title={academy.name}>
        {book ? <p className="mb-4 text-sm text-muted-foreground">{[book.name, levelName(book, academy.level)].filter(Boolean).join(', ')}</p> : null}
        <Button asChild className="min-h-11"><Link to={`/academy/${academy.id}`}>Open academy</Link></Button>
      </Panel>
    );
  }
  if (userGroupTier !== 'amateur_professional') {
    return (
      <Panel title="Academies are for amateur and professional clubs">
        <p className="text-sm text-muted-foreground">{isClubAdmin ? 'Edit this club and set its level to Amateur / Professional to create one.' : "A club admin can change this club's level."}</p>
      </Panel>
    );
  }
  return (
    <Panel title="No academy yet">
      <p className="text-sm text-muted-foreground">An academy adds player goals and reviews, growth, recruitment, wellbeing and standards evidence for the squads you choose.</p>
      {isClubAdmin ? <Button className="mt-4 min-h-11" onClick={() => setCreating(true)}>Create an academy</Button> : null}
      {creating ? <CreateSheet clubId={clubId} clubName={clubName} onClose={() => setCreating(false)} /> : null}
    </Panel>
  );
}
