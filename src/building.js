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
  const M = (v) => v * IN, walls = [], fixed = new THREE.Group(), staticObs = [];
  const plane = (r, y, m) => {
    const w = M(r[2] - r[0]), h = M(r[3] - r[1]), g = new THREE.PlaneGeometry(w, h); g.rotateX(-Math.PI / 2);
    const x = M(r[0]) + w / 2, z = M(r[1]) + h / 2, p = g.attributes.position, uv = g.attributes.uv;
    if (m.map?.wrapS === THREE.RepeatWrapping) for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + x, -(p.getZ(i) + z));
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.receiveShadow = true; scene.add(o); return o;
  };
  const map = floorTexture(), fm = new THREE.MeshLambertMaterial({ map, color: '#9aa3ad' }), fp = new THREE.MeshBasicMaterial({ map });
  const floors = [plane([660, 0, 1591, 1140], 0, fm), plane([0, 540, 660, 1140], 0, fm)];
  plane([1591, 0, 1955.8, 1140], 0, new THREE.MeshLambertMaterial({ color: '#e6e8ec' }));
  const base = (r) => { const o = new THREE.Mesh(new THREE.BoxGeometry(M(r[2] - r[0]) + 0.6, 0.3, M(r[3] - r[1]) + 0.6), mat('#aab4c0', 'matte')); o.position.set(M(r[0] + r[2]) / 2, -0.18, M(r[1] + r[3]) / 2); o.receiveShadow = true; fixed.add(o); };
  base([660, 0, 1955.8, 1140]); base([0, 540, 660, 1140]);

  const white = mat('#f2f2f0', 'matte'), cap = mat('#4d5259', 'matte'), red = mat('#c01f2b', 'matte'), black = mat('#17191c', 'matte');
  const box = (g, x, y, z, w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.receiveShadow = true; g.add(o); return o; };
  const label = (txt, x, z, hgt, color = '#475569', rot = 0) => {
    const { t, a } = textTexture(txt, { color, font: '800 72px Arial, sans-serif' });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(hgt * a, hgt), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
    p.rotation.set(-Math.PI / 2, 0, rot); p.position.set(M(x), 0.025, M(z)); scene.add(p);
  };
  // Дуга открывания двери на полу (в дюймах: петля hx,hz, радиус R, углы a0..a1)
  const arcPts = [];
  const doorArc = (hx, hz, R, a0, a1) => {
    const x0 = M(hx), z0 = M(hz), r = M(R), seg = 14;
    arcPts.push(new THREE.Vector3(x0, 0.02, z0), new THREE.Vector3(x0 + Math.cos(a0) * r, 0.02, z0 + Math.sin(a0) * r));
    for (let i = 0; i < seg; i++) {
      const t1 = a0 + ((a1 - a0) * i) / seg, t2 = a0 + ((a1 - a0) * (i + 1)) / seg;
      arcPts.push(new THREE.Vector3(x0 + Math.cos(t1) * r, 0.02, z0 + Math.sin(t1) * r), new THREE.Vector3(x0 + Math.cos(t2) * r, 0.02, z0 + Math.sin(t2) * r));
    }
  };

  STRUCT.walls.forEach(([x0, y0, x1, y1, nx, nz], idx) => {
    const w = M(x1 - x0), d = M(y1 - y0), x = M(x0) + w / 2, z = M(y0) + d / 2, full = new THREE.Group(), low = new THREE.Group();
    box(full, x, 0, z, w, WALL_H, d, white); box(full, x, WALL_H, z, w + 0.02, 0.1, d + 0.02, cap);
    if (x0 < 1591) {
      const sx = nx ? 0.014 : w - 0.02, sz = nz ? 0.014 : d - 0.02, px = x + nx * (w / 2 + 0.007), pz = z + nz * (d / 2 + 0.007);
      // Реальная фирменная полоса Fine Machine Works: толстая чёрная полоса прямо над толстой красной
      box(full, px, 1.38, pz, sx, 0.15, sz, red); box(full, px, 1.53, pz, sx, 0.14, sz, black);
    }
    box(low, x, 0, z, w, 0.35, d, white); box(low, x, 0.35, z, w + 0.02, 0.05, d + 0.02, cap);
    walls.push({ full, low, x, z, nx, nz, hw: w / 2, hd: d / 2, interior: idx === 8 });
  });

  // Стальные колонны / пилястры по осям здания (55' Shop Addition + 77'-7" Existing Shop)
  const colMat = mat('#475569', 'matte');
  for (const [cx, cy] of [[18, 558], [18, 840], [18, 1122], [360, 558], [360, 1122], [660, 558], [660, 1122], [678, 18], [678, 280], [975, 18], [975, 1122], [1280, 18], [1280, 1122], [1573, 18], [1573, 300]]) {
    box(fixed, M(cx), 0, M(cy), 0.24, WALL_H - 0.1, 0.24, colMat);
  }
  // Пунктирная линия бывшей наружной стены между Shop Addition и Existing Shop (x = 660″)
  for (let y = 570; y < 1110; y += 36) box(fixed, M(660), 0.004, M(y), 0.05, 0.006, M(20), mat('#94a3b8', 'matte'));

  // Подъёмные секционные ворота (OHD) и наружные/разделительные двери по точным размерам архитектурного PDF
  const ohdPanel = mat('#e2e8f0', 'matte'), ohdTrim = mat('#475569', 'matte'), ohdGlass = mat('#93c5fd', 'matte'), ohdWarn = mat('#eab308', 'matte');
  const bollard = (xIn, yIn) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.05, 10), ohdWarn);
    c.position.set(M(xIn), 0.525, M(yIn)); fixed.add(c);
    const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.06, 10), black);
    capB.position.set(M(xIn), 1.05, M(yIn)); fixed.add(capB);
  };
  const exitTex = textTexture('EXIT', { color: '#ffffff', bg: '#dc2626', font: '900 72px Arial, sans-serif', pad: 14 });
  const exitFace = new THREE.MeshBasicMaterial({ map: exitTex.t });
  const extDoor = (wallIdx, xIn, yIn, axis, wIn = 36, swing = 1, glazed = false) => {
    const h = M(84), w = M(wIn), dm = mat(glazed ? '#1e293b' : '#475569', 'matte'), frameM = mat('#1e293b', 'matte'), kickM = mat('#cbd5e1', 'matte'), exM = mat('#ef4444', 'glow');
    if (axis === 'x') {
      box(walls[wallIdx].full, M(xIn), 0, M(yIn), w, h, 0.08, dm);
      for (const q of [-1, 1]) box(walls[wallIdx].full, M(xIn) + q * (w / 2 + 0.03), 0, M(yIn), 0.06, h + 0.06, 0.14, frameM);
      box(walls[wallIdx].full, M(xIn), h, M(yIn), w + 0.12, 0.07, 0.14, frameM);
      box(walls[wallIdx].full, M(xIn), 0.02, M(yIn) + swing * 0.044, w - 0.06, 0.24, 0.012, kickM);
      box(walls[wallIdx].full, M(xIn) + w * 0.34, 1.0, M(yIn) + swing * 0.065, 0.14, 0.03, 0.05, kickM);
      if (glazed) box(walls[wallIdx].full, M(xIn), 0.9, M(yIn) + swing * 0.045, w * 0.65, 1.05, 0.02, mat('#bae6fd', 'matte'));
      box(walls[wallIdx].full, M(xIn), h + 0.14, M(yIn) + swing * 0.06, 0.44, 0.18, 0.05, exM);
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), exitFace);
      sp.position.set(M(xIn), h + 0.23, M(yIn) + swing * 0.087); if (swing < 0) sp.rotation.y = Math.PI;
      walls[wallIdx].full.add(sp);
      box(fixed, M(xIn), 0.006, M(yIn), w, 0.01, 0.34, mat('#94a3b8', 'matte'));
    } else {
      box(walls[wallIdx].full, M(xIn), 0, M(yIn), 0.08, h, w, dm);
      for (const q of [-1, 1]) box(walls[wallIdx].full, M(xIn), 0, M(yIn) + q * (w / 2 + 0.03), 0.14, h + 0.06, 0.06, frameM);
      box(walls[wallIdx].full, M(xIn), h, M(yIn), 0.14, 0.07, w + 0.12, frameM);
      box(walls[wallIdx].full, M(xIn) + swing * 0.044, 0.02, M(yIn), 0.012, 0.24, w - 0.06, kickM);
      box(walls[wallIdx].full, M(xIn) + swing * 0.065, 1.0, M(yIn) + w * 0.34, 0.05, 0.03, 0.14, kickM);
      if (glazed) box(walls[wallIdx].full, M(xIn) + swing * 0.045, 0.9, M(yIn), 0.02, 1.05, w * 0.65, mat('#bae6fd', 'matte'));
      box(walls[wallIdx].full, M(xIn) + swing * 0.06, h + 0.14, M(yIn), 0.05, 0.18, 0.44, exM);
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), exitFace);
      sp.position.set(M(xIn) + swing * 0.087, h + 0.23, M(yIn)); sp.rotation.y = swing > 0 ? Math.PI / 2 : -Math.PI / 2;
      walls[wallIdx].full.add(sp);
      box(fixed, M(xIn), 0.006, M(yIn), 0.34, 0.01, w, mat('#94a3b8', 'matte'));
    }
  };

  // Настенный монитор видеонаблюдения (4-камерная сетка) высоко на стене над Manual Lathe
  {
    const tvC = document.createElement('canvas'); tvC.width = 256; tvC.height = 144;
    const tg = tvC.getContext('2d');
    tg.fillStyle = '#0f172a'; tg.fillRect(0, 0, 256, 144);
    const cams = [['CAM 1 · SHOP N', '#1e3a5f', 4, 4], ['CAM 2 · PUMA', '#243b53', 130, 4], ['CAM 3 · MILL', '#1f3a4d', 4, 74], ['CAM 4 · BAY', '#263850', 130, 74]];
    for (const [nm, col, x0, y0] of cams) {
      tg.fillStyle = col; tg.fillRect(x0, y0, 122, 66);
      tg.fillStyle = '#64748b'; tg.fillRect(x0 + 18, y0 + 26, 36, 22); tg.fillRect(x0 + 66, y0 + 30, 32, 18);
      tg.fillStyle = '#22c55e'; tg.beginPath(); tg.arc(x0 + 112, y0 + 10, 3, 0, Math.PI * 2); tg.fill();
      tg.fillStyle = '#e2e8f0'; tg.font = 'bold 10px Arial'; tg.fillText(nm, x0 + 6, y0 + 13);
    }
    const tvTex = new THREE.CanvasTexture(tvC); tvTex.colorSpace = THREE.SRGBColorSpace;
    const tvX = M(600), tvY = 2.65, tvZ = M(552.2) + 0.05;
    box(walls[6].full, tvX, tvY, tvZ, 1.18, 0.7, 0.06, mat('#111827', 'matte'));
    const tvScr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.62), new THREE.MeshBasicMaterial({ map: tvTex }));
    tvScr.position.set(tvX, tvY + 0.35, tvZ + 0.032);
    walls[6].full.add(tvScr);
  }

  // Жёлтая напольная зона безопасности под DNM 750 II
  {
    const zx = M(1110.5), zz = M(610.7), zw = M(198), zd = M(146), yM = mat('#eab308', 'matte');
    box(fixed, zx, 0.004, zz - zd / 2, zw, 0.006, 0.09, yM);
    box(fixed, zx, 0.004, zz + zd / 2, zw, 0.006, 0.09, yM);
    box(fixed, zx - zw / 2, 0.004, zz, 0.09, 0.006, zd, yM);
    box(fixed, zx + zw / 2, 0.004, zz, 0.09, 0.006, zd, yM);
  }

  // 1) OHD1 — 16' × 14' OHD на северной стене Shop Addition (x = 71..263", y = 540") + 2 жёлтых болларда
  {
    const x0 = 71, x1 = 263, cx = M((x0 + x1) / 2), w = M(x1 - x0), h = M(168), zIn = M(552.2);
    box(walls[6].full, cx, 0, zIn + 0.03, w, h, 0.08, ohdPanel);
    for (let i = 1; i < 6; i++) box(walls[6].full, cx, (h * i) / 6, zIn + 0.075, w - 0.06, 0.025, 0.02, ohdTrim);
    for (const q of [-1, 1]) box(walls[6].full, cx + q * (w / 2 + 0.06), 0, zIn + 0.06, 0.12, h + 0.12, 0.12, ohdTrim);
    box(walls[6].full, cx, h, zIn + 0.06, w + 0.24, 0.12, 0.14, ohdTrim);
    for (let i = -2; i <= 2; i += 1) box(walls[6].full, cx + i * 0.82, h * 0.58, zIn + 0.08, 0.55, 0.28, 0.015, ohdGlass);
    box(fixed, cx, 0.004, zIn + 0.22, w, 0.008, 0.36, ohdWarn);
    bollard(64, 532); bollard(270, 532);
    label("16'×14' OHD1", (x0 + x1) / 2, 574, 0.42, '#334155');
    // D1: наружная калитка 36"×84" (x = 281..317", y = 540", открывается на север)
    extDoor(6, 299, 552.2, 'x', 36, 1);
    doorArc(281, 540.1, 36, -Math.PI / 2, 0);
  }
  // 2) 14' × 14' OHD на западной стене Existing Shop (y = 310..478", x = 660") + 2 жёлтых болларда
  {
    const y0 = 310, y1 = 478, cz = M((y0 + y1) / 2), d = M(y1 - y0), h = M(168), xIn = M(671.8);
    box(walls[7].full, xIn + 0.03, 0, cz, 0.08, h, d, ohdPanel);
    for (let i = 1; i < 6; i++) box(walls[7].full, xIn + 0.075, (h * i) / 6, cz, 0.02, 0.025, d - 0.06, ohdTrim);
    for (const q of [-1, 1]) box(walls[7].full, xIn + 0.06, 0, cz + q * (d / 2 + 0.06), 0.12, h + 0.12, 0.12, ohdTrim);
    box(walls[7].full, xIn + 0.06, h, cz, 0.14, 0.12, d + 0.24, ohdTrim);
    for (let i = -2; i <= 2; i += 1) box(walls[7].full, xIn + 0.08, h * 0.58, cz + i * 0.72, 0.015, 0.28, 0.5, ohdGlass);
    box(fixed, xIn + 0.22, 0.004, cz, 0.36, 0.008, d, ohdWarn);
    bollard(652, 303); bollard(652, 485);
    label("14'×14' OHD", 696, (y0 + y1) / 2, 0.42, '#334155', Math.PI / 2);
    // Наружная дверь 36"×84" севернее OHD (y = 227..263", x = 660", открывается на запад)
    extDoor(7, 671.8, 245, 'z', 36, 1);
    doorArc(660, 227, 36, Math.PI / 2, Math.PI);
  }
  // 3) Остальные наружные двери: NE угол северной стены (1540..1576, y=0) и южный выход Stairwell (1540..1576, y=1140)
  extDoor(0, 1558, 12.1, 'x', 36, 1); doorArc(1540, 0, 36, -Math.PI / 2, 0);
  extDoor(3, 1558, 1127.9, 'x', 36, -1); doorArc(1540, 1140, 36, 0, Math.PI / 2);
  // 4) Двусторонние двери на разделительной стене цех ↔ офис (x = 1578.9..1591"): рама, ручки и отбойные пластины с ОБЕИХ сторон!
  for (const [y0, y1] of [[387, 423], [806, 842], [869, 909]]) {
    const cy = (y0 + y1) / 2, w = M(y1 - y0), h = M(84), xMid = M(1584.95);
    const frameM = mat('#1e293b', 'matte'), leafM = mat('#475569', 'matte'), kickM = mat('#cbd5e1', 'matte');
    box(walls[8].full, xMid, 0, M(cy), 0.34, h, w, leafM);
    for (const q of [-1, 1]) box(walls[8].full, xMid, 0, M(cy) + q * (w / 2 + 0.03), 0.38, h + 0.06, 0.06, frameM);
    box(walls[8].full, xMid, h, M(cy), 0.38, 0.07, w + 0.12, frameM);
    for (const sd of [-1, 1]) {
      box(walls[8].full, xMid + sd * 0.175, 0.02, M(cy), 0.012, 0.24, w - 0.06, kickM);
      box(walls[8].full, xMid + sd * 0.19, 1.0, M(cy) + w * 0.34, 0.05, 0.03, 0.14, kickM);
    }
    box(walls[8].full, M(1578.9) - 0.06, h + 0.14, M(cy), 0.05, 0.16, 0.42, mat('#ef4444', 'glow'));
    box(fixed, xMid, 0.006, M(cy), 0.38, 0.01, w, mat('#94a3b8', 'matte'));
    doorArc(1578.9, y0, y1 - y0, Math.PI / 2, Math.PI);
  }

  // Внутренние перегородки офиса и выступающих помещений (h = 2.4 м — читаемо сверху в 3D и на плане)
  const pWall = mat('#e8eaed', 'matte'), pCap = mat('#64748b', 'matte'), furn = mat('#cbd5e1', 'matte'), desk = mat('#c7a47c', 'matte'), fixt = mat('#f8fafc', 'matte'), stairM = mat('#cbd5e1', 'matte');
  const part = (x0, y0, x1, y1, h = 2.4) => {
    const w = M(x1 - x0), d = M(y1 - y0), x = M(x0 + x1) / 2, z = M(y0 + y1) / 2;
    box(fixed, x, 0, z, w, h, d, pWall); box(fixed, x, h, z, w + 0.01, 0.05, d + 0.01, pCap);
    staticObs.push([M(x0), M(y0), M(x1), M(y1)]);
  };
  const stairs = (x0, y0, x1, y1, dir) => {
    const n = 10, horiz = dir === 'x';
    for (let i = 0; i < n; i++) {
      const f = i / n, sh = 0.2 + f * 2.1;
      if (horiz) box(fixed, M(x0 + ((x1 - x0) * (i + 0.5)) / n), 0, M((y0 + y1) / 2), M((x1 - x0) / n) - 0.01, sh, M(y1 - y0) - 0.06, stairM);
      else box(fixed, M((x0 + x1) / 2), 0, M(y0 + ((y1 - y0) * (i + 0.5)) / n), M(x1 - x0) - 0.06, sh, M((y1 - y0) / n) - 0.01, stairM);
    }
  };

  // Выступающие в цех помещения: Shop W/R и южная Stairwell (точные координаты из архитектурного PDF)
  // Shop W/R: [1480, 585, 1585, 715] — унитаз у западной стены (1486) лицом на восток (+X), писсуар на западе, раковина на востоке, дверь на юге
  plane([1480, 585, 1585, 715], 0.005, new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));
  part(1480, 585, 1585, 591, 2.6); part(1480, 585, 1486, 715, 2.6); part(1480, 709, 1500, 715, 2.6); part(1536, 709, 1585, 715, 2.6);
  // Кабинка унитаза (y = 630", x = 1486..1555", дверь кабинки на востоке x = 1555")
  part(1486, 628, 1555, 631, 2.0); part(1553, 591, 1556, 608, 2.0);
  // Унитаз у западной стены (x = 1486) лицом на ВОСТОК (+X): бачок 1492, чаша 1504, y = 606
  box(fixed, M(1492), 0.36, M(606), 0.18, 0.44, 0.42, fixt);
  box(fixed, M(1504), 0, M(606), 0.44, 0.4, 0.34, fixt);
  box(fixed, M(1505), 0.4, M(606), 0.42, 0.04, 0.38, mat('#e2e8f0', 'matte'));
  // Писсуар на западной стене (y ≈ 648), раковина с краном и зеркалом вдоль восточной стены (1565..1585 × 660..712)
  box(fixed, M(1491), 0.65, M(648), 0.24, 0.45, 0.32, fixt);
  box(fixed, M(1572), 0, M(686), 0.5, 0.8, 1.25, furn);
  box(fixed, M(1572), 0.8, M(686), 0.52, 0.06, 1.28, fixt);
  box(fixed, M(1576), 0.86, M(686), 0.08, 0.14, 0.04, mat('#cbd5e1', 'matte'));
  box(fixed, M(1583), 1.15, M(686), 0.03, 0.85, 1.1, mat('#1e293b', 'matte'));
  box(fixed, M(1582), 1.18, M(686), 0.02, 0.78, 1.02, mat('#dbeafe', 'matte'));
  doorArc(1500, 712, 36, -Math.PI / 2, 0);
  label('SHOP W/R', 1534, 658, 0.36, '#334155');

  // Южная Stairwell: [1530, 970, 1585, 1085] — ступени с противоскользящими накладками и перилами
  const noseM = mat('#334155', 'matte'), railM = mat('#cbd5e1', 'matte');
  plane([1530, 970, 1585, 1127.9], 0.005, new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));
  part(1530, 970, 1585, 976, 2.6); part(1530, 970, 1536, 1085, 2.6);
  box(fixed, M(1533), 0, M(1085), 0.14, 2.18, 0.06, mat('#1e293b', 'matte'));
  box(fixed, M(1533), 0, M(1121), 0.14, 2.18, 0.06, mat('#1e293b', 'matte'));
  box(fixed, M(1533), 2.14, M(1103), 0.14, 0.07, M(38), mat('#1e293b', 'matte'));
  doorArc(1530, 1085, 36, 0, Math.PI / 2);
  for (let i = 0; i < 10; i++) {
    const sh = 0.22 + (i / 9) * 2.1, cz = M(1080 - i * 10.5);
    box(fixed, M(1558), 0, cz, M(48), sh, M(10.2), stairM);
    box(fixed, M(1558), sh - 0.015, cz + M(4.8), M(48), 0.02, 0.04, noseM);
  }
  for (const i of [0, 4, 9]) box(fixed, M(1539), 0.22 + (i / 9) * 2.1, M(1080 - i * 10.5), 0.035, 0.9, 0.035, railM);
  const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, M(108)), railM);
  sRail.position.set(M(1539), 2.18, M(1033)); sRail.rotation.x = 0.65; fixed.add(sRail);
  doorArc(1550, 1127.9, 34, -Math.PI / 2, 0);
  label('STAIRWELL', 1558, 1030, 0.28, '#334155', Math.PI / 2);

  // ========== EXISTING OFFICE WING 1:1 ПО АРХИТЕКТУРНОМУ PDF (x = 1591..1943.7, y = 12.1..1127.9) ==========
  // 1) Северная половина (y = 12.1..373"): NW Office, NE Office, Middle-East Office, Center North Corridor, Ladies & Mens W/R, L-Staircase
  // NW Office: x = 1595..1781 (y = 12..140) + x = 1595..1721 (y = 140..224); дверь в северном торце коридора y = 140
  part(1775, 12.1, 1781, 140);
  part(1591, 221, 1721, 227);
  part(1718, 140, 1724, 227);
  doorArc(1721, 140, 36, -Math.PI / 2, 0);
  label('NW OFFICE', 1665, 95, 0.34);

  // NE Office (1781..1944 × 12..183) и Middle-East Office (1781..1944 × 183..318)
  part(1781, 180, 1943.7, 186); part(1781, 315, 1943.7, 321);
  part(1778, 183, 1784, 186); part(1778, 222, 1784, 321);
  doorArc(1781, 145, 34, 0, Math.PI / 2); doorArc(1781, 186, 34, 0, Math.PI / 2);
  label('NE OFFICE', 1862, 75, 0.34); label('OFFICE', 1862, 250, 0.34);

  // LADIES & H/C/A W/R (1595..1721 × 224..297) — унитаз в СЗ, раковина с краном и зеркалом в СВ
  part(1591, 294, 1678, 300); part(1714, 294, 1724, 300); part(1718, 224, 1724, 368);
  box(fixed, M(1615), 0, M(240), 0.42, 0.42, 0.55, fixt);
  box(fixed, M(1698), 0.72, M(238), 0.65, 0.14, 0.45, fixt);
  box(fixed, M(1698), 0.86, M(231), 0.04, 0.12, 0.08, railM);
  box(fixed, M(1698), 1.15, M(228), 0.6, 0.7, 0.03, mat('#dbeafe', 'matte'));
  doorArc(1678, 297, 34, -Math.PI / 2, 0);
  label('LADIES & H/C/A W/R', 1656, 268, 0.24);

  // MENS W/R (1595..1665 × 297..368) + открытый тамбур (1665..1721) в Reception
  part(1591, 365, 1665, 371); part(1662, 297, 1668, 315); part(1662, 349, 1668, 371);
  box(fixed, M(1615), 0, M(315), 0.52, 0.42, 0.42, fixt);
  box(fixed, M(1612), 0.72, M(348), 0.45, 0.14, 0.55, fixt);
  box(fixed, M(1602), 0.86, M(348), 0.08, 0.12, 0.04, railM);
  box(fixed, M(1595), 1.15, M(348), 0.03, 0.7, 0.55, mat('#dbeafe', 'matte'));
  box(fixed, M(1665), 0, M(332), 0.06, 2.15, M(34), mat('#262b33', 'matte'));
  doorArc(1665, 315, 34, Math.PI / 2, Math.PI);
  label('MENS W/R', 1630, 338, 0.24);

  // L-ОБРАЗНАЯ СЕВЕРНАЯ ЛЕСТНИЦА (противоскользящие накладки + перила со стойками)
  part(1897, 373, 1903, 428, 1.15);
  for (let i = 0; i < 5; i++) {
    const sh = 0.18 + i * 0.18, cz = M(422.5 - i * 11);
    box(fixed, M(1922), 0, cz, M(40), sh, M(10.5), stairM);
    box(fixed, M(1922), sh - 0.015, cz + M(4.9), M(40), 0.02, 0.04, noseM);
  }
  box(fixed, M(1922), 0, M(345.5), M(44), 0.96, M(55), stairM);
  part(1781, 370, 1900, 376, 1.25);
  for (let i = 0; i < 10; i++) {
    const sh = 1.12 + i * 0.175, cx = M(1894 - i * 11.8);
    box(fixed, cx, 0, M(345.5), M(11.2), sh, M(50), stairM);
    box(fixed, cx + M(5.2), sh - 0.015, M(345.5), 0.04, 0.02, M(50), noseM);
  }
  // Трубчатые перила и стойки на L-лестнице
  for (const i of [0, 4, 9]) box(fixed, M(1894 - i * 11.8), 1.12 + i * 0.175, M(368), 0.035, 0.9, 0.035, railM);
  const nRail = new THREE.Mesh(new THREE.BoxGeometry(M(114), 0.04, 0.04), railM);
  nRail.position.set(M(1841), 2.8, M(368)); nRail.rotation.z = -0.5; fixed.add(nRail);
  label('STAIRS UP', 1842, 345, 0.26, '#1e293b');

  // 2) Центр: Reception Area (y = 373..604 запад, y = 428..564 восток)
  plane([1591, 373, 1943.7, 604], 0.006, new THREE.MeshLambertMaterial({ color: '#ece9e2' }));
  const darkTrim = mat('#262b33', 'matte'), darkWood = mat('#5c3a21', 'matte');
  const chrome = mat('#cbd5e1', 'matte'), plantG = mat('#15803d', 'matte'), santaRed = mat('#dc2626', 'matte');

  const wallSign = (w, h, fn, x, y, z, ry) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * (h / w));
    fn(c.getContext('2d'), c.width, c.height);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t }));
    p.position.set(x, y, z); p.rotation.y = ry; scene.add(p);
  };

  wallSign(1.85, 0.52, (g, W, H) => {
    g.fillStyle = '#9c6b3b'; g.fillRect(0, 0, W, H); g.strokeStyle = '#3f2814'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 44px Arial, sans-serif'; g.fillText('FMW', W / 2, H * 0.34);
    g.font = '700 26px Arial, sans-serif'; g.fillText('FINE MACHINE WORKS INC', W / 2, H * 0.72);
  }, M(1591.5), 1.85, M(540), Math.PI / 2);

  wallSign(0.95, 0.95, (g, W, H) => {
    g.fillStyle = '#ece9e2'; g.fillRect(0, 0, W, H);
    g.beginPath(); g.arc(W / 2, H / 2, W * 0.44, 0, Math.PI * 2); g.fillStyle = '#1e293b'; g.fill();
    g.lineWidth = 18; g.strokeStyle = '#dc2626'; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 130px Arial, sans-serif'; g.fillText('FMW', W / 2, H / 2);
  }, M(1591.5), 1.9, M(466), Math.PI / 2);

  wallSign(0.9, 0.65, (g, W, H) => {
    g.fillStyle = '#0c4a6e'; g.fillRect(0, 0, W, H); g.strokeStyle = '#1e293b'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14);
    g.fillStyle = '#f8fafc'; g.beginPath(); g.moveTo(W * 0.45, H * 0.16); g.lineTo(W * 0.7, H * 0.62); g.lineTo(W * 0.32, H * 0.62); g.fill();
    g.fillStyle = '#78350f'; g.fillRect(W * 0.26, H * 0.64, W * 0.48, H * 0.12);
    g.fillStyle = '#fde68a'; g.textAlign = 'center'; g.font = '800 34px Georgia, serif'; g.fillText('EL CAZADOR', W / 2, H * 0.88);
  }, M(1696), 1.55, M(374), 0);

  for (const cx of [1815, 1850]) {
    box(fixed, M(cx), 1.38, M(378), 0.62, 0.04, 0.22, darkWood);
    box(fixed, M(cx) - 0.14, 1.42, M(378), 0.14, 0.14, 0.14, darkTrim);
    box(fixed, M(cx) - 0.14, 1.56, M(378), 0.18, 0.16, 0.18, plantG);
    box(fixed, M(cx) + 0.15, 1.42, M(378), 0.12, 0.14, 0.12, chrome);
  }

  // Дверь цех → приёмная (x = 1591, y = 380..416), табличка EMPLOYEES ONLY над южным коридором, главный вход на востоке (y = 460..496)
  doorArc(1591, 380, 36, 0, Math.PI / 2);
  wallSign(0.9, 0.22, (g, W, H) => {
    g.fillStyle = '#dc2626'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 44px Arial, sans-serif'; g.fillText('EMPLOYEES ONLY', W / 2, H / 2);
  }, M(1783), 2.28, M(564), Math.PI);
  // Главная входная дверь на восточной стене офиса (y = 453..489", x = 1956", остеклённая, открывается на восток)
  extDoor(2, 1943.7, 471, 'z', 36, -1, true);
  box(walls[2].full, M(1943.7) - 0.04, 0.1, M(442), 0.08, 2.05, M(14), mat('#bae6fd', 'matte'));
  box(walls[2].full, M(1943.7) - 0.05, 1.35, M(428), 0.05, 0.18, 0.12, fixt);
  box(walls[2].full, M(1943.7) - 0.04, 1.5, M(508), 0.03, 0.36, 0.28, fixt);
  const ext = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.48, 10), santaRed);
  ext.position.set(M(1934), 0.32, M(512)); fixed.add(ext);
  doorArc(1955.8, 453, 36, 0, Math.PI / 2);
  label('RECEPTION AREA', 1805, 455, 0.38);

  // 3) Южная половина (y = 564..1128"): South Corridor (1753..1813), Lunch Room (1595..1753 × 604..860), Tool Room (1595..1753 × 860..1128), 4 офиса по востоку!
  const TR_X0 = 1591, TR_W = 158, TR_X1 = 1753, TR_L = 268, TR_Z0 = 860, TR_Z1 = 1127.9;
  part(1591, 601, TR_X1, 607); part(1591, TR_Z0 - 3, TR_X1, TR_Z0 + 3);
  part(TR_X1 - 3, 604, TR_X1 + 3, 815); // стена Lunch Room до двери SE (815..852)
  part(TR_X1 - 3, 852, TR_X1 + 3, TR_Z0 + 4.3);
  part(TR_X1 - 3, TR_Z0 + 60.3, TR_X1 + 3, TR_Z1); // стена Tool Room после двери 56"
  doorArc(TR_X1, 815, 36, 0, Math.PI / 2); doorArc(1591, 815, 36, 0, Math.PI / 2);
  doorArc(TR_X1, TR_Z0 + 4.3, 56, 0, Math.PI / 2); doorArc(TR_X0, TR_Z0 + 4.3, 56, 0, Math.PI / 2);
  // Дверь на северном конце South Corridor (y = 564)
  doorArc(1753, 564, 36, 0, Math.PI / 2);
  label('LUNCH ROOM', 1672, 818, 0.36);

  // Tool Room 1:1 из toolroom-3d-demo внутри точных границ 1595..1753 × 860..1128 (158" × 268")
  plane([TR_X0, TR_Z0, TR_X1, TR_Z1], 0.006, new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));
  const trBlue = mat('#1d6fe0', 'matte'), trDark = mat('#2c323a', 'matte'), trTop = mat('#d4b07c', 'matte'), trSteel = mat('#d8dde4', 'matte');
  const trSeam = mat('#94a3b8', 'matte'), trBack = mat('#1e293b', 'matte'), trGl = mat('#bae6fd', 'matte');
  const ACCENT = { A: mat('#1d6fe0', 'matte'), B: mat('#0f9d68', 'matte'), C: mat('#d97706', 'matte'), G36: mat('#b45309', 'matte'), G1005: mat('#0e7490', 'matte'), G1002: mat('#0e7490', 'matte') };
  const trBox = (lx, y, lz, w, h, d, m) => box(fixed, M(TR_X0) + lx, y, M(TR_Z0) + lz, w, h, d, m);
  trBox(M(5.9), 0, M((245.3 + TR_L) / 2), M(11.8), 2.4, M(TR_L - 245.3), mat('#64748b', 'matte'));
  const islW = M(TR_W - 67.6), islD = M(27.0), islH = M(49.0), islX = M(67.6) + islW / 2, islZ = M(60.316) + islD / 2;
  trBox(islX, 0, islZ, islW, islH - 0.05, islD, mat('#334155', 'matte'));
  trBox(islX, islH - 0.05, islZ, islW + 0.03, 0.05, islD + 0.03, trTop);
  label('SHORTENED ISLAND (86″×27″)', TR_X0 + 112, TR_Z0 + 74, 0.22, '#1e3a8a');

  function addXicang(wall, startIn, cfg) {
    const isGCT = cfg === 'A' || cfg === 'B' || cfg === 'C', is36 = cfg === 'G36';
    const w = isGCT ? 0.74 : is36 ? 0.88 : 1.08;
    const d = isGCT ? 0.7 : cfg === 'G1002' ? 0.28 : 0.525;
    const h = 1.95;
    let cx = 0, cz = 0, rot = 0;
    if (wall === 'W') { cx = d / 2; cz = M(startIn) + w / 2; rot = Math.PI / 2; }
    else if (wall === 'E') { cx = M(TR_W) - d / 2; cz = M(startIn) + w / 2; rot = -Math.PI / 2; }
    else if (wall === 'S') { cx = M(startIn) + w / 2; cz = M(TR_L) - d / 2; rot = Math.PI; }
    else { cx = M(startIn) + w / 2; cz = d / 2; rot = 0; }
    const g = new THREE.Group();
    g.position.set(M(TR_X0) + cx, 0, M(TR_Z0) + cz); g.rotation.y = rot;
    box(g, 0, 0, 0, w - 0.01, 0.08, d - 0.01, trDark);
    box(g, 0, 0.08, 0, w - 0.008, h - 0.16, d - 0.008, trSteel);
    box(g, 0, h - 0.08, 0, w - 0.006, 0.08, d - 0.006, ACCENT[cfg]);
    const fz = d / 2;
    if (isGCT) {
      const dh = 1.4 / 15;
      for (let i = 0; i < 15; i++) {
        const y = 0.08 + i * dh;
        box(g, 0, y + 0.008, fz + 0.002, w - 0.05, 0.008, 0.006, trSeam);
        box(g, 0, y + dh * 0.45, fz + 0.006, w * 0.42, 0.016, 0.014, trDark);
      }
      for (let i = -1; i <= 1; i++) {
        const ox = i * 0.225;
        box(g, ox, 1.49, fz + 0.003, 0.2, 0.35, 0.01, trBack);
        box(g, ox, 1.51, fz + 0.009, 0.17, 0.31, 0.006, trGl);
      }
    } else {
      const cols = is36 ? 4 : 10, rows = is36 ? 9 : 10;
      const cw = (w - 0.06) / cols, ch = (h - 0.2) / rows;
      box(g, 0, 0.09, fz + 0.002, w - 0.05, h - 0.19, 0.008, trBack);
      for (let c = 0; c <= cols; c++) box(g, -(w - 0.06) / 2 + c * cw, 0.09, fz + 0.008, 0.012, h - 0.19, 0.012, trSteel);
      for (let r = 0; r <= rows; r++) box(g, 0, 0.09 + r * ch, fz + 0.008, w - 0.05, 0.012, 0.012, trSteel);
    }
    fixed.add(g);
  }
  const GCT_W = 740 / 25.4, GCT_D = 700 / 25.4, G36_W = 880 / 25.4, G100_W = 1080 / 25.4, D500 = 525 / 25.4;
  ['B', 'B', 'C', 'C', 'B'].forEach((c, i) => addXicang('W', TR_L - D500 - 5 * GCT_W + i * GCT_W, c));
  ['A', 'A', 'A'].forEach((c, i) => addXicang('E', 125.2 + i * GCT_W, c));
  let sx = GCT_D;
  for (const [c, sw] of [['G36', G36_W], ['G1005', G100_W], ['G36', G36_W]]) { addXicang('S', sx, c); sx += sw; }
  const nx0 = (TR_W - 2 * G100_W) / 2;
  addXicang('N', nx0, 'G1002'); addXicang('N', nx0 + G100_W, 'G1002');
  label('TOOL ROOM', TR_X0 + TR_W / 2, TR_Z0 + 150, 0.38, '#1e3a8a');

  // ЧЕТЫРЕ офиса по восточной стене:
  // 1) South Office 1: 1813..1944 × 564..700
  // 2) South Office 2: 1813..1944 × 700..835
  // 3) South Office 3: 1813..1944 × 835..974
  // 4) South Office 4 (широкий угловой офис!): 1753..1944 × 974..1128
  part(1813, 561, 1943.7, 567); part(1813, 697, 1943.7, 703); part(1813, 832, 1943.7, 838); part(1813, 971, 1943.7, 977);
  part(1810, 564, 1816, 664); part(1810, 741, 1816, 838); part(1810, 874, 1816, 974);
  doorArc(1813, 664, 36, Math.PI / 2, Math.PI); doorArc(1813, 705, 36, Math.PI / 2, Math.PI); doorArc(1813, 838, 36, Math.PI / 2, Math.PI);
  doorArc(1753, 974, 36, 0, Math.PI / 2);
  for (const [ox, oy, nm] of [[1878, 632, 'OFFICE'], [1878, 768, 'OFFICE'], [1878, 905, 'OFFICE'], [1848, 1052, 'OFFICE']]) {
    label(nm, ox, oy + 36, 0.32);
  }
  // Окна вдоль восточной наружной стены офиса (тёмная алюминиевая рама, импост, подоконник, строго ниже 2.6 м)
  const winMat = mat('#93c5fd', 'matte'), winFrame = mat('#1e293b', 'matte');
  for (const wy of [95, 250, 632, 768, 905, 1052]) {
    const cz = M(wy), wx = M(1943.7) - 0.02;
    box(walls[2].full, wx, 0.95, cz, 0.06, 1.2, 1.8, winMat);
    box(walls[2].full, wx - 0.02, 0.92, cz, 0.12, 0.05, 1.88, winFrame);
    box(walls[2].full, wx - 0.01, 2.13, cz, 0.09, 0.05, 1.88, winFrame);
    for (const q of [-0.9, 0, 0.9]) box(walls[2].full, wx - 0.01, 0.95, cz + q, 0.09, 1.2, 0.05, winFrame);
  }

  // Промышленный декор вдоль свободных участков южной стены (не участвует в коллизиях, сливается в bake)
  const yelCab = mat('#eab308', 'matte'), drumBlue = mat('#1d4ed8', 'matte'), drumTeal = mat('#0f766e', 'matte'), binRed = mat('#dc2626', 'matte');
  const zSouth = M(1114);
  const addDrawerCab = (xIn) => {
    const x = M(xIn);
    box(fixed, x, 0, zSouth, 1.1, 0.92, 0.62, trBlue);
    box(fixed, x, 0.92, zSouth, 1.14, 0.04, 0.66, trTop);
    for (let j = 0; j < 5; j++) box(fixed, x, 0.14 + j * 0.15, zSouth - 0.315, 0.92, 0.025, 0.02, trSteel);
    staticObs.push([x - 0.58, zSouth - 0.34, x + 0.58, zSouth + 0.34]);
  };
  const addYellowCab = (xIn) => {
    const x = M(xIn);
    box(fixed, x, 0, zSouth, 1.05, 1.65, 0.56, yelCab);
    box(fixed, x, 1.15, zSouth - 0.285, 0.72, 0.14, 0.015, binRed);
    box(fixed, x, 0.85, zSouth - 0.285, 0.04, 0.22, 0.03, trDark);
    staticObs.push([x - 0.54, zSouth - 0.3, x + 0.54, zSouth + 0.3]);
  };
  const addDrum = (xIn, m) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.88, 14), m);
    c.position.set(M(xIn), 0.44, zSouth); c.receiveShadow = true; fixed.add(c);
    staticObs.push([M(xIn) - 0.3, zSouth - 0.3, M(xIn) + 0.3, zSouth + 0.3]);
  };
  const addBinRack = (xIn) => {
    const x = M(xIn);
    box(fixed, x, 0, zSouth, 1.25, 1.6, 0.5, trDark);
    for (let r = 0; r < 4; r++) for (let c = -1; c <= 1; c++) {
      box(fixed, x + c * 0.36, 0.2 + r * 0.34, zSouth - 0.06, 0.28, 0.22, 0.38, (r + c) % 2 ? trBlue : yelCab);
    }
    staticObs.push([x - 0.64, zSouth - 0.28, x + 0.64, zSouth + 0.28]);
  };
  // Справа от F650 перед Tools Table 4 (остальная южная стена занята редактируемыми шкафами, yellow_rack и drums_1)
  addYellowCab(1238);

  if (arcPts.length) {
    const ag = new THREE.BufferGeometry().setFromPoints(arcPts);
    scene.add(new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: '#64748b', transparent: true, opacity: 0.6 })));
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
    const it = STRUCT.slabs && sl;
    const w = M(sl.r[2] - sl.r[0]), h = M(sl.r[3] - sl.r[1]), scx = M((sl.r[0] + sl.r[2]) / 2), scz = M((sl.r[1] + sl.r[3]) / 2);
    const pivot = new THREE.Group();
    const g = new THREE.PlaneGeometry(w, h); g.rotateX(-Math.PI / 2);
    const pad = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: slabTexture(sl), transparent: true }));
    const bw = w, bh = bw * (240 / 1400);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: slabBanner(sl), transparent: true }));
    b.rotation.x = -Math.PI / 2; b.position.set(0, 0.002, h / 2 + bh / 2 + 0.08);
    const inner = new THREE.Group(); inner.add(pad, b);
    inner.position.set(scx, 0.012, scz);
    pivot.add(inner);
    pivot.userData = { sl, inner, scx, scz, hw: w / 2, hh: h / 2, bound: false };
    scene.add(pivot);
    slabs[sl.of] = pivot;
  }

  return {
    slabs, over, staticObs,
    // Стены между камерой и цехом опускаются до бортика
    cutaway(cam, mode) {
      ceil.visible = mode === 'walk'; for (const f of floors) f.material = mode === 'plan' ? fp : fm;
      for (const w of walls) {
        const out = (cam.x - (w.x - w.nx * w.hw)) * w.nx + (cam.z - (w.z - w.nz * w.hd)) * w.nz < 0;
        const show = mode === 'walk' || (mode !== 'plan' && (w.interior || !out));
        w.full.visible = show; w.low.visible = !show;
      }
    },
  };
}
