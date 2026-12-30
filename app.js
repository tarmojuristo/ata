/* Across the aisle. Reads window.RK (data.js, made by data/build.py) and draws the page. No libraries. */
'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let lang = (() => { try { const l = localStorage.getItem('riigikogu-lang'); if (TEXT[l]) return l; } catch {} return (navigator.language || '').toLowerCase().startsWith('et') ? 'et' : 'en'; })();
let T = TEXT[lang];
const num = (x, d = 0) => { const s = x.toFixed(d); return lang === 'et' ? s.replace('.', ',') : s; };
const big = n => n.toLocaleString(T.locale);
const pct = (x, d = 0) => x == null || Number.isNaN(x) ? '–' : num(x * 100, d) + '%';
const pp = x => (Math.round(x * 100) > 0 ? '+' : Math.round(x * 100) < 0 ? '−' : '') + Math.abs(x * 100).toFixed(0);
const day = d => new Date(d.slice(0, 10) + 'T12:00').toLocaleDateString(T.locale, { day: 'numeric', month: lang === 'et' ? 'numeric' : 'short', year: 'numeric' });
const D = window.RK, NP = D.phases.length, NM = D.mps.length, NV = D.votes.length;
const MIN_SHARED = 10, MIN_VOTES = 10;

const TOPICS = Object.keys(TEXT.en.topic), THEMES = Object.keys(TEXT.en.themes);
const pname = p => T.phase[D.phases[p].id]?.[0] ?? D.phases[p].name;
const colour = p => `var(--${p})`;
const dot = p => `<i class="dot" style="--c:${colour(p)}"></i>`;

/* ---------- figures ---------- */
const S = D.mps.map(m => Int8Array.from(m.v, c => c === 'y' ? 1 : c === 'n' ? -1 : 0));
const votesIn = D.phases.map((_, p) => D.votes.flatMap((v, i) => v[0] === p ? [i] : []));
const partyAt = (m, v) => D.mps[m].f[v] === '.' ? null : D.parties[+D.mps[m].f[v]];
const seats = D.mps.map((_, m) => D.phases.map((_, p) => {              // the party a member sat with most in the period
  const n = {};
  for (const v of votesIn[p]) { const q = partyAt(m, v); if (q) n[q] = (n[q] || 0) + 1; }
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || null;
}));
const first = D.mps.map((_, m) => { for (let v = 0; v < NV; v++) { const q = partyAt(m, v); if (q && q !== 'NONE') return q; } return 'NONE'; });
// The party a member belongs to while outside a group. It cannot be read from the votes; see data/parties.json.
const joined = (m, date) => { let q = null; for (const [d, x] of D.mps[m].j || []) if (d <= date.slice(0, 10)) q = x; return q; };
const latest = D.mps.map((_, m) => { for (let v = NV - 1; v >= 0; v--) { const q = partyAt(m, v); if (q) return q; } return 'NONE'; });

// How a member looks in a period: q the group, from the group they left during it, party the party they joined.
const look = D.mps.map((_, m) => D.phases.map((_, p) => {
  const at = votesIn[p].filter(v => partyAt(m, v));
  if (!at.length) return { q: 'NONE' };
  const last = at[at.length - 1], a = partyAt(m, at[0]), b = partyAt(m, last), cut = at.findIndex(v => partyAt(m, v) === b), enough = at.length * .05;
  const left = a !== b && b === 'NONE' && cut >= enough && at.length - cut >= enough, q = left ? b : seats[m][p];
  return { q, from: left ? a : null, cut: left ? at[cut] : null, party: q === 'NONE' ? joined(m, D.votes[last][2]) : null };
}));
const now = D.mps.map((_, m) => ({ q: latest[m], party: latest[m] === 'NONE' ? joined(m, D.votes[NV - 1][2]) : null }));
const mdot = l => `<i class="dot${l.from ? ' from' : ''}${l.party ? ' in' : ''}" style="--c:${colour(l.q)}${l.from ? `;--f:${colour(l.from)}` : ''}${l.party ? `;--r:${colour(l.party)}` : ''}"></i>`;
const standing = (l, k = 1) => T.party[l.q][k] + (l.party ? ` (${T.party[l.party][k]})` : '');

function withGov(m, p, byBill, list = votesIn[p]) {
  let same = 0, n = 0; const bill = new Map();
  for (const v of list) {
    const g = D.votes[v][4], s = S[m][v];
    if (!g || !s) continue;
    const hit = +(s === g), b = D.votes[v][1] < 0 ? 'v' + v : D.votes[v][1];
    n++; same += hit;
    const e = bill.get(b) || [0, 0]; e[0] += hit; e[1]++; bill.set(b, e);
  }
  if (n < MIN_VOTES) return null;
  const x = byBill ? [...bill.values()].reduce((s, e) => s + e[0] / e[1], 0) / bill.size : same / n;
  return { x, same, n, low: n < list.length * .25 };
}
const gov = ['vote', 'bill'].map(w => D.mps.map((_, m) => D.phases.map((_, p) => withGov(m, p, w === 'bill'))));
function pair(a, b, list) {
  let same = 0, n = 0;
  for (const v of list) { const s = S[a][v] * S[b][v]; if (s) { n++; if (s > 0) same++; } }
  return { same, n, x: n >= MIN_SHARED ? same / n : null };
}
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;

