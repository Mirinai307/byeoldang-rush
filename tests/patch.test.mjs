import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* ---- minimal DOM shim: just what src/ui/patch.mjs touches ---- */
class N {
  constructor(type, name, value = null) { this.nodeType = type; this.nodeName = name; this.nodeValue = value; this.childNodes = []; this.parentNode = null; this.attrs = []; this.attached = 0; }
  get attributes() { return this.attrs.map((a) => ({ ...a })); }
  getAttribute(n) { const a = this.attrs.find((x) => x.name === n); return a ? a.value : null; }
  hasAttribute(n) { return this.attrs.some((x) => x.name === n); }
  setAttribute(n, v) { const a = this.attrs.find((x) => x.name === n); if (a) a.value = String(v); else this.attrs.push({ name: n, value: String(v) }); }
  removeAttribute(n) { this.attrs = this.attrs.filter((x) => x.name !== n); }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((c) => c.textContent).join(''); }
  detach() { if (this.parentNode) { this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1); this.parentNode = null; } }
  insertBefore(node, ref) {
    node.detach();
    const i = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
    this.childNodes.splice(i, 0, node); node.parentNode = this; node.attached++;
    return node;
  }
  appendChild(node) { return this.insertBefore(node, null); }
  removeChild(node) { node.detach(); return node; }
  cloneNode(deep) {
    const c = new N(this.nodeType, this.nodeName, this.nodeValue);
    c.attrs = this.attributes;
    if (deep) for (const k of this.childNodes) c.appendChild(k.cloneNode(true));
    c.attached = 0;
    return c;
  }
}
function parse(html) {
  const frag = new N(11, '#document-fragment'), stack = [frag];
  const re = /<\/([a-zA-Z0-9]+)>|<([a-zA-Z0-9]+)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*>|([^<]+)/g;
  for (let m; (m = re.exec(html));) {
    const top = stack[stack.length - 1];
    if (m[1]) stack.pop();
    else if (m[2]) {
      const el = new N(1, m[2].toUpperCase());
      for (const a of (m[3] || '').matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) el.setAttribute(a[1], a[2] ?? '');
      top.appendChild(el); el.attached = 0; stack.push(el);
    } else { const t = new N(3, '#text', m[4]); top.appendChild(t); t.attached = 0; }
  }
  return frag;
}
globalThis.document = {
  activeElement: null,
  createElement: () => { const t = { content: null }; Object.defineProperty(t, 'innerHTML', { set(h) { t.content = parse(h); } }); return t; },
};
const { patch } = await import('../src/ui/patch.mjs');

const mount = (html) => { const root = new N(1, 'DIV'); patch(root, html); root.childNodes.forEach(function reset(n) { n.attached = 1; n.childNodes.forEach(reset); }); return root; };
const find = (n, pred) => { if (n.nodeType === 1 && pred(n)) return n; for (const c of n.childNodes) { const r = find(c, pred); if (r) return r; } return null; };
const byOid = (root, oid) => find(root, (n) => n.getAttribute('data-oid') === oid);
const ghost = (id, text) => `<span data-oid="g${id}" class="gh" style="--gx:10%"><b class="gt">${text}</b></span>`;

test('patch: same data-oid with changed text keeps the node and never re-inserts it', () => {
  const root = mount(`<div class="ghostlayer">${ghost(1, '57m left')}${ghost(2, '40m left')}</div>`);
  const g1 = byOid(root, 'g1'), g2 = byOid(root, 'g2');
  const t1 = g1.childNodes[0].childNodes[0];
  patch(root, `<div class="ghostlayer">${ghost(1, '56m left')}${ghost(2, '39m left')}</div>`);
  assert.equal(byOid(root, 'g1'), g1);
  assert.equal(byOid(root, 'g2'), g2);
  assert.equal(g1.childNodes[0].childNodes[0], t1, 'text node reused');
  assert.equal(g1.textContent, '56m left');
  assert.equal(g2.textContent, '39m left');
  assert.equal(g1.attached, 1, 'ghost never detached, so its CSS animation is not restarted');
  assert.equal(g2.attached, 1);
});

test('patch: position and class changes on a keyed node update in place', () => {
  const root = mount(`<div class="ghostlayer">${ghost(1, 'a')}</div>`);
  const g = byOid(root, 'g1');
  patch(root, `<div class="ghostlayer"><span data-oid="g1" class="gh cursed" style="--gx:50%"><b class="gt">x</b></span></div>`);
  assert.equal(byOid(root, 'g1'), g);
  assert.equal(g.getAttribute('class'), 'gh cursed');
  assert.equal(g.getAttribute('style'), '--gx:50%');
  assert.equal(g.attached, 1);
});

