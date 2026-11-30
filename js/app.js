// Wires the page together: nav, sound toggle, hash routing for the item page (#/p/NN), and each section.
import { initHero, heroSquishy } from './hero.js';
import { initShop } from './shop.js';
import { initItem, openItem, closeItem, isOpen } from './item.js';
import { initMystery } from './mystery.js';
import { initCart, closeDrawer } from './cart.js';
import { sound, setSound, click } from './audio.js';
import { $, $$ } from './util.js';

const BASE_TITLE = document.title;
let pushed = false;          // whether the item page added a history entry we can go back over

function go(id) {
  const target = `#/p/${id}`;
  if (location.hash === target) return;
  if (isOpen()) history.replaceState(null, '', target); else { history.pushState(null, '', target); pushed = true; }
  route();
}
function close() {
  if (pushed) { pushed = false; history.back(); return; }
  history.replaceState(null, '', location.pathname + location.search);
  route();
}
function route() {
  const m = location.hash.match(/^#\/p\/(\d{2})$/);
  if (m && byIdOk(m[1])) { closeDrawer(); openItem(m[1]); }
  else { if (isOpen()) closeItem(); document.title = BASE_TITLE; if (!m) pushed = false; }
}
let byIdOk = () => true;

async function main() {
  const { byId } = await import('./data.js');
  byIdOk = id => !!byId(id);
  initCart({ onOpenItem: go });
  initHero({ onDetails: go });
  initShop({ onOpen: go });
  initMystery({ onOpen: go });
  initItem({ onClose: close, onNav: go, heroSq: heroSquishy });
  addEventListener('popstate', () => { pushed = false; route(); });
  addEventListener('hashchange', route);
  addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) close(); });
  route();

  // sound toggle
  const snd = $('#sound');
  const paint = () => { snd.setAttribute('aria-pressed', sound.on ? 'true' : 'false'); snd.classList.toggle('off', !sound.on); snd.setAttribute('aria-label', sound.on ? '声音开 Sound on' : '声音关 Sound off'); };
  snd.addEventListener('click', () => { setSound(!sound.on); paint(); click(0, 0.8); });
  paint();

  // nav links scroll smoothly (and close the item page if it is open)
  $$('[data-go]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const t = document.getElementById(a.dataset.go);
    const jump = () => t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (isOpen()) { close(); setTimeout(jump, 60); } else jump();
  }));
  // highlight the section in view
  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) $$('[data-go]').forEach(a => a.classList.toggle('here', a.dataset.go === en.target.id)); }), { rootMargin: '-45% 0px -50% 0px' });
  ['top', 'shop', 'mystery'].forEach(id => io.observe(document.getElementById(id)));
  document.documentElement.classList.add('ready');
}
main().catch(err => { console.error(err); document.documentElement.classList.add('ready'); });