/* ---------- shared state ---------- */
const filled = D.phases.map((_, p) => p).filter(p => gov[0].some(r => r[p]));
const spreadOf = m => { const x = filled.map(p => gov[0][m][p]).filter(r => r && !r.low).map(r => r.x); return x.length > 1 ? Math.max(...x) - Math.min(...x) : 0; };
const state = { mp: D.mps.map((_, m) => m).sort((a, b) => spreadOf(b) - spreadOf(a))[0], party: null, weight: 0, phase: filled[filled.length - 1], sort: 'like', cell: null };
const slug = m => D.mps[m].name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]+/g, '-');
const fromHash = () => D.mps.findIndex((_, m) => '#' + slug(m) === location.hash);
if (fromHash() >= 0) state.mp = fromHash();

const tip = $('#tip');
function showTip(html, x, y) {
  tip.innerHTML = html; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.transform = `translate(${Math.max(8, Math.min(innerWidth - r.width - 8, x + 14))}px,${y + r.height + 24 > innerHeight ? y - r.height - 12 : y + 16}px)`;
}
const hideTip = () => { tip.hidden = true; };
addEventListener('scroll', hideTip, { passive: true });
function tips(root, sel, html) {
  root.addEventListener('pointermove', e => { const t = e.target.closest(sel); t ? showTip(html(t), e.clientX, e.clientY) : hideTip(); });
  root.addEventListener('pointerleave', hideTip);
  root.addEventListener('focusin', e => { const t = e.target.closest(sel); if (t && t.matches(':focus-visible')) { const r = t.getBoundingClientRect(); showTip(html(t), r.right, r.top); } });
  root.addEventListener('focusout', hideTip);
}
function pick(m, jump) {
  state.mp = m; try { history.replaceState(null, '', '#' + slug(m)); } catch {}
  $('#who').value = D.mps[m].name;
  drawThread(); drawCross(); drawRebels(); drawMember();
  if (jump) $('#member').scrollIntoView();
}

