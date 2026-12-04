// Shop Agent policy: plain JSON, documented by POLICY_SCHEMA (JSON-Schema style), validated and clamped here.
// All defaults are DEMO ASSUMPTIONS. The same JSON could later drive a real shop through adapters (roadmap only).
const bool = (def, description) => ({ type: 'boolean', default: def, description });
const int = (def, min, max, description) => ({ type: 'integer', default: def, minimum: min, maximum: max, description });

export const POLICY_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'ShopAgentPolicy',
  type: 'object',
  additionalProperties: false,
  properties: {
    version: { type: 'integer', const: 1, default: 1 },
    order: {
      type: 'object', additionalProperties: false,
      properties: {
        enabled: bool(true, 'Order agent routes walk-in, phone and delivery orders to staff'),
        answerPhone: bool(true, 'Answer ringing calls before the time limit'),
        explainTourists: bool(true, 'Open a Bunsik Guide card for tourist walk-ins (adds patience)'),
        rebalance: bool(true, 'Move queued orders from a busy staff member to an idle one'),
        maxQueuePerStaff: int(3, 1, 6, 'Orders one staff member may hold'),
        channelPriority: { type: 'array', items: { enum: ['walk', 'phone', 'delivery'] }, minItems: 3, maxItems: 3, uniqueItems: true, default: ['delivery', 'phone', 'walk'], description: 'Routing order, first = most urgent' },
      },
    },
    market: {
      type: 'object', additionalProperties: false,
      properties: {
        enabled: bool(true, 'Market agent buys ingredients from the forecast'),
        safetyPct: int(15, 0, 100, 'Extra stock above forecast, percent'),
        budgetPct: int(80, 10, 100, 'Share of cash the agent may spend'),
        hireAboveOrders: int(20, 0, 80, 'Hire the 2nd staff member when forecast orders exceed this (0 = never)'),
        optimizeLayout: bool(true, 'Rearrange stations to shorten walking routes (stages that allow it)'),
      },
    },
    inventory: {
      type: 'object', additionalProperties: false,
      properties: {
        enabled: bool(true, 'Inventory agent keeps night reserve, alerts on expiring stock'),
        nightCoverPct: int(100, 0, 200, 'Percent of expected ghost demand held back from daytime orders'),
        expiryAlertDays: int(1, 0, 3, 'Alert when a lot has this many days or fewer left'),
      },
    },
    promo: {
      type: 'object', additionalProperties: false,
      properties: {
        enabled: bool(true, 'Promo agent drafts and schedules Bunstagram posts'),
        dailyBudgetKrw: int(8000, 0, 30000, 'Cash the agent may spend on posts per day'),
        maxPostsPerDay: int(2, 0, 3, 'Posts per day'),
        minCashKrw: int(30000, 0, 200000, 'Do not post when cash is below this'),
        touristTargetPct: int(30, 0, 90, 'Prefer an English post when tourist share is below this'),
      },
    },
  },
};

function defaultsOf(schema) {
  if (schema.type === 'object') { const o = {}; for (const [k, v] of Object.entries(schema.properties)) o[k] = defaultsOf(v); return o; }
  return Array.isArray(schema.default) ? [...schema.default] : schema.default;
}
export const DEFAULT_POLICY = defaultsOf(POLICY_SCHEMA);

/** Same agents with weak numbers: arrival-order routing, no safety stock, no night cover, no promo. */
export const BASELINE_POLICY = (() => {
  const p = defaultsOf(POLICY_SCHEMA);
  p.order = { ...p.order, explainTourists: false, rebalance: false, maxQueuePerStaff: 1, channelPriority: ['walk', 'phone', 'delivery'] };
  p.market = { ...p.market, safetyPct: 0, budgetPct: 50, hireAboveOrders: 0, optimizeLayout: false };
  p.inventory = { ...p.inventory, nightCoverPct: 0, expiryAlertDays: 0 };
  p.promo = { ...p.promo, enabled: false, maxPostsPerDay: 0, dailyBudgetKrw: 0 };
  return p;
})();

export const MANUAL = null;

/** Returns {ok, errors[], policy}. Unknown keys and wrong types are errors; numbers are clamped to range. */
export function validatePolicy(input) {
  const errors = [];
  const walk = (schema, value, path) => {
    if (schema.type === 'object') {
      if (value == null || typeof value !== 'object' || Array.isArray(value)) { errors.push(`${path || 'policy'}: expected object`); return defaultsOf(schema); }
      const out = {};
      for (const k of Object.keys(value)) if (!(k in schema.properties)) errors.push(`${path ? path + '.' : ''}${k}: unknown key`);
      for (const [k, sub] of Object.entries(schema.properties)) out[k] = k in value ? walk(sub, value[k], path ? `${path}.${k}` : k) : defaultsOf(sub);
      return out;
    }
    if (schema.type === 'boolean') { if (typeof value !== 'boolean') { errors.push(`${path}: expected boolean`); return schema.default; } return value; }
    if (schema.type === 'integer') {
      if (typeof value !== 'number' || !Number.isFinite(value)) { errors.push(`${path}: expected number`); return schema.default; }
      if ('const' in schema) { if (value !== schema.const) errors.push(`${path}: must be ${schema.const}`); return schema.const; }
      let v = Math.round(value);
      if (schema.minimum != null) v = Math.max(schema.minimum, v);
      if (schema.maximum != null) v = Math.min(schema.maximum, v);
      return v;
    }
    if (schema.type === 'array') {
      const ok = Array.isArray(value) && value.length === schema.minItems && new Set(value).size === value.length && value.every((x) => schema.items.enum.includes(x));
      if (!ok) { errors.push(`${path}: expected a permutation of ${schema.items.enum.join(', ')}`); return [...schema.default]; }
      return [...value];
    }
    return value;
  };
  const policy = walk(POLICY_SCHEMA, input, '');
  return { ok: errors.length === 0, errors, policy };
}

export const anyAgentOn = (p) => !!p && (p.order.enabled || p.market.enabled || p.inventory.enabled || p.promo.enabled);
export const policyToJson = (p) => JSON.stringify(p, null, 2);
