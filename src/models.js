import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import MESH from './assets/meshes.json';

const matCache = new Map();
// Все краски матовые: блика нет, а кадр на телефоне считается быстрее. Вид отличает только прозрачные и светящиеся детали
const KIND = {
  glass: { transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide },
  clear: { transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide },
  slat: { transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide },
};

export function mat(color, kind = 'paint') {
  const key = `${color}|${kind}`;
  if (!matCache.has(key)) {
    const m = new THREE.MeshLambertMaterial({ color, ...KIND[kind] });
    if (kind === 'glow') { m.emissive = new THREE.Color(color); }
    matCache.set(key, m);
  }
  return matCache.get(key);
}

let osbMat;
function osb() {
  if (osbMat) return osbMat;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'); g.fillStyle = '#c39a62'; g.fillRect(0, 0, 512, 512);
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    g.save(); g.translate(rnd() * 512, rnd() * 512); g.rotate(rnd() * Math.PI);
    g.fillStyle = `hsla(${28 + rnd() * 12},${35 + rnd() * 25}%,${42 + rnd() * 34}%,.55)`;
    g.fillRect(-14 * rnd() - 5, -2.5, 28, 3 + rnd() * 5); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  osbMat = new THREE.MeshLambertMaterial({ map: t });
  return osbMat;
}

export function textTexture(text, { color = '#fff', bg = null, font = '800 92px Arial, sans-serif', pad = 24 } = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = font; const w = Math.ceil(g.measureText(text).width) + pad * 2; const h = 128;
  c.width = w; c.height = h;
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { t, a: w / h };
}

// Собирает детали и сливает их по материалу, чтобы станок стоил единицы вызовов отрисовки.
class Kit {
  constructor() { this.parts = new Map(); this.group = new THREE.Group(); }
  add(geo, m, x, y, z, rot) {
    if (geo.index) geo = geo.toNonIndexed();
    if (rot) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])));
    geo.translate(x, y, z);
    if (!this.parts.has(m)) this.parts.set(m, []);
    this.parts.get(m).push(geo);
    return this;
  }
  // x, z — центр; y — низ детали
  box(x, y, z, w, h, d, m, o = {}) {
    const r = o.r ?? 0;
    const g = r ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d);
    return this.add(g, m, x, y + h / 2, z, o.rot);
  }
  // y — низ вертикального цилиндра или ось повёрнутого
  cyl(x, y, z, r, h, m, o = {}) {
    return this.add(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 24), m, x, o.rot ? y : y + h / 2, z, o.rot);
  }
  text(str, x, y, z, h, o = {}) {
    const { t, a } = textTexture(str, o);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(h * a, h), new THREE.MeshLambertMaterial({ map: t, transparent: !o.bg }));
    p.position.set(x, y, z); if (o.rot) p.rotation.set(...o.rot);
    this.group.add(p); return this;
  }
  done() {
    for (const [m, gs] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(gs.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; })), m);
      mesh.castShadow = !m.transparent && !m.emissive?.getHex(); mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    return this.group;
  }
}

const DARK = '#444b55', INK = '#2b3138', STEEL = '#aab2bb', BLUE = '#93afe0', WHITE = '#eceef0', CREAM = '#e9e3d0', GREY = '#8b939c';

function screenPanel(k, x, y, z, w, h, body = DARK) {
  k.box(x, y, z, w, h, 0.09, mat(body), { r: 0.02 });
  k.box(x, y + h * 0.52, z + 0.045, w * 0.74, h * 0.38, 0.012, mat('#2b6cb0', 'glow'));
  k.box(x, y + h * 0.84, z + 0.052, w * 0.7, h * 0.025, 0.006, mat('#7cc4ff', 'glow'));
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) k.box(x - w * 0.3 + i * w * 0.15, y + h * (0.27 + j * 0.07), z + 0.047, w * 0.1, h * 0.045, 0.012, mat('#c9ced4'));
  k.cyl(x - w * 0.3, y + h * 0.1, z + 0.045, 0.026, 0.04, mat('#c81e1e'), { rot: [Math.PI / 2, 0, 0] });
  k.cyl(x + w * 0.25, y + h * 0.1, z + 0.045, 0.03, 0.03, mat('#e5e7eb'), { rot: [Math.PI / 2, 0, 0] });
}

function beacon(k, x, y, z) {
  k.cyl(x, y, z, 0.012, 0.16, mat(STEEL, 'metal'), { seg: 8 });
  ['#22c55e', '#f59e0b', '#ef4444'].forEach((c, i) => k.cyl(x, y + 0.16 + i * 0.065, z, 0.028, 0.06, mat(c, 'glow'), { seg: 12 }));
}

function conveyor(k, s, H = 1.45) {
  const L = s.conv.len / 1000, sd = s.conv.side, x0 = (sd * s.w) / 2000, z = s.d / 2000 - 0.4, wd = 0.56;
  const c = mat(DARK), top = Math.min(H, s.h / 1000 * 0.72), head = Math.min(0.5, L * 0.5);
  const xh = x0 + sd * (L - head / 2), xr = x0 + sd * (L - head);
  k.box(x0 + sd * Math.min(0.12, L * 0.2) / 2, 0.1, z, Math.min(0.12, L * 0.2) + 0.1, 0.32, wd, c);
  const dx = xr - (x0 - sd * 0.05), dy = top - 0.42, len = Math.hypot(dx, dy) + 0.16;
  k.box((xr + x0) / 2, 0.26 + dy / 2 - 0.14, z, len, 0.27, wd, c, { rot: [0, 0, Math.atan2(dy, dx)] });
  k.box(xh, top - 0.24, z, head, 0.36, wd, c, { r: 0.03 });
  k.box(xh + sd * head * 0.18, top - 0.42, z, head * 0.55, 0.2, wd * 0.8, mat('#e0a100'));
  k.cyl(xh, top - 0.2, z - wd / 2 - 0.05, 0.08, 0.1, mat('#2f5fa8'), { rot: [Math.PI / 2, 0, 0] });
  for (const q of [-1, 1]) k.box(xh - sd * head * 0.3, 0, z + q * wd * 0.42, 0.05, top - 0.2, 0.05, mat(INK));
  k.box(xh, 0.05, z, head * 0.85, 0.52, wd * 0.88, mat('#3c6ea5'), { r: 0.02 });
}

const LATHE = {
  old: { base: INK, band: BLUE, left: CREAM, door: '#444b55', right: CREAM, brand: 'DOOSAN' },
};

function lathe(s) {
  const k = new Kit(), P = LATHE[s.look], w = s.w / 1000, d = s.d / 1000, h = s.h / 1000, F = d / 2;
  const hb = h * 0.2, ht = h * 0.36, uf = F - d * 0.14, ud = d * 0.86, uz = -F + ud / 2;
  k.box(0, 0, -0.02, w * 0.96, 0.07, d * 0.9, mat(INK));
  k.box(0, 0.07, 0, w, hb - 0.07, d, mat(P.base), { r: 0.03 });
  k.box(0, hb, -d * 0.02, w, ht - hb, d * 0.96, mat(P.band), { r: 0.03 });
  const a = 0.25, b = 0.4, c = 1 - a - b, uh = h - ht;
  const xl = -w / 2 + (w * a) / 2, xd = -w / 2 + w * (a + b / 2), xr = w / 2 - (w * c) / 2;
  k.box(xl, ht, uz, w * a - 0.012, uh - 0.05, ud, mat(P.left), { r: 0.035 });
  k.box(xd, ht, uz - 0.02, w * b, uh - 0.05, ud - 0.04, mat(P.door), { r: 0.02 });
  k.box(xr, ht, uz, w * c - 0.012, uh - 0.05, ud, mat(P.right), { r: 0.035 });
  k.box(0, h - 0.06, uz - 0.03, w * 0.985, 0.06, ud * 0.94, mat(DARK), { r: 0.02 });

  // Двери: створки, окна, ручки, направляющая
  const n = 1, dw = w * b;
  for (let i = 0; i < n; i++) {
    const x = xd - (w * b) / 2 + dw * (i + 0.5);
    k.box(x, ht + 0.03, uf, dw - 0.05, uh - 0.14, 0.06, mat(P.door), { r: 0.02 });
    const ww = dw * 0.52, wh = uh * 0.46;
    k.box(x - dw * 0.06, ht + uh * 0.3, uf + 0.03, ww + 0.08, wh + 0.08, 0.02, mat(INK), { r: 0.01 });
    k.box(x - dw * 0.06, ht + uh * 0.3 + 0.04, uf + 0.042, ww, wh, 0.008, mat('#5d7f9c', 'gloss'));
    k.box(x + dw * 0.4, ht + uh * 0.3, uf + 0.07, 0.035, uh * 0.4, 0.05, mat(STEEL, 'metal'), { r: 0.012 });
  }
  k.box(xd, ht - 0.03, uf + 0.03, w * b, 0.03, 0.1, mat(STEEL, 'metal'));
  k.box(xd, h - 0.115, uf + 0.015, w * b, 0.05, 0.06, mat(INK));

  const pw = Math.min(0.62, Math.max(0.42, w * c * 0.72)), ph = Math.min(uh * 0.86, 1.05);
  screenPanel(k, xr - w * c * 0.06, ht + (uh - ph) * 0.4, uf + 0.05, pw, ph);
  // Лючки, решётки и электрошкаф сзади
  for (let i = 0; i < 6; i++) k.box(xl, ht + uh * 0.2 + i * 0.035, uf + 0.004, w * a * 0.4, 0.012, 0.01, mat(INK));
  k.box(xl, ht + uh * 0.62, uf + 0.004, w * a * 0.34, uh * 0.16, 0.012, mat(GREY));
  for (let i = 0; i < Math.max(3, Math.round(w)); i++) {
    const m = Math.max(3, Math.round(w)), x = -w / 2 + (w * (i + 0.5)) / m;
    k.box(x, ht + 0.12, -F - 0.004, w / m - 0.08, uh - 0.3, 0.02, mat(P.right), { r: 0.01 });
    k.box(x + w / m * 0.32, ht + uh * 0.45, -F - 0.02, 0.03, 0.16, 0.02, mat(INK));
  }
  k.box(-w * 0.18, h * 0.2, F - 0.005, w * 0.3, h * 0.11, 0.014, mat(P.base)); 
  beacon(k, w / 2 - 0.12, h - 0.02, uz + ud * 0.25);
  k.text(P.brand, xd, h - 0.115 - 0.02, uf + 0.052, 0.12, { color: '#f4f6f8' });
  k.text(s.name.replace(/-\d$/, ''), w * 0.2, (hb + ht) / 2, d * 0.46 + 0.006, Math.min(0.26, (ht - hb) * 0.8), { color: P.band === BLUE ? '#16202e' : '#dfe5ec' });
  if (s.conv) conveyor(k, s, 1.35);
  if (s.feeder) feeder(k, s);
  return k.done();
}

// Профиль [z, y], вытянутый вдоль X от x0 до x1: так собраны наклонные кожухи
function prof(k, x0, x1, pts, m) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y))), { depth: x1 - x0, bevelEnabled: false });
  k.add(g.rotateY(Math.PI / 2), m, x0, 0, 0);
}
// Детали на наклонной грани между точками a и b профиля: x, u (0…1 вдоль грани), вынос наружу
function onSlope(k, [za, ya], [zb, yb]) {
  const L = Math.hypot(zb - za, yb - ya), t = Math.atan2(za - zb, yb - ya), ny = Math.sin(t), nz = Math.cos(t);
  const at = (u, o) => [ya + (yb - ya) * u + ny * o, za + (zb - za) * u + nz * o];
  return {
    L,
    box(x, u, o, w, h, d, m) { const [y, z] = at(u, o); k.box(x, y - h / 2, z, w, h, d, m, { rot: [-t, 0, 0] }); },
    knob(x, u, o, r, h, m) { const [y, z] = at(u, o); k.cyl(x, y, z, r, h, m, { rot: [Math.PI / 2 - t, 0, 0], seg: 18 }); },
    text(s, x, u, o, h, c) { const [y, z] = at(u, o); k.text(s, x, y, z, h, { ...c, rot: [-t, 0, 0] }); },
  };
}

