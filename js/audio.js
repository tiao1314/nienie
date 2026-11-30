// Small synthesized sounds: dry wax crackles, a soft squelch, a pop and a foil tear. No audio files.
let ac = null, noise = null;
export const sound = { on: true };
try { sound.on = localStorage.getItem('nn-sound') !== 'off'; } catch (_) {}

function ctx() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    noise = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
export function setSound(on) { sound.on = on; try { localStorage.setItem('nn-sound', on ? 'on' : 'off'); } catch (_) {} }

// one dry click: a few milliseconds of filtered noise
export function click(delay = 0, vol = 1) {
  if (!sound.on) return; const a = ctx(); if (!a) return;
  const t = a.currentTime + delay, src = a.createBufferSource(); src.buffer = noise;
  src.playbackRate.value = 0.7 + Math.random() * 1.2;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200 + Math.random() * 4600; bp.Q.value = 1.3;
  const g = a.createGain(); const v = (0.2 + Math.random() * 0.45) * vol;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.018 + Math.random() * 0.03);
  src.connect(bp).connect(g).connect(a.destination); src.start(t, Math.random() * 0.3, 0.06);
}
export function crackle(n = 12, spread = 0.25, vol = 1) { for (let i = 0; i < n; i++) click(Math.random() * spread, vol); }

export function squelch() {
  if (!sound.on) return; const a = ctx(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(270, t + 0.16);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.25);
}
export function pop(delay = 0, pitch = 1) {
  if (!sound.on) return; const a = ctx(); if (!a) return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(520 * pitch, t); o.frequency.exponentialRampToValueAtTime(180 * pitch, t + 0.12);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.2);
}
// foil tearing: a short burst of bright noise, called repeatedly while the tear advances
export function tear(vol = 1) {
  if (!sound.on) return; const a = ctx(); if (!a) return;
  const t = a.currentTime, src = a.createBufferSource(); src.buffer = noise;
  const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
  const g = a.createGain(); g.gain.setValueAtTime(0.13 * vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  src.connect(hp).connect(g).connect(a.destination); src.start(t, Math.random() * 0.3, 0.08);
}
export function buzz(ms = 12) {   // only after a real tap: Chrome logs an error otherwise
  try { const u = navigator.userActivation; if (navigator.vibrate && (!u || u.hasBeenActive)) navigator.vibrate(ms); } catch (_) {}
}
