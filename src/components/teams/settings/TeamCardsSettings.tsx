import { useQueryClient } from '@tanstack/react-query';
import { IdCard } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { teamCardsKey, useTeamCards } from '@/hooks/useTeamCards';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { setTeamShowsCards } from '@/lib/player-cards';

/** The team's choice between collector's cards and plain profiles. */
export function TeamCardsSettings({ teamId }: { teamId: string }) {
  const on = useTeamCards(teamId);
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);

  const change = async (next: boolean) => {
    setSaving(true);
    try {
      if (!(await setTeamShowsCards(supabase, teamId, next))) throw new Error('not allowed');
      queryClient.setQueryData(teamCardsKey(teamId), next);
      toast.success(next ? 'Player cards are on' : 'Player cards are off');
    } catch (error) {
      logger.error('Error saving the player cards setting:', error);
      toast.error("That wasn't saved. Only the team's staff can change it.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <IdCard className="h-5 w-5" />
          Player Cards
        </CardTitle>
        <CardDescription>
          Show players as cards with ratings and designs. Turn this off for a plain profile, which older squads may
          prefer. Ratings and designs are kept if you turn it back on.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-4">
        <Label htmlFor="playerCards">Show player cards</Label>
        <Switch id="playerCards" checked={on ?? true} disabled={saving || on === undefined} onCheckedChange={(next) => void change(next)} />
      </CardContent>
    </Card>
  );
}