// Mori Seiki CL-203 по фото: дверь сдвинута влево, справа видна рабочая зона
function mori(s) {
  const k = new Kit(), w = s.w / 1000, h = s.h / 1000, F = s.d / 2000, E = w / 2;
  const cr = mat('#e4e0d2'), nv = mat('#40527f'), gd = mat('#777a82'), dk = mat('#3a3e46'), ink = mat(INK), st = mat(STEEL, 'metal');
  k.box(0, 0, -0.02, w * 0.94, 0.06, F * 1.9, ink); k.box(0, 0.06, -0.03, w - 0.02, 0.5, F * 2 - 0.06, nv, { r: 0.015 });
  k.box(0, 0.55, -0.01, w, 0.26, F * 2 - 0.02, cr, { r: 0.02 });
  const zf = F - 0.07, zt = F - 0.38, side = [[-F, 0.8], [zf, 0.8], [zf, 1.2], [zt, 1.66], [zt, h - 0.02], [-F, h - 0.02]];
  prof(k, -E, -0.74, side, cr);
  const xo = 0.6, col = [[-F, 0.8], [zf, 0.8], [zf, 1.0], [F - 0.2, h], [-F, h]];
  prof(k, xo, E, col, cr);
  // Рабочая зона, револьвер и патрон
  k.box((xo - 0.74) / 2, 0.8, -F + 0.4, xo + 0.74, h - 0.84, 0.8, dk); prof(k, -0.74, xo, [[-0.1, 0.8], [zf - 0.03, 0.8], [zf - 0.03, 0.84], [-0.1, 1.05]], st);
  k.cyl(0.42, 1.38, 0.1, 0.2, 0.14, mat('#59616b', 'metal'), { rot: [0, 0, Math.PI / 2], seg: 10 }); k.box(0.52, 1.1, 0.02, 0.14, 0.5, 0.3, ink);
  for (let i = 0; i < 5; i++) k.box(0.4, 1.36 + 0.21 * Math.sin(i * 1.05 - 0.9), 0.1 + 0.21 * Math.cos(i * 1.05 - 0.9), 0.1, 0.06, 0.06, st);
  k.cyl(-0.05, 1.25, 0.12, 0.13, 0.16, st, { rot: [0, 0, Math.PI / 2] });
  // Верхний короб с табличкой
  k.box((xo - E) / 2, 1.66, -0.19, xo + E, h - 1.66, F * 2 - 0.36, cr, { r: 0.02 }); const zh = F - 0.37 + 0.003;
  k.box(-0.6, 1.76, zh, 0.62, 0.18, 0.012, mat('#34466f')); k.text('MORI SEIKI', -0.6, 1.876, zh + 0.008, 0.1, { color: '#f1f3f6', font: 'italic 800 84px Arial, sans-serif' }); k.text('CL-203', -0.6, 1.8, zh + 0.008, 0.075, { color: '#f1f3f6' });
  k.box(-0.13, 1.74, zh, 0.15, 0.23, 0.01, mat('#f3f5f7', 'matte')); k.box(-0.13, 1.79, zh + 0.006, 0.018, 0.12, 0.006, ink);
  // Дверь: низ вертикальный, верх с окном наклонён
  const a = [F - 0.02, 1.22], b = [F - 0.34, 1.69]; prof(k, -0.76, 0.26, [[F - 0.07, 0.84], [F - 0.02, 0.84], a, b, [b[0] - 0.05, b[1] - 0.03], [F - 0.07, 1.2]], gd);
  const S = onSlope(k, a, b); S.box(-0.14, 0.52, 0.004, 0.64, 0.33, 0.014, mat('#5c5f67')); S.box(-0.14, 0.52, 0.012, 0.54, 0.24, 0.01, mat('#9fb0b4', 'gloss')); S.box(-0.6, 0.5, 0.006, 0.26, 0.38, 0.006, mat('#f1f3ee', 'matte')); S.box(-0.6, 0.84, 0.01, 0.24, 0.05, 0.004, mat('#2f7d5b', 'matte'));
  const z = F - 0.017; for (const [x, y, c, sw, sh] of [[-0.62, 0.9, '#dfe9e2', 0.15, 0.24], [-0.4, 1.0, '#23262b', 0.2, 0.11], [-0.4, 0.88, '#e8833a', 0.2, 0.1], [-0.16, 0.9, '#e8833a', 0.2, 0.09]]) k.box(x, y, z, sw, sh, 0.004, mat(c, 'matte'));
  k.box(0.2, 0.98, F - 0.012, 0.03, 0.22, 0.024, ink, { r: 0.008 }); k.box((xo - 0.74) / 2, 0.81, F - 0.045, xo + 0.74, 0.03, 0.07, st);
  // Пульт на правой стойке
  const C = onSlope(k, [zf, 1.0], [F - 0.2, h]), px = (xo + E) / 2 - 0.01, key = mat('#aab1b9');
  C.box(px, 0.5, 0.03, 0.36, 0.96, 0.06, dk); C.box(px - 0.02, 0.74, 0.062, 0.24, 0.22, 0.01, mat('#202a35', 'gloss')); C.box(px - 0.02, 0.92, 0.062, 0.24, 0.05, 0.008, mat('#5a606a'));
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) C.box(px - 0.12 + i * 0.036, 0.46 + j * 0.036, 0.062, 0.026, 0.024, 0.008, key);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) C.box(px - 0.02 + i * 0.045, 0.14 + j * 0.07, 0.062, 0.034, 0.034, 0.008, mat(j ? '#d9dde1' : '#8d949c'));
  C.knob(px - 0.12, 0.3, 0.075, 0.026, 0.035, mat('#d11f1f')); C.knob(px + 0.09, 0.3, 0.07, 0.034, 0.025, ink); C.knob(px - 0.12, 0.16, 0.07, 0.018, 0.02, mat('#e0a100'));
  // Цоколь: дверца гидравлики, маслёнка, табличка
  const zb = F - 0.057; k.box(-0.55, 0.1, zb, 0.62, 0.42, 0.012, mat('#495c8b')); k.box(-0.6, 0.38, zb + 0.008, 0.16, 0.05, 0.008, ink); k.box(-0.62, 0.2, zb + 0.012, 0.05, 0.14, 0.02, ink); k.box(-0.42, 0.26, zb + 0.008, 0.2, 0.09, 0.006, mat('#c9ccc6', 'matte')); k.box(-0.9, 0.36, zb + 0.004, 0.14, 0.13, 0.006, mat('#eef0f2', 'matte'));
  k.box(0.08, 0.2, zb, 0.32, 0.3, 0.014, ink); k.box(0.08, 0.22, zb + 0.01, 0.24, 0.15, 0.014, mat('#ddd8bf')); k.box(0.62, 0.12, zb, 0.6, 0.34, 0.01, mat('#495c8b'));
  for (const x of [-0.5, 0.5]) k.box(x, 0.9, -F + 0.004, 0.84, h - 1.1, 0.008, mat('#d6d2c4'));
  return k.done();
}

// Lynx 300 по фото: графитовый кожух, широкая голубая полоса, вынесенный пульт
function lynx300(s) {
  const k = new Kit(), w = s.w / 1000, h = s.h / 1000, F = s.d / 2000, E = w / 2;
  const ch = mat('#34383f'), dr = mat('#2d3137'), bl = mat(BLUE), lg = mat('#d5d7d6'), ink = mat(INK), bk = mat('#1d2025'), st = mat(STEEL, 'metal');
  k.box(0, 0, -0.03, w * 0.98, 0.3, F * 2 - 0.1, bk, { r: 0.015 });
  prof(k, -E, E, [[-F, 0.3], [F - 0.03, 0.3], [F - 0.03, 0.56], [F - 0.1, 0.72], [-F, 0.72]], bl);
  const a = [F - 0.12, 0.72], b = [F - 0.42, h - 0.06], P = [[-F, 0.72], a, b, [b[0] - 0.04, h], [-F, h]], xd = 0.36, xl = -0.86;
  prof(k, -E, xl - 0.006, P, ch); prof(k, xl, xd, P.map(([z, y], i) => (i === 1 || i === 2 ? [z - 0.02, y] : [z, y])), ch); prof(k, xd + 0.006, E, P, lg);
  const S = onSlope(k, a, b), cx = (xl + xd) / 2 - 0.02;
  S.box(cx, 0.49, 0.015, xd - xl - 0.06, S.L * 0.92, 0.05, dr); S.box(cx - 0.02, 0.52, 0.042, 0.74, 0.54, 0.012, bk); S.box(cx - 0.02, 0.52, 0.05, 0.64, 0.45, 0.008, mat('#6f93ab', 'gloss'));
  S.box(cx + 0.5, 0.5, 0.06, 0.035, 0.36, 0.045, st); S.text('DOOSAN', cx - 0.02, 0.89, 0.044, 0.09, { color: '#eef2f6' });
  S.box(-1.2, 0.86, 0.004, 0.52, 0.012, 0.008, bk); S.box(-1.2, 0.3, 0.004, 0.52, 0.012, 0.008, bk); S.text('LYNX 300', -1.19, 0.72, 0.006, 0.12, { color: '#eef2f6' });
  k.box(cx, 0.71, F - 0.1, xd - xl, 0.03, 0.08, st);
  // Полка и тёмная ниша под светлой панелью справа
  k.box((xd + E) / 2, 0.76, F - 0.13, E - xd - 0.03, 0.15, 0.1, bk); k.box((xd + E) / 2, 0.91, F - 0.12, E - xd - 0.02, 0.05, 0.2, mat('#e2dfd2'), { r: 0.01 });
  S.box(1.15, 0.6, 0.004, 0.56, 0.5, 0.008, mat('#c8cbca'));
  // Пульт: глубокий тёмный шкаф перед светлой панелью
  const px = 0.62, pz = F - 0.2; k.box(px, 0.84, pz, 0.44, h - 0.9, 0.36, dr, { r: 0.02 }); screenPanel(k, px, 0.98, F - 0.05, 0.4, 0.64, '#3b4048'); k.box(px, 0.86, F - 0.04, 0.24, 0.1, 0.05, mat('#5a5148'), { r: 0.01 });
  k.box(-0.3, 0.36, F - 0.028, 0.72, 0.2, 0.008, mat('#87a3d3')); k.box(1.0, 0.36, F - 0.028, 0.6, 0.2, 0.008, mat('#87a3d3'));
  for (let i = 0; i < 3; i++) k.box(-1 + i, 0.84, -F + 0.004, 0.86, h - 1.0, 0.008, mat('#43484f'));
  beacon(k, E - 0.25, h - 0.01, -0.1); conveyor(k, s, 1.3);
  return k.done();
}

// FEELER FTC-30 по фото: бирюзовая дверь, светло-серые панели, тёмно-синий низ
function feeler(s) {
  const k = new Kit(), w = s.w / 1000, h = s.h / 1000, F = s.d / 2000, E = w / 2, H = h - 0.2;
  const lg = mat('#cdd0c8'), pg = mat('#d6d9d6'), tl = mat('#22b3bf'), nv = mat('#34586f'), bk = mat('#24272c'), ink = mat(INK), st = mat(STEEL, 'metal');
  k.box(0, 0, -0.02, w * 0.97, 0.06, F * 1.9, ink); k.box(0, 0.05, -0.02, w - 0.02, 0.55, F * 2 - 0.04, nv, { r: 0.015 });
  const body = (o) => [[-F, 0.6], [F - 0.05 - o, 0.6], [F - 0.05 - o, 1.12], [F - 0.27 - o, H], [-F, H]], x1 = -0.16, x2 = 0.76;
  prof(k, -E, -0.92, body(0.05), lg); prof(k, -0.91, x1, body(0.02), mat('#bfc2ba')); prof(k, x1, x2, body(0.05), nv); prof(k, x2 + 0.006, E, body(0), pg);
  for (const x of [-0.91, x1]) k.box(x, 0.62, F - 0.066, 0.016, 0.48, 0.02, mat('#8f938d'));
  k.box(-0.53, 0.68, F - 0.068, 0.56, 0.24, 0.008, lg); k.box(-1.23, 0.7, F - 0.098, 0.46, 0.36, 0.008, pg);
  // Дверь с решётчатым окном и логотипом
  const a = [F - 0.02, 1.13], b = [F - 0.24, H + 0.01]; prof(k, x1 + 0.02, x2 - 0.02, [[F - 0.09, 0.62], [F - 0.02, 0.62], a, b, [b[0] - 0.08, b[1]], [F - 0.09, 1.12]], tl);
  const S = onSlope(k, a, b), wx = 0.25, wh = 0.44; S.box(wx, 0.5, 0.008, 0.56, 0.5, 0.03, bk); S.box(wx, 0.5, 0.022, 0.46, wh - 0.04, 0.008, mat('#8ea7a6', 'gloss'));
  for (const q of [-0.5, 0.5]) { S.box(wx + q * 0.155, 0.5, 0.028, 0.022, wh, 0.012, bk); S.box(wx, 0.5 + (q * 0.135) / S.L, 0.028, 0.5, 0.022, 0.012, bk); }
  S.box(0.64, 0.62, 0.004, 0.13, 0.2, 0.006, mat('#f1f3f3', 'matte')); S.box(0.64, 0.26, 0.004, 0.11, 0.17, 0.006, mat('#c99a3c', 'matte'));
  const z = F - 0.017; k.box(0.22, 0.86, z, 0.6, 0.17, 0.008, mat('#1c5f86')); k.box(0.02, 0.86, z + 0.001, 0.2, 0.17, 0.008, mat('#eef1f2')); k.text('F', 0.02, 0.945, z + 0.007, 0.16, { color: '#17324a', font: 'italic 900 104px Arial, sans-serif' }); k.text('FEELER', 0.32, 0.945, z + 0.007, 0.13, { color: '#f4f7f8', font: '900 84px Georgia, serif', pad: 4 });
  k.box(0.64, 0.98, F - 0.014, 0.16, 0.025, 0.026, st, { r: 0.008 });
  // Пульт FANUC
  const C = onSlope(k, [F - 0.05, 1.12], [F - 0.27, H]), px = (x2 + E) / 2, sm = (x, u, c, r = 0.016) => C.knob(x, u, 0.03, r, 0.03, mat(c));
  C.box(px, 0.52, 0.008, 0.66, 0.5, 0.024, mat('#4a4744')); C.box(px - 0.15, 0.72, 0.022, 0.3, 0.2, 0.01, bk); C.box(px - 0.16, 0.72, 0.028, 0.21, 0.15, 0.006, mat('#4b5a4c', 'gloss')); C.box(px + 0.17, 0.72, 0.022, 0.24, 0.2, 0.01, mat('#d9dee2'));
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) C.box(px + 0.075 + i * 0.037, 0.61 + j * 0.075, 0.029, 0.028, 0.03, 0.006, mat(i > 3 ? '#7b858e' : '#2f86c9'));
  sm(px - 0.27, 0.38, '#d11f1f', 0.026); for (let i = 0; i < 5; i++) sm(px - 0.16 + i * 0.09, 0.4, i % 2 ? '#d7dbde' : '#22262b', 0.022); for (let i = 0; i < 7; i++) C.box(px - 0.12 + i * 0.05, 0.2, 0.024, 0.036, 0.035, 0.01, mat(i % 3 ? '#e0b45a' : '#efe9d8')); sm(px - 0.27, 0.2, '#2f9e55');
  k.text('FTC', px - 0.02, 1.0, F - 0.044, 0.11, { color: '#1b1f24' }); k.text('30', px + 0.2, 1.01, F - 0.044, 0.15, { color: '#1b1f24' }); k.box(px + 0.18, 0.8, F - 0.046, 0.22, 0.12, 0.006, mat('#2b2f34', 'matte'));
  k.box(px - 0.29, 0.82, F - 0.03, 0.11, 0.22, 0.05, bk, { r: 0.015 }); k.cyl(px - 0.29, 0.9, F - 0.004, 0.036, 0.008, st, { rot: [Math.PI / 2, 0, 0], seg: 20 });
  k.cyl(px + 0.24, H, F - 0.42, 0.06, 0.03, ink); k.cyl(px + 0.24, H + 0.03, F - 0.42, 0.052, 0.13, mat('#f08a00', 'glow'));
  // Чёрный шкаф сверху сзади, до полной высоты станка
  k.box(0.2, H, -F + 0.36, 1.3, h - H, 0.68, bk, { r: 0.015 }); k.box(0.2, H + 0.03, -F + 0.705, 0.18, 0.13, 0.006, mat('#e9ecee', 'matte'));
  k.box(0.2, 0.14, F - 0.037, 0.8, 0.3, 0.01, mat('#3e647c')); k.box(0.2, 0.34, F - 0.028, 0.14, 0.02, 0.02, st); k.box(1.1, 0.16, F - 0.037, 0.16, 0.09, 0.01, ink);
  for (let i = 0; i < 3; i++) k.box(-1.02 + i * 1.02, 0.7, -F + 0.004, 0.9, H - 0.85, 0.008, pg);
  conveyor(k, s, 1.25);
  return k.done();
}

// Податчик прутка слева от шпинделя
function feeder(k, s) {
  const w = s.w / 1000, L = s.feeder.len / 1000, fd = s.feeder.d / 1000, fh = s.feeder.h / 1000, x = -w / 2 - L / 2 - 0.02;
  // По видео: скруглённый кремовый кожух с тёмными окнами, графитовые низ и задняя крышка
  k.box(x, 0.05, 0, L * 0.94, fh * 0.58, fd * 0.8, mat('#343a40'), { r: 0.03 });
  k.box(x, fh * 0.6, fd * 0.12, L - 0.04, fh * 0.4, fd * 0.72, mat('#e4e0d4'), { r: 0.16 });
  k.box(x, fh * 0.6, -fd * 0.32, L - 0.04, fh * 0.37, fd * 0.34, mat('#454b52'), { r: 0.04 });
  for (const q of [-1, 1]) k.box(x + q * L * 0.23, fh * 0.68, fd * 0.44, L * 0.36, fh * 0.22, 0.09, mat('#2a3138', 'gloss'), { r: 0.04 });
  k.box(x, fh * 0.6, fd * 0.5, L * 0.3, 0.05, 0.05, mat(INK), { r: 0.02 });
  k.box(x - L * 0.2, fh * 0.38, fd * 0.4 + 0.01, 0.1, 0.16, 0.05, mat('#f2c300')); k.cyl(x - L * 0.08, fh * 0.45, fd * 0.4 + 0.03, 0.035, 0.05, mat('#c81e1e'), { rot: [Math.PI / 2, 0, 0], seg: 14 });
}