/* ---------- 1. swarm ---------- */
const W = { w: 0 };
function layout() {
  const el = $('#swarm'), w = el.clientWidth, small = w < 700, r = small ? 3 : 5, left = small ? 10 : 210, right = w - (small ? 10 : 26);
  const half = small ? 52 : 74, head = small ? 58 : 20, rowH = half * 2 + head + 44, X = x => left + x * (right - left);
  const pos = filled.map((p, k) => {
    const cy = 34 + k * rowH + head + half, put = [], step = r * 2 + 1.2;
    const list = D.mps.map((_, m) => ({ m, g: gov[state.weight][m][p] })).filter(d => d.g).sort((a, b) => D.parties.indexOf(seats[a.m][p]) - D.parties.indexOf(seats[b.m][p]) || a.g.x - b.g.x);
    for (const d of list) {                                    // nearest free spot; sideways costs four times as much as up or down
      const x = X(d.g.x); let best = null;
      for (let i = 0; i <= 60 && (!best || i * step * .5 * 4 < best.c); i++) for (const dx of i ? [-i * step * .5, i * step * .5] : [0]) for (let j = 0; j * step * .5 <= half - r; j++) for (const dy of j ? [-j * step * .5, j * step * .5] : [0]) {
        const c = Math.abs(dx) * 4 + Math.abs(dy);
        if (best && c >= best.c) continue;
        const px = x + dx, py = cy + dy;
        if (px > w - r || px < r) continue;
        if (put.every(q => (q.x - px) ** 2 + (q.y - py) ** 2 >= step * step * .97)) best = { x: px, y: py, c };
      }
      best ||= { x, y: cy };
      put.push({ ...d, x: best.x, y: best.y });
    }
    return { p, cy, put, by: new Map(put.map(d => [d.m, d])) };
  });
  return { w, small, r, left, right, half, head, rowH, X, pos, h: 34 + filled.length * rowH };
}
function drawSwarm(force) {
  const el = $('#swarm'), L = layout(), fresh = force || L.w !== W.w || !el.firstChild;
  Object.assign(W, L);
  if (fresh) {
    const ticks = L.small ? [0, .5, 1] : [0, .25, .5, .75, 1];
    let s = `<svg viewBox="0 0 ${L.w} ${L.h}" height="${L.h}" role="img" aria-label="${T.aria.swarm}">`;
    ticks.forEach(t => { s += `<line x1="${L.X(t)}" x2="${L.X(t)}" y1="22" y2="${L.h - 30}" stroke="var(--rule)"/><text class="mono" x="${L.X(t)}" y="12" text-anchor="${t === 1 ? 'end' : L.small && t === 0 ? 'start' : 'middle'}">${t === 1 && !L.small ? T.axis : t * 100 + '%'}</text>`; });
    L.pos.forEach(({ p, cy }) => {
      const ph = D.phases[p], ty = L.small ? cy - L.half - 36 : cy - 14, sub = `${ph.startDate.slice(0, 7).replace('-', '.')}–${ph.last ? ph.last.slice(0, 7).replace('-', '.') : ''}`;
      s += `<text x="0" y="${ty}" font-size="${L.small ? 18 : 22}" font-weight="600" letter-spacing="-.01em">${esc(pname(p))}</text>`;
      const words = (T.phase[ph.id]?.[1] ?? ph.note).split(' '), lines = ['']; words.forEach(q => (lines[lines.length - 1] + q).length > (L.small ? 60 : 27) ? lines.push(q + ' ') : lines[lines.length - 1] += q + ' ');
      lines.forEach((q, i) => { s += `<text class="sub" x="0" y="${ty + 19 + i * 17}" font-size="13.5">${esc(q)}</text>`; });
      if (!L.small) s += `<text class="mono" x="0" y="${ty + 21 + lines.length * 17}">${sub}</text><text class="mono" x="0" y="${ty + 38 + lines.length * 17}">${T.votes(ph.read)}</text>`;
    });
    s += `<defs>${[...new Set(L.pos.flatMap(({ p, put }) => put.map(d => look[d.m][p]).filter(l => l.from).map(l => l.from)))].map(f => `<linearGradient id="left-${f}"><stop offset=".5" stop-color="${colour(f)}"/><stop offset=".5" stop-color="${colour('NONE')}"/></linearGradient>`).join('')}</defs>`;
    s += '<path class="thread"/><g id="partynames"></g><g id="dots">';
    L.pos.forEach(({ p, put }) => put.forEach(d => {
      const l = look[d.m][p], fill = l.from ? `url(#left-${l.from})` : colour(l.q);
      s += `<circle class="d${d.g.low ? ' low' : ''}" data-m="${d.m}" data-p="${p}" r="${l.party ? L.r - .5 : L.r}" fill="${fill}"${l.party ? ` stroke="${colour(l.party)}" stroke-width="${L.small ? 1.5 : 2.2}"` : ''}/>`;
    }));
    el.innerHTML = s + '</g><g id="sel"></g></svg>';
  }
  const at = new Map(L.pos.flatMap(({ p, put }) => put.map(d => [d.m + '|' + p, d])));
  $$('#dots .d').forEach(c => { const d = at.get(c.dataset.m + '|' + c.dataset.p); c.style.transform = `translate(${d.x}px,${d.y}px)`; });
  // party names under each cluster, pushed apart where they would touch
  $('#partynames').innerHTML = L.pos.map(({ p, put, cy }) => {
    const size = L.small ? 11 : 13;
    const it = D.parties.slice(0, -1).map(q => ({ q, x: mean(put.filter(d => seats[d.m][p] === q && !d.g.low).map(d => d.x)), n: put.filter(d => seats[d.m][p] === q).length })).filter(d => d.x != null)
      .map(d => ({ ...d, t: T.party[d.q][0], w: T.party[d.q][0].length * size * .54 + 16 })).sort((a, b) => a.x - b.x);
    const lanes = [[], []];
    it.forEach(d => { d.x = Math.min(L.w - d.w / 2, Math.max(d.w / 2, d.x)); const l = lanes.findIndex(z => !z.length || z[z.length - 1].x + z[z.length - 1].w / 2 < d.x - d.w / 2); d.l = l < 0 ? 1 : l; const z = lanes[d.l], e = z[z.length - 1]; if (e) d.x = Math.max(d.x, e.x + (e.w + d.w) / 2); z.push(d); });
    lanes.forEach(z => { let lim = L.w; for (let i = z.length - 1; i >= 0; i--) { z[i].x = Math.min(z[i].x, lim - z[i].w / 2); lim = z[i].x - z[i].w / 2; } });
    return it.map(d => `<circle cx="${d.x - d.w / 2 + 4}" cy="${cy + L.half + 12 + d.l * 16}" r="3.5" fill="${colour(d.q)}"/><text class="sub" x="${d.x - d.w / 2 + 11}" y="${cy + L.half + 16 + d.l * 16}" font-size="${size}">${d.t}</text>`).join('');
  }).join('');
  dim(); drawThread();
}
const dim = () => $$('#dots .d').forEach(c => c.classList.toggle('off', (() => { const l = look[c.dataset.m][c.dataset.p]; return !!state.party && ![l.q, l.from, l.party].includes(state.party); })()));
function drawThread() {
  if (!W.pos) return;
  const pts = W.pos.map(r => r.by.get(state.mp)).filter(Boolean), path = $('#swarm .thread');
  let s = '';
  pts.forEach((a, i) => { if (!i) s = `M${a.x},${a.y}`; else { const b = pts[i - 1], h = (a.y - b.y) / 2; s += `C${b.x},${b.y + h} ${a.x},${a.y - h} ${a.x},${a.y}`; } });
  path.setAttribute('d', s);
  $('#sel').innerHTML = pts.map((d, i) => {
    const right = d.x > W.w * .6, t = i ? pct(d.g.x) : `${D.mps[state.mp].name}, ${pct(d.g.x)}`;
    return `<circle class="sel" cx="${d.x}" cy="${d.y}" r="${W.r + 3.5}"/><text class="selname" font-size="${W.small ? 13 : 15}" x="${d.x + (right ? -1 : 1) * (W.r + 10)}" y="${d.y + 5}" text-anchor="${right ? 'end' : 'start'}">${esc(t)}</text>`;
  }).join('');
}
tips($('#swarm'), '.d', c => {
  const m = +c.dataset.m, p = +c.dataset.p, g = gov[state.weight][m][p], l = look[m][p];
  const part = f => { const r = withGov(m, p, state.weight === 1, votesIn[p].filter(f)); return r ? pct(r.x) : '–'; };
  const about = l.from ? T.left(T.party[l.from][1], day(D.votes[l.cut][2]), part(v => v < l.cut), part(v => v >= l.cut)) : l.q === 'NONE' && first[m] !== 'NONE' ? T.first(T.party[first[m]][1]) : '';
  return `<b>${esc(D.mps[m].name)}</b><span>${T.party[l.q][1]}${l.q === 'NONE' ? l.party ? T.memberOf(T.party[l.party][1]) : first[m] !== 'NONE' ? T.noParty : '' : ''}</span>${T.withGov(pct(g.x, 1))}<span>${T.same(g.same, g.n)}</span>${about ? `<span>${about}</span>` : ''}`;
});
$('#swarm').addEventListener('click', e => { const c = e.target.closest('.d'); if (c) pick(+c.dataset.m); });

