// localStorage persistence. Safe when storage is unavailable or the save is corrupt.
import { newCampaign } from '../game/engine.mjs';
import { validatePolicy, DEFAULT_POLICY } from '../game/policy/schema.mjs';

export const SAVE_KEY = 'byeoldang-rush-v1';

function sane(c) {
  return c && typeof c === 'object' && c.v === 1 && Number.isFinite(c.cash) && Number.isFinite(c.rep) && Array.isArray(c.stock) && Array.isArray(c.snsQueue)
    && c.cleared && typeof c.cleared === 'object' && c.records && typeof c.records === 'object' && Array.isArray(c.guideSeen);
}

export function parseSave(text) {
  try {
    const d = JSON.parse(text);
    if (!d || typeof d !== 'object') return null;
    const campaign = sane(d.campaign) ? { ...newCampaign(), ...d.campaign, attempts: d.campaign.attempts || {} } : null;
    if (!campaign) return null;
    const pol = validatePolicy(d.policy ?? DEFAULT_POLICY);
    const s = d.settings || {};
    return { campaign, policy: pol.policy, settings: { lang: s.lang === 'ko' ? 'ko' : 'en', sound: false, reduce: typeof s.reduce === 'boolean' ? s.reduce : null } };
  } catch { return null; }
}

export function loadSave(storage = globalThis.localStorage) {
  try { const raw = storage?.getItem(SAVE_KEY); return raw ? parseSave(raw) : null; } catch { return null; }
}

export function writeSave(app, storage = globalThis.localStorage) {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify({ campaign: app.campaign, policy: app.policy, settings: { lang: app.lang, reduce: app.reduce } }));
    return true;
  } catch { return false; }
}

export function clearSave(storage = globalThis.localStorage) {
  try { storage?.removeItem(SAVE_KEY); } catch { /* ignore */ }
}