// Токарные Doosan из STEP производителя: сетка и точечные детали, которых в STEP нет
const SCREEN = { l2100: [0.7, 0.98, 0.862, 0.46, 0.75], p2600: [0.79, 1.1, 0.972, 0.42, 0.73], p400: [1.72, 1.23, 1.225, 0.54, 0.54], p700: [2.01, 1.11, 1.475, 0.43, 0.73] };
function stepLathe(s) {
  const g = decode(MESH[s.mesh], cad('paint')), k = new Kit(), [x, y, z, w, h] = SCREEN[s.mesh], gl = mat('#c9ced4');
  k.box(x, y + h * 0.54, z, w * 0.72, h * 0.36, 0.012, mat('#2b6cb0', 'glow'));
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) k.box(x - w * 0.32 + i * w * 0.128, y + h * (0.16 + j * 0.08), z, w * 0.09, h * 0.05, 0.012, gl);
  k.cyl(x - w * 0.32, y + h * 0.07, z, 0.024, 0.03, mat('#c81e1e'), { rot: [Math.PI / 2, 0, 0], seg: 16 });
  g.updateMatrixWorld(true); const ray = new THREE.Raycaster();
  // Дверцы наклонены, поэтому надпись ложится на самую переднюю точку под ней
  for (const [t, tx, ty, th, color] of s.marks || []) {
    const zs = [-1, 0, 1].flatMap((i) => [-1, 1].map((j) => { ray.set(new THREE.Vector3(tx + i * th * 2.5, ty + (j * th) / 2, 5), new THREE.Vector3(0, 0, -1)); return ray.intersectObject(g, true)[0]?.point.z ?? 0; }));
    k.text(t, tx, ty, Math.max(...zs) + 0.008, th, { color });
  }
  if (s.feeder) feeder(k, s);
  if (s.conv && s.mesh !== 'l2100') conveyor(k, s, 1.35);
  beacon(k, s.w / 2000 - 0.25, s.h / 1000 - 0.03, 0);
  g.add(k.done()); return g;
}

const VMC = {
  dnm750: { base: '#2b2f34', strip: '#d5d4cd', left: BLUE, door: '#3b3f44', right: '#3b3f44', head: '#30343a', brand: 'DOOSAN', arm: 1 },
  dnm: { base: INK, left: BLUE, door: '#343942', right: '#c4c9cf', head: '#343942', brand: 'DOOSAN' },
  f650: { base: '#1f2226', left: '#e8e6dd', door: '#25282c', right: '#e8e6dd', head: '#2c2f33', brand: 'HYUNDAI WIA', mist: 1 },
  f500: { base: '#343a43', left: '#e9e5d8', edge: '#26459b', door: '#262a30', right: '#e9e5d8', head: '#e3dfd2', brand: 'HYUNDAI WIA', mist: 1, arm: 1, pend: '#e9e5d8' },
  kia: { base: '#6e6f6d', left: '#c3c0b4', door: '#5f6266', right: '#c3c0b4', head: '#bdbaae', brand: 'HYUNDAI-KIA', arm: 1, pend: '#c3c0b4', lamp: '#f08a00' },
};

function vmc(s) {
  const k = new Kit(), P = VMC[s.look], w = s.w / 1000, d = s.d / 1000, h = s.h / 1000, F = d / 2;
  const hb = h * 0.17, eh = h * 0.735, ed = d * 0.74, ez = F - 0.1 - ed / 2, sw = w * 0.25, f = F - 0.1, uh = eh - hb;
  k.box(0, 0, 0, w * 0.97, 0.08, d * 0.96, mat(INK));
  k.box(0, 0.08, 0, w, hb - 0.08, d, mat(P.base), { r: 0.035 });
  for (const [sd, c] of [[-1, P.left], [1, P.right]]) {
    k.box(sd * (w / 2 - sw / 2), hb, ez, sw - 0.01, uh, ed, mat(c), { r: 0.04 });
    k.box(sd * (w / 2 + 0.002), hb + uh * 0.35, ez, 0.012, uh * 0.4, ed * 0.5, mat(INK), { r: 0.005 });
    k.box(sd * (w / 2 + 0.006), hb + uh * 0.39, ez, 0.012, uh * 0.32, ed * 0.44, mat('#5d7f9c', 'gloss'));
  }
  if (P.edge) for (const q of [-1, 1]) k.box(q * (w / 2 - 0.042), hb + 0.01, ez + ed / 2 - 0.068, 0.1, uh - 0.02, 0.16, mat(P.edge), { r: 0.01 });
  if (P.strip) k.box(0, hb * 0.98, 0, w + 0.006, uh * 0.17, d * 0.99, mat(P.strip), { r: 0.02 });
  const cw = w - 2 * sw;
  k.box(0, hb, ez, cw, uh * 0.3, ed - 0.04, mat(P.door));
  k.box(0, hb + uh * 0.3, ez - ed / 2 + 0.05, cw, uh * 0.7, 0.1, mat(P.door));
  k.box(0, eh - 0.1, f - 0.1, cw, 0.1, 0.12, mat(INK));
  k.box(0, hb + uh * 0.28, f - 0.04, cw, 0.04, 0.12, mat(STEEL, 'metal'));
  // Рабочая зона видна через открытый верх
  k.box(0, hb + uh * 0.3, ez + 0.02, cw * 0.86, 0.07, ed * 0.36, mat(STEEL, 'metal'));
  for (let i = -2; i <= 2; i++) k.box(0, hb + uh * 0.3 + 0.068, ez + 0.02 + i * ed * 0.06, cw * 0.86, 0.006, 0.018, mat(INK));
  k.box(-cw * 0.12, hb + uh * 0.3 + 0.07, ez + 0.02, 0.24, 0.13, 0.18, mat('#4b5563', 'metal'), { r: 0.01 });
  for (const sd of [-1, 1]) {
    k.box(sd * cw / 4, hb + uh * 0.32, f - 0.02, cw / 2 - 0.02, uh * 0.64, 0.05, mat(P.door), { r: 0.015 });
    k.box(sd * cw / 4, hb + uh * 0.47, f + 0.004, cw * 0.36, uh * 0.4, 0.02, mat(INK), { r: 0.01 });
    k.box(sd * cw / 4, hb + uh * 0.49, f + 0.014, cw * 0.32, uh * 0.36, 0.008, mat('#6b8dab', 'gloss'));
    k.box(sd * 0.06, hb + uh * 0.44, f + 0.04, 0.035, uh * 0.42, 0.05, mat(STEEL, 'metal'), { r: 0.012 });
  }
  // Колонна и шпиндельная бабка до полной высоты станка
  const hw = Math.min(0.95, w * 0.26);
  k.box(0, hb, -F + d * 0.2, hw * 1.15, h * 0.9 - hb, d * 0.22, mat(P.head), { r: 0.03 });
  k.box(0, h * 0.62, ez - ed * 0.18, hw, h * 0.38, d * 0.36, mat(P.head), { r: 0.05 });
  k.box(0, h * 0.7, ez - ed * 0.18 + d * 0.18, hw * 0.7, h * 0.2, 0.03, mat(INK), { r: 0.01 });
  k.cyl(0, h * 0.5, ez - ed * 0.05, 0.1, h * 0.14, mat(STEEL, 'metal'));
  k.cyl(-hw * 0.95, h * 0.62, ez - ed * 0.2, d * 0.15, 0.4, mat(P.head), { rot: [0, 0, Math.PI / 2], seg: 32 });
  // Электрошкаф и баки сзади
  k.box(w * 0.18, hb, -F + d * 0.07, w * 0.56, h * 0.6, d * 0.14, mat(P.right), { r: 0.03 });
  k.box(-w * 0.33, hb, -F + d * 0.09, w * 0.28, h * 0.32, d * 0.17, mat(GREY), { r: 0.03 });
  k.box(w * 0.18, hb + h * 0.4, -F - 0.004, 0.3, 0.3, 0.02, mat(INK));
  if (P.arm) {
    k.box(w / 2 - sw * 0.5, eh, f - 0.3, 0.09, 0.32, 0.09, mat(STEEL, 'metal'));
    k.box(w / 2 - sw * 0.5, eh + 0.26, f - 0.12, 0.09, 0.07, 0.45, mat(STEEL, 'metal'));
    k.box(w / 2 - sw * 0.5, eh - 0.16, f + 0.06, 0.06, 0.46, 0.06, mat(STEEL, 'metal'));
  }
  screenPanel(k, w / 2 - sw * 0.5, hb + uh * 0.3, f + 0.045, Math.min(0.56, sw * 0.8), Math.min(uh * 0.56, 1), P.pend || DARK);
  if (P.mist) {
    // Туманоуловитель EASYCUT с фильтром-цилиндром, как на видео
    const mx = w * 0.23, mz = ez + ed * 0.12, my = eh, mh = h - eh;
    k.box(mx, my, mz, 0.5, mh * 0.5, 0.42, mat('#cfc6ad'), { r: 0.03 }); k.cyl(mx, my + mh * 0.5, mz, 0.17, mh * 0.5, mat('#8f9296')); k.cyl(mx - 0.32, my, mz, 0.09, mh * 0.42, mat('#b9ae90'));
    k.text('EASYCUT', mx, my + 0.1, mz + 0.215, 0.09, { color: '#1d5fb8', bg: '#eef2f7' });
  }
  if (P.lamp) k.cyl(w / 2 - sw * 0.5, eh + 0.33, f - 0.05, 0.075, 0.12, mat(P.lamp, 'glow'));
  k.text(P.brand, -w / 2 + sw / 2 - 0.03, eh - 0.22, f + 0.006, 0.1, { color: P.left === BLUE ? '#101826' : '#26459b' });
  if (s.look === 'kia' || s.look[0] === 'f') k.text(s.name, 0, h - 0.24, ez - ed * 0.18 + d * 0.18 + 0.004, 0.17, { color: '#b91c1c', bg: '#f8fafc' });
  k.text(s.name, 0, P.strip ? hb * 0.5 : hb + uh * 0.15, P.strip ? F + 0.004 : f + 0.004, 0.2, { color: P.door === '#dfe3e0' ? '#26459b' : '#e8edf3' });
  beacon(k, w / 2 - 0.12, eh, ez);
  if (s.conv) conveyor(k, s, 1.5);
  return k.done();
}

function decode(parts, matFn) {
  const g = new THREE.Group();
  for (const p of parts) {
    const raw = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer;
    const mm = new Int16Array(raw(p.p)), pos = new Float32Array(mm.length);
    for (let i = 0; i < mm.length; i++) pos[i] = mm[i] / 1000;
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(new (p.t === 'u4' ? Uint32Array : Uint16Array)(raw(p.i)), 1));
    geo = geo.toNonIndexed(); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, matFn(p.c)); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  return g;
}

const hex = (c) => `#${new THREE.Color(...c).getHexString()}`;
const cad = (kind) => (c) => { const m = mat(hex(c), kind); if (m.side !== THREE.DoubleSide) m.side = THREE.DoubleSide; return m; };

function hermle() {
  const g = decode(MESH.hermle, cad('paint'));
  // Дуги дверей и зона выката конвейера в STEP висят над станком; на плане они лежат на полу
  g.add(decode(MESH.hermleZones, () => zoneMat));
  const k = new Kit();
  k.text('HERMLE', -0.35, 2.75, 4.35, 0.26, { color: '#c1121f' });
  k.text('HS flex', 0.45, 2.75, 4.35, 0.2, { color: '#33383e' });
  g.add(k.done());
  return g;
}
const zoneMat = new THREE.MeshBasicMaterial({ color: '#b91c1c', side: THREE.DoubleSide });

