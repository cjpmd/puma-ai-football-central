import { SessionCare } from '@/lib/api-schemas/session-care';
import { callApi } from './familyService';

export const loadSessionCare = async (eventId: string): Promise<SessionCare> => SessionCare.parse(await callApi(`/api/public/session-care?input=${encodeURIComponent(JSON.stringify({ eventId }))}`));
export const saveSessionCare = async (eventId: string, care: Pick<SessionCare, 'headers' | 'warmUp' | 'warmUpDone'> & { warmUpPlan?: string }): Promise<SessionCare> => SessionCare.parse(await callApi('/api/public/session-care', { eventId, ...care }));
