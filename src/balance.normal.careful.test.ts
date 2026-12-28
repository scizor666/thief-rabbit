import { expect, it } from 'vitest';
import { measure } from './bot';

it('bot can finish: normal, uses boosts', () => {
  const m = measure('normal', true);
  console.log('normal boosts=true', JSON.stringify(m));
  expect(m.stuck).toBe(0);
  expect(m.winPct).toBeGreaterThan(20);
});
