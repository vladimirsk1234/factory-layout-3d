import * as THREE from 'three';
import { IN } from './geom.js';
import { STRUCT } from './data.js';
import { bake, mat, textTexture } from './models.js';

export const WALL_H = 6;

// Рисунок пола из Toolroom: светлый бетон с мелкой крошкой и швами через 48″
function floorTexture() {
  const c = document.createElement('canvas'), N = 1024; c.width = c.height = N;
  const g = c.getContext('2d'); g.fillStyle = '#d6dbe1'; g.fillRect(0, 0, N, N);
  let s = 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 5000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(70,78,90,.2)' : 'rgba(255,255,255,.35)'; g.fillRect(r() * N, r() * N, 1 + r() * 2, 1 + r() * 2); }
  g.strokeStyle = 'rgba(80,96,115,.2)'; g.lineWidth = 3;
  for (let i = 0; i < 4; i++) { const q = (i + 0.5) * N / 4; g.beginPath(); g.moveTo(q, 0); g.lineTo(q, N); g.moveTo(0, q); g.lineTo(N, q); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / (192 * IN)); t.anisotropy = 8;
  return t;
}

function slabTexture(sl) {
  const w = sl.r[2] - sl.r[0], h = sl.r[3] - sl.r[1], c = document.createElement('canvas'), k = 1536 / Math.max(w, h);
  c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'), W = c.width, H = c.height;
  g.fillStyle = 'rgba(254,226,226,.6)'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(220,38,38,.26)'; g.lineWidth = 14;
  for (let x = -H; x < W; x += 68) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
  g.strokeStyle = '#dc2626'; g.lineWidth = 18; g.setLineDash([56, 30]); g.strokeRect(10, 10, W - 20, H - 20);
  if (sl.trench) {
    const tw = (sl.trench[0] / 25.4) * k, th = (sl.trench[1] / 25.4) * k, tx = (W - tw) / 2, ty = (H - th) / 2;
    g.fillStyle = 'rgba(185,28,28,.12)'; g.fillRect(tx, ty, tw, th);
    g.strokeStyle = '#991b1b'; g.lineWidth = 12; g.setLineDash([32, 18]); g.strokeRect(tx, ty, tw, th);
  }
  g.setLineDash([]);
  const pill = (lines, cx, cy, fs, rot = 0) => {
    g.save(); g.translate(cx, cy); if (rot) g.rotate(rot);
    const padX = fs * 0.55, padY = fs * 0.35, lh = fs * 1.24;
    let mw = 0;
    lines.forEach((s, i) => { g.font = `${i ? 700 : 800} ${i === 2 ? Math.round(fs * 0.78) : fs}px Arial, sans-serif`; mw = Math.max(mw, g.measureText(s).width); });
    const bw = mw + padX * 2, bh = lines.length * lh + padY * 1.4;
    g.fillStyle = 'rgba(255,255,255,.93)'; g.strokeStyle = '#b91c1c'; g.lineWidth = 5;
    g.beginPath(); g.roundRect(-bw / 2, -bh / 2, bw, bh, 14); g.fill(); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((s, i) => {
      g.font = `${i ? 700 : 800} ${i === 2 ? Math.round(fs * 0.78) : fs}px Arial, sans-serif`;
      g.fillStyle = i === 0 ? '#991b1b' : '#1e293b';
      g.fillText(s, 0, -bh / 2 + padY * 0.7 + (i + 0.5) * lh);
    });
    g.restore();
  };
  const fs = Math.round(Math.min(W, H) * 0.052);
  pill([sl.wx], W / 2, 56, fs);
  pill([sl.wy], 56, H / 2, fs, -Math.PI / 2);
  if (sl.trench) pill(['TRENCH 4,300 × 2,490 mm (169.3″ × 98.0″)'], W / 2, Math.round(H * 0.2), Math.round(fs * 0.9));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function slabBanner(sl) {
  const c = document.createElement('canvas'); c.width = 1400; c.height = 240;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,.95)'; g.strokeStyle = '#dc2626'; g.lineWidth = 10;
  g.beginPath(); g.roundRect(10, 10, 1380, 220, 24); g.fill(); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 50px Arial, sans-serif'; g.fillStyle = '#991b1b'; g.fillText(`${sl.t}  ·  ${sl.dim}`, 700, 82);
  g.font = '700 40px Arial, sans-serif'; g.fillStyle = '#1e293b'; g.fillText(sl.sub, 700, 162);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildBuilding(scene) {
  const M = (v) => v * IN, walls = [], fixed = new THREE.Group();
  const plane = (r, y, m) => {
    const w = M(r[2] - r[0]), h = M(r[3] - r[1]), g = new THREE.PlaneGeometry(w, h); g.rotateX(-Math.PI / 2);
    const x = M(r[0]) + w / 2, z = M(r[1]) + h / 2, p = g.attributes.position, uv = g.attributes.uv;
    if (m.map?.wrapS === THREE.RepeatWrapping) for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + x, -(p.getZ(i) + z));
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.receiveShadow = true; scene.add(o); return o;
  };
  const map = floorTexture(), fm = new THREE.MeshLambertMaterial({ map, color: '#9aa3ad' }), fp = new THREE.MeshBasicMaterial({ map });
  const floors = [plane([660, 0, 1591, 1140], 0, fm), plane([0, 540, 660, 1140], 0, fm)];
  plane([1591, 0, 1955.8, 1140], 0, new THREE.MeshLambertMaterial({ color: '#a9b1bb' }));
  const base = (r) => { const o = new THREE.Mesh(new THREE.BoxGeometry(M(r[2] - r[0]) + 0.6, 0.3, M(r[3] - r[1]) + 0.6), mat('#aab4c0', 'matte')); o.position.set(M(r[0] + r[2]) / 2, -0.18, M(r[1] + r[3]) / 2); o.receiveShadow = true; fixed.add(o); };
  base([660, 0, 1955.8, 1140]); base([0, 540, 660, 1140]);

  const white = mat('#f2f2f0', 'matte'), cap = mat('#4d5259', 'matte'), red = mat('#c01f2b', 'matte'), black = mat('#17191c', 'matte');
  const box = (g, x, y, z, w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.receiveShadow = true; g.add(o); return o; };
  for (const [x0, y0, x1, y1, nx, nz] of STRUCT.walls) {
    const w = M(x1 - x0), d = M(y1 - y0), x = M(x0) + w / 2, z = M(y0) + d / 2, full = new THREE.Group(), low = new THREE.Group();
    box(full, x, 0, z, w, WALL_H, d, white); box(full, x, WALL_H, z, w + 0.02, 0.1, d + 0.02, cap);
    const sx = nx ? 0.012 : w - 0.02, sz = nz ? 0.012 : d - 0.02, px = x + nx * (w / 2 + 0.006), pz = z + nz * (d / 2 + 0.006);
    box(full, px, 1.5, pz, sx, 0.13, sz, red); box(full, px, 1.42, pz, sx, 0.08, sz, black);
    box(low, x, 0, z, w, 0.35, d, white); box(low, x, 0.35, z, w + 0.02, 0.05, d + 0.02, cap);
    walls.push({ full, low, x, z, nx, nz, hw: w / 2, hd: d / 2 });
  }
  for (const rm of STRUCT.rooms) {
    const [x0, y0, x1, y1] = rm.r, w = M(x1 - x0), d = M(y1 - y0), g = fixed;
    box(g, M(x0) + w / 2, 0, M(y0) + d / 2, w, rm.h, d, mat('#dfe2e4', 'matte')); box(g, M(x0) + w / 2, rm.h, M(y0) + d / 2, w + 0.04, 0.08, d + 0.04, cap);
    if (rm.name) {
      const { t, a } = textTexture(rm.name, { color: '#e5e7eb' }), hgt = Math.min(0.7, (w * 0.9) / a);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(hgt * a, hgt), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
      p.rotation.x = -Math.PI / 2; p.position.set(M(x0) + w / 2, rm.h + 0.09, M(y0) + d / 2); scene.add(p);
    }
  }
  for (const [x0, y0, x1, y1] of STRUCT.posts) box(fixed, M(x0 + x1) / 2, 0, M(y0 + y1) / 2, M(x1 - x0), WALL_H, M(y1 - y0), mat('#e0a100'));
  for (const [, y0, x1, y1] of STRUCT.doors) { box(walls[7].full, M(x1) + 0.02, 0, M(y0 + y1) / 2, 0.04, 2.15, M(y1 - y0), mat('#5b616a')); box(walls[7].full, M(x1) + 0.03, 2.25, M(y0 + y1) / 2, 0.05, 0.2, 0.5, mat('#ef4444', 'glow')); }

  // Подкрановые балки с оранжевым шинопроводом и жёлтый мост HyCal
  let over = new THREE.Group(); const RH = STRUCT.railH, rg = mat('#9aa0a6'), yl = mat('#e8b90c');
  for (const [x0, y0, x1, y1] of STRUCT.rails) {
    const w = M(x1 - x0), x = M(x0) + w / 2, z = M(y0 + y1) / 2;
    box(over, x, RH, z, w, 0.03, 0.26, rg); box(over, x, RH, z, w, 0.34, 0.025, rg); box(over, x, RH + 0.32, z, w, 0.03, 0.26, rg); box(over, x, RH + 0.2, z - 0.1, w, 0.04, 0.04, mat('#e2571e'));
    for (let i = 0; i <= Math.round(w / 6); i++) box(over, M(x0) + 0.15 + ((w - 0.3) * i) / Math.round(w / 6), RH + 0.35, z, 0.06, WALL_H - RH - 0.35, 0.06, mat('#5b626b'));
  }
  const [ra, rb] = STRUCT.rails, z0 = M(rb[1] + rb[3]) / 2, z1 = M(ra[1] + ra[3]) / 2, bx = M(STRUCT.bridge);
  box(over, bx, RH + 0.36, (z0 + z1) / 2, 0.24, 0.42, z1 - z0, yl); box(over, bx, RH + 0.05, z0 + (z1 - z0) * 0.35, 0.4, 0.3, 0.5, mat('#3b4149'));
  for (const q of [1, -1]) { const { t, a } = textTexture('HyCal', { color: '#17191c' }); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.34 * a, 0.34), new THREE.MeshLambertMaterial({ map: t, transparent: true })); p.position.set(bx + q * 0.125, RH + 0.58, (z0 + z1) / 2); p.rotation.y = (q * Math.PI) / 2; over.add(p); }
  over = bake(over); scene.add(over);

  // Флаг Канады на стене за VX500
  const fc = document.createElement('canvas'); fc.width = 512; fc.height = 256; const fg = fc.getContext('2d');
  fg.fillStyle = '#fff'; fg.fillRect(0, 0, 512, 256); fg.fillStyle = '#d3202c'; fg.fillRect(0, 0, 128, 256); fg.fillRect(384, 0, 128, 256);
  fg.save(); fg.translate(256, 128); fg.scale(4.2, 4.2); fg.fill(new Path2D('M0-24l-4.5 8.4c-.5.9-1.4.8-2.3.3l-3.3-1.7 2.4 13c.5 2.4-1.1 2.4-2 1.3l-5.7-6.4-.9 3.3c-.1.4-.6.9-1.3.8l-7.2-1.5 1.9 6.9c.4 1.5.7 2.2-.4 2.6l-2.6 1.2 12.4 10.1c.5.4.7 1.1.6 1.7l-1.1 3.6 11-1.3c.7-.1 1.2.3 1.2 1L-2.4 31h4.8l-.6-11.7c0-.7.5-1.1 1.2-1l11 1.3-1.1-3.6c-.2-.6 0-1.3.6-1.7L25.9 4.2l-2.6-1.2c-1.1-.4-.8-1.1-.4-2.6l1.9-6.9-7.2 1.5c-.7.1-1.2-.4-1.3-.8l-.9-3.3-5.7 6.4c-.9 1.1-2.5 1.1-2-1.3l2.4-13-3.3 1.7c-.9.5-1.8.6-2.3-.3z')); fg.restore();
  const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshLambertMaterial({ map: ft })); flag.rotation.y = -Math.PI / 2; flag.position.set(M(1578.9) - 0.02, 3.8, M(480)); walls[8].full.add(flag);

  // Потолок, балки и светильники видны только в прогулке, как в Toolroom
  let ceil = new THREE.Group(); const lamp = mat('#fffbf0', 'glow'), W = M(STRUCT.w), D = M(STRUCT.h);
  box(ceil, W / 2, WALL_H + 0.1, D / 2, W, 0.1, D, mat('#d1d4d6', 'matte'));
  for (let x = 2; x < W; x += 6) { box(ceil, x, WALL_H - 0.32, D / 2, 0.08, 0.42, D, mat('#666e78')); box(ceil, x, WALL_H - 0.35, D / 2, 0.24, 0.03, D, mat('#666e78')); }
  for (let x = 5; x < W; x += 6) for (let z = 3; z < D; z += 5.5) { box(ceil, x, WALL_H - 0.2, z, 0.3, 0.1, 2.4, mat('#ebebeb')); box(ceil, x, WALL_H - 0.215, z, 0.24, 0.02, 2.3, lamp); }
  ceil = bake(ceil); scene.add(ceil, bake(fixed));
  for (const w of walls) { w.full = bake(w.full); w.low = bake(w.low); scene.add(w.full, w.low); }

  const slabs = {};
  for (const sl of STRUCT.slabs) {
    slabs[sl.of] = plane(sl.r, 0.012, new THREE.MeshBasicMaterial({ map: slabTexture(sl), transparent: true }));
    const bw = M(sl.r[2] - sl.r[0]), bh = bw * (240 / 1400);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: slabBanner(sl), transparent: true }));
    b.rotation.x = -Math.PI / 2; b.position.set(M(sl.r[0] + sl.r[2]) / 2, 0.014, M(sl.r[3]) + bh / 2 + 0.08); scene.add(b);
  }
  const { t, a } = textTexture('ADJACENT BAY', { color: '#5b6470' });
  const bay = new THREE.Mesh(new THREE.PlaneGeometry(1.1 * a, 1.1), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  bay.rotation.set(-Math.PI / 2, 0, Math.PI / 2); bay.position.set(M(1767), 0.02, M(570)); scene.add(bay);

  return {
    slabs, over,
    // Стены между камерой и цехом опускаются до бортика
    cutaway(cam, mode) {
      ceil.visible = mode === 'walk'; for (const f of floors) f.material = mode === 'plan' ? fp : fm;
      for (const w of walls) {
        const out = (cam.x - (w.x - w.nx * w.hw)) * w.nx + (cam.z - (w.z - w.nz * w.hd)) * w.nz < 0;
        const show = mode === 'walk' || (mode !== 'plan' && !out);
        w.full.visible = show; w.low.visible = !show;
      }
    },
  };
}