function ibarmia() {
  const k = new Kit(), W = 5.5, D = 4.062, F = D / 2, wh = mat('#e9ebec'), lg = mat('#a5a9ac'), dk = mat('#383e42');
  k.box(0, 0.05, 0.3, W, 0.42, D - 0.6, dk);
  // Тыльные экраны h = 2430
  for (let i = 0; i < 6; i++) k.box(-W / 2 + (W / 6) * (i + 0.5), 0.15, -F + 0.03, W / 6 - 0.012, 2.28, 0.05, wh);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(s * (W / 2 - 0.03), 0.15, -F + 0.42 + i * 0.85, 0.05, 2.28, 0.835, i % 2 ? lg : wh);
  // Передняя кабина глубиной 1500 и высотой 2940
  const cz = F - 0.75;
  for (const s of [-1, 1]) k.box(s * (W / 2 - 0.45), 0.47, cz, 0.9, 2.47, 1.5, wh, { r: 0.05 });
  k.box(0, 2.84, cz - 0.1, W - 1.8, 0.1, 1.2, dk);
  k.box(0, 0.47, F - 0.1, W - 1.8, 0.48, 0.14, lg);
  for (let i = 0; i < 4; i++) {
    const x = -1.4 + i * (2.8 / 3) , pw = 0.92;
    k.box(x, 0.93, F - (i === 0 || i === 3 ? 0.12 : 0.06), pw, 1.95, 0.05, i === 0 || i === 3 ? wh : lg, { r: 0.02 });
    k.cyl(x, 1.6, F - (i === 0 || i === 3 ? 0.095 : 0.035), 0.345, 0.02, dk, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    k.cyl(x, 1.6, F - (i === 0 || i === 3 ? 0.085 : 0.025), 0.31, 0.02, mat('#7f9fb8', 'gloss'), { rot: [Math.PI / 2, 0, 0], seg: 40 });
  }
  k.box(0, 1.35, F - 0.01, 0.05, 1.0, 0.05, dk, { r: 0.01 });
  // Стол 3000×850, C-ось и подвижная колонна
  k.box(-0.3, 0.47, cz - 0.15, 3.2, 0.45, 0.85, dk);
  k.box(-0.4, 0.92, cz - 0.15, 3, 0.09, 0.85, mat(STEEL, 'metal'));
  k.cyl(1.45, 0.92, cz - 0.15, 0.4, 0.16, mat(STEEL, 'metal'), { seg: 40 });
  k.box(0, 1.0, -0.05, W - 0.2, 1.7, 0.08, dk);
  k.box(-0.3, 0.47, -0.9, 1.2, 2.1, 1.1, wh, { r: 0.05 });
  k.box(-0.3, 1.5, 0.2, 0.5, 1.0, 0.7, lg, { r: 0.05 });
  k.cyl(-0.3, 1.2, 0.45, 0.13, 0.5, mat(STEEL, 'metal'));
  k.box(-0.3, 2.57, -1.3, 1.9, 0.3, 0.5, dk, { r: 0.12 });
  k.box(-0.3, 2.85, -0.8, 0.8, 0.28, 0.5, lg, { r: 0.05 });
  // Электрошкаф 790, конвейер до 1630, пульт 840
  k.box(W / 2 + 0.395, 0.1, -0.21, 0.78, 2.35, 1.2, lg, { r: 0.03 });
  k.box(W / 2 + 0.5, 0, 1.2, 0.95, 0.4, 1.5, dk, { r: 0.03 });
  k.box(W / 2 + 0.72, 0.72, 1.2, 1.35, 0.3, 0.62, dk, { rot: [0, 0, 0.98] });
  k.box(W / 2 + 1.29, 1.48, 1.2, 0.66, 0.35, 0.7, dk, { r: 0.03 });
  k.box(W / 2 + 1.3, 0.05, 1.2, 0.6, 1.0, 0.66, mat('#1f4e8c'), { r: 0.02 });
  k.box(2.15, 0, F + 0.35, 0.16, 1.0, 0.16, dk); k.box(2.15, 0.05, F + 0.12, 0.2, 0.12, 0.5, dk);
  screenPanel(k, 2.15, 0.85, F + 0.72, 0.8, 0.86, '#2b3036');
  k.text('IBARMIA', -W / 2 + 0.45, 2.3, F + 0.006, 0.24, { color: '#1b1f23' });
  k.text('ZVH45 L3000 STAR', -W / 2 + 0.45, 2.02, F + 0.006, 0.1, { color: '#8a1c6b' });
  return k.done();
}

function cmm(s) {
  const k = new Kit(), W = s.w / 1000, D = s.d / 1000, H1 = s.h / 1000, H2 = 2.7, F = D / 2, gl = mat('#dff0f2', 'clear'), al = mat('#eceff1'), bk = mat('#22262b');
  const n = 5, pw = W / n, xs = [0, 1, 2, 3, 4, 5].map((i) => -W / 2 + i * pw), xs2 = xs[3];
  k.box(0, 0, 0, W, 0.012, D, mat('#c8cbcd', 'matte'));
  const t = 0.055;
  for (const z of [F - t / 2, -F + t / 2]) for (let i = 0; i <= n; i++) k.box(Math.max(-W / 2 + t / 2, Math.min(W / 2 - t / 2, xs[i])), 0, z, t, i <= 3 ? H1 : H2, t, al);
  for (const x of [-W / 2 + t / 2, W / 2 - t / 2]) k.box(x, 0, 0, t, x < 0 ? H1 : H2, t, al);
  for (const z of [F - t / 2, -F + t / 2]) {
    k.box(0, 0, z, W, 0.07, t, al); k.box(0, 0.5, z, W, 0.03, t * 0.7, al); k.box(0, 2.1, z, W, 0.05, t * 0.8, al); k.box(0, H2 - 0.1, z, W, 0.12, t + 0.01, al);
    k.box((-W / 2 + xs2) / 2, H1 - 0.1, z, xs2 + W / 2, 0.1, t + 0.01, al);
    for (let i = 0; i < n; i++) k.box(xs[i] + pw / 2, 0.07, z, pw - t, (i < 3 ? H1 : H2) - 0.17, 0.012, gl);
  }
  for (const [x, h] of [[-W / 2 + t / 2, H1], [W / 2 - t / 2, H2]]) {
    k.box(x, 0, 0, t, 0.07, D, al); k.box(x, h - 0.1, 0, t + 0.01, 0.1, D, al);
    for (const q of [-1, 1]) k.box(x, 0.07, q * D / 4, 0.012, h - 0.17, D / 2 - t, gl);
  }
  k.box(xs2, H2, 0, 0.012, H1 - H2 - 0.1, D - t, gl); k.box(xs2, H2 - 0.1, 0, t, 0.1, D, al); k.box(xs2, H1 - 0.1, 0, t, 0.1, D, al);
  // Низ стекла закрыт полупрозрачной полосой с горизонтальными прорезями
  const sl = mat('#dcdcc0', 'slat'), sg = mat('#f3f4ec', 'slat');
  for (const z of [F - t / 2, -F + t / 2]) for (let i = 0; i < n; i++) { k.box(xs[i] + pw / 2, 0.07, z, pw - t, 0.42, 0.02, sl); for (let j = 0; j < 8; j++) k.box(xs[i] + pw / 2, 0.1 + j * 0.048, z, pw * 0.84, 0.016, 0.032, sg); }
  for (const x of [-W / 2 + t / 2, W / 2 - t / 2]) for (const q of [-1, 1]) { k.box(x, 0.07, q * D / 4, 0.02, 0.42, D / 2 - t, sl); for (let j = 0; j < 8; j++) k.box(x, 0.1 + j * 0.048, q * D / 4, 0.032, 0.016, D * 0.42, sg); }
  for (const x of [-W / 2 + t / 2, W / 2 - t / 2]) { k.box(x, 0.5, 0, t * 0.7, 0.03, D, al); k.box(x, 2.1, 0, t * 0.8, 0.05, D, al); k.box(x, 0.07, 0, t, 2.1, t, al); }
  // Дверь в правом торце и световые панели
  k.box(W / 2 - 0.02, 0.05, F * 0.35, 0.07, 2.15, 0.05, al); k.box(W / 2 - 0.02, 0.05, F * 0.35 - 0.95, 0.07, 2.15, 0.05, al); k.box(W / 2 + 0.02, 1.0, F * 0.35 - 0.12, 0.05, 0.3, 0.03, bk);
  for (let i = 0; i < 3; i++) for (const q of [-0.8, 0.8]) k.add(new THREE.PlaneGeometry(pw * 0.86, 1.25), mat('#f4f7f9', 'glow'), xs[i] + pw / 2, H1 - 0.12, q, [Math.PI / 2, 0, 0]);
  for (let i = 3; i < 5; i++) for (const q of [-0.8, 0.8]) k.add(new THREE.PlaneGeometry(pw * 0.86, 1.25), mat('#f4f7f9', 'glow'), xs[i] + pw / 2, H2 - 0.12, q, [Math.PI / 2, 0, 0]);
  // Наружный блок кондиционера на низкой крыше
  k.box(xs2 + 0.75, H2 + 0.02, F - 0.55, 1.2, 0.06, 0.8, al);
  k.box(xs2 + 0.75, H2 + 0.08, F - 0.55, 1.0, 0.72, 0.6, mat('#d8d2c2'), { r: 0.03 });
  k.box(xs2 + 0.75, H2 + 0.14, F - 0.24, 0.86, 0.6, 0.02, mat('#8a8371', 'matte'));
  k.box(xs2 + 0.75, H2 - 0.42, F - 0.2, 1.1, 0.26, 0.2, mat('#eceff1'), { r: 0.04 });
  // Мостовая CMM: 1277×1908×2777, чёрная, со светлым корпусом пиноли
  const cx = xs[1] + 0.15, gr = mat('#2a2e33'), lg = mat('#dfe3e2');
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(cx + a * 0.42, 0, b * 0.65, 0.16, 0.5, 0.16, bk);
  k.box(cx, 0.5, 0, 1.1, 0.24, 1.8, gr, { r: 0.01 });
  for (const a of [-1, 1]) k.box(cx + a * 0.56, 0.6, -0.1, 0.14, 1.12, 0.42, bk, { r: 0.03 });
  k.box(cx, 1.66, -0.1, 1.277, 0.24, 0.34, bk, { r: 0.03 });
  k.box(cx + 0.1, 1.5, 0.16, 0.3, 0.52, 0.2, lg, { r: 0.09 }); k.box(cx + 0.1, 2.0, 0.16, 0.09, 0.777, 0.09, bk, { r: 0.02 });
  k.box(cx + 0.1, 1.12, 0.16, 0.08, 0.4, 0.08, mat(STEEL, 'metal')); k.cyl(cx + 0.1, 0.98, 0.16, 0.028, 0.14, bk); k.cyl(cx + 0.1, 0.86, 0.16, 0.005, 0.12, mat('#c81e1e'));
  k.box(cx + 0.1, 1.7, 0.262, 0.06, 0.14, 0.006, mat('#2f9e7e'));
  k.text('HEXAGON', cx - 0.32, 1.78, 0.074, 0.1, { color: '#8fd3c8' });
  // Рабочее место, гранитный стол с приборами
  k.box(xs2 - 0.35, 0.72, 0.9, 0.8, 0.04, 0.6, mat('#e5e7eb')); for (const a of [-1, 1]) k.box(xs2 - 0.35 + a * 0.36, 0, 0.9, 0.04, 0.72, 0.5, bk);
  k.box(xs2 - 0.35, 0.86, 0.8, 0.5, 0.32, 0.03, bk); k.box(xs2 - 0.35, 0.88, 0.82, 0.46, 0.27, 0.01, mat('#2b6cb0', 'glow'));
  const tx = (xs[3] + xs[5]) / 2 + 0.05;
  k.box(tx, 0.62, 0.35, 1.9, 0.26, 1.1, gr, { r: 0.01 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(tx + a * 0.75, 0, 0.35 + b * 0.38, 0.12, 0.62, 0.12, bk);
  k.box(tx - 0.3, 0.88, 0.2, 0.2, 0.06, 0.2, bk); k.box(tx - 0.3, 0.94, 0.2, 0.06, 0.8, 0.06, mat(STEEL, 'metal')); k.box(tx - 0.22, 1.35, 0.2, 0.16, 0.12, 0.1, bk);
  k.box(tx, 0.18, 0.35, 1.5, 0.04, 0.8, bk); k.box(tx - 0.2, 0.22, 0.35, 0.55, 0.2, 0.4, mat('#c3c8cc'), { r: 0.04 });
  // MIC TRAC MT-3000: корпус, каретка, цифровой индикатор
  const fz = 0.62, fx = tx + 0.4, md = mat('#33383f');
  k.box(fx, 0.88, fz, 0.95, 0.2, 0.22, md, { r: 0.01 }); k.box(fx, 1.08, fz, 0.8, 0.03, 0.1, mat(STEEL, 'metal')); for (const q of [-0.36, 0.3]) k.box(fx + q, 1.08, fz, 0.14, 0.1, 0.16, md);
  k.cyl(fx + 0.42, 1.11, fz + 0.1, 0.04, 0.06, mat(STEEL, 'metal'), { rot: [Math.PI / 2, 0, 0] }); k.cyl(fx + 0.1, 1.08, fz - 0.05, 0.02, 0.2, md);
  k.box(fx + 0.1, 1.27, fz - 0.03, 0.34, 0.17, 0.12, mat('#8b9198'), { r: 0.02 }); k.box(fx + 0.03, 1.31, fz + 0.032, 0.15, 0.09, 0.006, mat('#2f5f86', 'glow'));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.box(fx + 0.17 + i * 0.035, 1.3 + j * 0.035, fz + 0.032, 0.024, 0.024, 0.008, mat('#e5e7eb'));
  k.text('MIC TRAC MT-3000', fx + 0.12, 1.02, fz + 0.113, 0.055, { color: '#f4f6f8' }); k.text('GAGEMAKER', fx - 0.22, 0.95, fz + 0.113, 0.055, { color: '#cfd4d9' });
  k.cyl(tx - 0.75, 0.88, 0.6, 0.045, 0.24, mat('#f1f5f9')); k.cyl(tx - 0.6, 0.88, 0.66, 0.045, 0.24, mat('#f1f5f9'));
  return k.done();
}

// HYDMECH S-20A по фото: рама опускается вправо к двигателю, пульт стоит отдельно
function saw(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000, F = d / 2, T = 0.787;
  const g = mat('#b4b9bd'), old = s.look === 'old', b = mat(old ? '#4a4f56' : '#262b31'), st = mat(STEEL, 'metal'), con = mat('#dfe1df'), yel = '#f5c400', rx = [Math.PI / 2, 0, 0];
  const bx = -0.35, bw = 1.3, bz = F - 0.72;
  // Тумба, губки и стол 787 мм
  for (const x of [bx - bw / 2 + 0.1, bx + bw / 2 - 0.1]) for (const z of [bz - 0.32, bz + 0.32]) k.box(x, 0, z, 0.1, 0.07, 0.1, b);
  k.box(bx, 0.07, bz, bw, 0.43, 0.8, b, { r: 0.015 }); k.box(bx, 0.5, bz, bw + 0.05, 0.035, 0.85, b);
  k.box(bx + 0.15, 0.535, bz - 0.05, 0.66, T - 0.575, 0.6, b); k.box(bx + 0.15, T - 0.04, bz - 0.05, 0.72, 0.04, 0.7, mat('#4b5259', 'metal'));
  k.box(bx - 0.2, T, bz - 0.12, 0.12, 0.2, 0.42, b, { r: 0.01 }); k.box(bx + 0.52, T, bz - 0.12, 0.09, 0.17, 0.42, b, { r: 0.01 });
  k.box(bx + 0.12, T, bz + 0.16, 0.42, 0.05, 0.1, mat('#6b5648', 'metal'), { rot: [0, -0.35, 0] });
  // Рольганг подачи за пилой
  for (const q of [-1, 1]) k.box(bx + 0.15 + q * 0.36, T - 0.13, -F + 0.42, 0.04, 0.1, 0.84, b);
  for (let i = 0; i < 6; i++) k.cyl(bx + 0.15, T - 0.045, -F + 0.07 + i * 0.14, 0.035, 0.68, st, { rot: [0, 0, Math.PI / 2], seg: 14 });
  for (const q of [-1, 1]) k.box(bx + 0.15 + q * 0.34, 0, -F + 0.08, 0.05, T - 0.13, 0.05, b);
  // Пильная рама одним профилем
  const zf = bz - 0.12, t = 0.2, E = w / 2, sh = new THREE.Shape([[-E, 0.83], [-E + 0.03, h - 0.06], [-E + 0.34, h], [E - 0.17, h - 0.3], [E - 0.15, h - 0.42], [0.62, h - 0.5], [0.3, h - 0.35], [-0.42, h - 0.215], [-0.5, h - 0.25], [-0.6, 0.79]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.add(new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }), g, 0, 0, zf - t / 2);
  const f = zf + t / 2 + 0.012, slope = -Math.atan2(0.3, w - 0.51), top = (x) => h - (0.3 * (x + E - 0.34)) / (w - 0.51);
  k.box(-0.87, 0.94, f, 0.27, 0.23, 0.03, b); k.cyl(-0.87, 1.055, f + 0.03, 0.05, 0.05, st, { rot: rx }); k.box(-0.8, 0.95, f + 0.04, 0.03, 0.26, 0.03, st); k.cyl(-0.8, 1.17, f + 0.04, 0.018, 0.12, mat('#c81e1e'), { seg: 10 });
  for (let i = 0; i < 4; i++) k.box(-1.09 + i * 0.145, 0.83, f, 0.014, 0.09, 0.03, g);
  // Полотно и направляющие
  for (const x of [-0.42, 0.22]) { k.box(x, 0.9, zf + 0.03, 0.08, top(x) - 1.0, 0.09, g, { r: 0.01 }); k.box(x, 0.85, zf + 0.03, 0.1, 0.09, 0.12, b); }
  k.box(-0.1, 0.845, zf, 1.1, 0.03, 0.005, st);
  // Редуктор и двигатель справа, гидроцилиндр подъёма
  k.box(0.74, 0.8, f + 0.03, 0.24, 0.2, 0.14, mat('#a3a9ad'), { r: 0.04 }); k.cyl(0.74, 0.9, f + 0.12, 0.08, 0.05, g, { rot: rx });
  k.cyl(1.0, 0.91, f + 0.04, 0.085, 0.27, mat('#8d9499'), { rot: [0, 0, Math.PI / 2] }); k.cyl(1.145, 0.91, f + 0.04, 0.092, 0.06, mat('#7a8187'), { rot: [0, 0, Math.PI / 2] });
  k.box(0.72, 0.1, zf - 0.22, 0.5, 0.78, 0.26, b); k.cyl(0.38, 0.52, zf + 0.12, 0.035, 0.46, b); k.cyl(0.38, 0.9, zf + 0.12, 0.018, 0.12, st);
  // Отдельный пульт
  const cx = E - 0.4, cz = F - 0.27, tilt = 0.5;
  k.box(cx, 0, cz, 0.64, 0.74, 0.44, b, { r: 0.01 }); k.box(cx, 0.73, cz, 0.79, 0.1, 0.5, con, { r: 0.015 });
  k.box(cx, 0.86, cz - 0.02, 0.79, 0.07, 0.5, con, { r: 0.015, rot: [tilt, 0, 0] }); k.box(cx, 0.8, cz - 0.17, 0.77, 0.2, 0.14, con);
  const on = (x, u, r, hh, m) => k.cyl(cx + x, 0.895 + 0.037 * Math.cos(tilt) - u * Math.sin(tilt), cz - 0.02 + 0.037 * Math.sin(tilt) + u * Math.cos(tilt), r, hh, m, { rot: [tilt, 0, 0], seg: 14 });
  const plate = (x, u, pw, pd, m, up = 0) => k.box(cx + x, 0.892 + (0.037 + up) * Math.cos(tilt) - u * Math.sin(tilt), cz - 0.02 + (0.037 + up) * Math.sin(tilt) + u * Math.cos(tilt), pw, 0.006, pd, m, { rot: [tilt, 0, 0] });
  plate(0.08, 0, 0.42, 0.3, mat('#2b323b')); if (old) for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) plate(-0.07 + i * 0.045, -0.02 + j * 0.05, 0.03, 0.03, mat(['#3d9be0', '#f0c02c', '#3fae49'][(i + j) % 3]), 0.004); else plate(0.03, -0.04, 0.19, 0.12, mat('#8fa3a0', 'glow'), 0.004); plate(-0.28, 0, 0.14, 0.3, mat('#1b1f24'));
  on(0.23, -0.09, 0.024, 0.05, mat('#d11f1f')); for (let i = 0; i < 5; i++) on(-0.05 + i * 0.045, 0.07, 0.011, 0.02, mat('#d7dbde')); for (const u of [-0.08, 0.05]) on(-0.28, u, 0.035, 0.03, mat('#111418'));
  // Наклейки
  const face = (txt, x, y, z, hh, o) => k.text(txt, x, y, z, hh, o);
  face(old ? 'HYD-MECH' : 'HYDMECH', -0.62, top(-0.62) - 0.085, f + 0.002, 0.095, { color: '#15181b', bg: yel, rot: [0, 0, slope] }); face('S-20A', 0.45, top(0.45) - 0.09, f + 0.002, 0.11, { color: old ? '#d9a800' : yel, bg: old ? null : '#15181b', rot: [0, 0, slope] });
  for (const [x, c] of [[-0.31, '#3fae49'], [-0.15, '#f0a02c'], [0.01, '#3d9be0'], [0.17, '#3d9be0']]) k.box(x, top(x) - 0.145, f - 0.006, 0.15, 0.1, 0.012, mat(c, 'matte'), { rot: [0, 0, slope] });
  k.box(bx - 0.05, 0.16, bz + 0.403, 0.44, 0.27, 0.006, mat(yel, 'matte')); for (const x of [-0.14, 0, 0.14]) k.box(bx - 0.05 + x, 0.19, bz + 0.407, 0.11, 0.17, 0.004, mat('#f4f4ef', 'matte'));
  // Табличка на стойке: у новой пилы белая с красным, у старой чёрная с жёлтым
  k.box(cx - 0.07, 0.3, cz + 0.223, 0.4, 0.4, 0.006, mat(old ? '#1d2024' : '#f4f4f2', 'matte')); for (const y of [0.55, 0.66]) k.box(cx - 0.07, y, cz + 0.227, old ? 0.28 : 0.38, old ? 0.018 : 0.035, 0.004, mat(old ? yel : '#b3202a', 'matte'));
  return k.done();
}

function crane(s) {
  const k = new Kit(), y = mat('#e8a90c'), h = s.h / 1000, L = 4.5;
  k.cyl(0, 0, 0, 0.36, 0.03, y); k.cyl(0, 0, 0, 0.18, h - 0.1, y, { seg: 32 });
  k.box(0.26, h - 1.75, 0, 0.14, 1.7, 0.34, y, { r: 0.02 });
  k.cyl(0, h - 1.7, 0, 0.21, 0.12, y); k.cyl(0, h - 0.3, 0, 0.21, 0.16, y);
  k.box(L / 2 - 0.2, h - 0.03, 0, L, 0.03, 0.2, y); k.box(L / 2 - 0.2, h - 0.33, 0, L, 0.03, 0.2, y); k.box(L / 2 - 0.2, h - 0.32, 0, L, 0.3, 0.018, y);
  k.box(L - 0.2, h - 0.38, 0, 0.03, 0.42, 0.3, y);
  k.box(1.5, h - 0.52, 0, 0.26, 0.24, 0.2, mat('#d9a406')); k.box(1.5, h - 0.8, 0, 0.22, 0.28, 0.18, mat('#c22626'), { r: 0.03 });
  k.cyl(1.5, 1.7, 0, 0.012, h - 2.5, mat(INK), { seg: 6 }); k.cyl(1.56, 1.2, 0, 0.012, h - 2.0, mat(INK), { seg: 6 });
  k.box(1.5, 1.55, 0, 0.09, 0.16, 0.05, mat('#c22626')); k.box(1.56, 1.05, 0, 0.07, 0.2, 0.05, mat('#f2c300'));
  for (const q of [1, -1]) {
    k.text('KAVERIT', 1.15, h - 0.175, q * 0.012, 0.2, { color: '#fff', bg: '#1f4a9c', rot: [0, q > 0 ? 0 : Math.PI, 0] });
    k.text('1 TON', 2.35, h - 0.175, q * 0.012, 0.24, { color: '#1a1a1a', rot: [0, q > 0 ? 0 : Math.PI, 0] });
  }
  k.text('MAX LIFT 500 KG', 0, 1.9, 0.186, 0.13, { color: '#b91c1c', bg: '#f8fafc' });
  return k.done();
}

function mezz(s) {
  const k = new Kit(), W = s.w / 1000, D = s.d / 1000, H = s.h / 1000, fl = 97 * 0.0254, st = mat('#474d57'), ob = osb(), wood = mat('#d9b57e', 'matte');
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    k.box(a * (W / 2 - 0.12), 0, b * (D / 2 - 0.1), 0.2, fl - 0.3, 0.2, st);
    k.box(a * (W / 2 - 0.12), 0, b * (D / 2 - 0.1), 0.34, 0.02, 0.34, st);
    k.box(a * (W / 2 - 0.12), fl - 0.98, b * (D / 2 - 0.45), 0.07, 0.95, 0.07, st, { rot: [b * 0.8, 0, 0] });
    k.box(a * (W / 2 - 0.47), fl - 0.98, b * (D / 2 - 0.1), 0.07, 0.95, 0.07, st, { rot: [0, 0, -a * 0.8] });
  }
  for (const b of [-1, 1]) k.box(0, fl - 0.34, b * (D / 2 - 0.1), W, 0.3, 0.16, st);
  for (const a of [-1, 1]) k.box(a * (W / 2 - 0.1), fl - 0.34, 0, 0.16, 0.3, D, st);
  for (let i = 1; i < 6; i++) k.box(0, fl - 0.24, -D / 2 + (D * i) / 6, W - 0.2, 0.18, 0.08, st);
  k.box(0, fl - 0.05, 0, W, 0.05, D, wood);
  for (const z of [-1, 0.6, 1.8]) k.box(0, fl - 0.42, z, 1.3, 0.04, 0.12, mat('#ffffff', 'glow'));
  // Комната из OSB: окно спереди, дверной проём справа. Стены раздельно по граням, чтобы текстура шла в масштабе
  const y0 = fl, hh = H - fl, x1 = W / 2 - 0.3, z1 = D / 2 - 0.3, x0 = -W / 2 + 0.02, z0 = -D / 2 + 0.02, th = 0.05;
  const panel = (x, y, z, w, h, d) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) + z : p.getX(i) + x) / 1.3, (Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) + z : p.getY(i) + y) / 1.3);
    k.add(g, ob, x, y + h / 2, z);
  };
  const RW = x1 - x0, wx = x0 + 0.75, ww = 1.15, wy = 1.15, wh = 1.0;
  panel(x0 + 0.375, y0, z1, 0.75, hh, th); panel(wx + ww + (x1 - wx - ww) / 2, y0, z1, x1 - wx - ww, hh, th);
  panel(wx + ww / 2, y0, z1, ww, wy, th); panel(wx + ww / 2, y0 + wy + wh, z1, ww, hh - wy - wh, th);
  for (const x of [wx, wx + ww]) k.box(x, y0 + wy, z1, 0.05, wh, 0.12, wood);
  for (const y of [wy - 0.03, wy + wh]) k.box(wx + ww / 2, y0 + y, z1, ww + 0.1, 0.05, 0.12, wood);
  const dz = z0 + 0.45, dw = 0.95, dh = 2.05;
  panel(x1, y0, (z0 + dz) / 2, th, hh, dz - z0); panel(x1, y0, (dz + dw + z1) / 2, th, hh, z1 - dz - dw); panel(x1, y0 + dh, dz + dw / 2, th, hh - dh, dw);
  k.box(x0 + 0.02, y0, (z0 + z1) / 2, 0.04, hh, z1 - z0, mat('#e7e4dc', 'matte'));
  k.box((x0 + x1) / 2, y0, z0 + 0.02, RW, hh, 0.04, mat('#e7e4dc', 'matte'));
  panel((x0 + x1) / 2, H - 0.04, (z0 + z1) / 2, RW + 0.06, 0.04, z1 - z0 + 0.06);
  // Компрессоры по планировке
  const px = (x, y) => [(x - 737.7) * 0.0254, (y - 114) * 0.0254];
  for (const [x, y, w, d, h, c] of [[736.7, 68.5, 2.439, 0.912, 1.6, '#2d5f9e'], [709.3, 160.6, 0.923, 1.528, 1.4, '#2d5f9e'], [770.9, 158, 0.605, 1.826, 1.3, '#59616b']]) {
    const [cx, cz] = px(x, y); k.box(cx * 0.88, y0, cz * 0.9, w * 0.88, h, d * 0.9, mat(c), { r: 0.05 });
  }
  // Ограждение
  const rail = (ax, az, bx, bz, n) => {
    const L = Math.hypot(bx - ax, bz - az), al = Math.abs(bx - ax) > 0.1;
    for (const y of [0.55, 1.08]) k.box((ax + bx) / 2, y0 + y, (az + bz) / 2, al ? L : 0.05, 0.05, al ? 0.05 : L, st);
    for (let i = 0; i <= n; i++) k.box(ax + ((bx - ax) * i) / n, y0 - 0.25, az + ((bz - az) * i) / n, 0.07, 1.36, 0.05, st);
  };
  rail(-W / 2 + 0.1, D / 2 - 0.02, W / 2 - 0.05, D / 2 - 0.02, 3);
  rail(W / 2 - 0.02, D / 2 - 0.05, W / 2 - 0.02, dz + dw + 0.2, 4);
  // Лестница у проёма
  for (const q of [-0.22, 0.22]) k.box(W / 2 + 0.2, 0, dz + dw / 2 + q, 0.04, fl + 1.0, 0.07, mat('#8a4b2b'), { rot: [0, 0, 0.09] });
  for (let i = 1; i < 11; i++) k.box(W / 2 + 0.36 - i * 0.027, i * 0.29, dz + dw / 2, 0.05, 0.03, 0.44, mat('#8a4b2b'));
  return k.done();
}

