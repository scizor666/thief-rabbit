import { expect, it } from 'vitest';
import { measure } from './bot';

it('bot can finish: normal, no boosts', () => {
  const m = measure('normal', false);
  console.log('normal boosts=false', JSON.stringify(m));
  expect(m.stuck).toBe(0);
  expect(m.winPct).toBeGreaterThan(20);
});
