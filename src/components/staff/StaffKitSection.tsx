import { logger } from '@/lib/logger';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Package, Calendar, Shirt, ChevronDown } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface StaffRecord {
  id: string;
  team_id: string;
  team_name: string;
  role: string;
  kit_sizes: Record<string, string>;
}

interface KitIssue {
  id: string;
  kit_item_name: string;
  kit_size?: string | null | undefined;
  quantity: number;
  date_issued: string;
}

interface KitItem {
  id: string;
  name: string;
  available_sizes: string[];
}

interface StaffKitSectionProps {
  userId: string;
  onUpdate?: () => void;
}

export const StaffKitSection: React.FC<StaffKitSectionProps> = ({ userId, onUpdate }) => {
  const [staffRecords, setStaffRecords] = useState<StaffRecord[]>([]);
  const [kitIssues, setKitIssues] = useState<Record<string, KitIssue[]>>({});
  const [kitItems, setKitItems] = useState<Record<string, KitItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const { toast } = useToast();

  useEffect(() => {
    if (userId) {
      loadStaffData();
    }
  }, [userId]);

  const loadStaffData = async () => {
    try {
      setLoading(true);

      // Get staff records via user_staff linking table
      const { data: userStaffData, error: userStaffError } = await supabase
        .from('user_staff')
        .select(`
          staff_id,
          team_staff!inner(
            id, team_id, role, kit_sizes,
            teams!inner(id, name)
          )
        `)
        .eq('user_id', userId);

      if (userStaffError) throw userStaffError;

      const records: StaffRecord[] = (userStaffData || []).map(link => {
        const staff = link.team_staff as any;
        return {
          id: staff.id,
          team_id: staff.team_id,
          team_name: staff.teams?.name || 'Unknown Team',
          role: staff.role,
          kit_sizes: (staff.kit_sizes as Record<string, string>) || {}
        };
      });

      // Also include teams the user is staff on via user_teams (management roles).
      // These don't yet have a team_staff row — use a synthetic id; on save we'll
      // create the team_staff row and link it via user_staff.
      const STAFF_ROLES = [
        'team_manager','team_assistant_manager','team_coach','team_helper',
        'manager','coach','staff','helper'
      ];
      const { data: userTeamsData, error: userTeamsError } = await supabase
        .from('user_teams')
        .select('team_id, role')
        .eq('through_academy', false)
        .eq('user_id', userId)
        .in('role', STAFF_ROLES);

      if (userTeamsError) throw userTeamsError;

      const coveredTeamIds = new Set(records.map(r => r.team_id));
      const missingTeamIds = Array.from(
        new Set(
          (userTeamsData || [])
            .map((ut: any) => ut.team_id)
            .filter((tid: string) => !coveredTeamIds.has(tid))
        )
      );

      let teamNamesById = new Map<string, string>();
      if (missingTeamIds.length > 0) {
        const { data: teamsData, error: teamsError } = await supabase
          .from('teams')
          .select('id, name')
          .in('id', missingTeamIds);
        if (teamsError) throw teamsError;
        teamNamesById = new Map((teamsData || []).map((t: any) => [t.id, t.name]));
      }

      for (const ut of (userTeamsData || []) as any[]) {
        if (coveredTeamIds.has(ut.team_id)) continue;
        records.push({
          id: `user-team:${ut.team_id}`,
          team_id: ut.team_id,
          team_name: teamNamesById.get(ut.team_id) || 'Unknown Team',
          role: ut.role,
          kit_sizes: {}
        });
        coveredTeamIds.add(ut.team_id);
      }

      setStaffRecords(records);
      setOpenMap(prev => {
        const next: Record<string, boolean> = {};
        records.forEach((r) => {
          next[r.id] = prev[r.id] ?? false;
        });
        return next;
      });

      // Load kit issues and items for each team
      const issuesMap: Record<string, KitIssue[]> = {};
      const itemsMap: Record<string, KitItem[]> = {};

      for (const record of records) {
        // Synthetic records (from user_teams without a team_staff row) have no
        // staff_id to match against issues — skip the issues lookup.
        if (!record.id.startsWith('user-team:')) {
          // Load kit issues for this staff member
          const { data: issuesData } = await supabase
            .from('team_kit_issues')
            .select('*')
            .eq('team_id', record.team_id)
            .or(`kit_type.eq.coaching,kit_type.eq.both`)
            .order('date_issued', { ascending: false });

          // Filter issues that include this staff member
          const staffIssues = (issuesData || [])
            .filter(issue => {
              const staffIds = Array.isArray((issue as any).staff_ids) ? (issue as any).staff_ids : [];
              return staffIds.includes(record.id);
            })
            .map(issue => ({
              id: issue.id,
              kit_item_name: issue.kit_item_name,
              kit_size: issue.kit_size,
              quantity: issue.quantity,
              date_issued: issue.date_issued
            }));

          issuesMap[record.id] = staffIssues;
        } else {
          issuesMap[record.id] = [];
        }

        // Load coaching kit items for this team (idempotent per team_id)
        if (!itemsMap[record.team_id]) {
          const { data: itemsData } = await supabase
            .from('team_kit_items')
            .select('id, name, available_sizes')
            .eq('team_id', record.team_id)
            .or('kit_type.eq.coaching,kit_type.eq.both')
            .order('name');

          itemsMap[record.team_id] = (itemsData || []).map(item => ({
            id: item.id,
            name: item.name,
            available_sizes: Array.isArray(item.available_sizes) ? item.available_sizes.map(String) : []
          }));
        }
      }

      setKitIssues(issuesMap);
      setKitItems(itemsMap);
    } catch (error: any) {
      logger.error('Error loading staff kit data:', error);
      toast({
        title: 'Error',
        description: 'Failed to load coaching kit data',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSizeChange = async (staffId: string, itemName: string, size: string) => {
    const record = staffRecords.find(r => r.id === staffId);
    if (!record) return;

    // Update local state
    setStaffRecords(prev => prev.map(r => 
      r.id === staffId 
        ? { ...r, kit_sizes: { ...r.kit_sizes, [itemName]: size } }
        : r
    ));
  };

  const handleSaveKitSizes = async (staffId: string) => {
    const record = staffRecords.find(r => r.id === staffId);
    if (!record) return;

    try {
      setSaving(staffId);

      let realStaffId = staffId;

      // Synthetic record from user_teams — materialize a team_staff row and
      // link it to the user via user_staff before saving kit sizes.
      if (staffId.startsWith('user-team:')) {
        const { data: authData } = await supabase.auth.getUser();
        const authUser = authData?.user;
        const fullName =
          (authUser?.user_metadata as any)?.name ||
          (authUser?.user_metadata as any)?.full_name ||
          authUser?.email ||
          'Staff Member';
        const email = authUser?.email || null;

        const { data: insertedStaff, error: insertStaffError } = await supabase
          .from('team_staff')
          .insert({
            team_id: record.team_id,
            role: record.role,
            name: fullName,
            email,
            kit_sizes: record.kit_sizes,
          } as any)
          .select('id')
          .single();

        if (insertStaffError) throw insertStaffError;
        realStaffId = insertedStaff.id;

        const { error: linkError } = await supabase
          .from('user_staff')
          .insert({ user_id: userId, staff_id: realStaffId } as any);
        if (linkError) throw linkError;
      } else {
        const { error } = await supabase
          .from('team_staff')
          .update({ kit_sizes: record.kit_sizes })
          .eq('id', staffId);

        if (error) throw error;
      }

      toast({
        title: 'Success',
        description: 'Kit sizes saved successfully'
      });

      onUpdate?.();
      // Refresh so synthetic ids are replaced and issues for the new staff
      // record are loaded.
      await loadStaffData();
    } catch (error: any) {
      logger.error('Error saving kit sizes:', error);
      toast({
        title: 'Error',
        description: 'Failed to save kit sizes',
        variant: 'destructive'
      });
    } finally {
      setSaving(null);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shirt className="h-5 w-5" />
            Coaching Kit
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">Loading coaching kit...</div>
        </CardContent>
      </Card>
    );
  }

  if (staffRecords.length === 0) {
    return null; // Don't show section if user is not staff
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Shirt className="h-5 w-5" />
          Coaching Kit
        </CardTitle>
        <CardDescription>
          Your coaching kit sizes and issued items
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {staffRecords.map(record => {
          const isOpen = openMap[record.id] ?? false;
          return (
            <Collapsible
              key={record.id}
              open={isOpen}
              onOpenChange={(o) => setOpenMap(s => ({ ...s, [record.id]: o }))}
              className="border rounded-lg"
            >
              <CollapsibleTrigger className="flex w-full items-center justify-between p-4 text-left">
                <div className="min-w-0">
                  <h4 className="font-medium truncate">{record.team_name}</h4>
                  <p className="text-sm text-muted-foreground">{record.role}</p>
                </div>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 text-muted-foreground transition-transform shrink-0 ml-2',
                    isOpen && 'rotate-180'
                  )}
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="px-4 pb-4 space-y-4">
                {/* Kit Sizes Input */}
                <div className="space-y-3">
                  <Label className="text-sm font-medium">My Kit Sizes</Label>
                  {(kitItems[record.team_id]?.length ?? 0) > 0 ? (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        {kitItems[record.team_id]!.map(item => (
                          <div key={item.id} className="space-y-1">
                            <Label className="text-xs text-muted-foreground">{item.name}</Label>
                            <Select
                              value={record.kit_sizes[item.name] || ''}
                              onValueChange={(v) => handleSizeChange(record.id, item.name, v)}
                            >
                              <SelectTrigger className="h-9">
                                <SelectValue placeholder="Select size" />
                              </SelectTrigger>
                              <SelectContent>
                                {item.available_sizes.map(size => (
                                  <SelectItem key={size} value={size}>{size}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        ))}
                      </div>
                      <Button
                        size="sm"
                        onClick={() => handleSaveKitSizes(record.id)}
                        disabled={saving === record.id}
                      >
                        {saving === record.id ? 'Saving...' : 'Save Sizes'}
                      </Button>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No coaching kit items configured for this team.
                    </p>
                  )}
                </div>

                {/* Issued Kit */}
                {(kitIssues[record.id]?.length ?? 0) > 0 && (
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Kit Issued to You</Label>
                    <div className="space-y-2">
                      {kitIssues[record.id]!.map(issue => (
                        <div key={issue.id} className="flex items-center justify-between p-2 bg-muted rounded text-sm">
                          <div className="flex items-center gap-2">
                            <Package className="h-4 w-4" />
                            <span>{issue.kit_item_name}</span>
                            {issue.kit_size && (
                              <Badge variant="outline" className="text-xs">
                                Size: {issue.kit_size}
                              </Badge>
                            )}
                            <Badge variant="secondary" className="text-xs">
                              Qty: {issue.quantity}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-1 text-muted-foreground text-xs">
                            <Calendar className="h-3 w-3" />
                            {new Date(issue.date_issued).toLocaleDateString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CollapsibleContent>
            </Collapsible>
          );
        })}
      </CardContent>
    </Card>
  );
};