const drawKeys = () => { $('#keys').innerHTML = D.parties.map(q => `<button type="button" data-q="${q}" aria-pressed="${state.party === q}">${dot(q)}${T.party[q][1]}</button>`).join(''); };
$('#keys').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state.party = state.party === b.dataset.q ? null : b.dataset.q;
  $$('#keys button').forEach(k => k.setAttribute('aria-pressed', k.dataset.q === state.party)); dim();
});
function seg(el, set) {
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; el.querySelectorAll('button').forEach(k => k.setAttribute('aria-pressed', k === b)); set(b.dataset); });
}
seg($('#weight'), d => { state.weight = d.w === 'bill' ? 1 : 0; drawSwarm(); swarmTable(); lede(); });

function swarmTable() {
  $('#swarm-table').innerHTML = `<table><thead><tr><th>${T.member}</th><th>${T.partyLast}</th>${filled.map(p => `<th style="text-align:right">${esc(pname(p))}</th>`).join('')}</tr></thead><tbody>${
    D.mps.map((m, i) => `<tr><td class="t">${esc(m.name)}</td><td class="t">${standing(now[i])}</td>${filled.map(p => { const g = gov[state.weight][i][p]; return `<td>${g ? `${pct(g.x, 1)} (${g.same}/${g.n})` : '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
}
const partyMean = (q, p) => mean(gov[state.weight].flatMap((r, m) => r[p] && !r[p].low && seats[m][p] === q ? [r[p].x] : []));
function lede() {
  const sd = filled.filter(p => partyMean('SDE', p) != null), inn = sd.filter(p => D.phases[p].coalition.includes('SDE')).pop(), out = sd.find(p => !D.phases[p].coalition.includes('SDE'));
  const t = T.lede(pct(Math.floor(Math.min(...filled.map(p => partyMean('REF', p))) * 100) / 100), inn != null && out != null && pct(partyMean('SDE', inn)), pct(partyMean('SDE', out)));
  $('#line-lede').textContent = t;
}

/* ---------- 2. matrix ---------- */
let M = null;
const RAMP = { light: ['#F2F1EE', '#E3E9EF', '#C2CFDB', '#9AAFC2', '#6E8AA4', '#3E5C76', '#2A4054'], dark: ['#1B1F24', '#22303D', '#2A4054', '#3E5C76', '#6E8AA4', '#9AAFC2', '#C2CFDB'] };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const ramp = x => { const c = RAMP[StruveTheme.theme].map(rgb), t = Math.max(0, Math.min(1, x)) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(t)); return `rgb(${c[i].map((v, k) => Math.round(v + (c[i + 1][k] - v) * (t - i))).join()})`; };
function drawMatrix() {
  const p = state.phase, order = D.phases[p].order.slice();
  if (state.sort === 'party') order.sort((a, b) => D.parties.indexOf(seats[a][p]) - D.parties.indexOf(seats[b][p]) || D.mps[a].name.localeCompare(D.mps[b].name, 'et'));
  const cv = $('#matrix'), box = cv.parentElement.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2), n = order.length, bar = 12, cell = (box - bar - 4) / n, css = getComputedStyle(document.documentElement);
  cv.width = cv.height = Math.round(box * dpr);
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const P = q => css.getPropertyValue('--' + q).trim(), o = bar + 4;
  if (!M || M.p !== p) { M = { p, v: new Map() }; for (const a of order) for (const b of order) if (a < b) M.v.set(a * 1000 + b, pair(a, b, votesIn[p])); }
  Object.assign(M, { order, cell, o, n });
  const snap = i => Math.round((o + i * cell) * dpr) / dpr;
  order.forEach((a, i) => {
    const l = look[a][p]; g.fillStyle = P(l.q);
    g.fillRect(0, snap(i), bar, snap(i + 1) - snap(i)); g.fillRect(snap(i), 0, snap(i + 1) - snap(i), bar);
    if (l.party) { g.fillStyle = P(l.party); g.fillRect(bar - 5, snap(i), 5, snap(i + 1) - snap(i)); g.fillRect(snap(i), bar - 5, snap(i + 1) - snap(i), 5); }
    order.forEach((b, j) => { const r = i === j ? { x: 1 } : cellOf(a, b); g.fillStyle = r.x == null ? P('rule') : ramp(r.x); g.fillRect(snap(j), snap(i), snap(j + 1) - snap(j), snap(i + 1) - snap(i)); });
  });
  const rc = $('#ramp').getContext('2d'); for (let i = 0; i < 200; i++) { rc.fillStyle = ramp(i / 199); rc.fillRect(i, 0, 1, 10); }
  drawCross(); partyTable();
}
const cellOf = (a, b) => M.v.get(Math.min(a, b) * 1000 + Math.max(a, b));
function drawCross(h) {
  if (!M) return;
  const k = M.order.indexOf(state.mp), { o, cell, n } = M, box = (s, c, w) => `<div style="position:absolute;${s};border:${w}px solid ${c}"></div>`;
  let s = '';
  if (k >= 0) s += box(`left:0;width:${o + n * cell}px;top:${o + k * cell - 2}px;height:${cell + 4}px`, 'var(--signal)', 2);
  if (h) s += box(`left:0;width:${o + n * cell}px;top:${o + h.i * cell - 1}px;height:${cell + 2}px`, 'var(--ink)', 1) + box(`top:0;height:${o + n * cell}px;left:${o + h.j * cell - 1}px;width:${cell + 2}px`, 'var(--ink)', 1);
  $('#cross').innerHTML = s;
  const p = state.phase, who = m => `<p>${mdot(look[m][p])}${esc(D.mps[m].name)}</p>`;
  if (h && h.i !== h.j) { const a = M.order[h.i], b = M.order[h.j], r = cellOf(a, b); $('#pair').innerHTML = `<div class="v">${pct(r.x)}</div>${who(a)}${who(b)}<p class="muted">${r.x == null ? T.fewCommon : T.common(r.same, r.n)}</p>`; }
  else $('#pair').innerHTML = k >= 0 ? `<p>${mdot(look[state.mp][p])}${esc(D.mps[state.mp].name)}</p><p class="muted">${T.pairHint}</p>` : `<p class="muted">${T.pairNone(esc(D.mps[state.mp].name))}</p>`;
}
{
  const cv = $('#matrix'), hit = e => { const r = cv.getBoundingClientRect(), j = Math.floor((e.clientX - r.left - M.o) / M.cell), i = Math.floor((e.clientY - r.top - M.o) / M.cell); return i >= 0 && j >= 0 && i < M.n && j < M.n ? { i, j } : null; };
  cv.addEventListener('pointermove', e => drawCross(hit(e)));
  cv.addEventListener('pointerleave', () => drawCross());
  cv.addEventListener('click', e => { const h = hit(e); if (!h) return; if (e.pointerType !== 'touch') pick(M.order[h.i]); drawCross(h); });
}
function partyTable() {
  const p = state.phase, qs = D.parties.filter(q => M.order.some(m => seats[m][p] === q)), acc = {};
  M.v.forEach((r, k) => { if (r.x == null) return; const a = seats[Math.floor(k / 1000)][p], b = seats[k % 1000][p]; for (const key of new Set([a + b, b + a])) (acc[key] ||= []).push(r.x); });
  $('#party-table').innerHTML = `<table><thead><tr><th></th>${qs.map(q => `<th title="${T.party[q][1]}">${dot(q)}</th>`).join('')}</tr></thead><tbody>${qs.map(a => `<tr><th>${T.party[a][0]}</th>${qs.map(b => `<td>${acc[a + b] ? (mean(acc[a + b]) * 100).toFixed(0) : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
const MIN_MATRIX = 60;                                                   // fewer votes than this leaves the matrix full of holes
const placed = filled.filter(p => D.phases[p].order.length && D.phases[p].read >= MIN_MATRIX);
if (!placed.includes(state.phase)) state.phase = placed[placed.length - 1];
const drawPhases = () => { $('#mphase').innerHTML = D.phases.map((ph, p) => `<button type="button" data-p="${p}" aria-pressed="${p === state.phase}"${placed.includes(p) ? '' : ` disabled title="${T.fetched(ph.read, ph.listed)}"`}>${esc(pname(p))}${placed.includes(p) ? '' : T.tooFew}</button>`).join(''); };
seg($('#mphase'), d => { state.phase = +d.p; drawMatrix(); });
seg($('#msort'), d => { state.sort = d.s; drawMatrix(); });

/* ---------- 3. issues ---------- */
const COLS = [['I', 'opposition'], ['EKRE', 'opposition'], ['KESK', 'opposition'], ['SDE', 'opposition'], ['SDE', 'coalition'], ['E200', 'coalition']].filter(([f, r]) => D.cells.some(c => c.f === f && c.role === r));
const cellAt = (f, r, t) => D.cells.findIndex(c => c.f === f && c.role === r && c.t === t);
const clear = c => (c.lo > 0 || c.hi < 0) && Math.abs(c.dev) >= .02;
const tname = t => T.topic[t] || T.themes[t];
function drawTopics() {
  const el = $('#topics');
  if (!COLS.length) { el.innerHTML = `<p>${T.notYet}</p>`; return; }
  const span = Math.min(.8, Math.ceil(Math.max(...D.cells.map(c => Math.max(Math.abs(c.dev) + .03, Math.min(.8, Math.max(Math.abs(c.lo), Math.abs(c.hi)))))) * 10) / 10), X = d => 50 + Math.max(-1, Math.min(1, d / span)) * 48;
  el.style.gridTemplateColumns = `214px repeat(${COLS.length},minmax(110px,1fr))`;
  let s = '<div></div>' + COLS.map(([f, r]) => `<div class="colhead"><b>${dot(f)}${T.party[f][0]}</b><span class="s">${r === 'coalition' ? T.inGov : T.inOpp}</span></div>`).join('');
  s += '<div class="lab" style="height:26px"></div>' + COLS.map(() => `<div class="axis"><span style="left:${X(-span)}%;transform:none">−${span * 100}</span><span style="left:50%">0</span><span style="left:${X(span)}%;transform:translateX(-100%)">+${span * 100}</span></div>`).join('');
  const block = keys => keys.filter(t => COLS.some(([f, r]) => cellAt(f, r, t) >= 0)).map(t => `<div class="lab">${tname(t)}</div>` + COLS.map(([f, r]) => {
    const i = cellAt(f, r, t), c = D.cells[i];
    return `<div class="cellbox"><div class="zero"></div>${c ? `<button type="button" data-i="${i}" class="${clear(c) ? '' : 'weak'}" style="--c:${colour(f)}" aria-pressed="${state.cell === i}" aria-label="${T.aria.cell(T.party[f][1], tname(t), pp(c.dev), c.bills)}"><i class="iv" style="left:${X(c.lo)}%;width:${X(c.hi) - X(c.lo)}%"></i><i class="pt" style="left:${X(c.dev)}%"></i></button>` : ''}</div>`;
  }).join('')).join('');
  const strength = t => Math.max(0, ...D.cells.filter(c => c.t === t && clear(c)).map(c => Math.abs(c.dev)));
  s += block(TOPICS.slice().sort((a, b) => strength(b) - strength(a)));
  s += `<div class="group">${T.cut}</div>` + block(THEMES.slice().sort((a, b) => strength(b) - strength(a)));
  el.innerHTML = s;
}
tips($('#topics'), 'button', b => { const c = D.cells[b.dataset.i]; return `<b>${T.party[c.f][1]}: ${tname(c.t)}</b>${T.cellTip(pp(c.dev), pp(c.lo), pp(c.hi), pct(c.raw), c.bills)}`; });
$('#topics').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state.cell = state.cell === +b.dataset.i ? null : +b.dataset.i; $$('#topics button').forEach(k => k.setAttribute('aria-pressed', +k.dataset.i === state.cell)); drawCell(); });
const billLink = b => { const [t, mark, , , , , u] = D.bills[b]; return `<a href="https://www.riigikogu.ee/tegevus/eelnoud/eelnou/${u}" target="_blank" rel="noopener" lang="et">${esc(t)}</a>${mark ? ` <span class="num">${mark}</span>` : ''}`; };
function drawCell() {
  const c = D.cells[state.cell], el = $('#topic-detail');
  if (!c) { el.innerHTML = ''; return; }
  el.innerHTML = `<h3>${T.party[c.f][1]}: ${tname(c.t)}</h3><p>${T.cellText(Math.abs(c.dev * 100).toFixed(0), c.dev > 0, pp(c.lo), pp(c.hi), c.bills, clear(c))}</p><ul class="bills">${c.top.map(([b, d]) => `<li><span>${billLink(b)}</span><span class="r">${T.points(pp(d))}</span><small>${esc(D.bills[b][5].join(', '))}</small></li>`).join('')}</ul>`;
}
const best = D.cells.map((c, i) => [c, i]).filter(([c]) => clear(c) && c.role === 'opposition' && TOPICS.includes(c.t)).sort((a, b) => Math.min(Math.abs(b[0].lo), Math.abs(b[0].hi)) - Math.min(Math.abs(a[0].lo), Math.abs(a[0].hi)))[0];
if (best) state.cell = best[1];
function issueWords() {
  const c = best?.[0];
  $('#issues-lede').textContent = T.issues(c && { party: (lang === 'en' && (c.f === 'SDE' || c.f === 'KESK') ? 'the ' : '') + T.party[c.f][1], topic: tname(c.t), n: Math.abs(c.dev * 100).toFixed(0), closer: c.dev > 0 });
  $('#topic-table').innerHTML = `<table><thead><tr>${T.topicHead.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${D.cells.map(c => `<tr><td class="t">${T.party[c.f][1]}, ${c.role === 'coalition' ? T.inGov : T.inOpp}</td><td class="t">${tname(c.t)}</td><td>${pp(c.dev)}</td><td>${T.to(pp(c.lo), pp(c.hi))}</td><td>${pct(c.raw)}</td><td>${c.bills}</td></tr>`).join('')}</tbody></table>`;
}

/* ---------- 4. breaks ---------- */
const excess = p => p.breaks - p.expected;
const ranked = D.personal.filter(p => p.breaks > 1).sort((a, b) => excess(b) - excess(a));
const T0 = +new Date(D.votes[0][2]), T1 = +new Date(D.votes[NV - 1][2]), TX = d => 1 + (+new Date(d) - T0) / (T1 - T0) * 98;
const breakText = ([m, v, q, x]) => {
  const [, b, d, desc] = D.votes[v];
  return `<b>${b < 0 ? esc(desc) : esc(D.bills[b][0])}</b><span>${b < 0 ? '' : esc(desc) + ', '}${day(d)}</span>${T.breakTip(T.cast[D.mps[m].v[v]], q ? pct(q) : '', x)}`;
};
function drawRebels() {
  const rows = ranked.slice(0, 16), extra = ranked.find(p => p.mp === state.mp);
  if (extra && !rows.includes(extra)) rows.push(extra);
  const marks = filled.map(p => `<u style="left:${TX(D.votes[votesIn[p][0]][2])}%"></u>`).join('');
  $('#rebels').innerHTML = `<div class="r top"><span></span><div class="track">${filled.map(p => `<span style="left:${TX(D.votes[votesIn[p][0]][2])}%">${esc(pname(p))}</span>`).join('')}</div><div class="tot">${T.breaks}</div></div>` + rows.map(p => {
    const ps = [...new Set(D.breaks.filter(b => b[0] === p.mp).map(b => partyAt(p.mp, b[1])))];
    return `<div class="r${p.mp === state.mp ? ' on' : ''}"><button type="button" data-m="${p.mp}">${dot(ps[ps.length - 1])}${esc(D.mps[p.mp].name)}</button><div class="track">${marks}${D.breaks.map((b, i) => b[0] === p.mp ? `<button type="button" data-b="${i}" data-m="${p.mp}" class="${b[3] ? 'x' : ''}" style="left:${TX(D.votes[b[1]][2])}%;--c:${colour(partyAt(p.mp, b[1]))}" aria-label="${esc(D.votes[b[1]][1] < 0 ? D.votes[b[1]][3] : D.bills[D.votes[b[1]][1]][0])}"></button>` : '').join('')}</div><div class="tot">${T.of(p.breaks, p.n)}<small>${T.expected(num(p.expected, 1))}</small></div></div>`;
  }).join('');
}
tips($('#rebels'), '[data-b]', b => breakText(D.breaks[b.dataset.b]));
$('#rebels').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) pick(+b.dataset.m, true); });
function breakWords() {
  const n = D.personal.reduce((s, p) => s + p.n, 0), k = D.breaks.length, never = D.personal.filter(p => !p.breaks && p.n >= 50).length, some = D.personal.filter(p => p.n >= 50).length;
  const areas = {}; D.breaks.forEach(b => { const a = D.votes[b[1]][1] >= 0 && D.bills[D.votes[b[1]][1]][2]; if (a) areas[a] = (areas[a] || 0) + 1 - b[2]; });
  const top = Object.keys(areas).sort((a, b) => areas[b] - areas[a])[0];
  $('#breaks-lede').textContent = T.breaksLede(big(k), big(n), pct(k / n, 1), never, some, top && tname(top));
}

/* ---------- 5. member ---------- */
function drawMember() {
  const m = state.mp, name = D.mps[m].name, all = [...Array(NV).keys()].filter(v => partyAt(m, v)), runs = [];
  for (const v of all) { const q = partyAt(m, v), party = q === 'NONE' ? joined(m, D.votes[v][2]) : null, r = runs[runs.length - 1]; if (r && r.q === q && r.party === party) { r.n++; r.b = v; } else runs.push({ q, party, n: 1, a: v, b: v }); }
  const per = D.personal.find(p => p.mp === m), mine = D.breaks.filter(b => b[0] === m), cast = all.filter(v => S[m][v]).length;
  // Bridges: agreement with someone, minus how often this member's own colleagues made the same choice as that person.
  const col = new Map(), colleagues = v => { if (!col.has(v)) { const q = partyAt(m, v), a = [0, 0]; if (q !== 'NONE') for (let o = 0; o < NM; o++) if (o !== m && S[o][v] && partyAt(o, v) === q) a[S[o][v] > 0 ? 1 : 0]++; col.set(v, a); } return col.get(v); };
  const side = (o, v) => { const c = D.phases[D.votes[v][0]].coalition; return c.includes(partyAt(o, v)); };
  const rel = D.mps.map((_, o) => {
    if (o === m) return null;
    let n = 0, same = 0, xn = 0, xs = 0, exp = 0;
    for (const v of all) { const s = S[m][v] * S[o][v]; if (!s) continue; n++; same += s > 0; if (side(m, v) !== side(o, v)) { const [no, yes] = colleagues(v), t = no + yes; if (t >= 4) { xn++; xs += s > 0; exp += (S[o][v] > 0 ? yes : no) / t; } } }
    return { o, n, same, x: same / n, xn, xs, exp, plus: xs - exp };
  }).filter(r => r && r.n >= Math.max(20, cast * .25));
  const row = (r, a, b) => `<li>${mdot(now[r.o])}<button type="button" data-m="${r.o}">${esc(D.mps[r.o].name)}</button><span class="r">${a}<br><small>${b}</small></span></li>`;
  const near = rel.slice().sort((a, b) => b.x - a.x).slice(0, 6), far = rel.slice().sort((a, b) => a.x - b.x).slice(0, 6), bridges = rel.filter(r => r.xn >= 20 && r.plus >= 1).sort((a, b) => b.plus - a.plus).slice(0, 6);
  const parts = filled.filter(p => gov[state.weight][m][p]).map(p => [pct(gov[state.weight][m][p].x), pname(p)]);
  const text = T.memberText(cast, all.length, parts, per?.breaks, per && num(per.expected, 1));
  $('#member').innerHTML = `<div class="name"><h2>${esc(name)}</h2><p>${esc(text)}</p></div>
    <div class="strip" aria-hidden="true">${runs.map(r => `<i style="flex:${r.n};--c:${colour(r.q)}${r.party ? `;--r:${colour(r.party)}` : ''}"></i>`).join('')}</div>
    <div class="strip-key">${runs.map(r => `<span>${mdot(r)}${standing(r)}, ${day(D.votes[r.a][2])} – ${day(D.votes[r.b][2])}</span>`).join('')}</div>
    <div class="mgrid">
      <div><h3>${T.like[0]}</h3><p>${T.like[1]}</p><ul class="near">${near.map(r => row(r, pct(r.x), `${r.same}/${r.n}`)).join('')}</ul></div>
      <div><h3>${T.bridges[0]}</h3><p>${T.bridges[1](esc(name))}</p>${bridges.length ? `<ul class="near">${bridges.map(r => row(r, T.bridgeVotes(num(r.plus, 1)), T.bridgeExp(r.xs, r.xn, num(r.exp, 1)))).join('')}</ul>` : `<p>${latest[m] === 'NONE' && !per ? T.needsParty : T.noBridge}</p>`}</div>
      <div><h3>${T.unlike[0]}</h3><p>${T.unlike[1]}</p><ul class="near">${far.map(r => row(r, pct(r.x), `${r.same}/${r.n}`)).join('')}</ul></div>
    </div>
    ${mine.length ? `<div class="mbreaks"><h3>${T.against}</h3><ul class="bills">${mine.slice().sort((a, b) => a[2] - b[2] || b[1] - a[1]).slice(0, 12).map(b => { const [, bi, d, desc] = D.votes[b[1]]; return `<li><span>${bi < 0 ? esc(desc) : billLink(bi)}</span><span class="r">${T.cast[D.mps[m].v[b[1]]]}</span><small>${bi < 0 ? '' : `<span lang="et">${esc(desc)}</span>, `}${day(d)}. ${b[2] ? T.someDid(pct(b[2])) : T.noneDid}${b[3] ? T.sideDid : T.sideNot}</small></li>`; }).join('')}</ul>${mine.length > 12 ? `<p class="partial">${T.loneliest(mine.length)}</p>` : ''}</div>` : ''}`;
}
$('#member').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) pick(+b.dataset.m, true); });

