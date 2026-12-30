// Struve dynamic mark: reference implementation. Copy this file (or inline it) rather than rewriting the maths.
// Same seed + same spread = same mark, everywhere. Rules in words: components/Logo/README.md in the brand folder.
//
//   StruveMark.svg(StruveMark.BASE, {height: 96})                             fixed mark
//   StruveMark.svg(StruveMark.seeded('Poland · baseline wave 1 · 2027-02'))   document mark
//   const P = StruveMark.live()                                               one draw per page load; keep P for the visit
const StruveMark = (() => {
  const SPREAD = { document: 8, live: 5 }, MIN_ANGLE = 22;

  // Fixed mark. Stations 0–5 from top to bottom; even ones on the right, odd ones on the left.
  const S = [[63,6],[21,22],[59,41],[13,58],[53,73],[9,92]], T = -10 * Math.PI / 180;
  const C = [0,1].map(k => S.slice(0,5).reduce((s,q) => s + q[k], 0) / 5);
  const BASE = S.map(([x,y]) => [C[0] + (x-C[0])*Math.cos(T) - (y-C[1])*Math.sin(T), C[1] + (x-C[0])*Math.sin(T) + (y-C[1])*Math.cos(T)]);
  const TRIANGLES = [[0,1,2],[1,2,3],[2,3,4],[3,4,5]];                 // inferred, measured (orange), plain, plain
  const SOLID = [[1,2],[1,3],[2,3],[2,4],[3,4],[3,5],[4,5]], DOTTED = [[2,0],[1,0]];

  // Seeded random numbers (xmur3 hash into mulberry32). Changing this changes every mark already issued.
  function rng(seed) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19 }
    h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909);
    let a = (h ^= h >>> 16) >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
  }
  function minAngle(p, q, r) {
    const a = Math.hypot(q[0]-r[0], q[1]-r[1]), b = Math.hypot(p[0]-r[0], p[1]-r[1]), c = Math.hypot(p[0]-q[0], p[1]-q[1]);
    const A = Math.acos((b*b + c*c - a*a) / (2*b*c)), B = Math.acos((a*a + c*c - b*b) / (2*a*c));
    return Math.min(A, B, Math.PI - A - B) * 180 / Math.PI;
  }
  function valid(P, minA = MIN_ANGLE) {
    if (TRIANGLES.some(t => !(minAngle(...t.map(i => P[i])) >= minA))) return false;       // no thin triangles
    for (let i = 1; i < 6; i++) if (P[i][1] <= P[i-1][1] + 3) return false;                // top-to-bottom order
    for (const r of [0,2,4]) for (const l of [1,3,5]) if (Math.abs(r-l) === 1 && P[r][0] < P[l][0] + 18) return false; // right stays right
    return true;
  }
  function draw(rand, spread) {
    for (let n = 0; n < 4000; n++) {
      const P = BASE.map(([x,y]) => { const a = rand() * 2 * Math.PI, d = Math.sqrt(rand()) * spread; return [x + Math.cos(a)*d, y + Math.sin(a)*d] });
      if (valid(P)) return P;
    }
    return BASE.map(p => p.slice());
  }
  const seeded = (seed, spread = SPREAD.document) => draw(rng(seed), spread);
  const live = (spread = SPREAD.live) => draw(Math.random, spread);

  // height = rendered px, which sets line weights. Under 48px the small form is used: no open station, no dotted lines.
  // The frame is that of the fixed mark, so draws don't jump about; stations may pass it slightly, hence overflow:visible.
  // For a file that will be cropped to its frame (PNG, print), pass pad: 12.
  function svg(P, { height = 96, small = height < 48, pad = small ? 4.5 : 9, label = '',
                    colours: c = { ink: 'var(--ink)', slate: 'var(--slate)', signal: 'var(--signal)', paper: 'var(--paper)' } } = {}) {
    const f = v => v.toFixed(2), idx = small ? [1,2,3,4,5] : [0,1,2,3,4,5], src = small ? P : BASE;
    const xs = idx.map(i => src[i][0]), ys = idx.map(i => src[i][1]);
    const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) - x0 + pad, h = Math.max(...ys) - y0 + pad, k = h / height;
    const line = Math.max(1.1, 1.25*k), r = Math.max(2.6, (small ? 2.4 : 1.9)*k), dot = Math.max(1.5, 1.7*k), gap = Math.max(3.3, 4.2*k);
    const m = [0,1].map(j => (P[1][j] + P[2][j] + P[3][j]) / 3);
    const tri = [1,2,3].map(i => { const dx = P[i][0]-m[0], dy = P[i][1]-m[1], l = Math.hypot(dx, dy); return f(P[i][0] - dx/l*2.2) + ',' + f(P[i][1] - dy/l*2.2) }).join(' ');
    const ln = ([a,b], col, wd, x = '') => `<path d="M${f(P[a][0])},${f(P[a][1])}L${f(P[b][0])},${f(P[b][1])}" stroke="${col}" stroke-width="${f(wd)}" stroke-linecap="round" fill="none"${x}/>`;
    const esc = s => s.replace(/[&<>"]/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[ch]);
    return `<svg xmlns="http://www.w3.org/2000/svg" height="${height}" viewBox="${f(x0)} ${f(y0)} ${f(w)} ${f(h)}" style="overflow:visible;flex:none" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>`
      + `<polygon points="${tri}" fill="${c.signal}"/>` + SOLID.map(e => ln(e, c.slate, line)).join('')
      + (small ? '' : DOTTED.map(e => ln(e, c.ink, dot, ` stroke-dasharray="0 ${f(gap)}"`)).join(''))
      + idx.map(i => i ? `<circle cx="${f(P[i][0])}" cy="${f(P[i][1])}" r="${f(r)}" fill="${c.ink}"/>`
                       : `<circle cx="${f(P[0][0])}" cy="${f(P[0][1])}" r="${f(r*.85)}" fill="${c.paper}" stroke="${c.ink}" stroke-width="${f(line)}"/>`).join('') + '</svg>';
  }
  return { SPREAD, MIN_ANGLE, BASE, TRIANGLES, valid, minAngle, seeded, live, svg };
})();
if (typeof module !== 'undefined') module.exports = StruveMark;
