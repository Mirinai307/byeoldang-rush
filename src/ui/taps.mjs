// Pure tap resolver for scene objects. Maps (app state, tapped object) to one of the existing actions
// (assign, answer) or to a selection / popup change. No DOM, so it is tested in node.
import { orderDeadline } from '../game/engine.mjs';

const ASSIGNABLE = ['new', 'queued'];
export const isAssignable = (o) => !!o && ASSIGNABLE.includes(o.state);

/** The selected order, if it can still be sent to a cook. */
export function selectedOrder(app) {
  const s = app.sel;
  if (!s || s.kind !== 'order' || !app.run) return null;
  const o = app.run.orders.find((x) => x.id === s.id);
  return isAssignable(o) ? o : null;
}

/** The selected cook (tapped in the scene), or null. */
export function selectedStaff(app) {
  const s = app.sel;
  if (!s || s.kind !== 'staff' || !app.run || !app.run.staff[s.id]) return null;
  return s.id;
}

function mostUrgentNew(run) {
  return run.orders.filter((o) => o.state === 'new').sort((a, b) => orderDeadline(run, a) - orderDeadline(run, b) || a.id - b.id)[0] || null;
}

/**
 * kind: 'order' | 'staff' | 'station'. Result:
 *   { type: 'act', act: 'assign' | 'answer', id, v }  dispatch the existing action with data-id / data-v
 *   { type: 'select', sel, selStaff? }                change the selection
 *   { type: 'pop', pop }                              open an in-scene popup
 *   { type: 'none' }
 */
export function resolveTap(app, kind, id) {
  const run = app.run;
  if (!run || (run.phase !== 'day' && run.phase !== 'night')) return { type: 'none' };
  const order = selectedOrder(app);
  const staff = selectedStaff(app);
  if (kind === 'order') {
    const o = run.orders.find((x) => x.id === id);
    if (!isAssignable(o)) return { type: 'select', sel: null };
    if (order && order.id === o.id) return { type: 'select', sel: null };
    if (staff != null) return { type: 'act', act: 'assign', id: o.id, v: staff };
    return { type: 'select', sel: { kind: 'order', id: o.id } };
  }
  if (kind === 'staff') {
    if (!run.staff[id]) return { type: 'none' };
    if (order) return { type: 'act', act: 'assign', id: order.id, v: id };
    if (staff === id) return { type: 'select', sel: null, selStaff: id };
    return { type: 'select', sel: { kind: 'staff', id }, selStaff: id };
  }
  if (kind === 'station') {
    if (id === 'phone') {
      const call = run.calls.find((x) => x.state === 'ringing');
      if (call && staff != null) return { type: 'act', act: 'answer', id: call.id, v: staff };
      return { type: 'pop', pop: 'phone' };
    }
    const cook = staff != null ? staff : (run.staff[app.selStaff] ? app.selStaff : 0);
    if (order) return { type: 'act', act: 'assign', id: order.id, v: cook };
    if (staff != null) {
      const next = mostUrgentNew(run);
      if (next) return { type: 'act', act: 'assign', id: next.id, v: staff };
    }
    if (id === 'fridge') return { type: 'pop', pop: 'stock' };
    return { type: 'none' };
  }
  return { type: 'none' };
}