function table(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000;
  k.box(0, h - 0.06, 0, w, 0.06, d, mat('#c79c63', 'matte'), { r: 0.01 });
  const long = Math.max(w, d), n = Math.max(1, Math.round(long / 1.4)), ax = w > d;
  for (let i = 0; i <= n; i++) for (const q of [-1, 1]) {
    const a = -long / 2 + 0.08 + ((long - 0.16) * i) / n, b = q * (Math.min(w, d) / 2 - 0.08);
    k.box(ax ? a : b, 0, ax ? b : a, 0.07, h - 0.06, 0.07, mat('#3f73b8'));
  }
  k.box(0, 0.22, 0, w - 0.2, 0.03, d - 0.2, mat(GREY));
  let s0 = 11; const r = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n * 3; i++) {
    const a = (r() - 0.5) * (long - 0.7), b = (r() - 0.5) * (Math.min(w, d) - 0.5), z = 0.18 + r() * 0.2;
    k.box(ax ? a : b, h, ax ? b : a, z * 1.3, 0.08 + r() * 0.18, z, i % 3 ? mat(i % 2 ? '#2563c4' : '#b98a55', 'matte') : mat(STEEL, 'metal'), { r: 0.01 });
  }
  return k.done();
}

function shelf(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000, n = Math.max(1, Math.round(w / 1.8)), box = s.goods === 'box';
  let s0 = 5; const r = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i <= n; i++) for (const q of [-1, 1]) k.box(-w / 2 + 0.03 + ((w - 0.06) * i) / n, 0, q * (d / 2 - 0.03), 0.05, h, 0.05, mat('#2f5fa8'));
  for (let j = 0; j < 4; j++) {
    const y = 0.12 + (j * (h - 0.35)) / 3;
    k.box(0, y, 0, w, 0.05, d - 0.02, mat('#dd7a1c'));
    if (j < 3 || box) for (let x = -w / 2 + 0.3; x < w / 2 - 0.2; x += 0.36 + r() * 0.1) {
      if (r() < 0.12) continue;
      const bh = box ? 0.2 + r() * 0.2 : 0.1 + r() * 0.24;
      k.box(x, y + 0.05, 0, 0.3, Math.min(bh, h - y - 0.02), d * (0.55 + r() * 0.25), box ? mat('#bd9260', 'matte') : mat(r() < 0.5 ? '#8d949b' : '#565d66', 'metal'), { r: 0.006 });
    }
  }
  return k.done();
}

function rack(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000, st = mat('#4f6272');
  const m = [mat(STEEL, 'metal'), mat('#6b7280', 'metal'), mat('#d1d5db', 'metal'), mat('#b98a55', 'matte')];
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + 0.35 + ((w - 0.7) * i) / 3;
    k.box(x, 0, -d / 2 + 0.1, 0.16, h, 0.2, st); k.box(x, 0, 0, 0.14, 0.12, d, st);
    for (let j = 0; j < 6; j++) k.box(x, 0.5 + j * 0.42, 0.1, 0.07, 0.07, d - 0.25, st, { rot: [-0.05, 0, 0] });
  }
  for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) {
    const L = w * (0.55 + ((i * 7 + j * 3) % 9) / 20), r = 0.025 + ((i + j) % 4) * 0.012;
    k.cyl((((i * 5 + j) % 5) - 2) * 0.12, 0.6 + j * 0.42 + r, -d / 2 + 0.32 + i * 0.15, r, L, m[(i + j) % 3], { rot: [0, 0, Math.PI / 2], seg: 10 });
  }
  return k.done();
}

