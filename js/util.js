// Small shared helpers: element builder, product colours, motion preference.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : String(k));
  return el;
}

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const pad = n => String(n).padStart(2, '0');

/* ---------- colours ---------- */
const CREAM = [251, 233, 211];
const colorCache = new Map();
// the item's own colour, from its thumbnail: average of the pixels that differ from the background
export function quickColor(src) {
  if (colorCache.has(src)) return colorCache.get(src);
  const job = new Promise(res => {
    const im = new Image();
    im.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 32;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 32, 32);
        const d = x.getImageData(0, 0, 32, 32).data, bg = [d[0], d[1], d[2]];
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) {
          const diff = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
          const sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
          if (diff > 40) { const w = 1 + sat / 40; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w; }
        }
        res(n ? [r / n, g / n, b / n] : [240, 214, 196]);
      } catch (_) { res([240, 214, 196]); }
    };
    im.onerror = () => res([240, 214, 196]);
    im.src = src;
  });
  colorCache.set(src, job); return job;
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = c => `rgb(${c.map(v => Math.round(v)).join(' ')})`;
// a milky pastel version of the item colour for big backgrounds, plus a slightly deeper tone and a soft tint
export function palette(c) {
  // pull very dark or very grey colours toward a warm pink so nothing turns muddy
  const max = Math.max(...c), min = Math.min(...c);
  let base = c; if (max - min < 25) base = mix(c, [246, 196, 196], 0.35);
  if (max < 150) base = mix(base, [240, 200, 180], 0.4);
  return {
    bg: css(mix(base, [255, 248, 240], 0.66)),
    soft: css(mix(base, [255, 250, 244], 0.78)),
    deep: css(mix(base, [120, 84, 70], 0.28)),
    ink: css(mix(base, [74, 59, 51], 0.82)),
  };
}
export { CREAM };
