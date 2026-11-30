// The item page: a full-screen sheet over the page (#/p/NN), with its own squishy, created on first open.
import { PRODUCTS, FAMILIES, byId, money } from './data.js';
import { Squishy } from './squishy.js';
import { h, $, quickColor, palette } from './util.js';
import { addToBag } from './cart.js';

let sq = null, cur = null, lastFocus = null, onClose = () => {}, onNav = () => {}, heroSq = () => null;
const famEn = Object.fromEntries(FAMILIES.map(f => [f.id, f.en]));
const FEEL = [['crisp', '脆', 'Crisp'], ['soft', '软', 'Soft'], ['slow', '慢回弹', 'Slow-rise']];

export function initItem(opts) {
  ({ onClose, onNav, heroSq } = opts);
  $('#sheet-close').addEventListener('click', () => onClose());
  $('#sheet-prev').addEventListener('click', () => step(-1));
  $('#sheet-next').addEventListener('click', () => step(1));
  $('#sheet-add').addEventListener('click', () => addToBag(cur.id, $('#sheet-stage')));
  $('#sheet-fresh').addEventListener('click', () => { if (sq) { sq.reset(); sq.faceFront(); } });
  $('#sheet').addEventListener('keydown', e => {
    if (e.key === 'Tab') trap(e);
    if (e.key === 'ArrowLeft' && !e.target.closest('input')) step(-1);
    if (e.key === 'ArrowRight' && !e.target.closest('input')) step(1);
  });
}
function step(d) { const i = PRODUCTS.findIndex(p => p.id === cur.id); onNav(PRODUCTS[(i + d + PRODUCTS.length) % PRODUCTS.length].id); }

function trap(e) {
  const f = [...$('#sheet').querySelectorAll('button:not([hidden]), a[href]')].filter(el => el.offsetParent);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { f[f.length - 1].focus(); e.preventDefault(); }
  else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { f[0].focus(); e.preventDefault(); }
}

export const isOpen = () => $('#sheet').classList.contains('open');

export async function openItem(id) {
  const p = byId(id); if (!p) return false;
  const sheet = $('#sheet');
  if (!isOpen()) {
    lastFocus = document.activeElement;
    sheet.hidden = false; document.documentElement.classList.add('locked');
    requestAnimationFrame(() => sheet.classList.add('open'));
    const hs = heroSq(); if (hs) hs.paused = true;
    setTimeout(() => $('#sheet-close').focus({ preventScroll: true }), 60);
  }
  if (!sq) sq = new Squishy($('#sheet-stage'));
  cur = p; fill(p);
  $('#sheet-body').scrollTop = 0; sheet.scrollTop = 0;
  sq.set(p).catch(() => {});
  const pal = palette(await quickColor(p.thumb));
  if (cur !== p) return true;
  for (const [k, v] of Object.entries({ '--sheet': pal.bg, '--sheet-soft': pal.soft, '--sheet-deep': pal.deep, '--sheet-ink': pal.ink })) sheet.style.setProperty(k, v);
  return true;
}

export function closeItem() {
  const sheet = $('#sheet'); if (!isOpen()) return;
  sheet.classList.remove('open');
  if (!$('#drawer').classList.contains('open')) document.documentElement.classList.remove('locked');
  const hs = heroSq(); if (hs) hs.paused = false;
  setTimeout(() => { if (!sheet.classList.contains('open')) sheet.hidden = true; }, 480);
  if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
}

function fill(p) {
  $('#sheet-no').textContent = `No. ${p.id}`;
  $('#sheet-fam').textContent = `${p.fam} · ${famEn[p.fam]}`;
  const name = $('#sheet-name'); name.style.setProperty('--len', Math.max(4, [...p.zh].length)); name.replaceChildren(...[...p.zh].map((ch, k) => h('span', { style: { '--i': k } }, ch)));
  name.setAttribute('aria-label', p.zh);
  $('#sheet-en').textContent = p.en;
  $('#sheet-price').textContent = money(p.price);
  $('#sheet-desc').replaceChildren(
    h('p', { lang: 'zh' }, p.desc.zh[0], h('br'), p.desc.zh[1]),
    h('p', { lang: 'en', class: 'en' }, p.desc.en[0], ' ', p.desc.en[1]));
  $('#sheet-feel').replaceChildren(...FEEL.map(([k, zh, en]) => h('li', { style: { '--v': p.feel[k] } },
    h('span', { class: 'feel-lbl' }, h('b', {}, zh), ' ', en),
    h('span', { class: 'meter', role: 'meter', 'aria-valuemin': 1, 'aria-valuemax': 5, 'aria-valuenow': p.feel[k], 'aria-label': `${zh} ${en}` },
      ...[1, 2, 3, 4, 5].map(n => h('i', { class: n <= p.feel[k] ? 'on' : '', style: { '--n': n } }))))));
  const play = p.plain ? [
    ['按住它，看它软软地陷下去。', 'Press and hold to watch it sink in softly.'],
    ['拖动空白处，转一转看看。', 'Drag the empty space to turn it around.'],
    ['这款展示的是实拍照片。', 'This one is shown with a real photo.'],
  ] : [
    ['按住不放，脆皮只会在按过的地方裂开。', 'Press and hold: the wax shell cracks only where you press.'],
    ['碎蜡会掉下来，滑到袋子的低处。', 'Wax chips fall and slide to the low side of the bag.'],
    ['拖动空白处转一转，看看背面。', 'Drag the empty space to turn it and see the back.'],
    ['点「换个新的」，脆皮就回来了。', 'Tap "Fresh one" to get a brand-new wax shell.'],
  ];
  $('#sheet-play').replaceChildren(...play.map(([zh, en]) => h('li', {}, h('span', {}, zh), h('small', {}, en))));
  // licensed character items: the owner's photos, switchable
  const pics = $('#sheet-pics'); pics.replaceChildren();
  if (p.photos.length > 1 && p.plain) {
    p.photos.forEach((src, k) => pics.append(h('button', { class: k === 0 ? 'on' : '', 'aria-label': `照片 Photo ${k + 1}`,
      onclick: e => { [...pics.children].forEach(b => b.classList.remove('on')); e.currentTarget.classList.add('on'); sq.set({ ...p, id: `${p.id}-${k}`, front: src, back: undefined, plain: true }).catch(() => {}); } },
      h('img', { src, alt: '' }))));
  }
  pics.hidden = !pics.children.length;
  $('#sheet-plain').hidden = !p.plain;
  for (const el of [name, $('#sheet-en')]) { el.classList.remove('rise'); void el.offsetWidth; el.classList.add('rise'); }
  const meter = $('#sheet-feel'); meter.classList.remove('rise'); void meter.offsetWidth; meter.classList.add('rise');
  document.title = `${p.zh} · 捏捏 nienie`;
}
