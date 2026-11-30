// The shop grid: family chips, cards that fade up in a stagger and lean toward the pointer.
import { PRODUCTS, FAMILIES } from './data.js';
import { h, $, reduced, quickColor, palette } from './util.js';
import { addToBag } from './cart.js';
import { click } from './audio.js';

let fam = 'all', open = () => {};

export function initShop({ onOpen }) {
  open = onOpen;
  const chips = $('#chips');
  const counts = {}; PRODUCTS.forEach(p => counts[p.fam] = (counts[p.fam] || 0) + 1);
  const all = [{ id: 'all', zh: '全部', en: 'All', n: PRODUCTS.length }, ...FAMILIES.filter(f => counts[f.id]).map(f => ({ id: f.id, zh: f.id, en: f.en, n: counts[f.id] }))];
  for (const f of all) chips.append(h('button', { class: 'chip', 'aria-pressed': f.id === fam ? 'true' : 'false', 'data-f': f.id,
    onclick: () => { fam = f.id; click(0, 0.5); [...chips.children].forEach(c => c.setAttribute('aria-pressed', c.dataset.f === fam ? 'true' : 'false')); render(); } },
    h('b', {}, f.zh), h('span', {}, f.en), h('i', {}, f.n)));
  render();
}

const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { rootMargin: '0px 0px -8% 0px' }) : null;

function render() {
  const grid = $('#grid'); grid.replaceChildren();
  const list = PRODUCTS.filter(p => fam === 'all' || p.fam === fam);
  list.forEach((p, i) => {
    const thumb = h('div', { class: 'card-img' }, h('img', { src: p.thumb, alt: '', loading: 'lazy', decoding: 'async' }));
    const card = h('article', { class: 'card', style: { '--d': `${(i % 8) * 70}ms` } },
      h('a', { class: 'card-link', href: `#/p/${p.id}`, 'aria-label': `${p.zh} ${p.en}`, onclick: e => { e.preventDefault(); open(p.id); } },
        thumb,
        h('div', { class: 'card-txt' },
          h('span', { class: 'card-no' }, p.id),
          h('b', {}, p.zh), h('span', { class: 'card-en' }, p.en),
          h('span', { class: 'price' }, h('b', {}, '价格待定'), h('span', {}, 'Price soon')))),
      h('button', { class: 'plus', 'aria-label': `加入购物袋 Add ${p.zh} to bag`, onclick: e => { e.stopPropagation(); addToBag(p.id, thumb); const b = e.currentTarget; b.classList.remove('did'); void b.offsetWidth; b.classList.add('did'); },
        html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>' }));
    quickColor(p.thumb).then(c => { const pal = palette(c); card.style.setProperty('--card', pal.soft); card.style.setProperty('--card-deep', pal.deep); });
    if (!reduced() && matchMedia('(hover: hover) and (pointer: fine)').matches) tilt(card);
    grid.append(card);
    if (io && !reduced()) io.observe(card); else card.classList.add('in');
  });
}

function tilt(card) {
  card.addEventListener('pointermove', e => {
    const b = card.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
    card.style.setProperty('--rx', `${(-y * 7).toFixed(2)}deg`); card.style.setProperty('--ry', `${(x * 9).toFixed(2)}deg`);
  });
  card.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
}
