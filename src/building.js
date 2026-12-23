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

  for (const [x0, y0, x1, y1, nx, nz] of STRUCT.walls) {
    const w = M(x1 - x0), d = M(y1 - y0), x = M(x0) + w / 2, z = M(y0) + d / 2, full = new THREE.Group(), low = new THREE.Group();
    box(full, x, 0, z, w, WALL_H, d, white); box(full, x, WALL_H, z, w + 0.02, 0.1, d + 0.02, cap);
    // Красная полоса только внутри цеха (x <= 1591)
    if (x0 < 1591) {
      const sx = nx ? 0.012 : w - 0.02, sz = nz ? 0.012 : d - 0.02, px = x + nx * (w / 2 + 0.006), pz = z + nz * (d / 2 + 0.006);
      box(full, px, 1.5, pz, sx, 0.13, sz, red); box(full, px, 1.42, pz, sx, 0.08, sz, black);
    }
    box(low, x, 0, z, w, 0.35, d, white); box(low, x, 0.35, z, w + 0.02, 0.05, d + 0.02, cap);
    walls.push({ full, low, x, z, nx, nz, hw: w / 2, hd: d / 2 });
  }

  // Стальные колонны / пилястры по осям здания (55' Shop Addition + 77'-7" Existing Shop)
  const colMat = mat('#475569', 'matte');
  for (const [cx, cy] of [[18, 558], [18, 840], [18, 1122], [360, 558], [360, 1122], [660, 558], [660, 1122], [678, 18], [678, 280], [975, 18], [975, 1122], [1280, 18], [1280, 1122], [1573, 18], [1573, 300]]) {
    box(fixed, M(cx), 0, M(cy), 0.24, WALL_H - 0.1, 0.24, colMat);
  }
  // Пунктирная линия бывшей наружной стены между Shop Addition и Existing Shop (x = 660″)
  for (let y = 570; y < 1110; y += 36) box(fixed, M(660), 0.004, M(y), 0.05, 0.006, M(20), mat('#94a3b8', 'matte'));

  // Подъёмные секционные ворота (OHD) и калитки цеха
  const ohdPanel = mat('#e2e8f0', 'matte'), ohdTrim = mat('#475569', 'matte'), ohdGlass = mat('#93c5fd', 'matte'), ohdWarn = mat('#eab308', 'matte');
  // 1) 10' × 14' OHD на северной стене Shop Addition (x = 85..205, y = 540.1..552.2)
  {
    const x0 = 85, x1 = 205, cx = M((x0 + x1) / 2), w = M(x1 - x0), h = M(168), zIn = M(552.2);
    box(walls[6].full, cx, 0, zIn + 0.03, w, h, 0.08, ohdPanel);
    for (let i = 1; i < 6; i++) box(walls[6].full, cx, (h * i) / 6, zIn + 0.075, w - 0.06, 0.025, 0.02, ohdTrim);
    for (const q of [-1, 1]) box(walls[6].full, cx + q * (w / 2 + 0.06), 0, zIn + 0.06, 0.12, h + 0.12, 0.12, ohdTrim);
    box(walls[6].full, cx, h, zIn + 0.06, w + 0.24, 0.12, 0.14, ohdTrim);
    for (let i = -1.5; i <= 1.5; i += 1) box(walls[6].full, cx + i * 0.65, h * 0.58, zIn + 0.08, 0.5, 0.28, 0.015, ohdGlass);
    box(fixed, cx, 0.004, zIn + 0.22, w, 0.008, 0.36, ohdWarn);
    label("10'×14' OHD", (x0 + x1) / 2, 574, 0.42, '#334155');
    // Соседняя калитка (Man Door, x = 248..284)
    box(walls[6].full, M(266), 0, zIn + 0.03, M(36), 2.15, 0.06, mat('#64748b', 'matte'));
    doorArc(248, 552.2, 36, 0, Math.PI / 2);
  }
  // 2) 14' × 14' OHD на западной стене Existing Shop (x = 660..671.8, y = 325..493)
  {
    const y0 = 325, y1 = 493, cz = M((y0 + y1) / 2), d = M(y1 - y0), h = M(168), xIn = M(671.8);
    box(walls[7].full, xIn + 0.03, 0, cz, 0.08, h, d, ohdPanel);
    for (let i = 1; i < 6; i++) box(walls[7].full, xIn + 0.075, (h * i) / 6, cz, 0.02, 0.025, d - 0.06, ohdTrim);
    for (const q of [-1, 1]) box(walls[7].full, xIn + 0.06, 0, cz + q * (d / 2 + 0.06), 0.12, h + 0.12, 0.12, ohdTrim);
    box(walls[7].full, xIn + 0.06, h, cz, 0.14, 0.12, d + 0.24, ohdTrim);
    for (let i = -2; i <= 2; i += 1) box(walls[7].full, xIn + 0.08, h * 0.58, cz + i * 0.72, 0.015, 0.28, 0.5, ohdGlass);
    box(fixed, xIn + 0.22, 0.004, cz, 0.36, 0.008, d, ohdWarn);
    label("14'×14' OHD", 696, (y0 + y1) / 2, 0.42, '#334155', Math.PI / 2);
  }

  // Внутренние перегородки офиса и выступающих помещений (h = 2.4 м — читаемо сверху в 3D и на плане)
  const pWall = mat('#e8eaed', 'matte'), pCap = mat('#64748b', 'matte'), furn = mat('#cbd5e1', 'matte'), desk = mat('#c7a47c', 'matte'), fixt = mat('#f8fafc', 'matte'), stairM = mat('#cbd5e1', 'matte');
  const part = (x0, y0, x1, y1, h = 2.4) => {
    const w = M(x1 - x0), d = M(y1 - y0), x = M(x0 + x1) / 2, z = M(y0 + y1) / 2;
    box(fixed, x, 0, z, w, h, d, pWall); box(fixed, x, h, z, w + 0.01, 0.05, d + 0.01, pCap);
  };
  const stairs = (x0, y0, x1, y1, dir) => {
    const n = 10, horiz = dir === 'x';
    for (let i = 0; i < n; i++) {
      const f = i / n, sh = 0.2 + f * 2.1;
      if (horiz) box(fixed, M(x0 + ((x1 - x0) * (i + 0.5)) / n), 0, M((y0 + y1) / 2), M((x1 - x0) / n) - 0.01, sh, M(y1 - y0) - 0.06, stairM);
      else box(fixed, M((x0 + x1) / 2), 0, M(y0 + ((y1 - y0) * (i + 0.5)) / n), M(x1 - x0) - 0.06, sh, M((y1 - y0) / n) - 0.01, stairM);
    }
  };

  // Выступающие в цех помещения: Shop W/R и южная Stairwell (границы совпадают с STRUCT.rooms)
  // Shop W/R: [1459, 583, 1578.9, 727.1] — унитаз (чаша + бачок) и раковина
  plane([1459, 583, 1578.9, 727.1], 0.005, new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));
  part(1459, 583, 1578.9, 589, 2.6); part(1459, 583, 1465, 675, 2.6); part(1459, 711, 1465, 727.1, 2.6); part(1459, 721.1, 1578.9, 727.1, 2.6);
  // Унитаз у северной стены Shop W/R (x ≈ 1525″, y ≈ 606″)
  box(fixed, M(1525), 0.36, M(598), 0.44, 0.44, 0.2, fixt);
  box(fixed, M(1525), 0, M(612), 0.34, 0.4, 0.46, fixt);
  box(fixed, M(1525), 0.4, M(613), 0.38, 0.04, 0.44, mat('#e2e8f0', 'matte'));
  // Раковина с тумбой у восточной стены Shop W/R
  box(fixed, M(1560), 0, M(690), 0.52, 0.8, 0.82, furn);
  box(fixed, M(1560), 0.8, M(690), 0.54, 0.06, 0.84, fixt);
  doorArc(1459, 675, 36, 0, Math.PI / 2);
  label('SHOP W/R', 1519, 655, 0.38, '#334155');

  // Южная Stairwell + тамбур: [1515.8, 910, 1578.9, 1127.9] и [1457.3, 1072.7, 1515.8, 1127.9]
  plane([1515.8, 910, 1578.9, 1127.9], 0.005, new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));
  plane([1457.3, 1072.7, 1515.8, 1127.9], 0.005, new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));
  part(1515.8, 910, 1578.9, 916, 2.6); part(1515.8, 910, 1521.8, 1072.7, 2.6); part(1457.3, 1072.7, 1521.8, 1078.7, 2.6); part(1457.3, 1072.7, 1463.3, 1127.9, 2.6);
  stairs(1524, 920, 1575, 1068, 'y');
  label('STAIRWELL', 1548, 995, 0.32, '#334155', Math.PI / 2);

  // Офисное крыло (30'-5" × 95'-0": x = 1591..1943.7, y = 12.1..1127.9)
  // 1) Север: Ladies & H/C W/R, Mens W/R, коридор, северо-восточный офис, северная лестница
  part(1591, 195, 1730, 201); part(1591, 300, 1730, 306); part(1591, 385, 1730, 391);
  part(1724, 12.1, 1730, 218); part(1724, 254, 1730, 325); part(1724, 361, 1730, 391);
  doorArc(1730, 218, 34, 0, Math.PI / 2); doorArc(1730, 325, 34, 0, Math.PI / 2);
  box(fixed, M(1618), 0, M(225), 0.5, 0.45, 0.6, fixt); box(fixed, M(1618), 0, M(275), 0.5, 0.45, 0.6, fixt); box(fixed, M(1690), 0.72, M(215), 0.85, 0.14, 0.45, fixt);
  box(fixed, M(1618), 0, M(340), 0.5, 0.45, 0.6, fixt); box(fixed, M(1690), 0.72, M(325), 0.85, 0.14, 0.45, fixt);
  label('LADIES & H/C W/R', 1660, 250, 0.28); label('MENS W/R', 1660, 345, 0.28);
  // Северо-восточная комната + северная лестница (y = 290..415)
  part(1805, 12.1, 1811, 210); part(1805, 246, 1811, 296); part(1805, 290, 1943.7, 296); part(1805, 409, 1943.7, 415);
  stairs(1812, 298, 1938, 406, 'x');
  box(fixed, M(1880), 0, M(130), 1.4, 0.74, 0.75, desk);
  label('OFFICE', 1878, 150, 0.34); label('STAIRWELL', 1875, 355, 0.32);

  // 2) Центр: Reception Area (y = 391..583) + главный вход на восточной стене
  box(fixed, M(1755), 0, M(490), 2.1, 1.05, 0.65, desk); box(fixed, M(1865), 0, M(545), 1.5, 0.46, 0.65, furn);
  doorArc(1943.7, 470, 36, Math.PI / 2, Math.PI);
  label('RECEPTION AREA', 1765, 445, 0.42);

  // 3) Южная часть: Lunch Room, Tool Room (бывшая QC Room), коридор, 3 офиса по восточной стене
  part(1591, 583, 1765, 589); part(1591, 835, 1765, 841);
  part(1759, 583, 1765, 650); part(1759, 686, 1765, 880); part(1759, 916, 1765, 1127.9);
  doorArc(1765, 650, 34, 0, Math.PI / 2); doorArc(1765, 880, 34, 0, Math.PI / 2);
  // Lunch Room: кухонная столешница, холодильник, микроволновка, стол и стулья
  box(fixed, M(1660), 0, M(605), 2.8, 0.88, 0.65, furn);
  box(fixed, M(1635), 0.88, M(605), 0.56, 0.34, 0.42, mat('#334155', 'matte'));
  box(fixed, M(1735), 0, M(608), 0.78, 1.85, 0.76, fixt);
  box(fixed, M(1675), 0, M(725), 1.9, 0.74, 1.0, desk);
  for (const [cx, cz] of [[1655, 695], [1695, 695], [1655, 755], [1695, 755]]) {
    box(fixed, M(cx), 0, M(cz), 0.42, 0.45, 0.42, mat('#475569', 'matte'));
  }
  label('LUNCH ROOM', 1678, 795, 0.38);
  // Tool Room (по правке Владимира вместо QC Room): интерьер в стиле Toolroom 3D
  plane([1591, 841, 1759, 1127.9], 0.006, new THREE.MeshLambertMaterial({ color: '#dce3ec' }));
  const trBlue = mat('#1e5296', 'matte'), trDark = mat('#334155', 'matte'), trTop = mat('#d4b07c', 'matte'), trSteel = mat('#cbd5e1', 'matte');
  // Западный ряд: 4 синие инструментальные тумбы с выдвижными ящиками + столешница
  for (let i = 0; i < 4; i++) {
    const cz = M(875 + i * 54);
    box(fixed, M(1612), 0, cz, 0.72, 0.9, 1.25, trBlue);
    box(fixed, M(1612), 0.9, cz, 0.78, 0.05, 1.32, trTop);
    for (let j = 0; j < 5; j++) box(fixed, M(1612) + 0.37, 0.14 + j * 0.15, cz, 0.02, 0.025, 1.05, trSteel);
  }
  // Южный ряд: стойки для оправок + пресеттер инструмента
  box(fixed, M(1655), 0, M(1108), 1.8, 0.92, 0.68, trDark); box(fixed, M(1655), 0.92, M(1108), 1.86, 0.05, 0.72, trTop);
  for (let i = 0; i < 6; i++) box(fixed, M(1625 + i * 11), 0.97, M(1108), 0.07, 0.18, 0.07, trSteel);
  // Пресеттер инструмента (колонна + экран)
  box(fixed, M(1715), 0, M(1108), 0.75, 0.9, 0.65, trBlue);
  box(fixed, M(1715), 0.9, M(1112), 0.14, 0.75, 0.14, trDark);
  box(fixed, M(1725), 1.35, M(1106), 0.32, 0.24, 0.06, mat('#2563eb', 'glow'));
  // Восточный ряд: высокие шкафы хранения оснастки
  for (let i = 0; i < 3; i++) {
    const cz = M(950 + i * 52);
    box(fixed, M(1742), 0, cz, 0.62, 1.95, 1.2, i === 1 ? trDark : trBlue);
    box(fixed, M(1742) - 0.32, 0.95, cz, 0.02, 0.35, 0.04, trSteel);
  }
  // Центральный сборочный островной верстак
  box(fixed, M(1678), 0, M(985), 1.15, 0.88, 2.0, trDark); box(fixed, M(1678), 0.88, M(985), 1.24, 0.06, 2.1, trTop);
  label('TOOL ROOM', 1678, 868, 0.38, '#1e3a8a');
  // 3 офиса вдоль восточной стены (x = 1825..1943.7)
  part(1825, 583, 1943.7, 589); part(1825, 765, 1943.7, 771); part(1825, 955, 1943.7, 961);
  part(1825, 583, 1831, 635); part(1825, 671, 1831, 805); part(1825, 841, 1831, 995); part(1825, 1031, 1831, 1127.9);
  doorArc(1825, 635, 34, Math.PI / 2, Math.PI); doorArc(1825, 805, 34, Math.PI / 2, Math.PI); doorArc(1825, 995, 34, Math.PI / 2, Math.PI);
  for (const [oy, nm] of [[675, 'OFFICE'], [860, 'OFFICE'], [1045, 'OFFICE']]) {
    box(fixed, M(1900), 0, M(oy), 0.75, 0.74, 1.5, desk);
    label(nm, 1882, oy + 40, 0.34);
  }
  // Окна вдоль восточной наружной стены офиса
  const winMat = mat('#93c5fd', 'matte');
  for (const wy of [120, 480, 675, 860, 1045]) box(walls[2].full, M(1943.7) - 0.02, 1.0, M(wy), 0.08, 1.4, 1.8, winMat);

  // Промышленный декор вдоль свободных участков южной стены (не участвует в коллизиях, сливается в bake)
  const yelCab = mat('#eab308', 'matte'), drumBlue = mat('#1d4ed8', 'matte'), drumTeal = mat('#0f766e', 'matte'), binRed = mat('#dc2626', 'matte');
  const zSouth = M(1114);
  const addDrawerCab = (xIn) => {
    const x = M(xIn);
    box(fixed, x, 0, zSouth, 1.1, 0.92, 0.62, trBlue);
    box(fixed, x, 0.92, zSouth, 1.14, 0.04, 0.66, trTop);
    for (let j = 0; j < 5; j++) box(fixed, x, 0.14 + j * 0.15, zSouth - 0.315, 0.92, 0.025, 0.02, trSteel);
  };
  const addYellowCab = (xIn) => {
    const x = M(xIn);
    box(fixed, x, 0, zSouth, 1.05, 1.65, 0.56, yelCab);
    box(fixed, x, 1.15, zSouth - 0.285, 0.72, 0.14, 0.015, binRed);
    box(fixed, x, 0.85, zSouth - 0.285, 0.04, 0.22, 0.03, trDark);
  };
  const addDrum = (xIn, m) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.88, 14), m);
    c.position.set(M(xIn), 0.44, zSouth); c.receiveShadow = true; fixed.add(c);
  };
  const addBinRack = (xIn) => {
    const x = M(xIn);
    box(fixed, x, 0, zSouth, 1.25, 1.6, 0.5, trDark);
    for (let r = 0; r < 4; r++) for (let c = -1; c <= 1; c++) {
      box(fixed, x + c * 0.36, 0.2 + r * 0.34, zSouth - 0.06, 0.28, 0.22, 0.38, (r + c) % 2 ? trBlue : yelCab);
    }
  };
  // 1) Между PUMA 300 и Ibarmia
  addYellowCab(408); addDrawerCab(456); addDrum(496, drumBlue); addDrum(522, drumTeal);
  // 2) Между Ibarmia и DNM 6700
  addBinRack(822); addDrawerCab(868);
  // 3) Между DNM 6700 и F650
  addDrawerCab(1048); addDrum(1082, drumBlue);
  // 4) Справа от F650 перед Tools Table 4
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
    slabs[sl.of] = plane(sl.r, 0.012, new THREE.MeshBasicMaterial({ map: slabTexture(sl), transparent: true }));
    const bw = M(sl.r[2] - sl.r[0]), bh = bw * (240 / 1400);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: slabBanner(sl), transparent: true }));
    b.rotation.x = -Math.PI / 2; b.position.set(M(sl.r[0] + sl.r[2]) / 2, 0.014, M(sl.r[3]) + bh / 2 + 0.08); scene.add(b);
  }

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
