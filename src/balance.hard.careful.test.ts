import { expect, it } from 'vitest';
import { measure } from './bot';

it('bot can finish: hard, uses boosts', () => {
  const m = measure('hard', true);
  console.log('hard boosts=true', JSON.stringify(m));
  expect(m.stuck).toBe(0);
  expect(m.winPct).toBeGreaterThan(20);
});
