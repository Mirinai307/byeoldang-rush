// Inline SVG art as pure strings. No external assets, no network, no DOM. All shapes are drawn here.
const svg = (cls, vb, inner) => `<svg class="${cls}" viewBox="${vb}"${cls === 'keyart' ? ' preserveAspectRatio="xMidYMax slice"' : ''} aria-hidden="true" focusable="false">${inner}</svg>`;

/* ---------------- stations (64 x 64) ---------------- */
const SHADOW = '<ellipse cx="32" cy="59" rx="26" ry="4" fill="#000" opacity=".22"/>';

const STATION_ART = {
  // steaming red tteokbokki pot
  heat: () => `${SHADOW}
    <path d="M4 38h8M52 38h8" stroke="#2c2f36" stroke-width="5" stroke-linecap="round"/>
    <path d="M8 32h48v18a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill="#5b616b"/>
    <path d="M8 32h48v6H8z" fill="#7b828d"/>
    <ellipse cx="32" cy="32" rx="24" ry="8" fill="#3a1410"/>
    <ellipse cx="32" cy="32" rx="21.5" ry="6.4" fill="#d8381f"/>
    <ellipse cx="28" cy="30.6" rx="11" ry="2.4" fill="#ee5a3a" opacity=".75"/>
    <rect x="17" y="29" width="11" height="5" rx="2.5" fill="#fff0d8" transform="rotate(-14 22 31)"/>
    <rect x="30" y="32" width="11" height="5" rx="2.5" fill="#ffe4bd" transform="rotate(10 35 34)"/>
    <rect x="36" y="27.5" width="10" height="4.6" rx="2.3" fill="#fff0d8" transform="rotate(-6 41 30)"/>
    <path d="M22 34l7 1.5-3 3z" fill="#e8c88c"/>
    <g class="steam" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"><path class="s1" d="M22 24c-4-4 4-6 0-11"/><path class="s2" d="M32 22c-4-4 4-6 0-12"/><path class="s3" d="M42 24c-4-4 4-6 0-11"/></g>`,
  // fryer with bubbling oil and a basket
  fryer: () => `${SHADOW}
    <path d="M42 26L58 8" stroke="#2c2f36" stroke-width="3.5" stroke-linecap="round"/>
    <rect x="6" y="28" width="52" height="28" rx="5" fill="#9aa3ad"/>
    <rect x="6" y="46" width="52" height="10" rx="4" fill="#6f7882"/>
    <circle cx="16" cy="51" r="2.6" fill="#d8321e"/><circle cx="25" cy="51" r="2.6" fill="#f0a81c"/>
    <ellipse cx="32" cy="28" rx="26" ry="7" fill="#6f7882"/>
    <ellipse cx="32" cy="28" rx="23" ry="5.6" fill="#f0a81c"/>
    <ellipse cx="29" cy="26.8" rx="12" ry="2" fill="#ffd978" opacity=".8"/>
    <rect x="20" y="24" width="3" height="7" rx="1.5" fill="#d68a1e" transform="rotate(20 21 27)"/>
    <rect x="36" y="23" width="3" height="7" rx="1.5" fill="#d68a1e" transform="rotate(-25 37 26)"/>
    <g fill="#fff3b0" opacity=".9"><circle class="bub b1" cx="18" cy="28" r="2.2"/><circle class="bub b2" cx="30" cy="30" r="1.8"/><circle class="bub b3" cx="44" cy="28" r="2.4"/><circle class="bub b4" cx="36" cy="27" r="1.4"/></g>`,
  fridge: () => `${SHADOW}
    <rect x="15" y="3" width="34" height="56" rx="4" fill="#dfe9ef" stroke="#8fa5b5" stroke-width="2"/>
    <rect x="15" y="24" width="34" height="2.5" fill="#8fa5b5"/>
    <rect x="42" y="9" width="3" height="10" rx="1.5" fill="#4a5560"/><rect x="42" y="30" width="3" height="14" rx="1.5" fill="#4a5560"/>
    <rect x="20" y="10" width="9" height="9" rx="2" fill="#d8321e"/><path d="M22 14.5h5M24.5 12v5" stroke="#fff" stroke-width="1.6"/>
    <rect x="20" y="31" width="8" height="5" rx="1" fill="#f0a81c"/>
    <rect x="15" y="55" width="34" height="4" rx="2" fill="#8fa5b5"/>`,
  // pack counter with paper bags
  pack: () => `${SHADOW}
    <rect x="4" y="40" width="56" height="18" rx="3" fill="#a8693f"/>
    <rect x="2" y="36" width="60" height="7" rx="3" fill="#d9a066"/>
    <path d="M10 36V20l3-3h12l3 3v16z" fill="#d2a46a"/><path d="M10 20l9 6 9-6" fill="none" stroke="#a87a42" stroke-width="1.4"/>
    <rect x="10" y="29" width="18" height="3" fill="#d8321e"/>
    <path d="M32 36V14l3-3h12l3 3v22z" fill="#e0b57a"/><path d="M32 14l9 6 9-6" fill="none" stroke="#a87a42" stroke-width="1.4"/>
    <rect x="32" y="27" width="18" height="3" fill="#2f7d3a"/>
    <rect x="50" y="26" width="10" height="10" rx="2" fill="#fff4e2" stroke="#c8321e" stroke-width="1.6"/>`,
  // wall phone
  phone: () => `<rect x="14" y="6" width="36" height="46" rx="7" fill="#d8321e"/>
    <rect x="19" y="11" width="26" height="9" rx="2" fill="#fff4e2"/>
    <g fill="#fff4e2"><circle cx="24" cy="28" r="2.2"/><circle cx="32" cy="28" r="2.2"/><circle cx="40" cy="28" r="2.2"/><circle cx="24" cy="35" r="2.2"/><circle cx="32" cy="35" r="2.2"/><circle cx="40" cy="35" r="2.2"/><circle cx="24" cy="42" r="2.2"/><circle cx="32" cy="42" r="2.2"/><circle cx="40" cy="42" r="2.2"/></g>
    <path class="handset" d="M9 16c-6 8-6 22 0 30" fill="none" stroke="#3a1d12" stroke-width="6" stroke-linecap="round"/>
    <path d="M9 46c2 8 8 10 14 8" fill="none" stroke="#3a1d12" stroke-width="1.6" stroke-dasharray="2 2"/>`,
  tablet: () => `${SHADOW}<rect x="12" y="10" width="40" height="44" rx="6" fill="#2c2f36"/><rect x="16" y="15" width="32" height="30" rx="3" fill="#ffd978"/><circle cx="32" cy="50" r="2" fill="#8a8f99"/><path d="M22 24h20M22 30h14M22 36h18" stroke="#8f1f10" stroke-width="2.4" stroke-linecap="round"/>`,
};

