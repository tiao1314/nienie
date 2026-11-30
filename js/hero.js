// The hero: one big squishy on a full-bleed pastel taken from the product, moving between products.
import { PRODUCTS, FAMILIES, money } from './data.js';
import { Squishy, preload } from './squishy.js';
import { h, $, reduced, pad, quickColor, palette } from './util.js';
import { addToBag } from './cart.js';

let sq, idx = 0, busy = 0;
const famEn = Object.fromEntries(FAMILIES.map(f => [f.id, f.en]));

export function initHero({ onDetails }) {
  const stage = $('#hero-stage');
  sq = new Squishy(stage, { onPress: () => $('#hero').classList.add('pressed') });
  window.__heroSquishy = sq;

  const strip = $('#hero-strip');
  PRODUCTS.forEach((p, i) => strip.append(
    h('button', { class: 'dot', 'aria-label': `${p.zh} ${p.en}`, 'data-i': i, onclick: () => go(i) },
      h('img', { src: p.thumb, alt: '', loading: 'lazy', decoding: 'async' }))));

  $('#hero-prev').addEventListener('click', () => go(idx - 1));
  $('#hero-next').addEventListener('click', () => go(idx + 1));
  $('#hero-details').addEventListener('click', () => onDetails(PRODUCTS[idx].id));
  $('#hero-add').addEventListener('click', () => addToBag(PRODUCTS[idx].id, stage));
  $('#hero-fresh').addEventListener('click', () => { sq.reset(); sq.faceFront(); });
  addEventListener('keydown', e => {
    if (document.documentElement.classList.contains('locked')) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'ArrowLeft') { go(idx - 1); e.preventDefault(); }
    if (e.key === 'ArrowRight') { go(idx + 1); e.preventDefault(); }
  });
  // swipe left/right on the words area to change product (the stage itself is for squishing and turning)
  let sx = null, sy = 0;
  const copy = $('#hero-copy');
  copy.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') { sx = e.clientX; sy = e.clientY; } });
  copy.addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(idx + (dx < 0 ? 1 : -1)); });

  const start = PRODUCTS.findIndex(p => !p.plain && p.back) >= 0 ? PRODUCTS.findIndex(p => !p.plain && p.back) : 0;
  show(start, true);
}

export const heroSquishy = () => sq;
export const heroProduct = () => PRODUCTS[idx];

function go(i) { show((i + PRODUCTS.length) % PRODUCTS.length, false); }

async function show(i, first) {
  idx = i; const p = PRODUCTS[i], my = ++busy;
  const hero = $('#hero');
  hero.classList.remove('pressed');
  $('#hero-count').innerHTML = `<b>${p.id}</b><span>/ ${pad(34)}</span>`;
  $('#hero-fam').textContent = `${p.fam} · ${famEn[p.fam]}`;
  const name = $('#hero-name'); name.style.setProperty('--len', Math.max(4, [...p.zh].length)); name.replaceChildren(...[...p.zh].map((ch, k) => h('span', { style: { '--i': k } }, ch)));
  name.setAttribute('aria-label', p.zh);
  $('#hero-en').textContent = `${p.en} · ${money(p.price)}`;
  $('#hero-desc').textContent = p.desc.zh[0] + ' ' + p.desc.en[0];
  $('#hero-plain').hidden = !p.plain;
  for (const el of [name, $('#hero-en'), $('#hero-desc')]) { el.classList.remove('rise'); void el.offsetWidth; el.classList.add('rise'); }
  [...$('#hero-strip').children].forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-current', k === i ? 'true' : 'false'); });
  const on = $('#hero-strip').children[i];
  if (on && !first) { const s = $('#hero-strip'); s.scrollTo({ left: on.offsetLeft - s.clientWidth / 2 + on.offsetWidth / 2, behavior: reduced() ? 'auto' : 'smooth' }); }

  const colP = quickColor(p.thumb);
  sq.set(p).catch(() => {});
  const pal = palette(await colP); if (my !== busy) return;
  wash(pal, first);
  // cut out the neighbours while the page is idle, so the next press of an arrow is instant
  const idle = window.requestIdleCallback || (f => setTimeout(f, 400));
  [PRODUCTS[(i + 1) % PRODUCTS.length], PRODUCTS[(i - 1 + PRODUCTS.length) % PRODUCTS.length]]
    .forEach((q, k) => setTimeout(() => idle(() => { if (my === busy) preload(q); }, { timeout: 2500 }), 900 + k * 600));
}

// the new colour grows as a circle from behind the item
function wash(pal, instant) {
  const hero = $('#top'), root = document.documentElement;
  const apply = () => { root.style.setProperty('--hero', pal.bg); root.style.setProperty('--hero-deep', pal.deep); root.style.setProperty('--hero-soft', pal.soft); root.style.setProperty('--hero-ink', pal.ink);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = pal.bg; };
  if (instant || reduced()) { apply(); return; }
  const st = $('#hero-stage').getBoundingClientRect(), hb = hero.getBoundingClientRect();
  const x = st.left + st.width / 2 - hb.left, y = st.top + st.height / 2 - hb.top;
  const r = Math.hypot(Math.max(x, hb.width - x), Math.max(y, hb.height - y));
  const w = h('div', { class: 'wash', style: { background: pal.bg } });
  hero.querySelector('.wash-layer').append(w);
  const a = w.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${r}px at ${x}px ${y}px)` }],
    { duration: 950, easing: 'cubic-bezier(.22,.9,.25,1)', fill: 'forwards' });
  a.onfinish = () => { apply(); requestAnimationFrame(() => w.remove()); };
}
