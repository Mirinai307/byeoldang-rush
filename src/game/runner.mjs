// Run driver: one step = agents act, then the engine ticks. Also headless play and shadow comparison.
import { newCampaign, createRun, openShop, tick, proceed, clone, applyResult, resetMarket } from './engine.mjs';
import { agentTick, marketAgents, promoAgent } from './agents.mjs';
import { anyAgentOn, BASELINE_POLICY } from './policy/schema.mjs';

export function step(run) {
  agentTick(run);
  return tick(run);
}

/** Start the market phase; agents (if any) shop and set reserves right away. */
export function beginStage(campaign, stageId, policy = null) {
  const run = createRun(campaign, stageId, { policy: anyAgentOn(policy) ? policy : null });
  run.base = clone(campaign);
  if (run.policy) marketAgents(run);
  return run;
}

/** Switch a market-phase run between manual and agent mode (undoes purchases first). */
export function setRunPolicy(run, policy) {
  if (run.phase !== 'market') return false;
  resetMarket(run);
  run.policy = anyAgentOn(policy) ? clone(policy) : null;
  if (run.policy) marketAgents(run);
  return true;
}

export function playHeadless(campaign, stageId, policy, hook = null) {
  const c = clone(campaign);
  const run = beginStage(c, stageId, policy);
  if (hook) hook(run);
  openShop(run);
  let guard = 0;
  while (run.phase !== 'report' && guard++ < 5000) {
    if (run.phase === 'sunset') proceed(run);
    else if (run.phase === 'day' || run.phase === 'night') step(run);
    else break;
  }
  applyResult(c, run);
  promoAgent(c, run);
  return { run, result: run.result, campaign: c };
}

/** Same seed, same starting state, other mode. Played manual -> compare with the agents; played agents -> compare with the baseline policy. */
export function shadowCompare(run, userPolicy) {
  const alt = run.policy ? BASELINE_POLICY : userPolicy;
  const { result } = playHeadless(run.base, run.stageId, alt);
  return { mode: run.policy ? 'baseline' : 'agent', result };
}


/** Fixed campaign used by Demo mode: stages 1-2 cleared (agents unlocked), one English post queued. */
export function makeDemoCampaign() {
  const c = newCampaign(3);
  c.cleared = { 1: true, 2: true };
  c.cash = 90000; c.rep = 3.4; c.day = 3; c.souls = 9;
  c.guideSeen = ['tteokbokki', 'gimmari'];
  c.snsQueue = [{ type: 'english', menuId: 'fishcake-tteokbokki' }];
  return c;
}
