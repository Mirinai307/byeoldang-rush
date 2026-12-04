// Tomorrow's Plan: shopping list, prep amounts, Bunstagram drafts, staffing. Pure; built from the same forecast the Market agent uses.
import { MENU, INGREDIENTS, ING_IDS, stageById, STAGES, WAGE_PER_DAY } from './data.mjs';
import { forecast, needsFor, nightPortions } from './engine.mjs';
import { computeBoost, POST_TYPES } from './sns.mjs';
import { DEFAULT_POLICY } from './policy/schema.mjs';
import { t } from '../i18n.mjs';

/** The next playable stage: the one after the highest cleared stage (or the current one if the last attempt failed). */
export function nextStageId(campaign) {
  for (const s of STAGES) if (!campaign.cleared[s.id]) return s.id;
  return STAGES.at(-1).id;
}

function captionFor(type, menuId, lang) {
  return t(lang, `sns.cap.${type}`, { menu: MENU[menuId]?.name || MENU.original.name });
}

export function buildPlan(campaign, policy = DEFAULT_POLICY) {
  const stageId = nextStageId(campaign);
  const stage = stageById(stageId);
  const boost = computeBoost(campaign.snsQueue);
  const fc = forecast(stage, campaign.rep, boost);
  const portions = {};
  for (const [m, v] of Object.entries(fc.byMenu)) portions[m] = Math.ceil(v.portions * (1 + policy.market.safetyPct / 100));
  const need = needsFor(portions);
  const night = needsFor(nightPortions(stage));
  const stock = {};
  for (const l of campaign.stock) stock[l.ing] = (stock[l.ing] || 0) + l.qty;
  const shopping = [];
  for (const ing of ING_IDS) {
    const target = Math.ceil((need[ing] || 0) + (night[ing] || 0) * policy.inventory.nightCoverPct / 100);
    const buyQty = Math.max(0, target - (stock[ing] || 0));
    if (buyQty > 0) shopping.push({ ingredient: ing, buy: buyQty, haveInStock: stock[ing] || 0, estimatedCostKrw: buyQty * INGREDIENTS[ing].cost, note: 'demo assumption' });
  }
  const prep = Object.entries(portions).map(([menuId, n]) => ({ menuId, name: MENU[menuId].name, portions: n }));
  const posts = (campaign.snsQueue.length ? campaign.snsQueue : [{ type: 'photo', menuId: stage.menu.includes('fishcake-tteokbokki') ? 'fishcake-tteokbokki' : 'original' }]).map((p) => ({
    type: p.type, costKrw: POST_TYPES[p.type].cost, staffMinutes: POST_TYPES[p.type].minutes,
    captionEn: captionFor(p.type, p.menuId, 'en'), captionKo: captionFor(p.type, p.menuId, 'ko'),
  }));
  const hire = stage.hire && policy.market.hireAboveOrders > 0 && fc.orders > policy.market.hireAboveOrders;
  const staffing = [
    { slot: 1, role: 'cook', note: 'owner / first staff (wage not counted in this demo)' },
    ...(hire ? [{ slot: 2, role: 'part-timer', note: 'recommended: forecast above hire threshold', wageKrw: WAGE_PER_DAY }] : []),
  ];
  const plan = {
    kind: 'tomorrows-plan', version: 1, generatedBy: 'Byeoldang Rush: Haunted Bunsik (demo)',
    disclaimer: 'Simulation output. Quantities and prices are demo assumptions, not measured data. Only the three menu names and printed prices are real.',
    stage: stageId, day: campaign.day,
    forecast: { expectedOrders: Math.round(fc.orders), touristSharePct: Math.round(fc.tourist * 100), reputation: Math.round(campaign.rep * 10) / 10 },
    shopping, prep, bunstagram: posts, staffing,
    policy,
  };
  return plan;
}

export function planToText(plan, lang = 'en') {
  const L = (k, p) => t(lang, k, p);
  const out = [];
  out.push(L('plan.title'), `${L('plan.forStage', { n: plan.stage })} - ${L('plan.expect', { n: plan.forecast.expectedOrders, pct: plan.forecast.touristSharePct })}`, '');
  out.push(L('plan.shopping'));
  for (const s of plan.shopping) out.push(`  [ ] ${L('ing.' + s.ingredient)} x ${s.buy}  (~${s.estimatedCostKrw.toLocaleString('en-US')} KRW)`);
  out.push('', L('plan.prep'));
  for (const p of plan.prep) out.push(`  [ ] ${p.name} x ${p.portions}`);
  out.push('', L('plan.posts'));
  for (const p of plan.bunstagram) out.push(`  [ ] ${L('post.' + p.type)}: ${lang === 'ko' ? p.captionKo : p.captionEn}`);
  out.push('', L('plan.staffing'));
  for (const s of plan.staffing) out.push(`  [ ] ${L('plan.cook', { n: s.slot })}${s.wageKrw ? ` (${L('plan.wage')})` : ''}`);
  out.push('', L('plan.disclaimer'));
  return out.join('\n');
}
