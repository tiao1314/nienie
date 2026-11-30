// The shopping bag: item counts and a total, kept in localStorage, a drawer, and items that fly to the bag chip.
import { byId, money } from './data.js';
import { h, $, reduced } from './util.js';
import { pop, click } from './audio.js';

const KEY = 'nn-bag';
let items = {};
try { items = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) { items = {}; }
for (const id of Object.keys(items)) if (!byId(id) || !(items[id] > 0)) delete items[id];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (_) {} };
const count = () => Object.values(items).reduce((a, b) => a + b, 0);

let openItem = () => {};
export function initCart({ onOpenItem }) {
  openItem = onOpenItem;
  $('#bag-chip').addEventListener('click', openDrawer);
  $('#drawer-close').addEventListener('click', closeDrawer);
  $('#drawer-scrim').addEventListener('click', closeDrawer);
  addEventListener('keydown', e => { if (e.key === 'Escape' && $('#drawer').classList.contains('open')) { e.stopImmediatePropagation(); closeDrawer(); } }, true);
  render(false);
}

export function addToBag(id, fromEl, n = 1) {
  items[id] = (items[id] || 0) + n; save();
  pop(0, 1.1);
  if (fromEl) fly(fromEl, id); else render(true);
}

function set(id, q) { if (q <= 0) delete items[id]; else items[id] = q; save(); click(0, 0.6); render(false); }

function render(bump) {
  const n = count(), badge = $('#bag-count');
  badge.textContent = n; badge.hidden = n === 0;
  $('#bag-chip').setAttribute('aria-label', `购物袋 Bag, ${n} item${n === 1 ? '' : 's'}`);
  if (bump && !reduced()) { badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump'); const chip = $('#bag-chip'); chip.classList.remove('wiggle'); void chip.offsetWidth; chip.classList.add('wiggle'); }
  const list = $('#drawer-list'); list.replaceChildren();
  const ids = Object.keys(items);
  const sum = ids.reduce((a, id) => a + byId(id).price * items[id], 0);
  $('#drawer-total').textContent = n ? `共 ${n} 件 · ${n} item${n === 1 ? '' : 's'} · 合计 Total ${money(sum)}` : '';
  if (!ids.length) {
    list.append(h('li', { class: 'empty' }, h('span', { class: 'empty-blob', 'aria-hidden': 'true' }), h('b', {}, '袋子还是空的'), h('span', {}, 'Your bag is empty. Go squish something!')));
    return;
  }
  for (const id of ids) {
    const p = byId(id);
    list.append(h('li', { class: 'line' },
      h('button', { class: 'line-thumb', 'aria-label': `看详情 ${p.zh}`, onclick: () => { closeDrawer(); openItem(id); } }, h('img', { src: p.thumb, alt: '', loading: 'lazy' })),
      h('div', { class: 'line-txt' }, h('b', {}, p.zh), h('span', {}, p.en), h('small', {}, items[id] > 1 ? `${money(p.price)} × ${items[id]} = ${money(p.price * items[id])}` : money(p.price))),
      h('div', { class: 'stepper' },
        h('button', { 'aria-label': '减少 Fewer', onclick: () => set(id, items[id] - 1) }, '−'),
        h('output', { 'aria-live': 'polite' }, items[id]),
        h('button', { 'aria-label': '增加 More', onclick: () => set(id, items[id] + 1) }, '+')),
      h('button', { class: 'line-x', 'aria-label': `移除 Remove ${p.zh}`, onclick: () => set(id, 0) }, '×')));
  }
}

function fly(fromEl, id) {
  const chip = $('#bag-chip');
  const a = fromEl.getBoundingClientRect(), b = chip.getBoundingClientRect();
  if (reduced() || !a.width) { render(true); return; }
  const s = Math.min(a.width, a.height, 120);
  const g = h('img', { class: 'flyer', src: byId(id).thumb, alt: '' });
  Object.assign(g.style, { left: `${a.left + a.width / 2 - s / 2}px`, top: `${a.top + a.height / 2 - s / 2}px`, width: `${s}px`, height: `${s}px` });
  document.body.append(g);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const end = 26 / s;
  const anim = g.animate([
    { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 },
    { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 90}px) scale(${(1 + end) / 2}) rotate(-12deg)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${dx}px, ${dy}px) scale(${end}) rotate(8deg)`, opacity: 0.6 },
  ], { duration: 760, easing: 'cubic-bezier(.45,.05,.35,1)' });
  anim.onfinish = () => { g.remove(); render(true); pop(0, 1.5); };
}

let lastFocus = null;
export function openDrawer() {
  lastFocus = document.activeElement;
  const d = $('#drawer'); d.hidden = false; $('#drawer-scrim').hidden = false;
  requestAnimationFrame(() => { d.classList.add('open'); $('#drawer-scrim').classList.add('open'); });
  document.documentElement.classList.add('locked');
  setTimeout(() => $('#drawer-close').focus(), 50);
}
export function closeDrawer() {
  const d = $('#drawer'); if (!d.classList.contains('open')) return;
  d.classList.remove('open'); $('#drawer-scrim').classList.remove('open');
  if (!$('#sheet').classList.contains('open')) document.documentElement.classList.remove('locked');
  setTimeout(() => { if (!d.classList.contains('open')) { d.hidden = true; $('#drawer-scrim').hidden = true; } }, 420);
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