export function stationArt(id, opts = {}) {
  const f = STATION_ART[id];
  if (!f) return '';
  return svg(`art-svg art-${id}${opts.ringing ? ' ringing' : ''}`, '0 0 64 64', f());
}

/** Red cracks laid over a cursed station. */
export function crackArt() {
  return svg('crack', '0 0 64 64', '<path d="M31 0l-5 13 8 9-6 14 9 11-4 17" fill="none" stroke="#ff3b2f" stroke-width="2.2" stroke-linejoin="round"/><path d="M26 13l-10 6M34 22l12 3M28 36l-12 8M37 47l9 6" fill="none" stroke="#ff3b2f" stroke-width="1.5" stroke-linecap="round"/>');
}

/* ---------------- people (quarter view) ----------------
 * Two drawings per character: FRONT 3/4 (facing down-right, `se`) and BACK 3/4 (facing up-right, `ne`).
 * The left-facing ones (`sw`, `nw`) are the same drawings mirrored by CSS (data-face on the wrapper, see styles.css).
 * Feet stand on the iso floor diamond: the shadow is an ellipse flattened 2:1. */
export const FACES = ['se', 'sw', 'ne', 'nw'];
/** True for the drawings that show the front (south) of the body. Unknown values count as front. */
export const isFront = (face) => !String(face || '').startsWith('n');

