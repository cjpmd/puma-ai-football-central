import { supabase } from '@/integrations/supabase/client';

export const multiRoleAvailabilityService = {
  async getStaffStatus(eventId: string, userId: string): Promise<'pending' | 'available' | 'unavailable'> {
    const { data, error } = await supabase
      .from('event_availability')
      .select('status')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .eq('role', 'staff')
      .maybeSingle();
    if (error) throw error;
    return (data?.status ?? 'pending') as 'pending' | 'available' | 'unavailable';
  },

  async createStaffAvailabilityRecord(
    eventId: string,
    userId: string
  ): Promise<void> {
    const { data: existing } = await supabase
      .from('event_availability')
      .select('id, status')
      .eq('event_id', eventId)
      .eq('user_id', userId)
      .eq('role', 'staff')
      .maybeSingle();

    if (existing) return;

    const { error } = await supabase
      .from('event_availability')
      .insert({
        event_id: eventId,
        user_id: userId,
        role: 'staff',
        status: 'pending',
        notification_sent_at: new Date().toISOString()
      });

    if (error) throw error;
  }
};
