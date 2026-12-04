// Dev tool: find a Demo-mode seed where the agents clear stage 3 comfortably. Usage: node scripts/demo-seed.mjs
import { playHeadless, makeDemoCampaign } from '../src/game/runner.mjs';
import { DEFAULT_POLICY, BASELINE_POLICY } from '../src/game/policy/schema.mjs';

for (const seed of [777, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
  const c = makeDemoCampaign(); c.seed = seed;
  const a = playHeadless(c, 3, DEFAULT_POLICY).result, b = playHeadless(c, 3, BASELINE_POLICY).result;
  console.log(seed, 'agents', a.cleared, a.served, a.revenue, a.rating?.toFixed(2), 'souls', a.souls, 'cursed', a.cursed, 'profit', a.profit, '| baseline', b.cleared, b.dayCleared, b.served, b.profit);
}
