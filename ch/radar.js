// Ch1 — Radar Sweep Documentary: "The dot that moves wrong".
// Everything is black until a scan passes; what it touched becomes echoes (contours, range rings, wireframe) that decay.
// Drawn in Canvas 2D with one small perspective camera; every frame is a pure function of t.
import { W, H, canvas, rgba, texts, spaced, spacedW, keys, cam3, clamp, lerp, seg, ss, eio, eo, back, mulberry, hash, TAU, evList } from './common.js';

const SANS = '"PlexSans", sans-serif', MONO = '"JBM", monospace';
const C = { hi: [238, 242, 246], mid: [196, 206, 216], lo: [150, 162, 176], echo: [179, 219, 255], warm: [242, 196, 141], red: [255, 140, 120], white: [255, 255, 255] };
let g, cv, A = {}, E = {}, DUR, EV;

// ---------------------------------------------------------------- terrain (stand-in relief for the Andean foothills; mood, not data)
const N = 97, SPAN = 4200, STEP = SPAN / (N - 1);
let HF, SEGS = [], RINGS = [], GRID = [];
function fbm(x, y) { let s = 0, a = 1, f = 1; for (let o = 0; o < 5; o++) { s += a * (vn(x * f, y * f) - .5); a *= .5; f *= 2.07; } return s; }
function vn(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (i, j) => hash(i * 57.13 + j * 131.7); return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v); }
function hAt(x, z) {
  const r = Math.hypot(x, z);
  let y = 420 * fbm(x / 1500 + 3.1, z / 1500 + 7.7) + 140 * Math.abs(fbm(x / 520, z / 520)) - 0.00004 * r * r;
  return y - 0 * r;
}
function buildTerrain() {
  HF = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = -SPAN / 2 + i * STEP, z = -SPAN / 2 + j * STEP; HF[j * N + i] = hAt(x, z); }
  const h0 = HF[((N - 1) / 2) * N + (N - 1) / 2];
  for (let k = 0; k < HF.length; k++) HF[k] -= h0;            // the dome sits at height 0
  // marching squares, contours every 20 m
  for (let lv = -600; lv <= 400; lv += 20) {
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const v = [HF[j * N + i], HF[j * N + i + 1], HF[(j + 1) * N + i + 1], HF[(j + 1) * N + i]];
      const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const pts = [];
      for (let e = 0; e < 4; e++) { const a = v[e], b = v[(e + 1) % 4]; if ((a < lv) !== (b < lv)) { const k = (lv - a) / (b - a); const p0 = P[e], p1 = P[(e + 1) % 4]; pts.push([-SPAN / 2 + (p0[0] + (p1[0] - p0[0]) * k) * STEP, lv, -SPAN / 2 + (p0[1] + (p1[1] - p0[1]) * k) * STEP]); } }
      if (pts.length >= 2) SEGS.push([pts[0], pts[1], lv % 100 === 0 ? 1 : 0.55]);
      if (pts.length === 4) SEGS.push([pts[2], pts[3], lv % 100 === 0 ? 1 : 0.55]);
    }
  }
  // range rings around the dome, draped on the terrain
  for (const R of [250, 500, 1000, 1500]) { const n = Math.round(R / 12); for (let k = 0; k < n; k++) { const a0 = TAU * k / n, a1 = TAU * (k + 1) / n; const p = a => { const x = R * Math.cos(a), z = R * Math.sin(a); return [x, hGet(x, z) + 2, z]; }; RINGS.push([p(a0), p(a1), R]); } }
  // coarse survey grid
  for (let k = -SPAN / 2; k <= SPAN / 2; k += 300) for (let s = -SPAN / 2; s < SPAN / 2; s += 60) { GRID.push([[k, hGet(k, s) + 1, s], [k, hGet(k, s + 60) + 1, s + 60]]); GRID.push([[s, hGet(s, k) + 1, k], [s + 60, hGet(s + 60, k) + 1, k]]); }
}
function hGet(x, z) { const fi = (x + SPAN / 2) / STEP, fj = (z + SPAN / 2) / STEP; const i = clamp(Math.floor(fi), 0, N - 2), j = clamp(Math.floor(fj), 0, N - 2); const u = clamp(fi - i), v = clamp(fj - j);
  return lerp(lerp(HF[j * N + i], HF[j * N + i + 1], u), lerp(HF[(j + 1) * N + i], HF[(j + 1) * N + i + 1], u), v); }

