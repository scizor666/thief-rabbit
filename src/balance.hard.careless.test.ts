import { expect, it } from 'vitest';
import { measure } from './bot';

it('bot can finish: hard, no boosts', () => {
  const m = measure('hard', false);
  console.log('hard boosts=false', JSON.stringify(m));
  expect(m.stuck).toBe(0);
  expect(m.winPct).toBeGreaterThan(20);
});