test('patch: a conditional sibling appearing before <main> does not rebuild main (the flash bug)', () => {
  const app = (flash) => `<div class="app"><div class="dim"></div><div class="fogwrap"></div>${flash ? '<div class="ghflash"></div>' : ''}<main id="main"><div class="ghostlayer">${ghost(7, '10m left')}</div></main></div>`;
  const root = mount(app(false));
  const main = find(root, (n) => n.nodeName === 'MAIN'), g = byOid(root, 'g7');
  patch(root, app(true));
  assert.ok(find(root, (n) => n.getAttribute('class') === 'ghflash'), 'flash added');
  assert.equal(find(root, (n) => n.nodeName === 'MAIN'), main);
  assert.equal(byOid(root, 'g7'), g);
  assert.equal(main.attached, 1);
  assert.equal(g.attached, 1);
  patch(root, app(false));
  assert.equal(find(root, (n) => n.getAttribute('class') === 'ghflash'), null, 'flash removed');
  assert.equal(find(root, (n) => n.nodeName === 'MAIN'), main);
  assert.equal(byOid(root, 'g7'), g);
  assert.equal(g.attached, 1);
});

test('patch: removing or adding a ghost leaves the others untouched', () => {
  const root = mount(`<div class="ghostlayer">${ghost(1, 'a')}${ghost(2, 'b')}${ghost(3, 'c')}</div>`);
  const [g2, g3] = [byOid(root, 'g2'), byOid(root, 'g3')];
  patch(root, `<div class="ghostlayer">${ghost(2, 'b')}${ghost(3, 'c')}</div>`);
  assert.equal(byOid(root, 'g1'), null);
  assert.equal(byOid(root, 'g2'), g2);
  assert.equal(byOid(root, 'g3'), g3);
  assert.equal(g2.attached, 1);
  assert.equal(g3.attached, 1);
  patch(root, `<div class="ghostlayer">${ghost(2, 'b')}${ghost(3, 'c')}${ghost(4, 'd')}</div>`);
  assert.equal(byOid(root, 'g4').attached, 1, 'new ghost is a fresh node (its entrance plays once)');
  assert.equal(g2.attached, 1);
  assert.equal(g3.attached, 1);
});

test('patch: reordered keyed nodes keep identity and end in the new order', () => {
  const li = (id) => `<li data-oid="${id}" class="ticket">#${id}</li>`;
  const root = mount(`<ul class="ticketlist">${li(1)}${li(2)}${li(3)}</ul>`);
  const nodes = [1, 2, 3].map((i) => byOid(root, String(i)));
  patch(root, `<ul class="ticketlist">${li(3)}${li(1)}${li(2)}</ul>`);
  const ul = root.childNodes[0];
  assert.deepEqual(ul.childNodes.map((n) => n.getAttribute('data-oid')), ['3', '1', '2']);
  assert.deepEqual([1, 2, 3].map((i) => byOid(root, String(i))), nodes);
});

test('patch: a toast with new text is a fresh node, an unchanged toast is kept', () => {
  const toasts = (...t) => `<div class="toasts">${t.map((x) => `<div class="toast k-good">${x}</div>`).join('')}</div>`;
  const root = mount(toasts('Served #1'));
  const first = root.childNodes[0].childNodes[0];
  patch(root, toasts('Served #1', 'Served #2'));
  assert.equal(root.childNodes[0].childNodes[0], first);
  assert.equal(root.childNodes[0].childNodes.length, 2);
  assert.equal(root.childNodes[0].childNodes[1].attached, 1);
  patch(root, toasts('Served #2'));
  assert.equal(root.childNodes[0].childNodes.length, 1);
  assert.equal(root.childNodes[0].textContent, 'Served #2');
});

test('patch: ghost and toast markup keep what the keyed patcher relies on', () => {
  const views = readFileSync(new URL('../src/ui/views.mjs', import.meta.url), 'utf8');
  assert.match(views, /<button data-oid="g\$\{o\.id\}" class="gh/);
  assert.match(views, /<button data-oid="o\$\{o\.id\}" class="guest/, 'day guests are keyed too');
  assert.match(views, /<span class="coinpop" data-oid="c\$\{x\.id\}"/, 'coin pops are keyed so their float animation is not restarted');
  assert.doesNotMatch(readFileSync(new URL('../src/ui/patch.mjs', import.meta.url), 'utf8'), /replaceChild/, 'no in-place replacement of subtrees');
});
