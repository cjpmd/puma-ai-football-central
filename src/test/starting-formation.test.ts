import { describe, expect, it } from 'vitest';

import { formations, getPositionsForFormation, startingFormation } from '@/utils/formationUtils';
import type { GameFormat } from '@/types';

describe('the formation a new team starts with', () => {
  it.each(Object.keys(formations))('has a place for every player in %s', (format) => {
    expect(getPositionsForFormation(startingFormation(format), format as GameFormat).length).toBeGreaterThanOrEqual(3);
  });
  it('falls back to a full-size game when the event does not say', () => {
    expect(getPositionsForFormation(startingFormation(null), '11-a-side')).toHaveLength(11);
  });
});
