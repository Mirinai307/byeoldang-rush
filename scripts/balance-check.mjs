// Dev tool: print per-stage balance for agent policy, baseline policy and "do nothing". Usage: node scripts/balance-check.mjs
import { newCampaign } from '../src/game/engine.mjs';
import { playHeadless } from '../src/game/runner.mjs';
import { DEFAULT_POLICY, BASELINE_POLICY } from '../src/game/policy/schema.mjs';

const fmt = (r) => `${r.cleared ? 'CLEAR' : r.dayCleared ? 'NIGHT-FAIL' : 'DAY-FAIL'} served ${r.served}/${r.goal.served} rev ${r.revenue}/${r.goal.revenue} rating ${r.rating?.toFixed(2)}/${r.goal.rating} left ${r.left} sold ${r.soldOut} missed ${r.missedCalls} late ${r.late} souls ${r.souls} cursed ${r.cursed} waste ${r.waste.total} profit ${r.profit} walk ${r.walkTotal}`;
for (const [name, policy] of [['agents', DEFAULT_POLICY], ['baseline', BASELINE_POLICY], ['idle', null]]) {
  let c = newCampaign();
  console.log(`== ${name}`);
  for (let s = 1; s <= 5; s++) {
    const out = playHeadless(c, s, policy);
    console.log(`stage ${s}: ${fmt(out.result)} | lesson ${out.result.lesson.key}`);
    if (out.result.cleared) c = out.campaign; else if (name !== 'idle') { c = out.campaign; }
  }
}