function cabinet(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000;
  k.box(0, 0, 0, w, h, d, mat('#1d2024'), { r: 0.015 });
  for (const q of [-1, 1]) { k.box(q * w / 4, 0.08, d / 2, w / 2 - 0.02, h - 0.12, 0.02, mat('#2a2e34'), { r: 0.005 }); k.box(q * 0.05, h * 0.45, d / 2 + 0.02, 0.02, 0.2, 0.02, mat(STEEL, 'metal')); }
  return k.done();
}

function bench(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000, n = 3;
  k.box(0, 0.06, 0, w - 0.02, h - 0.12, d - 0.03, mat('#a01d22'), { r: 0.01 });
  k.box(0, h - 0.06, 0, w, 0.06, d, mat('#31363d'), { r: 0.01 });
  for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) {
    const x = -w / 2 + (w * (i + 0.5)) / n, y = 0.1 + j * (h - 0.2) / 5;
    k.box(x, y, d / 2 - 0.014, w / n - 0.05, (h - 0.2) / 5 - 0.02, 0.02, mat('#b9262c'), { r: 0.004 });
    k.box(x, y + (h - 0.2) / 5 - 0.055, d / 2, w / n - 0.12, 0.016, 0.015, mat(STEEL, 'metal'));
  }
  return k.done();
}

function granite(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000;
  k.box(0, h - 0.16, 0, w, 0.16, d, mat('#2c3036', 'gloss'), { r: 0.008 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * (w / 2 - 0.08), 0, b * (d / 2 - 0.08), 0.07, h - 0.16, 0.07, mat('#3f454c'));
  return k.done();
}

function manual(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const grey = mat('#8a949e', 'matte'), dk = mat('#363d45', 'matte'), blue = mat('#1d4ed8', 'matte');
  const white = mat('#f1f5f9', 'matte'), st = mat(STEEL, 'metal'), chM = mat('#475569', 'metal'), red = mat('#dc2626', 'matte');
  // Тумбы основания, корыто для стружки и задний экран
  k.box(-w * 0.33, 0, -0.02, w * 0.24, 0.72, 0.62, dk, { r: 0.02 });
  k.box(w * 0.35, 0, -0.02, w * 0.16, 0.72, 0.56, dk, { r: 0.02 });
  k.box(0, 0.06, -0.02, w * 0.9, 0.08, 0.68, grey);
  k.box(0, 0.54, -d / 2 + 0.05, w * 0.92, 0.96, 0.03, mat('#cbd5e1', 'matte'));
  // Станина и направляющие + ходовой винт и вал подач
  k.box(0.05, 0.68, -0.04, w * 0.84, 0.18, 0.36, grey);
  k.box(0.05, 0.86, -0.04, w * 0.84, 0.04, 0.32, st);
  k.cyl(0.12, 0.64, 0.22, 0.018, w * 0.7, st, { rot: [0, 0, Math.PI / 2] });
  k.cyl(0.12, 0.58, 0.22, 0.014, w * 0.7, st, { rot: [0, 0, Math.PI / 2] });
  // Сине-белая передняя бабка с рычагами коробки скоростей и панелью
  k.box(-w * 0.34, 0.72, -0.02, w * 0.26, 0.62, 0.56, blue, { r: 0.03 });
  k.box(-w * 0.34, 1.06, 0.265, w * 0.22, 0.22, 0.02, white);
  k.box(-w * 0.34, 0.78, 0.265, w * 0.22, 0.22, 0.02, grey);
  k.box(-w * 0.41, 1.24, 0.27, 0.06, 0.05, 0.03, red);
  for (const lx of [-w * 0.36, -w * 0.29]) k.cyl(lx, 0.92, 0.3, 0.015, 0.14, st, { rot: [Math.PI / 2, 0, 0] });
  // Трёхкулачковый патрон
  k.cyl(-w * 0.17, 1.06, -0.02, 0.16, 0.14, chM, { rot: [0, 0, Math.PI / 2] });
  for (let a = 0; a < 3; a++) {
    const ang = (a * Math.PI * 2) / 3;
    k.box(-w * 0.11, 1.06 + Math.sin(ang) * 0.11, -0.02 + Math.cos(ang) * 0.11, 0.06, 0.05, 0.05, dk);
  }
  // Суппорт, фартук, резцедержка и маховики (лицом на +Z в цех)
  k.box(0.04, 0.88, 0.08, 0.44, 0.12, 0.54, grey);
  k.box(0.04, 1.0, 0.02, 0.2, 0.16, 0.2, dk);
  k.box(0.04, 0.48, 0.32, 0.46, 0.42, 0.1, blue);
  k.cyl(-0.1, 0.66, 0.4, 0.095, 0.03, st, { rot: [Math.PI / 2, 0, 0] });
  k.cyl(0.14, 0.72, 0.4, 0.07, 0.03, st, { rot: [Math.PI / 2, 0, 0] });
  // Задняя бабка с пинолью и маховиком
  k.box(w * 0.34, 0.9, -0.02, 0.36, 0.32, 0.26, grey, { r: 0.02 });
  k.cyl(w * 0.24, 1.06, -0.02, 0.04, 0.22, st, { rot: [0, 0, Math.PI / 2] });
  k.cyl(w * 0.45, 1.06, -0.02, 0.1, 0.03, st, { rot: [0, 0, Math.PI / 2] });
  return k.done();
}

function recDesk() {
  const k = new Kit(), wood = mat('#b6895b', 'matte'), dk = mat('#262b33', 'matte'), ch = mat('#1f2937', 'matte');
  // Основная стойка вдоль Z (лицом на +X), боковое крыло уходит на -X у южного края (+Z)
  k.box(0.61, 0, 0, 0.71, 0.76, 2.28, wood);
  k.box(0.91, 0.76, 0, 0.15, 0.3, 2.28, dk);
  k.box(0.91, 1.06, 0, 0.3, 0.04, 2.34, wood);
  k.box(-0.38, 0, 0.79, 1.37, 0.76, 0.71, wood);
  // Монитор, клавиатура, диспенсер берушей, табличка EMPLOYEES ONLY и офисное кресло
  k.box(0.61, 0.76, -0.23, 0.04, 0.34, 0.56, dk);
  k.box(0.57, 0.8, -0.23, 0.015, 0.27, 0.5, mat('#38bdf8', 'glow'));
  k.box(0.36, 0.76, -0.23, 0.15, 0.025, 0.44, dk);
  k.box(0.91, 1.1, 0.71, 0.14, 0.24, 0.16, mat('#bae6fd', 'clear'));
  k.box(0.91, 1.1, -0.78, 0.03, 0.12, 0.32, mat('#dc2626', 'matte'));
  k.box(-0.15, 0, -0.23, 0.48, 0.46, 0.48, ch);
  k.box(-0.35, 0.46, -0.23, 0.08, 0.54, 0.46, ch);
  return k.done();
}

function xmasTree() {
  const k = new Kit(), tr = mat('#166534', 'matte'), red = mat('#dc2626', 'matte'), gold = mat('#facc15', 'matte');
  k.box(0, 0, 0, 0.36, 0.12, 0.36, mat('#5c3a21', 'matte'));
  for (let i = 0; i < 4; i++) k.add(new THREE.ConeGeometry(0.56 - i * 0.11, 0.62, 10), tr, 0, 0.45 + i * 0.42, 0);
  k.add(new THREE.OctahedronGeometry(0.11, 0), gold, 0, 2.08, 0);
  for (let i = 0; i < 8; i++) {
    const a = i * 0.85, r = 0.4 - (i % 3) * 0.1;
    k.add(new THREE.SphereGeometry(0.045, 6, 6), i % 2 ? red : gold, Math.cos(a) * r, 0.55 + (i % 4) * 0.32, Math.sin(a) * r);
  }
  return k.done();
}

function santaFig() {
  const k = new Kit(), red = mat('#dc2626', 'matte');
  k.box(0, 0, 0, 0.28, 0.58, 0.24, red);
  k.box(0, 0.58, 0, 0.18, 0.18, 0.18, mat('#f1c8a5', 'matte'));
  k.box(0, 0.56, 0.08, 0.16, 0.14, 0.06, mat('#f8fafc', 'matte'));
  k.add(new THREE.ConeGeometry(0.11, 0.24, 8), red, 0, 0.86, 0);
  return k.done();
}

function displayCab() {
  const k = new Kit(), dk = mat('#262b33', 'matte'), gl = mat('#e0f2fe', 'clear'), ch = mat('#cbd5e1', 'matte');
  k.box(0, 0, 0, 0.94, 0.14, 0.44, dk); k.box(0, 1.88, 0, 0.94, 0.08, 0.44, dk);
  k.box(0, 0.14, 0, 0.9, 1.74, 0.4, gl);
  for (let i = 0; i < 4; i++) {
    const sy = 0.48 + i * 0.36;
    k.box(0, sy, 0, 0.86, 0.02, 0.36, mat('#bae6fd', 'clear'));
    for (let j = -1; j <= 1; j++) k.cyl(j * 0.24, sy + 0.02, 0, 0.065, 0.14, ch, { seg: 10 });
  }
  return k.done();
}

function grandClock() {
  const k = new Kit();
  k.box(0, 0, 0, 0.48, 2.02, 0.34, mat('#5c3a21', 'matte'));
  k.box(0, 1.48, 0.17, 0.34, 0.34, 0.03, mat('#f8fafc', 'matte'));
  k.box(0, 0.72, 0.17, 0.06, 0.55, 0.03, mat('#facc15', 'matte'));
  return k.done();
}

function officePrinter() {
  const k = new Kit();
  k.box(0, 0, 0, 0.64, 1.08, 0.7, mat('#f8fafc', 'matte'));
  k.box(0, 0.78, 0, 0.66, 0.16, 0.72, mat('#262b33', 'matte'));
  return k.done();
}

function fmwBanner() {
  const k = new Kit();
  k.box(0, 0, 0, 0.22, 0.08, 0.84, mat('#cbd5e1', 'matte'));
  k.box(0, 0.08, 0, 0.03, 1.9, 0.82, mat('#0f172a', 'matte'));
  k.box(0.018, 1.66, 0, 0.01, 0.3, 0.8, mat('#dc2626', 'matte'));
  k.text('FMW', 0.026, 1.81, 0, 0.18, { color: '#fff', rot: [0, Math.PI / 2, 0] });
  return k.done();
}

function visChair() {
  const k = new Kit(), ch = mat('#1f2937', 'matte');
  k.box(0, 0, 0, 0.56, 0.44, 0.54, ch);
  k.box(0, 0.44, -0.22, 0.54, 0.52, 0.09, ch);
  return k.done();
}

function officeDesk(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, horiz = w >= d;
  const topM = mat('#c8a278', 'matte'), legM = mat('#334155', 'matte'), pedM = mat('#475569', 'matte');
  const scrM = mat('#1e293b', 'matte'), glowM = mat('#38bdf8', 'glow'), chM = mat('#1f2937', 'matte'), stM = mat('#cbd5e1', 'matte');
  // Столешница 40 мм на высоте 0.72 м + 4 металлические ножки + царга (modesty panel)
  k.box(0, 0.7, 0, w, 0.04, d, topM);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.05, 0.7, 0.05, legM);
  if (horiz) {
    k.box(0, 0.24, -d / 2 + 0.06, w - 0.14, 0.44, 0.03, legM);
    // Выкатная тумба с 3 ящиками справа
    const px = w / 2 - 0.26;
    k.box(px, 0.04, 0.02, 0.42, 0.64, d - 0.14, pedM);
    for (let i = 0; i < 3; i++) k.box(px, 0.16 + i * 0.2, d / 2 - 0.045, 0.26, 0.02, 0.02, stM);
    // Монитор на подставке, клавиатура и мышь
    k.box(-0.1, 0.74, -d * 0.22, 0.16, 0.02, 0.14, scrM);
    k.box(-0.1, 0.76, -d * 0.25, 0.05, 0.18, 0.04, scrM);
    k.box(-0.1, 0.84, -d * 0.22, 0.56, 0.34, 0.03, scrM);
    k.box(-0.1, 0.86, -d * 0.2, 0.52, 0.29, 0.01, glowM);
    k.box(-0.1, 0.74, d * 0.1, 0.42, 0.02, 0.14, scrM);
    k.box(0.2, 0.74, d * 0.1, 0.07, 0.025, 0.1, scrM);
    // Эргономичное чёрное офисное кресло
    const cz = d / 2 + 0.18;
    k.cyl(-0.1, 0.04, cz, 0.24, 0.04, legM, { seg: 10 }); k.cyl(-0.1, 0.08, cz, 0.035, 0.36, legM, { seg: 8 });
    k.box(-0.1, 0.44, cz, 0.46, 0.07, 0.46, chM); k.box(-0.1, 0.51, cz + 0.2, 0.44, 0.52, 0.07, chM);
  } else {
    k.box(w / 2 - 0.06, 0.24, 0, 0.03, 0.44, d - 0.14, legM);
    const pz = d / 2 - 0.26;
    k.box(-0.02, 0.04, pz, w - 0.14, 0.64, 0.42, pedM);
    for (let i = 0; i < 3; i++) k.box(-w / 2 + 0.045, 0.16 + i * 0.2, pz, 0.02, 0.02, 0.26, stM);
    k.box(w * 0.22, 0.74, -0.1, 0.14, 0.02, 0.16, scrM);
    k.box(w * 0.25, 0.76, -0.1, 0.04, 0.18, 0.05, scrM);
    k.box(w * 0.22, 0.84, -0.1, 0.03, 0.34, 0.56, scrM);
    k.box(w * 0.2, 0.86, -0.1, 0.01, 0.29, 0.52, glowM);
    k.box(-w * 0.1, 0.74, -0.1, 0.14, 0.02, 0.42, scrM);
    k.box(-w * 0.1, 0.74, 0.2, 0.1, 0.025, 0.07, scrM);
    const cx = -w / 2 - 0.18;
    k.cyl(cx, 0.04, -0.1, 0.24, 0.04, legM, { seg: 10 }); k.cyl(cx, 0.08, -0.1, 0.035, 0.36, legM, { seg: 8 });
    k.box(cx, 0.44, -0.1, 0.46, 0.07, 0.46, chM); k.box(cx - 0.2, 0.51, -0.1, 0.07, 0.52, 0.44, chM);
  }
  return k.done();
}

function lunchTable() {
  const k = new Kit(), ch = mat('#475569', 'matte');
  k.box(0, 0, 0, 1.9, 0.74, 1.0, mat('#c7a47c', 'matte'));
  for (const [cx, cz] of [[-0.5, -0.76], [0.5, -0.76], [-0.5, 0.76], [0.5, 0.76]]) k.box(cx, 0, cz, 0.42, 0.45, 0.42, ch);
  return k.done();
}

function lunchFridge() {
  const k = new Kit();
  k.box(0, 0, 0, 0.76, 1.85, 0.74, mat('#f8fafc', 'matte'));
  k.box(0, 1.25, 0.375, 0.74, 0.02, 0.015, mat('#94a3b8', 'matte'));
  return k.done();
}

function lunchCounter(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  k.box(0, 0, 0, w, 0.88, d, mat('#cbd5e1', 'matte'));
  k.box(-w * 0.2, 0.88, 0, 0.56, 0.34, 0.42, mat('#334155', 'matte'));
  return k.done();
}

