// The mystery bag (盲袋): a pastel foil pouch you tear open along the strip; three items bounce out, one rare.
import { PRODUCTS } from './data.js';
import { h, $, reduced } from './util.js';
import { tear, pop, crackle } from './audio.js';
import { addToBag } from './cart.js';

const FOILS = [
  ['#ffd3e4', '#e5d9ff', '#cfeeff', '#ffe9c7'],
  ['#d9f5e6', '#fff1c4', '#ffd6e0', '#d7e6ff'],
  ['#e8dcff', '#ffd8ec', '#fff0cf', '#d4f3f0'],
  ['#fff0c2', '#ffd5d0', '#e4d9ff', '#d0f0e4'],
];
let state = 'closed', progress = 0, picks = [], foilN = 0, openItem = () => {};

export function initMystery({ onOpen }) {
  openItem = onOpen;
  const strip = $('#tear'), foil = $('#foil');
  let drag = null, lastSound = 0;
  strip.addEventListener('pointerdown', e => {
    if (state !== 'closed') return;
    drag = { x0: e.clientX, moved: false }; try { strip.setPointerCapture(e.pointerId); } catch (_) {}
    foil.classList.add('gripped');
  });
  strip.addEventListener('pointermove', e => {
    if (!drag || state !== 'closed') return;
    const b = strip.getBoundingClientRect();
    const p = Math.max(progress, Math.min(1, (e.clientX - b.left) / b.width));
    if (Math.abs(e.clientX - drag.x0) > 6) drag.moved = true;
    if (p > progress + 0.004) {
      const now = performance.now();
      if (now - lastSound > 28) { tear(0.5 + (p - progress) * 12); lastSound = now; }
      setProgress(p);
    }
    if (progress >= 0.9) { drag = null; open(); }
  });
  const end = () => { if (!drag) return; const tapped = !drag.moved; drag = null; foil.classList.remove('gripped');
    if (state === 'closed' && tapped && progress < 0.05) autoTear(); };
  strip.addEventListener('pointerup', end); strip.addEventListener('pointercancel', () => { drag = null; foil.classList.remove('gripped'); });
  strip.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && state === 'closed') { e.preventDefault(); autoTear(); } });
  // the foil catches the light as the pointer moves over it
  foil.addEventListener('pointermove', e => { const b = foil.getBoundingClientRect(); foil.style.setProperty('--mx', ((e.clientX - b.left) / b.width).toFixed(3)); foil.style.setProperty('--my', ((e.clientY - b.top) / b.height).toFixed(3)); });
  $('#mb-again').addEventListener('click', reset);
  $('#mb-all').addEventListener('click', () => { [...$('#reveal').children].forEach((c, k) => setTimeout(() => addToBag(c.dataset.id, c.querySelector('.rv-img')), k * 140)); });
  paint();
}

function setProgress(p) { progress = p; const f = $('#foil'); f.style.setProperty('--p', p.toFixed(3)); f.classList.toggle('tearing', p > 0.02); }

function autoTear() {   // a tap or keyboard press tears it for you
  if (reduced()) { setProgress(1); open(); return; }
  let p = progress; const t = setInterval(() => { p += 0.06; tear(0.7); setProgress(Math.min(1, p)); if (p >= 0.92) { clearInterval(t); open(); } }, 34);
}

function paint() {
  const c = FOILS[foilN % FOILS.length], f = $('#foil');
  c.forEach((v, i) => f.style.setProperty(`--f${i}`, v));
}

function choose() {
  const pool = [...PRODUCTS], take = arr => arr.splice(Math.floor(Math.random() * arr.length), 1)[0];
  const cuties = pool.filter(p => p.fam === '萌物');
  const rare = cuties.length ? cuties[Math.floor(Math.random() * cuties.length)] : take(pool);
  pool.splice(pool.indexOf(rare), 1);
  const out = [take(pool), take(pool)];
  out.splice(Math.floor(Math.random() * 3), 0, rare);
  return out.map(p => ({ p, rare: p === rare }));
}

function open() {
  if (state !== 'closed') return;
  state = 'opening'; setProgress(1);
  const foil = $('#foil'), wrap = $('#mb-stage');
  foil.classList.remove('gripped'); foil.classList.add('torn');
  crackle(8, 0.2, 0.5); pop(0.05, 0.8);
  picks = choose();
  const row = $('#reveal'); row.replaceChildren();
  picks.forEach(({ p, rare }, k) => {
    const card = h('button', { class: `rv${rare ? ' rare' : ''}`, 'data-id': p.id, style: { '--k': k }, 'aria-label': `${rare ? '稀有 Rare: ' : ''}${p.zh} ${p.en}`, onclick: () => openItem(p.id) },
      rare ? h('span', { class: 'rv-tag' }, '✦ 稀有 Rare') : null,
      h('span', { class: 'rv-img' }, h('img', { src: p.thumb, alt: '' })),
      h('b', {}, p.zh), h('small', {}, p.en));
    row.append(card);
  });
  wrap.classList.add('opened');
  const delay = reduced() ? 0 : 520;
  picks.forEach((x, k) => setTimeout(() => {
    row.children[k].classList.add('out'); pop(0, x.rare ? 1.5 : 0.9 + k * 0.15);
    if (x.rare) setTimeout(() => crackle(10, 0.3, 0.35), 200);
  }, delay + k * (reduced() ? 0 : 380)));
  setTimeout(() => { state = 'open'; $('#mb-actions').classList.add('show'); $('#mb-hint').textContent = '点一下看详情 · Tap one to see it'; }, delay + 3 * 380);
}

function reset() {
  if (state === 'opening') return;
  const wrap = $('#mb-stage'), foil = $('#foil');
  $('#mb-actions').classList.remove('show');
  [...$('#reveal').children].forEach(c => c.classList.add('away'));
  setTimeout(() => {
    $('#reveal').replaceChildren(); wrap.classList.remove('opened');
    foilN++; paint(); setProgress(0); foil.classList.remove('torn');
    foil.classList.remove('drop'); void foil.offsetWidth; foil.classList.add('drop');
    state = 'closed'; $('#mb-hint').textContent = '沿着虚线拖动撕开 · Drag along the dotted line';
    pop(0, 0.7);
  }, reduced() ? 0 : 320);
}
