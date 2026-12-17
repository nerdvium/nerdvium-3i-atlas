// Shared helpers for every chapter: easing, seeded random, canvases, text registry, a small 3D camera.
export { clamp, lerp, seg, ss, eio, eo, ei, back, spring, mulberry, hash, TAU, env } from '/core/lib.js';
import { clamp } from '/core/lib.js';
export const W = 1920, H = 1080;
export function canvas(z = 0, gl = false) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.style.zIndex = z;
  document.body.appendChild(c); return c;
}
export const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a).toFixed(3)})`;
// on-screen text registry for readcheck
let TX = [];
export const texts = { reset() { TX = []; }, push(id, text, x0, y0, x1, y1, pass) { TX.push({ id, text, x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1), ...(pass ? { pass: true } : {}) }); }, get() { return TX; } };
export function spaced(g, txt, x, y, sp) { for (const ch of txt) { g.fillText(ch, x, y); x += g.measureText(ch).width + sp; } return x; }
export function spacedW(g, txt, sp) { let w = 0; for (const ch of txt) w += g.measureText(ch).width + sp; return w - sp; }
// smooth keyframe track: keys [[t, v], ...] with v a number or array; eased (smoothstep) between keys
export function keys(K, t, ease = x => x * x * (3 - 2 * x)) {
  if (t <= K[0][0]) return K[0][1];
  for (let i = 0; i < K.length - 1; i++) {
    const [t0, a] = K[i], [t1, b] = K[i + 1];
    if (t <= t1) { const k = ease((t - t0) / (t1 - t0)); return Array.isArray(a) ? a.map((v, j) => v + (b[j] - v) * k) : a + (b - a) * k; }
  }
  return K[K.length - 1][1];
}
// a tiny perspective camera: pos, look target, vertical fov (deg)
export function cam3(pos, tgt, fov = 40, roll = 0) {
  const f = norm(sub(tgt, pos));
  let r = norm(cross(f, [0, 1, 0])); let u = cross(r, f);
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll); const r2 = add(mul(r, c), mul(u, s)); u = cross(r2, f); r = r2; }
  const F = (H / 2) / Math.tan(fov * Math.PI / 360);
  return { pos, f, r, u, F, p(x, y, z) { const q = [x - pos[0], y - pos[1], z - pos[2]]; const zz = dot(q, f); return [W / 2 + F * dot(q, r) / zz, H / 2 - F * dot(q, u) / zz, zz]; } };
}
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => mul(a, 1 / Math.hypot(a[0], a[1], a[2]));
export const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
export const loadBin = async src => (await fetch(src)).arrayBuffer();
// event list helper: ev(t, type, extra)
export function evList() { const E = []; return { add(t, type, x = {}) { E.push({ t: +t.toFixed(3), type, ...x }); }, list: E }; }