function officeLDesk() {
  const k = new Kit();
  const topM = mat('#c8a278', 'matte'), legM = mat('#334155', 'matte'), pedM = mat('#475569', 'matte');
  const scrM = mat('#1e293b', 'matte'), glowM = mat('#38bdf8', 'glow'), chM = mat('#1f2937', 'matte'), stM = mat('#cbd5e1', 'matte');
  // Плоская L-образная столешница на высоте 0.72 м (без высокой стойки-ресепшн!)
  k.box(0.64, 0.7, 0, 0.76, 0.04, 2.28, topM);
  k.box(-0.38, 0.7, 0.78, 1.32, 0.04, 0.72, topM);
  // Металлические ножки и царги
  for (const [lx, lz] of [[0.98, -1.08], [0.3, -1.08], [0.98, 1.08], [-0.98, 1.08], [-0.98, 0.46]]) k.box(lx, 0, lz, 0.05, 0.7, 0.05, legM);
  k.box(0.96, 0.24, 0, 0.03, 0.44, 2.14, legM);
  k.box(-0.34, 0.24, 1.08, 1.24, 0.44, 0.03, legM);
  // Выкатная тумба с 3 ящиками под боковым крылом
  k.box(-0.74, 0.04, 0.78, 0.44, 0.64, 0.58, pedM);
  for (let i = 0; i < 3; i++) k.box(-0.74, 0.16 + i * 0.2, 0.485, 0.28, 0.02, 0.02, stM);
  // Монитор, клавиатура, мышь на основном крыле + ноутбук на боковом крыле
  k.box(0.76, 0.74, -0.22, 0.14, 0.02, 0.18, scrM);
  k.box(0.78, 0.76, -0.22, 0.04, 0.18, 0.05, scrM);
  k.box(0.74, 0.84, -0.22, 0.03, 0.36, 0.62, scrM);
  k.box(0.72, 0.86, -0.22, 0.01, 0.31, 0.57, glowM);
  k.box(0.46, 0.74, -0.22, 0.15, 0.02, 0.44, scrM);
  k.box(0.46, 0.74, 0.1, 0.1, 0.025, 0.07, scrM);
  k.box(-0.18, 0.74, 0.78, 0.36, 0.02, 0.26, scrM);
  // Эргономичное чёрное кресло в углу L-стола
  k.cyl(-0.12, 0.04, -0.22, 0.24, 0.04, legM, { seg: 10 }); k.cyl(-0.12, 0.08, -0.22, 0.035, 0.36, legM, { seg: 8 });
  k.box(-0.12, 0.44, -0.22, 0.46, 0.07, 0.46, chM); k.box(-0.32, 0.51, -0.22, 0.07, 0.54, 0.44, chM);
  return k.done();
}

// ---------- Операторские рабочие станции, шкафы, стеллажи и тележки цеха ----------
function addDualMonitors(k, y, z) {
  const scr = mat('#1e293b', 'matte'), gl = mat('#38bdf8', 'glow');
  for (const mx of [-0.28, 0.28]) {
    k.box(mx, y, z, 0.5, 0.32, 0.03, scr);
    k.box(mx, y + 0.02, z + 0.018, 0.45, 0.27, 0.01, gl);
    k.box(mx, y - 0.06, z - 0.03, 0.06, 0.14, 0.04, scr);
  }
}
function addPegTools(k, w, y0, z) {
  const st = mat(STEEL, 'metal'), rd = mat('#dc2626', 'matte'), bl = mat('#2563eb', 'matte'), yl = mat('#eab308', 'matte');
  for (let i = 0; i < 6; i++) {
    const x = -w * 0.36 + (w * 0.72 * i) / 5;
    k.box(x, y0 + 0.16, z, 0.035, 0.18 + (i % 3) * 0.05, 0.02, i % 2 ? st : rd);
  }
  k.box(-w * 0.34, y0 + 0.04, z, 0.24, 0.04, 0.02, bl);
  k.box(w * 0.3, y0 + 0.06, z, 0.22, 0.05, 0.02, yl);
}
function addCasters(k, w, d) {
  const wh = mat('#1f2937', 'matte');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(sx * (w / 2 - 0.08), 0.045, sz * (d / 2 - 0.08), 0.045, 0.035, wh, { rot: [0, 0, Math.PI / 2], seg: 8 });
}

function wsBlackWood(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const blk = mat('#1f2937', 'matte'), wood = mat('#d6b287', 'matte'), peg = mat('#c79f70', 'matte'), red = mat('#dc2626', 'matte');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.055, 0.86, 0.055, blk);
  k.box(0, 0.2, 0, w - 0.1, 0.04, d - 0.12, blk);
  k.box(0, 0.86, 0, w, 0.045, d, wood);
  // Перфопанель (pegboard) на задней кромке + инструменты + 2 монитора + клавиатура + красный ящик слева
  for (const sx of [-1, 1]) k.box(sx * (w / 2 - 0.04), 0.9, -d / 2 + 0.04, 0.04, 0.85, 0.04, blk);
  k.box(0, 0.94, -d / 2 + 0.04, w - 0.08, 0.78, 0.03, peg);
  addPegTools(k, w, 1.32, -d / 2 + 0.065);
  addDualMonitors(k, 1.12, -d / 2 + 0.12);
  k.box(0.06, 0.79, d / 2 - 0.08, 0.56, 0.025, 0.24, blk);
  k.box(-w * 0.34, 0.905, 0.04, 0.4, 0.26, 0.24, red);
  k.box(-w * 0.34, 1.17, 0.04, 0.22, 0.025, 0.04, blk);
  return k.done();
}

function redCabChest(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const red = mat('#c81e24', 'matte'), dr = mat('#dc2626', 'matte'), st = mat(STEEL, 'metal'), wood = mat('#9a6b3e', 'matte'), br = mat('#eab308', 'matte');
  addCasters(k, w, d);
  k.box(0, 0.09, 0, w, 0.84, d, red);
  for (let i = 0; i < 6; i++) {
    const y = 0.13 + i * 0.128;
    k.box(0, y, d / 2 + 0.004, w - 0.08, 0.105, 0.015, dr);
    k.box(0, y + 0.07, d / 2 + 0.016, w - 0.16, 0.016, 0.015, st);
  }
  k.box(w / 2 + 0.04, 0.78, 0, 0.05, 0.03, d * 0.65, st);
  // Деревянный инструментальный сундук механика сверху
  k.box(0, 0.93, -0.02, w * 0.78, 0.46, d * 0.8, wood);
  for (let i = 0; i < 4; i++) {
    k.box(0, 0.97 + i * 0.095, d * 0.39, w * 0.7, 0.075, 0.012, mat('#b07d4f', 'matte'));
    k.box(0, 1.0 + i * 0.095, d * 0.4, 0.05, 0.02, 0.016, br);
  }
  return k.done();
}

function wsBlueCart(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const bl = mat('#2563eb', 'matte'), blk = mat('#1e293b', 'matte'), wood = mat('#c8a278', 'matte');
  addCasters(k, w, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.04), 0.09, sz * (d / 2 - 0.04), 0.045, 0.78, 0.045, bl);
  k.box(0, 0.24, 0, w - 0.06, 0.04, d - 0.06, bl);
  k.box(0, 0.87, 0, w, 0.04, d, blk);
  k.box(0, 0.91, -d / 2 + 0.04, w - 0.06, 0.72, 0.03, wood);
  addDualMonitors(k, 1.12, -d / 2 + 0.12);
  k.box(0, 0.8, d / 2 - 0.06, 0.54, 0.025, 0.24, blk);
  return k.done();
}

function wsGreyDesk(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const gr = mat('#cbd5e1', 'matte'), blk = mat('#1f2937', 'matte'), scr = mat('#1e293b', 'matte'), gl = mat('#38bdf8', 'glow'), bin = mat('#2563eb', 'matte');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), 0.045, 0.76, 0.045, blk);
  k.box(0, 0.76, 0, w, 0.04, d, gr);
  // Один монитор на кронштейне + клавиатура + синий ящик под столом
  k.box(0.06, 0.8, -d / 2 + 0.08, 0.04, 0.36, 0.04, blk);
  k.box(0.06, 1.06, -d / 2 + 0.14, 0.04, 0.04, 0.16, blk);
  k.box(0.06, 0.96, -d / 2 + 0.22, 0.54, 0.34, 0.03, scr);
  k.box(0.06, 0.98, -d / 2 + 0.24, 0.49, 0.29, 0.01, gl);
  k.box(0, 0.69, d / 2 - 0.08, 0.52, 0.025, 0.24, blk);
  k.box(-w * 0.24, 0.02, 0, 0.44, 0.32, 0.4, bin);
  return k.done();
}

function blackBinCart(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const blk = mat('#1f2937', 'matte'), bin = mat('#2563eb', 'matte');
  addCasters(k, w, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.03), 0.09, sz * (d / 2 - 0.03), 0.035, 0.74, 0.035, blk);
  k.box(0, 0.2, 0, w, 0.04, d, blk);
  k.box(0, 0.8, 0, w, 0.04, d, blk);
  for (const bx of [-w * 0.23, w * 0.23]) {
    k.box(bx, 0.24, 0, w * 0.38, 0.22, d * 0.72, bin);
    k.box(bx, 0.84, 0, w * 0.38, 0.16, d * 0.68, bin);
  }
  return k.done();
}

function wsVidmar(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const vid = mat('#60a5fa', 'matte'), dr = mat('#3b82f6', 'matte'), st = mat('#e2e8f0', 'matte');
  const wood = mat('#d6b287', 'matte'), peg = mat('#c79f70', 'matte'), blk = mat('#1f2937', 'matte');
  // Два блока выдвижных ящиков Vidmar/Lista + массивная деревянная столешница
  k.box(0, 0, 0, w - 0.04, 0.86, d - 0.04, vid);
  for (const cx of [-w * 0.24, w * 0.24]) {
    for (let i = 0; i < 6; i++) {
      const y = 0.06 + i * 0.128;
      k.box(cx, y, d / 2 - 0.015, w * 0.43, 0.105, 0.016, dr);
      k.box(cx, y + 0.072, d / 2 - 0.002, w * 0.36, 0.018, 0.014, st);
    }
  }
  k.box(0, 0.86, 0, w, 0.05, d, wood);
  for (const sx of [-1, 1]) k.box(sx * (w / 2 - 0.04), 0.91, -d / 2 + 0.04, 0.04, 0.82, 0.04, blk);
  k.box(0, 0.95, -d / 2 + 0.04, w - 0.08, 0.76, 0.03, peg);
  addPegTools(k, w, 1.34, -d / 2 + 0.065);
  addDualMonitors(k, 1.13, -d / 2 + 0.12);
  k.box(0, 0.91, 0.16, 0.46, 0.02, 0.16, blk);
  return k.done();
}

function greyDeskToolbox(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const gr = mat('#94a3b8', 'matte'), dk = mat('#475569', 'matte'), red = mat('#dc2626', 'matte'), st = mat(STEEL, 'metal');
  k.box(-w * 0.36, 0, 0, 0.34, 0.76, d - 0.06, gr);
  k.box(w * 0.36, 0, 0, 0.34, 0.76, d - 0.06, gr);
  k.box(0, 0.76, 0, w, 0.04, d, dk);
  // Красный инструментальный ящик с выдвижными ящичками на столешнице
  k.box(0, 0.8, -0.02, w * 0.56, 0.46, d * 0.62, red);
  for (let i = 0; i < 4; i++) k.box(0, 0.85 + i * 0.095, d * 0.295, w * 0.48, 0.016, 0.015, st);
  return k.done();
}

function redToolCab(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const red = mat('#c81e24', 'matte'), dr = mat('#dc2626', 'matte'), st = mat(STEEL, 'metal'), blk = mat('#1f2937', 'matte');
  addCasters(k, w, d);
  k.box(0, 0.09, 0, w, 0.84, d, red);
  k.box(0, 0.93, 0, w, 0.03, d, blk);
  for (let i = 0; i < 5; i++) {
    const y = 0.14 + i * 0.15;
    k.box(0, y, d / 2 + 0.004, w - 0.08, 0.125, 0.015, dr);
    k.box(0, y + 0.08, d / 2 + 0.016, w - 0.16, 0.016, 0.015, st);
  }
  return k.done();
}

function redShelf(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000;
  const red = mat('#dc2626', 'matte'), deck = mat('#cbd5e1', 'matte'), bx = mat('#c69c6d', 'matte'), bl = mat('#2563eb', 'matte');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.025), 0, sz * (d / 2 - 0.025), 0.045, h, 0.045, red);
  for (let i = 0; i < 4; i++) {
    const y = 0.2 + i * ((h - 0.35) / 3);
    k.box(0, y, 0, w, 0.045, d, red);
    k.box(0, y + 0.04, 0, w - 0.06, 0.015, d - 0.06, deck);
    if (i < 3) {
      k.box(-w * 0.26, y + 0.055, 0, w * 0.28, 0.26, d * 0.72, bx);
      k.box(w * 0.22, y + 0.055, 0, w * 0.3, 0.22, d * 0.68, bl);
    }
  }
  return k.done();
}

function greyLightBench(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const gr = mat('#94a3b8', 'matte'), dk = mat('#475569', 'matte'), lt = mat('#fef9c3', 'glow'), bx = mat('#2563eb', 'matte');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), 0.05, 0.86, 0.05, dk);
  k.box(0, 0.22, 0, w - 0.08, 0.04, d - 0.08, gr);
  k.box(0, 0.86, 0, w, 0.045, d, gr);
  // Стойки верхнего света и встроенные задние полки
  for (const sx of [-1, 1]) k.box(sx * (w / 2 - 0.04), 0.9, -d / 2 + 0.04, 0.045, 0.95, 0.045, dk);
  k.box(0, 1.24, -d / 2 + 0.14, w - 0.08, 0.03, 0.24, gr);
  k.box(-w * 0.22, 1.27, -d / 2 + 0.14, 0.26, 0.14, 0.18, bx);
  k.box(w * 0.2, 1.27, -d / 2 + 0.14, 0.26, 0.14, 0.18, bx);
  k.box(0, 1.8, -d / 2 + 0.24, w - 0.08, 0.05, 0.16, dk);
  k.box(0, 1.78, -d / 2 + 0.24, w - 0.18, 0.025, 0.1, lt);
  return k.done();
}

function redRollCart(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const red = mat('#dc2626', 'matte'), blk = mat('#1f2937', 'matte'), st = mat(STEEL, 'metal');
  addCasters(k, w, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.03), 0.09, sz * (d / 2 - 0.03), 0.04, 0.74, 0.04, red);
  k.box(0, 0.2, 0, w, 0.04, d, red);
  k.box(0, 0.82, 0, w, 0.05, d, red);
  k.box(0, 0.87, 0, w - 0.04, 0.015, d - 0.04, blk);
  k.box(w / 2 + 0.04, 0.84, 0, 0.04, 0.03, d * 0.75, st);
  k.box(-0.14, 0.885, 0, 0.26, 0.08, 0.2, st);
  return k.done();
}

