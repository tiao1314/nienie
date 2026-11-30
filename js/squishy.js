// The squishy: a studio photo cut out along its real outline, puffed into a sealed pillow (front + back),
// that dents under the finger, turns to any angle, and sheds its wax shell only where it has been pressed.
import * as THREE from 'three';
import { click, crackle, squelch, buzz } from './audio.js';

const S = 512;                       // mask resolution
const cache = new Map();

/* ---------- cut the item (and its bag) out of the flat background ---------- */
function boxBlur(src, r, passes = 3) {   // three box passes each way: close to a gaussian (one pass: a plain box)
  // averages over the samples that are inside the image, so the border keeps its value
  // (dividing by the full window made every border pixel < 1 and the background flood never started)
  const a = new Float32Array(src), b = new Float32Array(S * S);
  const cnt = new Float32Array(S); for (let i = 0; i < S; i++) cnt[i] = Math.min(i + r, S - 1) - Math.max(i - r, 0) + 1;
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < S; y++) { let acc = 0; const o = y * S;
      for (let x = -r; x < S; x++) { const add = x + r; if (add < S) acc += a[o + add]; const sub = x - r - 1; if (sub >= 0) acc -= a[o + sub]; if (x >= 0) b[o + x] = acc / cnt[x]; } }
    for (let x = 0; x < S; x++) { let acc = 0;
      for (let y = -r; y < S; y++) { const add = y + r; if (add < S) acc += b[add * S + x]; const sub = y - r - 1; if (sub >= 0) acc -= b[sub * S + x]; if (y >= 0) a[y * S + x] = acc / cnt[y]; } }
  }
  return a;
}
function buildMask(img, plain, rect) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, S, S);
  const d = x.getImageData(0, 0, S, S).data;
  const bin = new Float32Array(S * S);
  let ok = false;
  if (!plain) {
    const bg = [0, 0, 0]; let n = 0;
    for (const [cx, cy] of [[3, 3], [S - 9, 3], [3, S - 9], [S - 9, S - 9]]) for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const k = ((cy + j) * S + cx + i) * 4; bg[0] += d[k]; bg[1] += d[k + 1]; bg[2] += d[k + 2]; n++; }
    bg[0] /= n; bg[1] /= n; bg[2] /= n;
    const isBg = new Uint8Array(S * S), shade = new Uint8Array(S * S);
    const R = new Float32Array(S * S), G = new Float32Array(S * S), B = new Float32Array(S * S), rough = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) {
      const r0 = d[i * 4], g0 = d[i * 4 + 1], b0 = d[i * 4 + 2]; R[i] = r0; G[i] = g0; B[i] = b0;
      rough[i] = Math.max(Math.abs(r0 - bg[0]), Math.abs(g0 - bg[1]), Math.abs(b0 - bg[2])) < 26 ? 1 : 0;
    }
    // the background is not perfectly flat (some images have a soft vignette): estimate it locally from
    // the pixels that roughly match it, then compare every pixel with its own local background
    const wr = new Float32Array(S * S), wg = new Float32Array(S * S), wb = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) { wr[i] = R[i] * rough[i]; wg[i] = G[i] * rough[i]; wb[i] = B[i] * rough[i]; }
    const W = boxBlur(rough, 24, 1), LR = boxBlur(wr, 24, 1), LG = boxBlur(wg, 24, 1), LB = boxBlur(wb, 24, 1);
    for (let i = 0; i < S * S; i++) {
      const w = W[i], lr = w > 0.02 ? LR[i] / w : bg[0], lg = w > 0.02 ? LG[i] / w : bg[1], lb = w > 0.02 ? LB[i] / w : bg[2];
      const r0 = R[i], g0 = G[i], b0 = B[i];
      isBg[i] = Math.max(Math.abs(r0 - lr), Math.abs(g0 - lg), Math.abs(b0 - lb)) < 13 ? 1 : 0;
      // could be a soft cast shadow: the background colour, darker and a little richer
      const k = (r0 + g0 + b0) / (lr + lg + lb);
      // (a shadow on cream turns warmer: blue drops faster than green; a pink or grey item does not)
      const dG = lg / lr - g0 / Math.max(r0, 1), dB = lb / lr - b0 / Math.max(r0, 1);
      shade[i] = k > 0.45 && k < 0.97 && dG > -0.02 && dG < 0.15 && dB > 0.015 && dB < 0.26 && dB > dG * 1.2 ? 1 : 0;
    }
    const sr = boxBlur(R, 1, 1), sg = boxBlur(G, 1, 1), sb = boxBlur(B, 1, 1);
    // flood the background in from the border. It passes through background that is clear for a few pixels around
    // (so it cannot leak through thin gaps in a clear bag), and through shadow only where the colour changes
    // smoothly from pixel to pixel (a shadow fades; the item's own edge is a step)
    const open = boxBlur(isBg, 9, 1), seen = new Uint8Array(S * S), stack = [];
    const smooth = (a, b) => Math.abs(sr[a] - sr[b]) + Math.abs(sg[a] - sg[b]) + Math.abs(sb[a] - sb[b]) < 10;
    for (let k = 0; k < S; k++) stack.push(k, k, S * (S - 1) + k, S * (S - 1) + k, k * S, k * S, k * S + S - 1, k * S + S - 1);
    while (stack.length) { const from = stack.pop(), i = stack.pop(); if (seen[i]) continue;
      if (!(open[i] >= 0.985 || (shade[i] && smooth(i, from)))) continue; seen[i] = 1;
      const px = i % S; if (px > 0) stack.push(i - 1, i); if (px < S - 1) stack.push(i + 1, i); if (i >= S) stack.push(i - S, i); if (i < S * (S - 1)) stack.push(i + S, i); }
    const near = boxBlur(seen, 9, 1);
    for (let i = 0; i < S * S; i++) bin[i] = (seen[i] || (isBg[i] && near[i] > 0.01)) ? 0 : 1;
    // close small gaps and nicks along the outline (crinkled clear wrap lets the background show through)
    const grow = boxBlur(bin, 28, 1); for (let i = 0; i < S * S; i++) grow[i] = grow[i] > 0.03 ? 1 : 0;
    const shrink = boxBlur(grow, 28, 1);
    for (let i = 0; i < S * S; i++) bin[i] = Math.max(bin[i], shrink[i] > 0.96 ? 1 : 0);
    // fill holes: background that the border cannot reach is inside the bag
    const out = new Uint8Array(S * S);
    for (let k = 0; k < S; k++) stack.push(k, S * (S - 1) + k, k * S, k * S + S - 1);
    while (stack.length) { const i = stack.pop(); if (out[i] || bin[i]) continue; out[i] = 1;
      const px = i % S; if (px > 0) stack.push(i - 1); if (px < S - 1) stack.push(i + 1); if (i >= S) stack.push(i - S); if (i < S * (S - 1)) stack.push(i + S); }
    let inside = 0; for (let i = 0; i < S * S; i++) { if (!out[i]) bin[i] = 1; inside += bin[i]; }
    const ratio = inside / (S * S); ok = ratio > 0.04 && ratio < 0.9;
  }
  if (!ok) {                           // photo with no clean background: use a rounded tile over the photo's own area
    const [rx0, ry0, rx1, ry1] = rect || [0, 0, 1, 1];
    const m = S * 0.03, x0 = rx0 * S + m, y0 = ry0 * S + m, x1 = rx1 * S - m, y1 = ry1 * S - m;
    const rad = Math.min(x1 - x0, y1 - y0) * 0.16;
    for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
      const qx = Math.max(x0 + rad - xx, xx - (x1 - rad), 0), qy = Math.max(y0 + rad - y, y - (y1 - rad), 0);
      bin[y * S + xx] = (xx >= x0 && xx <= x1 && y >= y0 && y <= y1 && Math.hypot(qx, qy) <= rad) ? 1 : 0;
    }
  }
  const sharp = boxBlur(bin, 1), mid = boxBlur(bin, 6), wide = boxBlur(bin, ok ? 20 : 34);
  // average colour of the item, for the page colour and the wax tint
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < S * S; i += 7) if (wide[i] > 0.8) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; n++; }
  const color = n ? [r / n, g / n, b / n] : [240, 220, 200];
  const px = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) { const i = y * S + xx, o = ((S - 1 - y) * S + xx) * 4;
    px[o] = sharp[i] * 255; px[o + 1] = mid[i] * 255; px[o + 2] = wide[i] * 255; px[o + 3] = 255; }
  const tex = new THREE.DataTexture(px, S, S, THREE.RGBAFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  // where the item sits, in plane units (-1..1, y up), so the component can centre and enlarge it
  let x0 = S, x1 = 0, y0 = S, y1 = 0;
  for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) if (bin[y * S + xx]) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const box = x1 > x0 ? [x0 / S * 2 - 1, 1 - y1 / S * 2, (x1 + 1) / S * 2 - 1, 1 - y0 / S * 2] : [-1, -1, 1, 1];
  return { tex, bin, mid, wide, color, cutout: ok, box };
}
function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = rej; im.src = src; });
}
// a photo that is not square is centred on a square canvas (the plane is square), so it is not stretched;
// returns the square image and where the photo sits in it, as [left, top, right, bottom] fractions
function squareUp(im) {
  const w = im.naturalWidth, h = im.naturalHeight; if (!w || w === h) return { im, rect: [0, 0, 1, 1] };
  const n = Math.min(1024, Math.max(w, h)), k = n / Math.max(w, h), dw = w * k, dh = h * k;
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
  x.fillStyle = '#fbe9d3'; x.fillRect(0, 0, n, n); x.drawImage(im, (n - dw) / 2, (n - dh) / 2, dw, dh);
  return { im: c, rect: [(n - dw) / 2 / n, (n - dh) / 2 / n, (n + dw) / 2 / n, (n + dh) / 2 / n] };
}
async function loadProduct(p) {
  const key = p.id + '|' + p.front;
  if (cache.has(key)) return cache.get(key);
  const job = (async () => {
    const front = squareUp(await loadImage(p.front));
    let back = null; if (p.back) { try { back = squareUp(await loadImage(p.back)).im; } catch (_) {} }
    const mk = im => { const t = new THREE.Texture(im); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
    return { mask: buildMask(front.im, !!p.plain, front.rect), front: mk(front.im), back: back ? mk(back) : null };
  })();
  job.catch(() => cache.delete(key));
  cache.set(key, job); return job;
}
// start loading (and cutting out) a product ahead of time, so switching to it is instant
export function preload(p) { loadProduct(p).catch(() => {}); }
export async function productColor(p) { try { return (await loadProduct(p)).mask.color; } catch (_) { return [240, 220, 200]; } }

/* ---------- shaders ---------- */
const VERT = `
uniform sampler2D uMask; uniform vec2 uPress; uniform float uAmt, uFlip; uniform vec3 uPush;
varying vec2 vUv; varying vec3 vPos; varying float vBody; varying vec3 vM;
void main(){
  vUv = uv; vec2 muv = vec2(mix(uv.x, 1.-uv.x, uFlip), uv.y);
  vec4 m = texture2D(uMask, muv); vM = m.rgb;
  float body = smoothstep(.30, .97, m.b);
  float h = (smoothstep(.08, .9, m.g)*.055 + pow(body, 1.35)*.25) * smoothstep(.40, .80, m.g);   // pinched to 0 at the outline: a sealed seam
  float pd = distance(uv, uPress);
  float g = exp(-pd*pd/(2.*.085*.085));
  float ring = exp(-pow(pd-.2, 2.)/.006);
  float od = distance(uv, uPush.xy);
  vec3 p = position;
  p.z += h - uAmt*.26*g*body + uAmt*.065*ring*body + uPush.z*.07*exp(-od*od/(2.*.16*.16))*body;
  p.xy += (uv-uPress) * uAmt * .20 * ring * body;
  vBody = body; vPos = p;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const FRAG = `
uniform sampler2D uTex, uDmg; uniform vec2 uPress; uniform float uAmt, uFlipTex, uWax; uniform vec3 uLight, uView, uWaxCol;
varying vec2 vUv; varying vec3 vPos; varying float vBody; varying vec3 vM;
vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
float edge(vec2 x, out float id){
  vec2 n=floor(x), f=fract(x), mg, mr; float md=8.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 o=h2(n+g); vec2 r=g+o-f; float d=dot(r,r); if(d<md){md=d;mr=r;mg=g;} }
  id = h2(n+mg).x; md=8.;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(float(i),float(j)); vec2 o=h2(n+g); vec2 r=g+o-f; if(dot(mr-r,mr-r)>.00001) md=min(md, dot(.5*(mr+r), normalize(r-mr))); }
  return md;
}
void main(){
  float a = smoothstep(.40, .60, vM.r); if (a < .02) discard;
  float pd = distance(vUv, uPress);
  float g = exp(-pd*pd/(2.*.11*.11));
  vec2 uv = vUv - (vUv-uPress) * uAmt * .40 * g * vBody;
  vec3 col = texture2D(uTex, vec2(mix(uv.x, 1.-uv.x, uFlipTex), uv.y)).rgb;
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  float lit = dot(n, uLight) - dot(vec3(0.,0.,1.), uLight)*.8;
  float sp = pow(max(dot(reflect(-uLight, n), uView), 0.), 40.);
  float dmg = texture2D(uDmg, uv).r * vBody * uWax;
  float id, id2; float e = edge(uv*30., id); float e2 = edge(uv*68.+7., id2);
  // wax gone: the squishy underneath, a touch richer and glossier
  vec3 bare = mix(vec3(dot(col, vec3(.3,.59,.11))), col, 1.14)*(1. + .46*lit) + sp*.30*vBody;
  // wax still on: a thin pale matte coat
  vec3 wax = mix(col, uWaxCol, .13*vBody*uWax)*(1. + .40*lit) + sp*.09;
  float hair = smoothstep(.06, 0., e)*smoothstep(.03,.22,dmg) + .55*smoothstep(.05, 0., e2)*smoothstep(.12,.35,dmg);
  wax = mix(wax, wax*.74, clamp(hair,0.,1.)*.8) + clamp(hair,0.,1.)*smoothstep(.02,.07,e)*.0;
  float gone = max(step(.24 + id*.62, dmg), step(.2 + id2*.5, dmg)*step(.5, dmg)*step(.35+id*.5, dmg));
  bare = mix(bare, uWaxCol, smoothstep(.09, .0, e)*.30*gone);          // a rim of wax left along each broken edge
  bare *= 1. - smoothstep(.16, .02, e)*.10*gone;                        // and its thin shadow
  gl_FragColor = vec4(mix(wax, bare, gone), a);
}`;

/* ---------- one side of the pillow ---------- */
const shard = (() => {                // an irregular wax chip
  const pts = [[1, 0.1], [0.35, 0.9], [-0.7, 0.75], [-1, -0.2], [-0.2, -1], [0.75, -0.7]], v = [];
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; v.push(0, 0, 0, a[0], a[1], 0, b[0], b[1], 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g;
})();
const GEO = new THREE.PlaneGeometry(2, 2, 150, 150);
const OCC = 110, NF = 380;

class Face {
  constructor(parent, back) {
    this.back = back; this.amt = 0; this.vel = 0; this.held = false; this.owe = 0; this.mask = null; this.restDown = null;
    this.dc = document.createElement('canvas'); this.dc.width = this.dc.height = 256;
    this.dx = this.dc.getContext('2d', { willReadFrequently: true });
    this.dmg = new THREE.CanvasTexture(this.dc); this.dmg.colorSpace = THREE.NoColorSpace;
    this.u = {
      uTex: { value: null }, uMask: { value: null }, uDmg: { value: this.dmg }, uFlip: { value: back ? 1 : 0 }, uFlipTex: { value: 0 }, uWax: { value: 1 },
      uPress: { value: new THREE.Vector2(0.5, 0.5) }, uAmt: { value: 0 }, uPush: { value: new THREE.Vector3(0.5, 0.5, 0) },
      uLight: { value: new THREE.Vector3(0, 0, 1) }, uView: { value: new THREE.Vector3(0, 0, 1) }, uWaxCol: { value: new THREE.Vector3(1, 0.98, 0.94) },
    };
    this.mesh = new THREE.Mesh(GEO, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, extensions: { derivatives: true } }));
    if (back) this.mesh.rotation.y = Math.PI;
    parent.add(this.mesh);
    this.fl = new THREE.InstancedMesh(shard, new THREE.MeshBasicMaterial({ depthTest: false, side: THREE.DoubleSide }), NF);
    this.fl.frustumCulled = false; this.fl.renderOrder = 5; this.mesh.add(this.fl);
    this.P = []; this.next = 0; this.occ = new Uint8Array(OCC * OCC);
    this.dummy = new THREE.Object3D(); this.tint = new THREE.Color();
    for (let i = 0; i < NF; i++) { this.P.push({ st: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0, w: 0, sx: 1, sy: 1, still: 0, k: 1 }); this.hide(i); this.fl.setColorAt(i, this.tint.set(0xffffff)); }
  }
  hide(i) { this.dummy.scale.setScalar(0); this.dummy.updateMatrix(); this.fl.setMatrixAt(i, this.dummy.matrix); }
  clear() {
    this.dx.globalCompositeOperation = 'source-over'; this.dx.fillStyle = '#000'; this.dx.fillRect(0, 0, 256, 256); this.dmg.needsUpdate = true;
    this.P.forEach((p, i) => { p.st = 0; this.hide(i); }); this.fl.instanceMatrix.needsUpdate = true; this.occ.fill(0);
  }
  // mask lookups in this face's own coordinates (the back sees the outline mirrored)
  mi(u, v) { const xx = Math.min(S - 1, Math.max(0, ((this.back ? 1 - u : u) * S) | 0)), yy = Math.min(S - 1, Math.max(0, ((1 - v) * S) | 0)); return yy * S + xx; }
  body(u, v) { const b = this.mask.wide[this.mi(u, v)]; const t = Math.min(1, Math.max(0, (b - 0.30) / 0.67)); return t * t * (3 - 2 * t); }
  height(u, v) { const i = this.mi(u, v), m = this.mask.mid[i], g = Math.min(1, Math.max(0, (m - 0.08) / 0.82)), s = Math.min(1, Math.max(0, (m - 0.40) / 0.40));
    return (g * g * (3 - 2 * g) * 0.055 + Math.pow(this.body(u, v), 1.35) * 0.25) * s * s * (3 - 2 * s); }
  roomy(u, v) { return u > 0.01 && u < 0.99 && v > 0.01 && v < 0.99 && this.mask.mid[this.mi(u, v)] > 0.80; }
  paint(uv, a) {
    const X = uv.x * 256, Y = (1 - uv.y) * 256, g = this.dx.createRadialGradient(X, Y, 0, X, Y, 26);
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.55, `rgba(255,255,255,${a * 0.55})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    this.dx.globalCompositeOperation = 'lighter'; this.dx.fillStyle = g; this.dx.fillRect(X - 26, Y - 26, 52, 52); this.dmg.needsUpdate = true;
  }
  waxLeft(uv) { return 1 - this.dx.getImageData(Math.min(255, uv.x * 256 | 0), Math.min(255, (1 - uv.y) * 256 | 0), 1, 1).data[0] / 255; }
  spawn(uv) {
    const p = this.P[this.next]; this.next = (this.next + 1) % NF;
    const a = Math.random() * 6.283, big = Math.random() < 0.3, sp = 0.15 + Math.random() * 0.75;
    p.x = uv.x * 2 - 1 + (Math.random() - 0.5) * 0.13; p.y = uv.y * 2 - 1 + (Math.random() - 0.5) * 0.13;
    p.z = this.height(uv.x, uv.y) + 0.02; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp * 0.6 + 0.25; p.vz = 0.5 + Math.random() * 0.9;
    p.ax = Math.random() * 6; p.ay = Math.random() * 6; p.az = a; p.w = (Math.random() - 0.5) * 22;
    const s = big ? 0.022 + Math.random() * 0.02 : 0.006 + Math.random() * 0.011; p.sx = s; p.sy = s * (0.55 + Math.random() * 0.45);
    p.st = 1; p.still = 0; p.k = 0.9 + Math.random() * 0.1;
  }
  step(dt, gx, gy, facing, down) {
    this.fl.visible = facing;
    // turning the bag over lets the settled wax slide again
    if (this.restDown && this.restDown.dot(down) < 0.96) { this.occ.fill(0); for (const p of this.P) if (p.st === 2) { p.st = 1; p.still = 0; } this.restDown = null; }
    const wc = this.u.uWaxCol.value; let moving = false;
    for (let i = 0; i < NF; i++) {
      const p = this.P[i]; if (!p.st) continue;
      if (p.st === 1) {
        moving = true;
        const u = (p.x + 1) / 2, v = (p.y + 1) / 2, e = 0.012;
        // slide downhill off the squishy, and fall with gravity
        const sx = (this.height(u + e, v) - this.height(u - e, v)) / (2 * e), sy = (this.height(u, v + e) - this.height(u, v - e)) / (2 * e);
        p.vx += (gx - sx * 2.6) * dt; p.vy += (gy - sy * 2.6) * dt;
        const dr = 1 - 1.5 * dt; p.vx *= dr; p.vy *= dr;
        let nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
        const free = (X, Y) => this.roomy((X + 1) / 2, (Y + 1) / 2) && !this.occ[Math.min(OCC - 1, ((Y + 1) / 2 * OCC) | 0) * OCC + Math.min(OCC - 1, ((X + 1) / 2 * OCC) | 0)];
        if (!free(nx, ny)) {
          if (free(nx, p.y)) { ny = p.y; p.vy *= -0.15; p.vx *= 0.9; }
          else if (free(p.x, ny)) { nx = p.x; p.vx *= -0.15; p.vy *= 0.9; }
          else { nx = p.x; ny = p.y; p.vx *= 0.3; p.vy *= 0.3; p.still += dt * 3; }
        }
        p.x = nx; p.y = ny;
        p.vz -= 6 * dt; p.z += p.vz * dt;
        const floor = this.height((p.x + 1) / 2, (p.y + 1) / 2) + 0.012 + p.sx * 0.3;
        if (p.z < floor) { p.z = floor; p.vz = Math.abs(p.vz) * 0.25; }
        const speed = Math.hypot(p.vx, p.vy);
        p.az += p.w * dt * Math.min(1, speed * 2.5); p.ax += p.w * 0.7 * dt * Math.min(1, speed * 2); p.ay += p.w * 0.5 * dt * Math.min(1, speed * 2);
        p.still = speed < 0.05 ? p.still + dt : Math.max(0, p.still - dt);
        if (p.still > 0.45) {              // settle: lie flat and hold this spot so the next chips pile up beside it
          p.st = 2; p.ax *= 0.15; p.ay *= 0.15; p.z = floor;
          this.occ[Math.min(OCC - 1, ((p.y + 1) / 2 * OCC) | 0) * OCC + Math.min(OCC - 1, ((p.x + 1) / 2 * OCC) | 0)] = 1;
          this.restDown = (this.restDown || new THREE.Vector3()).copy(down);
        }
        const sh = p.k * (0.80 + 0.20 * Math.abs(Math.cos(p.ax) * Math.cos(p.ay)));
        this.fl.setColorAt(i, this.tint.setRGB(wc.x * sh, wc.y * sh, wc.z * sh));
      }
      this.dummy.position.set(p.x, p.y, p.z); this.dummy.rotation.set(p.ax, p.ay, p.az); this.dummy.scale.set(p.sx, p.sy, p.sx); this.dummy.updateMatrix(); this.fl.setMatrixAt(i, this.dummy.matrix);
    }
    if (moving) { this.fl.instanceMatrix.needsUpdate = true; if (this.fl.instanceColor) this.fl.instanceColor.needsUpdate = true; }
  }
}

