// Minimal keyed DOM reconciler: keeps existing nodes (focus, hover, in-flight clicks, running CSS animations) while the HTML string changes every tick.
//
// Why keys matter: a CSS animation restarts when its element is removed and re-inserted (a clone, or a move in DOM order).
// The old version matched children by position, so a conditional sibling appearing earlier in the list (for example the
// ghost-arrival flash before <main>) made every later sibling a "different" node and replaced its whole subtree. That
// restarted every entrance animation (ghosts stuck at the first keyframe of `ghin`, toasts, dusk cinematic).
//
// Rules now:
//  - key = data-oid when present, else tag name + first class token (duplicates are matched in order).
//  - a node is matched by key, scanning forward from the last match, so the common case needs no DOM move.
//  - unmatched old nodes are removed, unmatched new ones inserted. Nothing is replaced in place.
//  - a node that has to change position is moved with Node.moveBefore (keeps animations) when the browser has it.
function syncAttrs(a, b) {
  for (const { name } of Array.from(a.attributes)) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of Array.from(b.attributes)) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
}

export function keyOf(n) {
  if (n.nodeType !== 1) return '#' + n.nodeType;
  const oid = n.getAttribute('data-oid');
  if (oid != null) return 'o:' + oid;
  const cls = (n.getAttribute('class') || '').trim().split(/\s+/)[0];
  // A toast with new text is a new toast: it must get a fresh node so its entrance animation plays.
  if (cls === 'toast') return n.nodeName + '.toast:' + n.textContent;
  return n.nodeName + (cls ? '.' + cls : '');
}

function move(parent, node, ref) {
  if (typeof parent.moveBefore === 'function') {
    try { parent.moveBefore(node, ref); return; } catch { /* fall back to insertBefore */ }
  }
  parent.insertBefore(node, ref);
}

function patchNode(cur, w) {
  if (w.nodeType === 3 || w.nodeType === 8) { if (cur.nodeValue !== w.nodeValue) cur.nodeValue = w.nodeValue; return; }
  syncAttrs(cur, w);
  const tag = cur.nodeName;
  if (tag === 'TEXTAREA') {
    if (document.activeElement !== cur && cur.value !== w.textContent) cur.value = w.textContent;
    return;
  }
  if (tag === 'INPUT') {
    if (document.activeElement !== cur) { cur.checked = w.hasAttribute('checked'); if (w.hasAttribute('value')) cur.value = w.getAttribute('value'); }
    return;
  }
  reconcile(cur, w);
}

function reconcile(parent, src) {
  const have = Array.from(parent.childNodes);
  const want = Array.from(src.childNodes);
  const hk = have.map(keyOf);
  const used = have.map(() => false);
  const match = want.map(() => -1);
  let from = 0;
  want.forEach((w, i) => {
    const k = keyOf(w);
    let j = -1;
    for (let x = from; x < have.length; x++) if (!used[x] && hk[x] === k) { j = x; break; }
    if (j < 0) for (let x = 0; x < from; x++) if (!used[x] && hk[x] === k) { j = x; break; }
    if (j >= 0) { used[j] = true; match[i] = j; if (j >= from) from = j + 1; }
  });
  have.forEach((h, x) => { if (!used[x]) parent.removeChild(h); });
  want.forEach((w, i) => {
    const cur = parent.childNodes[i] || null;
    if (match[i] < 0) { parent.insertBefore(w.cloneNode(true), cur); return; }
    const node = have[match[i]];
    if (node !== cur) move(parent, node, cur);
    patchNode(node, w);
  });
}

export function patch(root, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  reconcile(root, tpl.content);
}