const SKIN = ['#f5cba0', '#e8b184', '#fadcb8', '#d99f78'];
const SHIRT = ['#3d7ea6', '#c0504d', '#6a9a4b', '#8a5ca8', '#e0a030'];
const HAIR = ['#2a1a12', '#4a2c1a', '#111111', '#6b4a2a'];

function personInner(seed, tourist, front) {
  const s = SKIN[seed % SKIN.length], sh = SHIRT[(seed * 3 + 1) % SHIRT.length], h = HAIR[(seed * 5 + 2) % HAIR.length];
  const shadow = '<ellipse cx="16" cy="40" rx="10" ry="4.5" fill="#000" opacity=".2"/>';
  if (front) {
    return `${shadow}
    <rect x="11" y="29" width="5" height="12" rx="2" fill="#2e2e42"/><rect x="17" y="30" width="5.4" height="12" rx="2" fill="#3b3b4f"/>
    <ellipse cx="14" cy="41" rx="3.4" ry="1.6" fill="#1d1a24"/><ellipse cx="20.5" cy="42" rx="3.8" ry="1.7" fill="#1d1a24"/>
    ${tourist ? '<rect x="3" y="18" width="7" height="14" rx="3" fill="#e08a00"/>' : ''}
    <path d="M9 32V23a6 6 0 0 1 6-7h6a5 5 0 0 1 5 6v10z" fill="${sh}"/>
    <path d="M9 32V23a6 6 0 0 1 3-5.2V32z" fill="#000" opacity=".16"/>
    <path d="M19 18v14" stroke="#000" stroke-width="1" opacity=".18"/>
    <path d="M22 20q6 3 5.4 10.5" fill="none" stroke="${sh}" stroke-width="5.2" stroke-linecap="round"/><circle cx="27.4" cy="31.5" r="2.2" fill="${s}"/>
    <circle cx="16.5" cy="9" r="7" fill="${s}"/><ellipse cx="10.4" cy="10" rx="1.3" ry="2" fill="${s}"/><path d="M23 10.6q2.4 1 .2 2.6" fill="${s}" stroke="#c98f66" stroke-width=".7"/>
    ${tourist
    ? '<path d="M8.5 8.5a8 7 0 0 1 16 0z" fill="#d93a2a" transform="rotate(-6 16 8)"/><path d="M19 6.6l11 1.6-.6 2.4-10.6-1.2z" fill="#a82a1c"/>'
    : `<path d="M9.5 9a7 7 0 0 1 14 0c-3-3-9-3.2-12 .6z" fill="${h}"/><path d="M9.5 8v6q-1.4-3 0-6z" fill="${h}"/>`}
    <ellipse cx="18.4" cy="10.6" rx=".7" ry="1.1" fill="#3a1d12"/><ellipse cx="22.2" cy="10.6" rx="1.1" ry="1.4" fill="#3a1d12"/>`;
  }
  return `${shadow}
    <rect x="10" y="30" width="5.4" height="12" rx="2" fill="#2e2e42"/><rect x="16.5" y="29" width="5" height="12" rx="2" fill="#3b3b4f"/>
    <ellipse cx="12.7" cy="41.6" rx="3.4" ry="1.6" fill="#1d1a24"/><ellipse cx="19" cy="40.8" rx="3.4" ry="1.6" fill="#1d1a24"/>
    <path d="M8 32V22a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6v10z" fill="${sh}"/>
    <path d="M12 17.5q4 2.4 8 0" fill="none" stroke="#000" stroke-width="1.2" opacity=".2"/>
    <rect x="3.6" y="19" width="5" height="12" rx="2.5" fill="${sh}"/><circle cx="6.1" cy="31.5" r="2.2" fill="${s}"/>
    ${tourist ? '<rect x="9" y="18" width="13" height="14" rx="3.5" fill="#e08a00"/><path d="M9.5 21h12" stroke="#a85f00" stroke-width="1.4"/>' : ''}
    <circle cx="16" cy="9" r="7" fill="${s}"/><ellipse cx="22.4" cy="10.6" rx="1.3" ry="1.8" fill="${s}"/>
    ${tourist
    ? '<path d="M8.5 9.5a7.5 7.5 0 0 1 15 0z" fill="#d93a2a"/><path d="M8.5 9.5q7.5 4 15 0v-2q-7.5 3-15 0z" fill="#b82e20"/><rect x="19" y="3.5" width="9" height="2.6" rx="1.2" fill="#a82a1c" transform="rotate(-18 19 5)"/>'
    : `<path d="M9 9.4a7 7 0 0 1 14 0v2q-1 4-7 4.4T9 11.4z" fill="${h}"/>`}`;
}