/* ---------- the component ---------- */
export class Squishy {
  constructor(stage, opts = {}) {
    this.stage = stage; this.opts = opts; this.ready = false; this.visible = true; this.token = 0;
    this.canvas = document.createElement('canvas'); stage.append(this.canvas);
    this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); this.cam.position.z = 4.5;
    this.grp = new THREE.Group(); this.scene.add(this.grp); this.grp.visible = false;
    this.inner = new THREE.Group(); this.grp.add(this.inner); this.fitS = 0.92;   // inner: centres the item on the turning axis
    this.faces = [new Face(this.inner, false), new Face(this.inner, true)];
    this.rx = 0; this.ry = 0; this.vrx = 0; this.vry = 0; this.tx = 0; this.ty = 0; this.tiltX = 0; this.tiltY = 0;
    this.mode = null; this.active = null; this.pop = 1; this.popV = 0;
    this.ray = new THREE.Raycaster(); this.ndc = new THREE.Vector2();
    this.worldL = new THREE.Vector3(-0.4, 0.6, 0.7).normalize();
    this.q = new THREE.Quaternion(); this.down = new THREE.Vector3(); this.nrm = new THREE.Vector3();
    this.bind();
    new ResizeObserver(() => this.fit()).observe(stage); this.fit();
    new IntersectionObserver(es => { this.visible = es[0].isIntersecting; }).observe(stage);
    this.last = performance.now();
    const loop = now => { this.raf = requestAnimationFrame(loop); if (this.visible && this.ready && !this.paused && !document.hidden) this.frame(now); else this.last = now; };
    this.raf = requestAnimationFrame(loop);
  }
  fit() { const w = this.stage.clientWidth || 1, h = this.stage.clientHeight || 1; this.r.setSize(w, h, false); this.cam.aspect = w / h;
    this.cam.position.z = w / h < 1 ? 4.5 / (w / h) * 0.98 : 4.5; this.cam.updateProjectionMatrix(); }
  async set(p) {
    const my = ++this.token; this.stage.classList.add('loading');
    let d;
    try { d = await loadProduct(p); } catch (err) { if (my === this.token) this.stage.classList.remove('loading'); throw err; }
    if (my !== this.token) return d.mask.color;
    const c = d.mask.color, wax = [0.80 + c[0] / 255 * 0.2, 0.79 + c[1] / 255 * 0.2, 0.76 + c[2] / 255 * 0.2];
    this.faces.forEach(f => {
      f.mask = d.mask; f.u.uMask.value = d.mask.tex; f.u.uWaxCol.value.set(...wax); f.u.uWax.value = p.plain ? 0 : 1;
      if (f.back) { f.u.uTex.value = d.back || d.front; f.u.uFlipTex.value = d.back ? 0 : 1; } else f.u.uTex.value = d.front;
      f.clear(); f.amt = f.vel = 0; f.held = false;
    });
    const [bx0, by0, bx1, by1] = d.mask.box;                 // centre the item and make it fill the stage
    this.inner.position.set(-(bx0 + bx1) / 2, -(by0 + by1) / 2, 0);
    this.fitS = Math.max(0.92, Math.min(1.9, 1.84 / Math.max(bx1 - bx0, by1 - by0, 0.2)));
    this.waxy = !p.plain; this.rx = this.ry = this.vrx = this.vry = 0; this.mode = null;
    this.grp.visible = true; this.ready = true; this.pop = 0.72; this.popV = 0; this.stage.classList.remove('loading');
    return c;
  }
  reset() { this.faces.forEach(f => f.clear()); this.pop = 0.9; }
  faceFront() { this.ry = Math.round(this.ry / (2 * Math.PI)) * 2 * Math.PI; this.rx = 0; this.vrx = this.vry = 0; }
  hit(e) {
    const b = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam);
    // not recursive: the wax chips are children of the face and have no uv
    for (const f of this.faces) { const h = this.ray.intersectObject(f.mesh, false)[0]; if (h && f.body(h.uv.x, h.uv.y) > 0.25) return { f, uv: h.uv.clone() }; }
    return null;
  }
  bind() {
    const st = this.stage; let px = 0, py = 0, t0 = 0, travel = 0;
    const cap = e => { try { st.setPointerCapture(e.pointerId); } catch (_) {} };
    st.addEventListener('pointerdown', e => {
      if (!this.ready || (e.pointerType === 'mouse' && e.button !== 0)) return;
      px = e.clientX; py = e.clientY; t0 = performance.now(); travel = 0; this.vrx = this.vry = 0;
      const h = this.hit(e);
      if (h) { cap(e); this.mode = 'squish'; this.active = h.f; h.f.held = true; h.f.u.uPress.value.copy(h.uv);
        if (this.waxy && h.f.waxLeft(h.uv) > 0.15) crackle(16, 0.28, 1); buzz(12); st.classList.add('pressing'); this.opts.onPress && this.opts.onPress(); }
      else if (e.pointerType === 'mouse') { cap(e); this.mode = 'spin'; st.classList.add('spinning'); }
      else this.mode = 'maybe';            // a finger on empty space: wait to see whether it is a sideways turn or a page scroll
    });
    st.addEventListener('pointermove', e => {
      const b = this.canvas.getBoundingClientRect(); this.tx = (e.clientX - b.left) / b.width - 0.5; this.ty = (e.clientY - b.top) / b.height - 0.5;
      if (!this.mode) return;
      const mx = e.clientX - px, my = e.clientY - py; px = e.clientX; py = e.clientY; travel += Math.hypot(mx, my);
      if (this.mode === 'maybe') { if (travel < 8) return; if (Math.abs(mx) > Math.abs(my)) { cap(e); this.mode = 'spin'; st.classList.add('spinning'); } else { this.mode = null; return; } }
      if (this.mode === 'squish' && performance.now() - t0 < 170 && travel > 24) { this.mode = 'spin'; this.active.held = false; st.classList.remove('pressing'); st.classList.add('spinning'); }
      if (this.mode === 'spin') { this.ry += mx * 0.011; this.rx = Math.max(-1.45, Math.min(1.45, this.rx + my * 0.011)); this.vry = mx * 0.6; this.vrx = my * 0.6; return; }
      const h = this.hit(e); if (h && h.f === this.active) this.active.u.uPress.value.lerp(h.uv, 0.5);
    });
    // the stage can use touch-action: pan-y so a finger on empty space still scrolls the page;
    // a finger that lands on the item (or has started turning it) must not scroll
    st.addEventListener('touchstart', e => { if (this.mode === 'squish' || this.mode === 'spin') e.preventDefault(); }, { passive: false });
    st.addEventListener('touchmove', e => { if (this.mode === 'squish' || this.mode === 'spin') e.preventDefault(); }, { passive: false });
    const up = () => { if (this.mode === 'squish') { this.active.held = false; squelch(); } this.mode = null; st.classList.remove('pressing', 'spinning'); };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    st.addEventListener('pointerleave', () => { this.tx = this.ty = 0; });
    st.addEventListener('dblclick', () => this.faceFront());
  }
  frame(now) {
    const dt = Math.min(0.033, (now - this.last) / 1000); this.last = now;
    if (this.mode !== 'spin') { this.ry += this.vry * dt; this.rx = Math.max(-1.45, Math.min(1.45, this.rx + this.vrx * dt)); this.vry *= 1 - 3 * dt; this.vrx *= 1 - 3 * dt; }
    this.tiltX += (this.ty * 0.22 - this.tiltX) * 0.07; this.tiltY += (this.tx * 0.28 - this.tiltY) * 0.07;
    this.popV += ((1 - this.pop) * 160 - this.popV * 13) * dt; this.pop += this.popV * dt;
    this.grp.rotation.set(this.rx + this.tiltX, this.ry + this.tiltY, 0, 'YXZ');
    this.grp.position.y = Math.sin(now / 1500) * 0.014; this.grp.scale.setScalar(this.pop * this.fitS); this.grp.updateMatrixWorld(true);
    this.faces.forEach((f, i) => {
      const o = this.faces[1 - i];
      f.vel += (((f.held ? 1 : 0) - f.amt) * 210 - f.vel * (f.held ? 26 : 11)) * dt; f.amt += f.vel * dt; f.u.uAmt.value = f.amt;
      f.u.uPush.value.set(1 - o.u.uPress.value.x, o.u.uPress.value.y, o.amt);
      f.mesh.getWorldQuaternion(this.q); this.nrm.set(0, 0, 1).applyQuaternion(this.q); const facing = this.nrm.z > 0; this.q.invert();
      f.u.uLight.value.copy(this.worldL).applyQuaternion(this.q); f.u.uView.value.set(0, 0, 1).applyQuaternion(this.q);
      this.down.set(0, -1, 0).applyQuaternion(this.q);
      if (this.waxy && f.held && f.amt > 0.35) {
        const left = f.waxLeft(f.u.uPress.value);
        if (left > 0.04) {               // wax still on this spot: crack it, shed it, and remember that it is gone
          f.paint(f.u.uPress.value, 0.075 * dt * 60);
          f.owe += left * 55 * dt; while (f.owe >= 1) { f.spawn(f.u.uPress.value); f.owe -= 1; }
          if (Math.random() < 0.45) click(0, 0.5 + left * 0.5);
        }
      }
      f.step(dt, this.down.x * 5.5, this.down.y * 5.5, facing, this.down);
    });
    this.r.render(this.scene, this.cam);
  }
}