/* ---------- search ---------- */
{
  const inp = $('#who'), list = $('#wholist'), plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  let at = 0, found = [];
  const paint = () => { list.innerHTML = found.map((m, i) => `<li role="option" id="w${m}" data-m="${m}" aria-selected="${i === at}">${mdot(now[m])}${esc(D.mps[m].name)}<small>${standing(now[m], 0)}</small></li>`).join('') || `<li>${T.noMatch}</li>`; inp.setAttribute('aria-activedescendant', found.length ? 'w' + found[at] : ''); list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); };
  const open = q => { found = D.mps.map((_, m) => m).filter(m => !q || plain(D.mps[m].name).includes(plain(q))); at = Math.max(0, q ? 0 : found.indexOf(state.mp)); list.hidden = false; inp.setAttribute('aria-expanded', true); paint(); };
  const close = () => { list.hidden = true; inp.setAttribute('aria-expanded', false); inp.removeAttribute('aria-activedescendant'); inp.value = D.mps[state.mp].name; };
  inp.addEventListener('focus', () => { inp.select(); open(''); });
  inp.addEventListener('input', () => open(inp.value.trim()));
  inp.addEventListener('blur', () => setTimeout(close, 120));
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.hidden) return open(''); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % (found.length || 1); paint(); }
    else if (e.key === 'Enter' && found.length && !list.hidden) { pick(found[at]); close(); }
    else if (e.key === 'Escape') close();
  });
  list.addEventListener('pointerdown', e => { e.preventDefault(); const l = e.target.closest('[data-m]'); if (l) { pick(+l.dataset.m); inp.blur(); } });
}