export function personArt(seed = 0, tourist = false, face = 'se') {
  return svg(`person${tourist ? ' tour' : ''} ${isFront(face) ? 'front' : 'back'}`, '0 0 32 44', personInner(Math.abs(seed | 0), tourist, isFront(face)));
}

/** Cook sprite: chef hat, white jacket, apron. `variant` 0 = red apron, 1 = green apron. */
export function cookArt(variant = 0, face = 'se') {
  const apron = variant ? '#2f7d3a' : '#c8321e';
  const front = isFront(face);
  const legs = `<ellipse cx="24" cy="66" rx="14" ry="6" fill="#000" opacity=".25"/>
    <rect x="15" y="52" width="8" height="13" rx="3" fill="#2f2a3a"/><rect x="25" y="52" width="8.5" height="14" rx="3" fill="#3a3448"/>
    <rect x="13" y="63" width="11" height="4" rx="2" fill="#1d1a24"/><rect x="25" y="64" width="12" height="4" rx="2" fill="#1d1a24"/>`;
  const hat = (dx) => `<circle cx="${16 + dx}" cy="9" r="6" fill="#fff"/><circle cx="${24 + dx}" cy="6" r="7.5" fill="#fff"/><circle cx="${32 + dx}" cy="9" r="6" fill="#fff"/>
    <rect x="${13 + dx}" y="12" width="22" height="7" rx="2" fill="#f1ece4"/>`;
  if (front) {
    return svg('cooksvg front', '0 0 48 72', `${legs}
    <path d="M7 36q-4 10-1 19" fill="none" stroke="#e6e6e6" stroke-width="6" stroke-linecap="round"/><circle cx="6.5" cy="56" r="3" fill="#e8c29a"/>
    <path d="M13 56V37a8 8 0 0 1 8-9h9a10 10 0 0 1 10 9v19z" fill="#ffffff"/>
    <path d="M13 56V37a8 8 0 0 1 4-7v26z" fill="#000" opacity=".1"/>
    <path d="M31 30v25" stroke="#000" stroke-width="1" opacity=".18"/><circle cx="29.2" cy="34" r="1" fill="#bbb"/><circle cx="29.2" cy="39" r="1" fill="#bbb"/>
    <path d="M22 56V40h18v16z" fill="${apron}"/><rect x="27" y="46" width="9" height="6" rx="1.5" fill="#000" opacity=".15"/>
    <path d="M38 35q9 3 6.6 17" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M38 35q9 3 6.6 17" fill="none" stroke="#000" stroke-width="7" stroke-linecap="round" opacity=".06"/><circle cx="44.4" cy="53" r="3.2" fill="#f6cfa6"/>
    <circle cx="27" cy="22" r="10" fill="#f6cfa6"/><ellipse cx="17.2" cy="23.4" rx="1.8" ry="2.6" fill="#eab98f"/>
    <path d="M36.2 23.6q3.2 1.6 .4 4" fill="#f6cfa6" stroke="#d9a67e" stroke-width="1"/>
    ${hat(3)}
    <rect x="16" y="12" width="22" height="3" rx="1.5" fill="#d9d2c6" transform="rotate(-6 27 13)"/>
    <ellipse cx="29.4" cy="22.6" rx="1" ry="1.5" fill="#3a1d12"/><ellipse cx="34.2" cy="22.8" rx="1.5" ry="1.9" fill="#3a1d12"/>
    <path d="M31 28q2.6 2 5 -.4" fill="none" stroke="#8f1f10" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="29" cy="26.2" r="1.6" fill="#f09a8a" opacity=".6"/>`);
  }
  return svg('cooksvg back', '0 0 48 72', `${legs}
    <path d="M7 36q-4 10-1 19" fill="none" stroke="#e6e6e6" stroke-width="6" stroke-linecap="round"/><circle cx="6.5" cy="56" r="3" fill="#e8c29a"/>
    <path d="M10 56V36a9 9 0 0 1 9-9h10a9 9 0 0 1 9 9v20z" fill="#ffffff"/>
    <path d="M10 47h28" stroke="${apron}" stroke-width="3"/><path d="M24 47l-4 8M24 47l4 8" stroke="${apron}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M27 29v17" stroke="#000" stroke-width="1" opacity=".12"/>
    <path d="M38 35q8 0 8 12" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="46" cy="49" r="3.2" fill="#f6cfa6"/>
    <circle cx="24" cy="22" r="10" fill="#f6cfa6"/><ellipse cx="33.4" cy="23" rx="1.6" ry="2.4" fill="#f6cfa6"/>
    <path d="M14 20a10 10 0 0 1 20 0v3q-10 7-20 0z" fill="#4a2c1a"/>
    ${hat(0)}
    <rect x="13" y="14" width="22" height="3" rx="1.5" fill="#d9d2c6" transform="rotate(-6 24 15)"/>`);
}

