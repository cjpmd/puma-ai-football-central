import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Choice, Empty, Field, Loaded, PageTitle, Panel } from '@/components/academy/parts';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { ClubMediaPanel } from '@/components/media/ClubMediaPanel';
import { FamilyMediaPanel } from '@/components/media/FamilyMediaPanel';
import { AskedToSignIn } from '@/components/media/PlayerDataLinks';
import { TeamMediaPanel } from '@/components/media/TeamMediaPanel';
import { useMedia } from '@/hooks/useMedia';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { supabase } from '@/integrations/supabase/client';
import { nationOf } from '@/lib/nations';

function Team({ team }: { team: string }) {
  const { data } = useQuery({
    queryKey: ['media', 'nation', team],
    queryFn: async () => {
      const { data: row, error } = await supabase.from('teams').select('clubs!teams_club_id_fkey(nation)').eq('id', team).maybeSingle();
      if (error) throw error;
      return nationOf((row?.clubs as { nation?: unknown } | null)?.nation);
    },
  });
  return <TeamMediaPanel key={team} team={team} nation={data ?? null} />;
}

/** Match video, tracker numbers and permission for both, for families, coaches and the club. */
export default function VideoNumbers() {
  const isMobile = useMobileDetection();
  const { read, clubs } = useMedia();
  const [picked, setPicked] = useState('');
  const body = (
    <div className="space-y-5 pb-10">
      <PageTitle title="Video and numbers" />
      <AskedToSignIn />
      <Loaded read={read}>
        {({ family, teams }) => {
          const options = [
            ...(family.length > 0 ? [{ value: 'family', label: 'My family' }] : []),
            ...teams.map((team) => ({ value: `team:${team.id}`, label: team.club ? `${team.name} (${team.club})` : team.name })),
            ...clubs.map((club) => ({ value: `club:${club.id}`, label: `${club.name}: club settings` })),
          ];
          const showing = options.some((option) => option.value === picked) ? picked : (options[0]?.value ?? '');
          const [kind, id] = showing.split(':');
          return (
            <>
              {options.length > 1 ? <Field id="showing" label="Showing"><Choice id="showing" value={showing} onChange={setPicked} options={options} /></Field> : null}
              {kind === 'family' ? <FamilyMediaPanel family={family} /> : kind === 'team' ? <Team team={id!} /> : kind === 'club' ? <ClubMediaPanel key={id} club={id!} /> : <Panel><Empty>There's nothing here for your account. It's for families, the people who coach a team and the people who run a club.</Empty></Panel>}
            </>
          );
        }}
      </Loaded>
    </div>
  );
  return isMobile ? <MobileLayout headerTitle="Video and numbers">{body}</MobileLayout> : <SafeDashboardLayout>{body}</SafeDashboardLayout>;
}
