/** The colour an event is marked with. The word for its kind is always written beside it, so nothing rests on colour alone. */
export type EventKind = 'match' | 'friendly' | 'cup' | 'training' | 'social' | 'trip' | 'other';

const kinds: Record<string, EventKind> = {
  match: 'match', fixture: 'match', friendly: 'friendly', tournament: 'cup', festival: 'cup', training: 'training', social: 'social', fundraising: 'social', travel: 'trip', trip: 'trip',
};
export const kindOfEvent = (type: string): EventKind => kinds[type.toLowerCase()] ?? 'other';

const bars: Record<EventKind, string> = {
  match: 'bg-kind-match', friendly: 'bg-kind-friendly', cup: 'bg-kind-cup', training: 'bg-kind-training', social: 'bg-kind-social', trip: 'bg-kind-trip', other: 'bg-muted-foreground',
};
export const kindBar = (type: string) => bars[kindOfEvent(type)];

export const kindWords: Record<EventKind, string> = {
  match: 'Match', friendly: 'Friendly', cup: 'Tournament or festival', training: 'Training', social: 'Social or fundraising', trip: 'Trip', other: 'Other',
};