/** Delivery rider on a scooter. Front 3/4: the rider's side and the box behind. Back 3/4: seen from behind, the box rides in front of the rider. */
export function riderArt(face = 'se') {
  const front = isFront(face);
  const base = `<ellipse cx="32" cy="42" rx="27" ry="5" fill="#000" opacity=".25"/>
    <circle cx="14" cy="37" r="7" fill="#2c2f36"/><circle cx="14" cy="37" r="3" fill="#9aa3ad"/>
    <circle cx="50" cy="37" r="7" fill="#2c2f36"/><circle cx="50" cy="37" r="3" fill="#9aa3ad"/>
    <path d="M14 37h14l6-12h8l4 12" fill="none" stroke="#d8321e" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (front) {
    return svg('ridersvg front', '0 0 64 48', `${base}
    <rect x="2" y="13" width="18" height="16" rx="3" fill="#f0a81c"/><rect x="2" y="13" width="18" height="4" rx="2" fill="#d68a1e"/>
    <rect x="30" y="13" width="10" height="14" rx="4" fill="#2f7d3a"/>
    <circle cx="37" cy="7" r="6" fill="#f5cba0"/><path d="M30 7a7 6 0 0 1 14 0z" fill="#2f7d3a"/><circle cx="41" cy="8.6" r="1" fill="#3a1d12"/>
    <path d="M40 21l8 4" stroke="#2f7d3a" stroke-width="4" stroke-linecap="round"/>`);
  }
  return svg('ridersvg back', '0 0 64 48', `${base}
    <rect x="30" y="13" width="10" height="14" rx="4" fill="#2f7d3a"/>
    <circle cx="35" cy="7" r="6" fill="#2f7d3a"/><path d="M29 8a6 6 0 0 0 12 0z" fill="#256a30"/>
    <path d="M40 21l8-3" stroke="#2f7d3a" stroke-width="4" stroke-linecap="round"/>
    <rect x="4" y="12" width="22" height="18" rx="3" fill="#f0a81c"/><rect x="4" y="12" width="22" height="4" rx="2" fill="#d68a1e"/><path d="M15 16v14" stroke="#d68a1e" stroke-width="1.4"/>`);
}

/** Ghost customer: gwisin in a white hanbok with long black hair. Near-white opaque body with a cyan outline;
 *  only the hem is translucent. `cursed` gives glowing red eyes. Not gory. */
export const GHOST_BODY = '#eef8ff';
export const GHOST_LINE = '#7ff3ff';
const GH_SKIRT = [GHOST_BODY, '#f4f1ff', '#effff9'];
const GH_HAIR = '#05050a';
export function ghostInner(k = 0, cursed = false) {
  const skirt = GH_SKIRT[Math.abs(k | 0) % GH_SKIRT.length];
  const eye = cursed ? '#ff2a2a' : '#05070d';
  const socket = cursed ? '#ff2a2a' : '#46546e';
  return `<path d="M13 14c-4 10-5 26-3 38l4-2c-1-12 0-24 3-32zM35 14c4 10 5 26 3 38l-4-2c1-12 0-24-3-32z" fill="${GH_HAIR}"/>
    <path class="hem" d="M11 52q-2 9 2 14 3-4 5-2 2 5 6 2 4 3 6-2 2-2 5 2 4-5 2-14z" fill="${skirt}" fill-opacity=".55" stroke="${GHOST_LINE}" stroke-opacity=".7" stroke-width="1"/>
    <path class="body" d="M15 34l-5 20q14 6 28 0l-5-20z" fill="${skirt}" stroke="${GHOST_LINE}" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M14 27q-6 7-5 17M34 27q6 7 5 17" fill="none" stroke="${GHOST_LINE}" stroke-width="7.4" stroke-linecap="round"/>
    <path d="M14 27q-6 7-5 17M34 27q6 7 5 17" fill="none" stroke="${GHOST_BODY}" stroke-width="5" stroke-linecap="round"/>
    <path class="body" d="M16 25h16l3 11H13z" fill="${GHOST_BODY}" stroke="${GHOST_LINE}" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M24 25l-3.5 8 3.5 2 3.5-2z" fill="#b3121a"/>
    <ellipse class="face" cx="24" cy="16" rx="8.5" ry="9.5" fill="#f6fcff" stroke="${GHOST_LINE}" stroke-width="1.2"/>
    <ellipse cx="20.8" cy="17" rx="3" ry="3.6" fill="${socket}" opacity="${cursed ? '.45' : '.55'}"/><ellipse cx="27.2" cy="17" rx="3" ry="3.6" fill="${socket}" opacity="${cursed ? '.45' : '.55'}"/>
    <ellipse class="eye" cx="20.8" cy="17" rx="1.9" ry="2.7" fill="${eye}"/><ellipse class="eye" cx="27.2" cy="17" rx="1.9" ry="2.7" fill="${eye}"/>
    ${cursed ? '<circle cx="20.8" cy="16.4" r=".7" fill="#fff"/><circle cx="27.2" cy="16.4" r=".7" fill="#fff"/>' : ''}
    <ellipse cx="24" cy="22.6" rx="1.5" ry="2.1" fill="#05070d"/>
    <path d="M15 17c-1-11 5-14 9-14s10 3 9 14c-2-5-5-8-9-8s-7 3-9 8z" fill="${GH_HAIR}"/>
    <path d="M16 14c-1 9 0 20-2 30M18.5 12c-.5 6 0 12-1.5 18M32 14c1 9 0 20 2 30M29.5 12c.5 6 0 12 1.5 18" fill="none" stroke="${GH_HAIR}" stroke-width="2.2" stroke-linecap="round"/>`;
}
export function ghostArt(k = 0, cursed = false) {
  return svg(`ghostsvg g${Math.abs(k | 0) % 3}${cursed ? ' cursed' : ''}`, '0 0 48 72', ghostInner(k, cursed));
}

/** Red handprint with drips (night wall detail). */
export function handArt() {
  return svg('handsvg', '0 0 40 56', '<g fill="#b3121a"><ellipse cx="20" cy="34" rx="12" ry="13"/><rect x="6" y="12" width="5" height="18" rx="2.5" transform="rotate(-14 8 30)"/><rect x="12" y="4" width="5" height="26" rx="2.5" transform="rotate(-4 14 30)"/><rect x="19" y="2" width="5" height="28" rx="2.5"/><rect x="26" y="6" width="5" height="24" rx="2.5" transform="rotate(8 28 30)"/><rect x="31" y="22" width="5" height="16" rx="2.5" transform="rotate(46 33 30)"/><path d="M12 44v10M22 46v8M28 44v6" stroke="#b3121a" stroke-width="2.4" stroke-linecap="round"/></g>');
}

/** Hanging lamp (night). */
export function lampArt() {
  return svg('lampsvg', '0 0 40 56', '<path d="M20 0v14" stroke="#c9b27a" stroke-width="2"/><path d="M8 34l4-20h16l4 20z" fill="#7a5a2a"/><path d="M8 34h24" stroke="#c9b27a" stroke-width="2"/><ellipse cx="20" cy="40" rx="9" ry="7" fill="#ffd978"/><ellipse cx="20" cy="40" rx="5" ry="4" fill="#fff6c8"/>');
}

/* ---------------- title key art ---------------- */
function awning(x0, w, n, y) {
  let out = '';
  const sw = w / n;
  for (let i = 0; i < n; i++) {
    out += `<rect x="${x0 + i * sw}" y="${y}" width="${sw}" height="26" style="fill:var(${i % 2 ? '--aw2' : '--aw1'})"/><circle cx="${x0 + i * sw + sw / 2}" cy="${y + 26}" r="${sw / 2}" style="fill:var(${i % 2 ? '--aw2' : '--aw1'})"/>`;
  }
  return out;
}

const STARS = [[40, 30], [90, 70], [150, 22], [210, 58], [470, 20], [520, 52], [600, 26], [650, 74], [700, 34], [760, 60], [560, 90], [740, 110], [430, 66], [680, 14]];

export function titleArt() {
  const shop = `<g id="tshop">
    <rect x="0" y="336" width="800" height="64" style="fill:var(--ground)"/>
    <rect x="236" y="150" width="328" height="190" style="fill:var(--wall)"/>
    <path d="M214 152L246 106h308l32 46z" style="fill:var(--roof)"/>
    <rect x="322" y="116" width="156" height="34" rx="4" style="fill:var(--signbg)"/>
    <text x="400" y="141" text-anchor="middle" font-size="24" font-weight="800" style="fill:var(--signfg)">별당 분식</text>
    ${awning(236, 328, 8, 156)}
    <rect x="256" y="206" width="88" height="68" style="fill:var(--glass)" stroke="#6b4226" stroke-width="5"/>
    <path d="M300 206v68M256 240h88" stroke="#6b4226" stroke-width="3"/>
    <rect x="456" y="206" width="88" height="68" style="fill:var(--glass)" stroke="#6b4226" stroke-width="5"/>
    <path d="M500 206v68M456 240h88" stroke="#6b4226" stroke-width="3"/>
    <rect x="362" y="214" width="76" height="126" rx="3" style="fill:var(--door)"/>
    <g style="fill:var(--noren)"><rect x="364" y="214" width="23" height="46" rx="2"/><rect x="388" y="214" width="24" height="52" rx="2"/><rect x="413" y="214" width="23" height="46" rx="2"/></g>
    <g fill="#d8321e"><circle cx="248" cy="196" r="9"/><circle cx="552" cy="196" r="9"/></g>
    <rect x="222" y="326" width="356" height="14" rx="3" fill="#6b4226"/>
  </g>`;
  const glow = 'filter:drop-shadow(0 0 3px #fff) drop-shadow(0 0 14px rgba(127, 243, 255, .85))';
  const ghosts = `<g transform="translate(548 152) scale(2.6)" opacity=".96" style="${glow}">${ghostInner(0)}</g>
    <g transform="translate(440 196) scale(2)" opacity=".92" style="${glow}">${ghostInner(1)}</g>
    <g transform="translate(490 36) scale(2)" opacity=".92" style="${glow}">${ghostInner(2)}</g>`;
  const talis = [[470, 232], [518, 236], [388, 276]].map(([x, y]) => `<g transform="translate(${x} ${y})"><rect width="14" height="30" fill="#d8321e" stroke="#ffd166" stroke-width="1.4"/><text x="7" y="21" text-anchor="middle" font-size="14" font-weight="900" fill="#fff0b0">符</text></g>`).join('');
  const stars = STARS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.4 : 2}" fill="#fff" opacity=".85"/>`).join('');
  return svg('keyart', '0 0 800 400', `<defs>
      <linearGradient id="tskyd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3a7a"/><stop offset=".55" stop-color="#e8707a"/><stop offset="1" stop-color="#ffc16a"/></linearGradient>
      <linearGradient id="tskyn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#03050d"/><stop offset=".6" stop-color="#0b1535"/><stop offset="1" stop-color="#1a2350"/></linearGradient>
      <radialGradient id="tglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd978" stop-opacity=".9"/><stop offset="1" stop-color="#ffd978" stop-opacity="0"/></radialGradient>
      <clipPath id="tnightclip"><polygon points="430,0 800,0 800,400 370,400"/></clipPath>
      ${shop}
    </defs>
    <g style="--ground:#7a5a3a;--wall:#f0c38a;--roof:#8f1f10;--signbg:#3a1d12;--signfg:#ffd166;--aw1:#d8321e;--aw2:#fff4e2;--glass:#ffe9a8;--door:#6b4226;--noren:#c8321e">
      <rect width="800" height="400" fill="url(#tskyd)"/>
      <circle cx="120" cy="268" r="64" fill="#fff0b0" opacity=".9"/><circle cx="120" cy="268" r="120" fill="url(#tglow)"/>
      <path d="M0 300q60-30 120-12t140 6 160-10v116H0z" fill="#5a3a2a" opacity=".55"/>
      <use href="#tshop"/>
      <circle cx="300" cy="240" r="40" fill="url(#tglow)"/>
    </g>
    <g clip-path="url(#tnightclip)">
      <g style="--ground:#10142a;--wall:#2a2547;--roof:#3a1030;--signbg:#12081c;--signfg:#ff6b4a;--aw1:#6a1a28;--aw2:#2a2547;--glass:#142040;--door:#1a1230;--noren:#4a1020">
        <rect width="800" height="400" fill="url(#tskyn)"/>${stars}
        <circle cx="660" cy="86" r="34" fill="#f4f1d8"/><circle cx="672" cy="78" r="30" fill="#0b1535"/>
        <use href="#tshop"/>
        <path d="M544 206l-26 68M560 206l-30 40" stroke="#ff3b2f" stroke-width="2" fill="none"/>
        ${talis}${ghosts}
        <ellipse cx="560" cy="340" rx="300" ry="26" fill="#9fb0d8" opacity=".16"/>
        <ellipse cx="700" cy="318" rx="200" ry="18" fill="#9fb0d8" opacity=".14"/>
      </g>
    </g>
    <path d="M430 0L370 400" stroke="#ffd166" stroke-width="3" opacity=".55"/>`);
}