function wsFeelerDesk(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const gr = mat('#cbd5e1', 'matte'), dk = mat('#475569', 'matte'), peg = mat('#c79f70', 'matte'), red = mat('#dc2626', 'matte');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), 0.05, 0.78, 0.05, dk);
  k.box(0, 0.78, 0, w, 0.04, d, gr);
  for (const sx of [-1, 1]) k.box(sx * (w / 2 - 0.04), 0.82, -d / 2 + 0.04, 0.04, 0.82, 0.04, dk);
  k.box(0, 0.86, -d / 2 + 0.04, w - 0.08, 0.76, 0.03, peg);
  for (let i = 0; i < 6; i++) k.box(-w * 0.36 + (w * 0.72 * i) / 5, 1.46, -d / 2 + 0.068, 0.03, 0.08, 0.03, red);
  addDualMonitors(k, 1.06, -d / 2 + 0.12);
  k.box(0, 0.82, 0.14, 0.46, 0.02, 0.16, dk);
  return k.done();
}

function greyCab(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000;
  const gr = mat('#94a3b8', 'matte'), seam = mat('#475569', 'matte'), st = mat(STEEL, 'metal');
  k.box(0, 0, 0, w, h, d, gr);
  k.box(0, 0.04, d / 2 + 0.004, 0.015, h - 0.08, 0.01, seam);
  for (const q of [-0.04, 0.04]) k.box(q, h * 0.5, d / 2 + 0.018, 0.018, 0.16, 0.025, st);
  return k.done();
}

function toolVending(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000;
  const blk = mat('#18181b', 'matte'), trim = mat('#334155', 'matte'), gl = mat('#bae6fd', 'clear'), scr = mat('#38bdf8', 'glow'), bx = mat('#eab308', 'matte');
  k.box(0, 0, 0, w, h, d, blk);
  k.box(-w * 0.12, 0.45, d / 2 + 0.006, w * 0.62, h - 0.62, 0.02, gl);
  for (let i = 0; i < 5; i++) {
    const y = 0.58 + i * 0.24;
    k.box(-w * 0.12, y, d / 2 - 0.06, w * 0.56, 0.025, 0.16, trim);
    for (let j = -1; j <= 1; j++) k.box(-w * 0.12 + j * 0.18, y + 0.025, d / 2 - 0.06, 0.12, 0.1, 0.1, bx);
  }
  // Клавиатура, экран и лоток выдачи
  k.box(w * 0.32, 1.18, d / 2 + 0.01, 0.18, 0.14, 0.02, scr);
  k.box(w * 0.32, 0.94, d / 2 + 0.01, 0.16, 0.18, 0.02, trim);
  k.box(-w * 0.12, 0.12, d / 2 + 0.01, w * 0.58, 0.24, 0.03, trim);
  return k.done();
}

function chuckRack(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000;
  const sil = mat('#cbd5e1', 'matte'), st = mat('#64748b', 'metal'), dk = mat('#334155', 'matte');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.03), 0.05, h, 0.05, sil);
  for (let i = 0; i < 4; i++) {
    const y = 0.22 + i * 0.44;
    k.box(0, y, 0, w, 0.04, d, sil);
    if (i < 3) {
      for (const cx of [-w * 0.3, 0, w * 0.3]) {
        k.cyl(cx, y + 0.04, 0, 0.15, 0.11, st, { seg: 12 });
        k.cyl(cx, y + 0.15, 0, 0.045, 0.02, dk, { seg: 8 });
      }
    }
  }
  return k.done();
}

function yellowRack(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000, h = s.h / 1000, bays = Math.max(1, Math.round(w / 1.9));
  const yel = mat('#facc15', 'matte'), deck = mat('#d6c29f', 'matte'), bx = mat('#c69c6d', 'matte'), bl = mat('#2563eb', 'matte'), gr = mat('#64748b', 'matte');
  for (let b = 0; b <= bays; b++) {
    const x = -w / 2 + (w * b) / bays;
    for (const sz of [-1, 1]) k.box(x, 0, sz * (d / 2 - 0.03), 0.055, h, 0.055, yel);
    k.box(x, h * 0.5, 0, 0.03, 0.04, d - 0.08, yel);
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.22 + i * ((h - 0.42) / 3);
    for (const sz of [-1, 1]) k.box(0, y, sz * (d / 2 - 0.03), w, 0.065, 0.04, yel);
    k.box(0, y + 0.05, 0, w - 0.06, 0.02, d - 0.08, deck);
    if (i < 3) {
      for (let b = 0; b < bays; b++) {
        const cx = -w / 2 + (w * (b + 0.5)) / bays;
        k.box(cx - 0.42, y + 0.07, 0, 0.48, 0.3, d * 0.72, bx);
        k.box(cx + 0.12, y + 0.07, 0, 0.38, 0.24, d * 0.68, (b + i) % 2 ? bl : gr);
        k.box(cx + 0.56, y + 0.07, 0, 0.34, 0.28, d * 0.7, bx);
      }
    }
  }
  return k.done();
}

function blueRedCart(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const bl = mat('#2563eb', 'matte'), red = mat('#dc2626', 'matte'), st = mat(STEEL, 'metal');
  addCasters(k, w, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.03), 0.09, sz * (d / 2 - 0.03), 0.04, 0.74, 0.04, bl);
  k.box(0, 0.2, 0, w, 0.04, d, bl);
  k.box(0, 0.8, 0, w, 0.05, d, bl);
  for (const bx of [-w * 0.24, w * 0.24]) k.box(bx, 0.85, 0, w * 0.42, 0.08, d * 0.82, red);
  k.box(w / 2 + 0.04, 0.84, 0, 0.04, 0.03, d * 0.75, st);
  return k.done();
}

function cmmCart(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const bl = mat('#2563eb', 'matte'), st = mat(STEEL, 'metal');
  addCasters(k, w, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.03), 0.09, sz * (d / 2 - 0.03), 0.04, 0.76, 0.04, bl);
  k.box(0, 0.2, 0, w, 0.04, d, bl);
  k.box(0, 0.82, 0, w, 0.06, d, bl);
  k.box(w / 2 + 0.04, 0.86, 0, 0.04, 0.03, d * 0.75, st);
  const g = k.done();
  const tx = textTexture('NO HEAVY', { color: '#fef08a', bg: '#1e3a8a', font: '900 54px Arial, sans-serif', pad: 12 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.74, 0.14), new THREE.MeshBasicMaterial({ map: tx.t, side: THREE.DoubleSide }));
  sign.position.set(0, 0.74, d / 2 + 0.015);
  g.add(sign);
  return g;
}

function forklift(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const yel = mat('#eab308', 'matte'), blk = mat('#1f2937', 'matte'), st = mat('#475569', 'metal'), red = mat('#dc2626', 'matte');
  // 4 колеса
  for (const [wx, r] of [[-0.52, 0.22], [0.22, 0.26]]) for (const wz of [-d / 2 + 0.1, d / 2 - 0.1]) {
    k.cyl(wx, r, wz, r, 0.16, blk, { rot: [Math.PI / 2, 0, 0], seg: 12 });
  }
  // Корпус и противовес + кресло + руль + защитная клетка (ROPS)
  k.box(-0.22, 0.22, 0, 1.28, 0.56, d - 0.18, yel, { r: 0.04 });
  k.box(-0.82, 0.28, 0, 0.28, 0.68, d - 0.2, blk, { r: 0.04 });
  k.box(-0.34, 0.78, 0, 0.44, 0.12, 0.44, blk);
  k.box(-0.54, 0.9, 0, 0.1, 0.44, 0.42, blk);
  k.cyl(0.06, 0.92, 0, 0.03, 0.4, blk, { rot: [0, 0, 0.35], seg: 8 });
  for (const sx of [-0.66, 0.18]) for (const sz of [-d / 2 + 0.14, d / 2 - 0.14]) k.box(sx, 0.78, sz, 0.05, 1.26, 0.05, blk);
  k.box(-0.24, 2.02, 0, 0.92, 0.06, d - 0.22, blk);
  k.cyl(-0.62, 2.1, 0, 0.055, 0.1, red, { seg: 8 });
  // Мачта и вилы спереди (+X)
  for (const sz of [-0.24, 0.24]) k.box(0.42, 0.18, sz, 0.09, 1.94, 0.09, blk);
  k.box(0.42, 1.96, 0, 0.08, 0.08, 0.58, blk);
  k.box(0.5, 0.12, 0, 0.06, 0.46, 0.78, st);
  for (const sz of [-0.22, 0.22]) k.box(0.84, 0.07, sz, 0.76, 0.045, 0.11, st);
  return k.done();
}

function coolantDrums(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const pal = mat('#eab308', 'matte'), blk = mat('#1f2937', 'matte'), bl = mat('#1d4ed8', 'matte'), rib = mat('#1e40af', 'matte');
  k.box(0, 0, 0, w, 0.12, d, pal);
  k.box(0, 0.12, 0, w - 0.06, 0.02, d - 0.06, blk);
  for (const cx of [-w * 0.25, w * 0.25]) {
    k.cyl(cx, 0.14, 0, 0.28, 0.84, bl, { seg: 14 });
    k.cyl(cx, 0.42, 0, 0.292, 0.03, rib, { seg: 14 });
    k.cyl(cx, 0.7, 0, 0.292, 0.03, rib, { seg: 14 });
  }
  return k.done();
}

function palletJack() {
  const k = new Kit(), org = mat('#f97316', 'matte'), blk = mat('#1f2937', 'matte'), st = mat(STEEL, 'metal');
  for (const sz of [-0.18, 0.18]) {
    k.box(0.18, 0.08, sz, 1.12, 0.055, 0.15, org);
    k.cyl(0.62, 0.04, sz, 0.04, 0.08, blk, { rot: [Math.PI / 2, 0, 0], seg: 8 });
  }
  k.box(-0.46, 0.08, 0, 0.24, 0.36, 0.48, org);
  k.cyl(-0.52, 0.09, 0, 0.09, 0.16, blk, { rot: [Math.PI / 2, 0, 0], seg: 10 });
  k.cyl(-0.56, 0.42, 0, 0.025, 0.74, st, { rot: [0, 0, 0.18], seg: 8 });
  k.box(-0.64, 1.12, 0, 0.04, 0.04, 0.28, blk);
  return k.done();
}

function grinderTable(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const red = mat('#dc2626', 'matte'), wood = mat('#c8a278', 'matte'), dk = mat('#334155', 'matte'), wh = mat('#cbd5e1', 'matte');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), 0.05, 0.84, 0.05, red);
  k.box(0, 0.22, 0, w - 0.06, 0.035, d - 0.06, red);
  k.box(0, 0.84, 0, w, 0.045, d, wood);
  // Два заточных станка на столешнице
  for (const gx of [-0.2, 0.2]) {
    k.box(gx, 0.885, 0, 0.16, 0.16, 0.18, dk);
    for (const side of [-0.12, 0.12]) k.cyl(gx + side, 1.0, 0, 0.085, 0.03, wh, { rot: [0, 0, Math.PI / 2], seg: 10 });
  }
  return k.done();
}

function manualCabSet(s) {
  const k = new Kit(), w = s.w / 1000, d = s.d / 1000;
  const gr = mat('#94a3b8', 'matte'), dk = mat('#334155', 'matte'), bl = mat('#2563eb', 'matte'), blk = mat('#1f2937', 'matte'), st = mat(STEEL, 'metal');
  // Серый шкаф (слева)
  k.box(-w * 0.28, 0, 0, 0.94, 1.85, 0.54, gr);
  k.box(-w * 0.28, 0.04, 0.275, 0.015, 1.76, 0.01, dk);
  for (const q of [-0.04, 0.04]) k.box(-w * 0.28 + q, 0.95, 0.285, 0.016, 0.15, 0.02, st);
  // Синий бак для переработки (в центре)
  k.box(0.18, 0, 0.02, 0.44, 0.76, 0.42, bl);
  k.box(0.18, 0.76, 0.02, 0.46, 0.04, 0.44, dk);
  // Маленькая чёрная тележка (справа)
  const cx = w * 0.34;
  for (const sx of [-0.24, 0.24]) for (const sz of [-0.18, 0.18]) k.box(cx + sx, 0.06, sz, 0.035, 0.74, 0.035, blk);
  k.box(cx, 0.2, 0, 0.54, 0.04, 0.42, blk);
  k.box(cx, 0.78, 0, 0.54, 0.04, 0.42, blk);
  return k.done();
}

const BUILD = {
  lathe, mori, lynx300, feeler, stepLathe, vmc, hermle, ibarmia, cmm, saw, crane, mezz, table, shelf, rack, cabinet, bench, granite, manual,
  recDesk, xmasTree, santaFig, displayCab, grandClock, officePrinter, fmwBanner, visChair, officeDesk, officeLDesk, lunchTable, lunchFridge, lunchCounter,
  wsBlackWood, redCabChest, wsBlueCart, wsGreyDesk, blackBinCart, wsVidmar, greyDeskToolbox, redToolCab, redShelf, greyLightBench, redRollCart, wsFeelerDesk,
  greyCab, toolVending, chuckRack, yellowRack, blueRedCart, cmmCart, forklift, coolantDrums, palletJack, grinderTable, manualCabSet,
  hwacheon: () => decode(MESH.hwacheon, cad('paint')),
};

const flat = (o) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
const BODY = { [THREE.FrontSide]: flat(), [THREE.DoubleSide]: flat({ side: THREE.DoubleSide }) };
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true });
const GHOST = flat({ transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }), GHOST_TINT = new THREE.Color('#5aa2ff');
const edgeMat = new THREE.LineBasicMaterial({ color: '#2f6fc0', transparent: true, opacity: 0.55 });

// Сливает детали группы в одну-две сетки: цвет переходит в вершины, поэтому десятки красок не требуют отдельных вызовов отрисовки.
// Текстурные детали остаются отдельными.
export function bake(root, ghost = false) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), out = new THREE.Group(), sets = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, own = m.map || m === zoneMat, tinted = !own && (ghost || !m.transparent);
    let g = own ? o.geometry : o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    if (own) { const q = new THREE.Mesh(g, m); q.castShadow = o.castShadow && !ghost; q.receiveShadow = o.receiveShadow; out.add(q); return; }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (tinted) {
      const c = m.color.clone(); if (ghost) c.lerp(GHOST_TINT, 0.45);
      const a = new Uint16Array(g.attributes.position.count * 3), v = c.toArray().map((q) => Math.round(q * 65535));
      for (let i = 0; i < a.length; i++) a[i] = v[i % 3];
      g.setAttribute('color', new THREE.BufferAttribute(a, 3, true));
    }
    const to = ghost ? GHOST : m.transparent ? m : m.emissive?.getHex() ? GLOW : BODY[m.side];
    if (!sets.has(to)) sets.set(to, { gs: [], cast: false });
    const e = sets.get(to); e.gs.push(g); e.cast ||= o.castShadow && !ghost;
    o.geometry.dispose();
  });
  for (const [m, { gs, cast }] of sets) {
    const q = new THREE.Mesh(mergeGeometries(gs), m); q.castShadow = cast; q.receiveShadow = m !== GLOW && !m.transparent; out.add(q);
    if (ghost) out.add(new THREE.LineSegments(new THREE.EdgesGeometry(q.geometry, 35), edgeMat));
  }
  return out;
}

export const buildModel = (spec) => bake(BUILD[spec.build](spec), !!spec.plan);