// ---------------------------------------------------------------- the observatory: a small dome on a block, a telescope inside (line geometry)
let DOME = [];
function buildDome() {
  const L = [], R = 3.4, B = 3.0;
  const ring = (y, r, n = 48, a0 = 0, a1 = TAU) => { for (let k = 0; k < n; k++) { const a = a0 + (a1 - a0) * k / n, b = a0 + (a1 - a0) * (k + 1) / n; L.push([[r * Math.cos(a), y, r * Math.sin(a)], [r * Math.cos(b), y, r * Math.sin(b)], 'base']); } };
  // block (square building)
  const s = 4.2; const c = [[-s, 0, -s], [s, 0, -s], [s, 0, s], [-s, 0, s]];
  for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; L.push([a, b, 'base']); L.push([[a[0], B, a[2]], [b[0], B, b[2]], 'base']); L.push([a, [a[0], B, a[2]], 'base']); }
  L.push([[-1.2, 0, s], [-1.2, 2.2, s], 'base']); L.push([[1.2, 0, s], [1.2, 2.2, s], 'base']); L.push([[-1.2, 2.2, s], [1.2, 2.2, s], 'base']);   // door
  ring(B, R);
  DOME = L;
}
// dome shell: meridians + parallels, with a shutter slit of width sw (opening), rotated by az
function domeShell(az, open) {
  const L = [], R = 3.4, B = 3.0, sw = 0.14 + 0.5 * open;
  for (let m = 0; m < 16; m++) {
    const a = az + TAU * m / 16; if (Math.abs(((a - az + Math.PI) % TAU + TAU) % TAU - Math.PI) < sw) continue;
    for (let k = 0; k < 10; k++) { const p0 = Math.PI / 2 * k / 10, p1 = Math.PI / 2 * (k + 1) / 10; L.push([[R * Math.cos(p0) * Math.cos(a), B + R * Math.sin(p0), R * Math.cos(p0) * Math.sin(a)], [R * Math.cos(p1) * Math.cos(a), B + R * Math.sin(p1), R * Math.cos(p1) * Math.sin(a)]]); }
  }
  for (const p of [0.35, 0.7, 1.05, 1.32]) { const r = R * Math.cos(p), y = B + R * Math.sin(p); const n = 40;
    for (let k = 0; k < n; k++) { const a = TAU * k / n, b = TAU * (k + 1) / n; const mid = ((((a + b) / 2 - az + Math.PI) % TAU + TAU) % TAU) - Math.PI; if (Math.abs(mid) < sw * (1.1 + p * 0.3)) continue; L.push([[r * Math.cos(a), y, r * Math.sin(a)], [r * Math.cos(b), y, r * Math.sin(b)]]); } }
  return L;
}
// the telescope tube pointing to (az, alt)
function scope(az, alt) {
  const L = [], c = [0, 3.9, 0], len = 2.6, r = 0.32;
  const d = [Math.cos(alt) * Math.cos(az), Math.sin(alt), Math.cos(alt) * Math.sin(az)];
  const up = [0, 1, 0]; const s1 = norm3(cr(d, up)), s2 = cr(s1, d);
  for (let k = 0; k < 12; k++) { const a = TAU * k / 12, b = TAU * (k + 1) / 12; const o = q => [r * (Math.cos(q) * s1[0] + Math.sin(q) * s2[0]), r * (Math.cos(q) * s1[1] + Math.sin(q) * s2[1]), r * (Math.cos(q) * s1[2] + Math.sin(q) * s2[2])];
    const A0 = o(a), B0 = o(b); for (const f of [-0.35, 1]) { const base = [c[0] + d[0] * len * f, c[1] + d[1] * len * f, c[2] + d[2] * len * f]; L.push([[base[0] + A0[0], base[1] + A0[1], base[2] + A0[2]], [base[0] + B0[0], base[1] + B0[1], base[2] + B0[2]]]); }
    if (k % 3 === 0) L.push([[c[0] - d[0] * len * .35 + A0[0], c[1] - d[1] * len * .35 + A0[1], c[2] - d[2] * len * .35 + A0[2]], [c[0] + d[0] * len + A0[0], c[1] + d[1] * len + A0[1], c[2] + d[2] * len + A0[2]]]); }
  L.push([[0, 0, 0], [0, 3.9, 0]]); L.push([[-0.5, 3.9, 0], [0.5, 3.9, 0]]);
  return L;
}
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = a => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

// ---------------------------------------------------------------- stars (fixed; never flicker)
let STARS = [];
function buildStars() { const R = mulberry(7101); for (let i = 0; i < 1400; i++) { const az = R() * TAU, alt = Math.asin(R() * 0.98); STARS.push({ az, alt, m: Math.pow(R(), 3.2), s: R() }); } }