/* ---------- words and numbers ---------- */
function words() {
  const read = D.phases.reduce((s, p) => s + p.read, 0), listed = D.phases.reduce((s, p) => s + p.listed, 0), sorted = D.bills.filter(b => b[2]).length;
  document.documentElement.lang = lang; document.title = T.title;
  $$('[data-t]').forEach(e => { e.innerHTML = T.html[e.dataset.t]; });
  for (const id of ['keys', 'weight', 'mphase', 'msort', 'wholist', 'matrix']) $('#' + id).setAttribute('aria-label', T.aria[id]);
  const b = $('#lang'); b.textContent = T.other; b.title = T.otherLabel; b.lang = lang === 'et' ? 'en' : 'et'; b.setAttribute('aria-label', T.otherLabel);
  $('#counts').innerHTML = [[big(read), T.counts[0]], [D.bills.length, T.counts[1]], [NM, T.counts[2]]].map(([n, t]) => `<div><dt>${t}</dt><dd>${n}</dd></div>`).join('') + (read < listed * .98 ? `<div class="partial">${T.sample(big(listed))}</div>` : '');
  $('#method-text').innerHTML = T.method({ from: day(D.votes[0][2]), to: day(D.votes[NV - 1][2]), sorted, bills: D.bills.length, secret: D.phases.reduce((n, p) => n + p.secret, 0) }).map(([h, t]) => `<p><b>${h}</b> ${t}</p>`).join('');
  $('#foot').textContent = T.foot(day(D.votes[NV - 1][2]));
}
function themeWords() {                                                // the CVI switch labels itself in English
  const m = ['auto', 'light', 'dark'], b = $('[data-theme-switch]');
  b.title = T.theme.tip(T.theme[StruveTheme.mode], T.theme[m[(m.indexOf(StruveTheme.mode) + 1) % 3]]); b.setAttribute('aria-label', b.title);
}

/* ---------- draw ---------- */
const mark = StruveMark.live(), logo = { ink: 'var(--ink)', slate: 'var(--slate)', signal: '#E8590C', paper: 'var(--bg)' };
$$('[data-mark]').forEach(e => { e.innerHTML = StruveMark.svg(mark, { height: +e.dataset.mark, colours: logo }); });
$('#who').value = D.mps[state.mp].name;
function drawAll() { words(); themeWords(); drawKeys(); lede(); drawSwarm(true); swarmTable(); drawPhases(); drawMatrix(); drawTopics(); issueWords(); drawCell(); drawRebels(); breakWords(); drawMember(); }
drawAll();
$('#lang').addEventListener('click', () => {
  lang = lang === 'et' ? 'en' : 'et'; T = TEXT[lang];
  try { localStorage.setItem('riigikogu-lang', lang); } catch {}
  hideTip(); drawAll();
});
addEventListener('struve:theme', () => { drawMatrix(); themeWords(); });
addEventListener('hashchange', () => { if (fromHash() >= 0) pick(fromHash()); });
let wait; new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => { if ($('#swarm').clientWidth !== W.w) { drawSwarm(true); drawMatrix(); } }, 80); }).observe($('#swarm'));