// ---------------------------------------------------------------- drawing primitives
// lines in buckets of brightness, additive: glow pass (wide, faint) + core pass
function drawLines(list, cam, brightOf, col, width = 1.1, glow = 0.35) {
  const NB = 14, B = Array.from({ length: NB }, () => []);
  for (const L of list) {
    const b = brightOf(L); if (b < 0.015) continue;
    const p = cam.p(...L[0]), q = cam.p(...L[1]); if (p[2] < 1 || q[2] < 1) continue;
    if ((p[0] < -50 && q[0] < -50) || (p[0] > W + 50 && q[0] > W + 50) || (p[1] < -50 && q[1] < -50) || (p[1] > H + 50 && q[1] > H + 50)) continue;
    B[Math.min(NB - 1, Math.floor(clamp(b) * NB))].push(p[0], p[1], q[0], q[1]);
  }
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (let k = 0; k < NB; k++) { const arr = B[k]; if (!arr.length) continue; const a = (k + 0.5) / NB;
    for (const [w, aa] of [[width * 4, a * glow * 0.25], [width, a]]) { g.lineWidth = w; g.strokeStyle = rgba(col, aa); g.beginPath(); for (let i = 0; i < arr.length; i += 4) { g.moveTo(arr[i], arr[i + 1]); g.lineTo(arr[i + 2], arr[i + 3]); } g.stroke(); } }
  g.restore();
}
function glowDot(x, y, r, col, a) { g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.25, rgba(col, a * 0.45)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore(); }
// text written by a scanning bar: clip grows left → right, a bright 1 px edge leads
function scanWrite(txt, x, y, font, sp, col, a, k, eh) {
  if (k <= 0 || a <= 0) return 0;
  g.font = font; const w = spacedW(g, txt, sp);
  const xe = x - 4 + (w + 8) * eo(clamp(k));
  g.save(); g.beginPath(); g.rect(x - 6, y - eh * 1.15, xe - x + 6, eh * 1.7); g.clip(); g.fillStyle = rgba(col, a); spaced(g, txt, x, y, sp); g.restore();
  if (k < 1) { g.fillStyle = rgba([235, 245, 255], Math.sin(Math.PI * clamp(k)) * 0.9 * a); g.fillRect(xe, y - eh * 1.05, 1.3, eh * 1.45); }
  return w;
}
// a block of lines; registered for readcheck once fully written
function block(id, t, t0, t1, x, y, lines, out = 0.35) {
  if (t < t0 || t > t1 + out) return;
  const a = 1 - seg(t, t1, t1 + out); let yy = y;
  lines.forEach((Ln, i) => {
    const d0 = t0 + (Ln.delay ?? i * 0.2), k = seg(t, d0, d0 + (Ln.dur ?? 0.5)); yy += Ln.dy ?? 0;
    const w = scanWrite(Ln.text, x, yy, Ln.font, Ln.sp ?? 1.4, Ln.col ?? C.mid, (Ln.a ?? 0.92) * a, k, Ln.eh ?? 14);
    if (k >= 1 && a >= 1) texts.push(`${id}-${i}`, Ln.text, x, yy - (Ln.eh ?? 14) * 1.2, x + w, yy + 6);
  });
}
function quiet(x, y, w, h, a) { if (a <= 0) return; const cx = x + w / 2, cy = y + h / 2; g.save(); g.translate(cx, cy); g.scale(w * 0.62, h * 0.75); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.6, `rgba(0,0,0,${a * 0.8})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); }
const scanF = (d, w) => Math.exp(-(d * d) / (w * w));
const glowF = (d, L) => d > 0 ? Math.exp(-d / L) : 0;

// ---------------------------------------------------------------- shot 'land': wide night terrain, a radial ping from the dome, then a planar sweep
function shotLand(t, t0, t1) {
  const u = t - t0, k = seg(t, t0, t1);
  const cam = cam3([lerp(-560, -330, eio(k)), lerp(150, 105, eio(k)), lerp(1650, 1250, eio(k))], [lerp(60, 30, k), -10, -300], 36);
  const pingR = u < 0.6 ? -1 : (u - 0.6) * 950;                    // first light: a ring from the dome
  const S = -2600 + Math.max(0, u - 2.2) * 520;                       // planar scan along D
  const D = [0.42, 0.91];
  const scanAt = (x, z) => { const s = x * D[0] - z * D[1]; return S - s; };
  const bright = (p, q, wgt) => {
    const mx = (p[0] + q[0]) / 2, mz = (p[2] + q[2]) / 2, r = Math.hypot(mx, mz);
    const ping = pingR > 0 ? (scanF(r - pingR, 70) * 1.2 + (r < pingR ? 0.55 * Math.exp(-(pingR - r) / 900) : 0)) * Math.exp(-r / 3200) : 0;
    const d = scanAt(mx, mz);
    const sw = scanF(d, 55) * 1.3 + 0.75 * glowF(d, 260) + 0.32 * glowF(d, 2600);
    const nd = Math.hypot(mx - cam.pos[0], mz - cam.pos[2]);
    return (ping + sw) * wgt * (0.15 + 0.85 * seg(nd, 380, 900));
  };
  drawLines(SEGS, cam, L => bright(L[0], L[1], L[2]) * 1.25, C.echo, 1.15, 0.5);
  drawLines(GRID, cam, L => bright(L[0], L[1], 0.28), C.echo, 0.9, 0.25);
  drawLines(RINGS, cam, L => bright(L[0], L[1], 0.65) + (pingR > 0 ? 0.6 * scanF(L[2] - pingR, 60) : 0), C.echo, 1.1, 0.5);
  // stars: only behind the beam (revealed by screen position as the sweep crosses the sky)
  const sky = seg(u, 2.6, 9.0);
  for (const s of STARS) {
    const d = [Math.cos(s.alt) * Math.sin(s.az), Math.sin(s.alt), -Math.cos(s.alt) * Math.cos(s.az)];
    const P = cam.p(cam.pos[0] + d[0] * 1e6, cam.pos[1] + d[1] * 1e6, cam.pos[2] + d[2] * 1e6);
    if (P[2] < 0 || P[0] < 0 || P[0] > W || P[1] < 0 || P[1] > H) continue;
    const ground = hGet(cam.pos[0] + d[0] * 3000, cam.pos[2] + d[2] * 3000); if (cam.pos[1] + d[1] * 3000 < ground + 20) continue;
    const rv = seg(sky * 1.25 - P[0] / W * 0.9, 0, 0.12); if (rv <= 0) continue;
    const a = rv * (0.25 + 0.75 * s.m); const r = 1.5 + 1.4 * s.m;
    g.fillStyle = rgba(s.s > 0.8 ? [255, 236, 214] : [214, 228, 255], a); g.fillRect(P[0] - r / 2, P[1] - r / 2, r, r);
  }
  // the beam front itself (bright line across the terrain where d≈0): drawn by the contour brightness; plus the dome mark
  const dp = cam.p(0, 3, 0);
  const dA = clamp((pingR > 0 ? 1 : 0) * (0.6 + 0.4 * Math.sin(u * 2)));
  glowDot(dp[0], dp[1], 16, C.white, 0.55 * dA); g.fillStyle = rgba(C.white, 0.9 * dA); g.fillRect(dp[0] - 1.5, dp[1] - 1.5, 3, 3);
  // label next to the dome, written by the scan
  const kL = seg(t, A.L01 + 2.0, A.L01 + 2.6);
  if (kL > 0) {
    const x = dp[0] + 26, y = dp[1] - 34; g.strokeStyle = rgba(C.echo, 0.6 * kL); g.lineWidth = 1; g.beginPath(); g.moveTo(dp[0] + 4, dp[1] - 4); g.lineTo(x - 6, y + 6); g.lineTo(x + 230, y + 6); g.stroke();
    block('dome', t, A.L01 + 2.0, t1 - 0.4, x, y, [{ text: 'ATLAS–CHL · W68', font: `300 18px ${MONO}`, sp: 2, col: C.hi, eh: 13 }, { text: 'RÍO HURTADO, CHILE', font: `300 16px ${MONO}`, sp: 1.8, dy: 24, eh: 11, delay: 0.25 }]);
  }
  return { ping: u > 0.6 && u < 0.7 };
}

// ---------------------------------------------------------------- shot 'plate': one patch of sky, exposures blink; one dot steps
let PSTARS = [];
function buildPlate() { const R = mulberry(2025); for (let i = 0; i < 520; i++) PSTARS.push({ x: R() * W, y: R() * H, m: Math.pow(R(), 2.6), c: R() }); }
function shotPlate(t, t0, t1) {
  const u = t - t0;
  const zoom = lerp(1.0, 1.18, eio(seg(t, t0, t1)));
  const cx = 1180, cy = 470;
  const P = (x, y) => [cx + (x - cx) * zoom, cy + (y - cy) * zoom];
  // the scan writes the frame in, top → bottom (raster), then it holds
  const ras = seg(u, 0, 1.4), yR = ras * (H + 40);
  const fr = Math.floor(Math.max(0, u - 1.5) / 0.85) % 4;           // exposure 1..4, ~0.85 s each
  const blink = u > 1.5;
  for (const s of PSTARS) { const [x, y] = P(s.x, s.y); if (y > yR) continue; const r = 1.6 + 3.2 * s.m; const a = 0.3 + 0.7 * s.m;
    g.fillStyle = rgba(s.c > .85 ? [255, 232, 210] : [222, 232, 255], a); g.beginPath(); g.arc(x, y, r * 0.5, 0, TAU); g.fill(); if (s.m > .6) glowDot(x, y, r * 3, [210, 226, 255], 0.18); }
  // the mover: steps between exposures along a line (warm only once found)
  const step = blink ? fr : 0; const mx0 = 1020, my0 = 430;
  const [mx, my] = P(mx0 + step * 46, my0 + step * 19);
  if (my < yR) { const found = seg(t, A.L02 + 0.9, A.L02 + 1.3); const col = [lerp(222, C.warm[0], found), lerp(232, C.warm[1], found), lerp(255, C.warm[2], found)];
    g.fillStyle = rgba(col, 0.95); g.beginPath(); g.arc(mx, my, 3.4, 0, TAU); g.fill(); glowDot(mx, my, 16, col, 0.45);
    // ghost positions of earlier exposures (motion echo)
    if (blink) for (let s2 = 0; s2 < step; s2++) { const [gx, gy] = P(mx0 + s2 * 46, my0 + s2 * 19); g.strokeStyle = rgba(col, 0.25 * found); g.lineWidth = 1; g.beginPath(); g.arc(gx, gy, 4, 0, TAU); g.stroke(); }
    // reticle lock with overshoot
    if (found > 0) { const kk = back(seg(t, A.L02 + 0.9, A.L02 + 1.5), 2.2), r = lerp(60, 22, kk); g.strokeStyle = rgba(C.warm, 0.9 * found); g.lineWidth = 1.4;
      for (let q = 0; q < 4; q++) { const a = q * TAU / 4 + Math.PI / 4; g.beginPath(); g.arc(mx, my, r, a - 0.35, a + 0.35); g.stroke(); }
      // the path the four exposures imply
      const [ax, ay] = P(mx0 - 60, my0 - 25), [bx, by] = P(mx0 + 3 * 46 + 70, my0 + 3 * 19 + 29); const kp = seg(t, A.L03, A.L03 + 1.2);
      g.setLineDash([3, 7]); g.strokeStyle = rgba(C.warm, 0.55 * kp); g.beginPath(); g.moveTo(ax, ay); g.lineTo(lerp(ax, bx, kp), lerp(ay, by, kp)); g.stroke(); g.setLineDash([]);
    }
  }
  // the raster line while writing
  if (ras < 1) { g.fillStyle = rgba(C.white, 0.85); g.fillRect(0, yR, W, 1.4); g.fillStyle = rgba(C.echo, 0.12); g.fillRect(0, yR - 30, W, 30); }
  // exposure counter (instrument corner) and frame marks
  if (u > 1.5) { g.font = `300 15px ${MONO}`; g.fillStyle = rgba(C.mid, 0.85); const s = `EXP ${fr + 1}/4 · 30 s`; spaced(g, s, 1620, 72, 1.6); texts.push('exp', s, 1620, 58, 1860, 76, true); }
  g.strokeStyle = rgba(C.echo, 0.35); g.lineWidth = 1;
  for (const [x, y, dx, dy] of [[60, 60, 1, 1], [W - 60, 60, -1, 1], [60, H - 60, 1, -1], [W - 60, H - 60, -1, -1]]) { g.beginPath(); g.moveTo(x, y + dy * 40); g.lineTo(x, y); g.lineTo(x + dx * 40, y); g.stroke(); }
  // the title, written by the scan: one thin title per film
  const tt = E.L03 + 0.5;
  if (t > tt) { quiet(70, 800, 760, 200, 0.75 * seg(t, tt, tt + 0.4) * (1 - seg(t, t1 - 0.3, t1)));
    block('title', t, tt, t1 - 0.3, 110, 900, [{ text: 'The Visitor', font: `200 68px ${SANS}`, sp: 1.5, col: C.hi, eh: 52, dur: 0.9 }, { text: 'THE STORY OF 3I/ATLAS', font: `300 18px ${MONO}`, sp: 2.4, dy: 44, eh: 12, delay: 0.7 }], 0.3); }
}

// ---------------------------------------------------------------- shot 'dome': low and close; the shutter opens, a cone sweeps the sky
function shotDome(t, t0, t1) {
  const u = t - t0, k = seg(t, t0, t1);
  const cam = cam3([lerp(14, 11, eio(k)), lerp(1.4, 1.1, k), lerp(16, 12.5, eio(k))], [0, lerp(4.2, 5.0, k), 0], 46);
  const open = ss(seg(u, 0.6, 3.2)); const az = lerp(-0.9, -0.2, eio(seg(u, 0.3, 4))) + 0.25 * Math.sin(u * 0.3) * seg(u, 4, 8);
  const alt = lerp(0.7, 1.05, eio(seg(u, 1.5, 5)));
  const SW = 0.0 + u * 1.6; // the reveal scan rises from the ground up (vertical sweep): height of the front
  const vb = (p, q, base) => { const y = (p[1] + q[1]) / 2; const d = SW - y; return base * (scanF(d, 0.6) * 1.4 + 0.75 * glowF(d, 3) + 0.35); };
  // ground echoes near the dome
  const near = [];
  for (let r = 6; r <= 40; r += 6) for (let a = 0; a < 64; a++) { const a0 = TAU * a / 64, a1 = TAU * (a + 1) / 64; near.push([[r * Math.cos(a0), -0.05, r * Math.sin(a0)], [r * Math.cos(a1), -0.05, r * Math.sin(a1)]]); }
  drawLines(near, cam, L => { const r = Math.hypot(L[0][0], L[0][2]); return 0.25 * Math.exp(-r / 30) * seg(u, 0, 1.5); }, C.echo, 0.9, 0.2);
  drawLines(DOME, cam, L => vb(L[0], L[1], 0.65), C.echo, 1.2, 0.5);
  drawLines(domeShell(az, open), cam, L => vb(L[0], L[1], 0.7), C.echo, 1.2, 0.5);
  if (open > 0.3) drawLines(scope(az, alt), cam, L => 0.55 * seg(open, 0.3, 0.8), C.hi, 1.2, 0.4);
  // rim light on the dome silhouette (cold)
  // the cone from the slit to the sky: the sky lights only inside it, and stays lit behind it
  const dir = [Math.cos(alt) * Math.cos(az), Math.sin(alt), Math.cos(alt) * Math.sin(az)];
  const sweepAz = az + 0.0;
  for (const s of STARS) {
    const d = [Math.cos(s.alt) * Math.sin(s.az), Math.sin(s.alt), -Math.cos(s.alt) * Math.cos(s.az)];
    const P = cam.p(cam.pos[0] + d[0] * 1e6, cam.pos[1] + d[1] * 1e6, cam.pos[2] + d[2] * 1e6);
    if (P[2] < 0 || P[0] < 0 || P[0] > W || P[1] < 0 || P[1] > H) continue;
    const ang = Math.acos(clamp(d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2], -1, 1));
    const inCone = Math.exp(-Math.pow(ang / 0.32, 2));
    const seen = seg(u, 2.2, 3.2) * (0.15 + 0.85 * clamp(inCone * 2.5 + seg(u, 5, 9) * 0.6));
    if (seen <= 0.02) continue; const r = 1.5 + 1.3 * s.m; g.fillStyle = rgba([214, 228, 255], seen * (0.3 + 0.7 * s.m)); g.fillRect(P[0] - r / 2, P[1] - r / 2, r, r);
  }
  // the cone edges
  if (open > 0.5) { const o = cam.p(0, 3.9, 0); const far = cam.p(dir[0] * 60, 3.9 + dir[1] * 60, dir[2] * 60); if (far[2] > 1)
    { const a = 0.22 * seg(open, 0.5, 1);
    g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(o[0], o[1], far[0], far[1]); gr.addColorStop(0, rgba(C.echo, a)); gr.addColorStop(1, rgba(C.echo, 0));
    const nx = -(far[1] - o[1]), ny = far[0] - o[0], nl = Math.hypot(nx, ny); const sp = 260;
    g.fillStyle = gr; g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(far[0] + nx / nl * sp, far[1] + ny / nl * sp); g.lineTo(far[0] - nx / nl * sp, far[1] - ny / nl * sp); g.closePath(); g.fill(); g.restore(); } }
  // readout: full sky every ~24 h (F20), written beside the dome
  block('net', t, A.L04 + 1.2, t1 - 0.3, 1240, 300, [
    { text: 'ATLAS NETWORK', font: `300 18px ${MONO}`, sp: 2.2, col: C.hi, eh: 13 },
    { text: 'WHOLE SKY · ~ EVERY 24 H', font: `300 16px ${MONO}`, sp: 1.8, dy: 26, eh: 11 },
    { text: 'HAWAIʻI ×2 · CHILE · SOUTH AFRICA', font: `300 16px ${MONO}`, sp: 1.8, dy: 22, eh: 11, delay: 0.5 }]);
  return { shutter: u > 0.6 && u < 0.7 };
}

// ---------------------------------------------------------------- orbit geometry (3I/ATLAS, F6/F7): hyperbola e = 6.12, q = 1.357 AU
const EC = 6.12, Q = 1.357, AH = Q / (EC - 1), MU = 2.9591e-4;       // AU, AU^3/day^2
function hypAt(days) {   // position (AU, in-plane) and true anomaly at t days from perihelion
  const n = Math.sqrt(MU / (AH * AH * AH)), M = n * days; let Hh = Math.asinh(M / EC);
  for (let i = 0; i < 30; i++) Hh -= (EC * Math.sinh(Hh) - Hh - M) / (EC * Math.cosh(Hh) - 1);
  const x = AH * (EC - Math.cosh(Hh)), y = AH * Math.sqrt(EC * EC - 1) * Math.sinh(Hh); return [x, y];
}
let BELT = [];
function buildBelt() { const R = mulberry(433); for (let i = 0; i < 46; i++) { const a = 2.1 + R() * 1.3, e = R() * 0.22, w = R() * TAU; BELT.push({ a, e, w, ph: R() }); } }
// overhead space: Sun at centre; AU → px with scale; the ping from the Sun lights orbits as echoes
function shotOrbits(t, t0, t1, opt = {}) {
  const u = t - t0, k = seg(t, t0, t1);
  const scale = opt.scale ?? lerp(150, 132, eio(k)), cx = opt.cx ?? 900, cy = opt.cy ?? 560, rot = -0.35;
  const toS = (x, y) => { const c = Math.cos(rot), s = Math.sin(rot); return [cx + (x * c - y * s) * scale, cy + (x * s + y * c) * scale * 0.62]; };   // a little tilt: ellipse squash
  const pingR = (opt.ping ?? u) * 2.4;                         // AU, the radial ping out of the Sun
  const pingB = r => scanF(r - pingR, 0.18) * 1.4 + (r < pingR ? 0.6 * Math.exp(-(pingR - r) / 3.5) + 0.25 : 0) + (opt.lit ?? 0);
  // asteroid ellipses
  g.save(); g.globalCompositeOperation = 'lighter';
  for (const b of BELT) { const n = 90; g.beginPath(); for (let i = 0; i <= n; i++) { const E2 = TAU * i / n; const x = b.a * (Math.cos(E2) - b.e), y = b.a * Math.sqrt(1 - b.e * b.e) * Math.sin(E2); const c = Math.cos(b.w), s = Math.sin(b.w); const [X, Y] = toS(x * c - y * s, x * s + y * c); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }
    const a = 0.3 * pingB(b.a) * (opt.dim ?? 1); if (a > 0.01) { g.strokeStyle = rgba(C.echo, a); g.lineWidth = 1; g.stroke(); } }
  // planets' orbits (Earth, Mars, Jupiter) a little brighter
  for (const [r, name] of [[1, 'EARTH'], [1.524, 'MARS'], [5.2, 'JUPITER']]) { g.beginPath(); for (let i = 0; i <= 160; i++) { const a = TAU * i / 160; const [X, Y] = toS(r * Math.cos(a), r * Math.sin(a)); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }
    const a = 0.7 * pingB(r) * (opt.dim ?? 1); if (a > 0.01) { g.strokeStyle = rgba(C.echo, a); g.lineWidth = 1.2; g.stroke(); const [lx, ly] = toS(r * Math.cos(-2.2), r * Math.sin(-2.2)); g.font = `300 15px ${MONO}`; g.fillStyle = rgba(C.lo, a * 1.6); spaced(g, name, lx + 8, ly - 6, 1.6); } }
  g.restore();
  // Sun
  const [sx, sy] = toS(0, 0); glowDot(sx, sy, 26, [255, 236, 200], 0.6); g.fillStyle = rgba([255, 245, 225], 1); g.beginPath(); g.arc(sx, sy, 3.5, 0, TAU); g.fill();
  // 3I/ATLAS: the open path (warm), drawn from far in to its current point
  const arrive = opt.arrive ?? seg(t, E.L05 - 0.6, E.L05 + 3.4);
  if (arrive > 0) {
    const dNow = lerp(-260, opt.endDays ?? 40, eio(arrive));
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineWidth = 1.6; g.strokeStyle = rgba(C.warm, 0.85); g.beginPath();
    let first = true; for (let d = -900; d <= dNow; d += 4) { const [x, y] = hypAt(d); const [X, Y] = toS(-x, y); first ? g.moveTo(X, Y) : g.lineTo(X, Y); first = false; } g.stroke();
    // where it will go: dashed, faint
    if (opt.future) { g.setLineDash([4, 8]); g.strokeStyle = rgba(C.warm, 0.35 * opt.future); g.beginPath(); first = true; for (let d = dNow; d <= dNow + 2000 * opt.future; d += 6) { const [x, y] = hypAt(d); const [X, Y] = toS(-x, y); first ? g.moveTo(X, Y) : g.lineTo(X, Y); first = false; } g.stroke(); g.setLineDash([]); }
    // motion echo ghosts
    for (let k2 = 1; k2 <= 5; k2++) { const [x, y] = hypAt(dNow - k2 * 16); const [X, Y] = toS(-x, y); g.strokeStyle = rgba(C.warm, 0.22 * (1 - k2 / 6)); g.lineWidth = 1; g.beginPath(); g.arc(X, Y, 4 + k2, 0, TAU); g.stroke(); }
    g.restore();
    const [x, y] = hypAt(dNow); const [X, Y] = toS(-x, y); glowDot(X, Y, 14, C.warm, 0.7); g.fillStyle = rgba(C.warm, 1); g.beginPath(); g.arc(X, Y, 3, 0, TAU); g.fill();
    return [X, Y];
  }
  return null;
}

// ---------------------------------------------------------------- shot 'gauge': speed on an arc; eccentricity trace crossing e = 1
function shotGauge(t, t0, t1) {
  const u = t - t0;
  // keep the orbit view dimmed on the left as context
  shotOrbits(t, t0 - 20, t1, { scale: 120, cx: 560, cy: 560, arrive: 1, endDays: 40, dim: 0.5, lit: 0.35, ping: 30 });
  // arc gauge (right)
  const cx = 1380, cy = 560, R = 230, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
  const kIn = seg(u, 0.2, 1.0), kv = eio(seg(t, A.L06 + 0.6, A.L06 + 3.2));
  const v = 58 * kv, ang = lerp(a0, a1, v / 80);
  g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = rgba(C.echo, 0.5 * kIn); g.lineWidth = 1.2;
  g.beginPath(); g.arc(cx, cy, R, a0, lerp(a0, a1, kIn)); g.stroke();
  for (let s = 0; s <= 80; s += 10) { const a = lerp(a0, a1, s / 80); if (a > lerp(a0, a1, kIn)) break; g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14)); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke();
    g.font = `300 15px ${MONO}`; g.fillStyle = rgba(C.lo, 0.9 * kIn); const s2 = String(s); g.fillText(s2, cx + Math.cos(a) * (R - 36) - g.measureText(s2).width / 2, cy + Math.sin(a) * (R - 36) + 5); }
  // the reading's arc (warm)
  if (kv > 0) { g.strokeStyle = rgba(C.warm, 0.9); g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R + 10, a0, ang); g.stroke(); glowDot(cx + Math.cos(ang) * (R + 10), cy + Math.sin(ang) * (R + 10), 12, C.warm, 0.8); }
  g.restore();
  if (kIn > 0) { g.font = `200 128px ${SANS}`; const s = kv > 0 ? Math.round(v).toString() : '0'; g.fillStyle = rgba(C.hi, 0.95 * kIn); const w = g.measureText(s).width; g.fillText(s, cx - w / 2, cy + 40);
    g.font = `300 16px ${MONO}`; g.fillStyle = rgba(C.mid, kIn); const s2 = 'KM/S · SPEED FAR FROM THE SUN'; spaced(g, s2, cx - spacedW(g, s2, 2) / 2, cy + 84, 2);
    if (kv >= 1) { texts.push('v', '58', cx - w / 2, cy - 60, cx + w / 2, cy + 40); texts.push('v2', s2, cx - 200, cy + 70, cx + 200, cy + 90); } }
  // eccentricity trace (bottom right): crosses the threshold line e = 1
  const tx = 1120, ty = 930, tw = 560, th = 90, ke = seg(t, A.L07 - 0.2, A.L07 + 2.6);
  if (t > A.L07 - 0.6) {
    const ka = seg(t, A.L07 - 0.6, A.L07 - 0.1);
    g.strokeStyle = rgba(C.echo, 0.35 * ka); g.lineWidth = 1; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + tw, ty); g.stroke();
    const yT = ty - th * (1 / 7); g.setLineDash([2, 5]); g.strokeStyle = rgba(C.mid, 0.6 * ka); g.beginPath(); g.moveTo(tx, yT); g.lineTo(tx + tw, yT); g.stroke(); g.setLineDash([]);
    g.font = `300 15px ${MONO}`; g.fillStyle = rgba(C.mid, 0.9 * ka); spaced(g, 'e = 1 · BOUND ↓ / UNBOUND ↑', tx + tw + 12, yT + 4, 1.4);
    g.strokeStyle = rgba(C.warm, 0.9); g.lineWidth = 1.6; g.beginPath();
    for (let i = 0; i <= 100 * ke; i++) { const x = i / 100; const e = 6.12 * eio(x); const X = tx + x * tw, Y = ty - th * (e / 7); i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke();
    if (ke > 0.9) block('ecc', t, A.L07 + 2.4, t1 - 0.4, tx, ty - th - 24, [{ text: 'ECCENTRICITY 6.1 · UNBOUND', font: `300 18px ${MONO}`, sp: 2, col: C.warm, eh: 13 }]);
  }
}

// ---------------------------------------------------------------- shot 'away': pull back and up; the open path runs off among the stars
function shotAway(t, t0, t1) {
  const k = eio(seg(t, t0, t1 - 3));
  const scale = lerp(132, 14, k), cy = lerp(560, 600, k);
  // stars return behind the pull-back
  const sv = seg(t, t0 + 1, t0 + 5);
  for (const s of PSTARS) { const a = sv * (0.2 + 0.6 * s.m); if (a < 0.02) continue; g.fillStyle = rgba([214, 228, 255], a); const r = 1.4 + 1.6 * s.m; g.fillRect(s.x - r / 2, s.y - r / 2, r, r); }
  const p = shotOrbits(t, t0 - 30, t1, { scale, cx: 960, cy, arrive: 1, endDays: lerp(40, 1400, k), dim: 0.8, lit: 0.3, ping: 30, future: seg(t, A.L08 - 1, A.L08 + 2) });
  // designation block (after "They named it…")
  block('name', t, A.L09 + 0.6, t1 - 0.5, 120, 170, [
    { text: '3I/ATLAS', font: `200 96px ${SANS}`, sp: 2, col: C.hi, eh: 72, dur: 0.9 },
    { text: 'C/2025 N1 · FIRST LOGGED AS A11pl3Z', font: `300 18px ${MONO}`, sp: 2, dy: 52, eh: 13, delay: 0.8 },
    { text: '3RD INTERSTELLAR OBJECT EVER FOUND', font: `300 18px ${MONO}`, sp: 2, dy: 28, eh: 13, delay: 1.2, col: C.warm }]);
  if (p) { g.strokeStyle = rgba(C.warm, 0.6 * seg(t, A.L08 - 0.5, A.L08 + 0.5)); g.lineWidth = 1; g.beginPath(); g.arc(p[0], p[1], 18, 0, TAU); g.stroke(); }
}

// ---------------------------------------------------------------- shot 'archive': source timeline, precovery ticks light backwards (F17)
const SRC = [ // day of year 2025 → label
  [127, 'TESS', '7 MAY'], [141, 'WEIZMANN', '21 MAY'], [142, 'ZTF', '22 MAY'], [172, 'RUBIN', '21 JUN'], [176, 'ATLAS', '25 JUN'], [182, 'ATLAS · REPORTED', '1 JUL'],
];
function shotArchive(t, t0, t1) {
  const x0 = 220, x1 = 1700, y = 620, d0 = 120, d1 = 186, X = d => x0 + (x1 - x0) * (d - d0) / (d1 - d0);
  const kIn = seg(t, t0, t0 + 0.8);
  g.strokeStyle = rgba(C.echo, 0.45 * kIn); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x0, y); g.lineTo(lerp(x0, x1, eo(kIn)), y); g.stroke();
  for (let d = d0; d <= d1; d += 1) { const xx = X(d); if (xx > lerp(x0, x1, eo(kIn))) break; const big = [121, 152, 182].includes(d); g.beginPath(); g.moveTo(xx, y); g.lineTo(xx, y + (big ? 14 : 6)); g.stroke();
    if (big) { g.font = `300 15px ${MONO}`; g.fillStyle = rgba(C.lo, 0.9 * kIn); const s = { 121: 'MAY', 152: 'JUN', 182: 'JUL' }[d]; spaced(g, s, xx + 6, y + 30, 1.6); } }
  // discovery marker first, then precoveries light from right to left
  SRC.slice().reverse().forEach(([d, who, date], i) => {
    const tt = A.L10 + 0.5 + i * 0.85, k = seg(t, tt, tt + 0.35); if (k <= 0) return;
    const xx = X(d), disc = i === 0, col = disc ? C.warm : C.hi, up = (i % 2 === 0) ? -1 : 1;
    const ping = seg(t, tt, tt + 1.2);
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = rgba(col, 0.6 * (1 - ping)); g.lineWidth = 1.2; g.beginPath(); g.arc(xx, y, 6 + ping * 40, 0, TAU); g.stroke(); g.restore();
    g.fillStyle = rgba(col, k); g.beginPath(); g.arc(xx, y, 4, 0, TAU); g.fill();
    const ly = y + up * (disc ? 140 : 70 + (i % 3) * 26);
    g.strokeStyle = rgba(col, 0.6 * k); g.lineWidth = 1; g.beginPath(); g.moveTo(xx, y + up * 8); g.lineTo(xx, ly - up * 18); g.stroke();
    block('src' + i, t, tt, t1 - 1.2, xx + 8, ly, [{ text: who, font: `300 15px ${MONO}`, sp: 1.8, col, eh: 12 }, { text: date, font: `300 15px ${MONO}`, sp: 1.6, dy: 20, eh: 10, delay: 0.1 }]);
  });
  block('pre', t, A.L10 + 4.6, t1 - 1.2, x0, 330, [{ text: 'BEFORE ANYONE NOTICED', font: `300 18px ${MONO}`, sp: 2.2, col: C.hi, eh: 13 }, { text: 'PRE-DISCOVERY IMAGES · 7 MAY → 1 JUL 2025', font: `300 16px ${MONO}`, sp: 1.8, dy: 26, eh: 11 }]);
}

// CRT collapse: the frame squeezes into a horizontal line (→ next chapter's scan front)
function crt(t, t1) {
  const k = seg(t, t1 - 1.2, t1 - 0.25); if (k <= 0) return;
  const img = g.getImageData(0, 0, W, H); const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; tmp.getContext('2d').putImageData(img, 0, 0);
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const sy = Math.max(0.004, 1 - eio(k)); const sx = 1 - 0.1 * seg(k, 0.85, 1);
  g.save(); g.translate(W / 2, H / 2); g.scale(sx, sy); g.drawImage(tmp, -W / 2, -H / 2); g.restore();
  const la = seg(k, 0.6, 1); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(C.white, 0.9 * la); g.fillRect(0, H / 2 - 1, W, 2); g.fillStyle = rgba(C.echo, 0.25 * la); g.fillRect(0, H / 2 - 8, W, 16); g.restore();
}

// ---------------------------------------------------------------- timeline of shots
let SHOTS;
export async function init(ctx) {
  cv = canvas(1); g = cv.getContext('2d');
  for (const Ln of ctx.C.lines) { A[Ln.id] = Ln.t0; E[Ln.id] = Ln.t1; }
  DUR = ctx.C.dur;
  buildTerrain(); buildDome(); buildStars(); buildPlate(); buildBelt();
  SHOTS = [
    ['land', 0, A.L02 - 0.5], ['plate', A.L02 - 0.5, A.L04 - 0.4], ['dome', A.L04 - 0.4, A.L05 - 0.2],
    ['orbits', A.L05 - 0.2, A.L06 - 0.2], ['gauge', A.L06 - 0.2, A.L08 - 2.6], ['away', A.L08 - 2.6, A.L10 - 0.4], ['archive', A.L10 - 0.4, DUR],
  ];
  // events for the mix
  const ev = evList();
  ev.add(0.6, 'ping', { gain: 1 });
  for (let k = 0; k < 6; k++) ev.add(2.2 + k * 1.6, 'surge', { gain: 0.6 });
  ev.add(A.L02 - 0.5, 'raster'); for (let k = 0; k < 4; k++) ev.add(A.L02 + 1.0 + k * 0.85, 'tick', { gain: 0.5 });
  ev.add(A.L02 + 0.9, 'lock'); ev.add(E.L03 + 0.5, 'write');
  ev.add(A.L04 + 0.2, 'servo', { dur: 3 }); ev.add(A.L05 - 0.2, 'ping', { gain: 0.8 });
  ev.add(E.L05 - 0.6, 'warm');
  ev.add(A.L06 + 0.6, 'ratchet', { dur: 2.6 }); ev.add(A.L06 + 3.2, 'lock');
  ev.add(A.L07 + 2.4, 'lock');
  ev.add(A.L08 - 2.6, 'silence', { dur: 2.4 });
  ev.add(A.L09 + 0.6, 'write');
  SRC.forEach((_, i) => ev.add(A.L10 + 0.5 + i * 0.85, 'ping', { gain: 0.45 }));
  ev.add(DUR - 1.2, 'crt');
  EV = ev.list;
}
export function render(t) {
  texts.reset();
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  for (const [id, t0, t1] of SHOTS) {
    if (t < t0 || t >= t1) continue;
    if (id === 'land') shotLand(t, t0, t1);
    if (id === 'plate') shotPlate(t, t0, t1);
    if (id === 'dome') shotDome(t, t0, t1);
    if (id === 'orbits') { shotOrbits(t, t0, t1); block('orb', t, t0 + 1.0, t1 - 0.3, 1320, 230, [{ text: 'KNOWN ORBITS · CLOSED', font: `300 18px ${MONO}`, sp: 2.2, col: C.hi, eh: 13 }, { text: 'NEW TRACK · OPEN', font: `300 18px ${MONO}`, sp: 2.2, col: C.warm, dy: 28, eh: 13, delay: E.L05 - t0 }]); }
    if (id === 'gauge') shotGauge(t, t0, t1);
    if (id === 'away') shotAway(t, t0, t1);
    if (id === 'archive') shotArchive(t, t0, t1);
    // scan wipe at each cut: a 1 px bright edge sweeping left → right over the first 0.45 s
    const kw = seg(t, t0, t0 + 0.45); if (t0 > 0 && kw < 1) { const x = W * eo(kw); const img = null; g.save(); g.fillStyle = '#000'; g.fillRect(x, 0, W - x, H); g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(C.white, 0.9); g.fillRect(x, 0, 1.5, H); g.fillStyle = rgba(C.echo, 0.12); g.fillRect(x - 40, 0, 40, H); g.restore(); }
  }
  // vignette
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 1.05); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  crt(t, DUR);
}
export const texts_ = () => texts.get();
export { texts_ as texts };
export function events() { return EV; }
