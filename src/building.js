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

  // 2) Центр: Reception Area (y = 391..583) по видео Владимира
  plane([1591, 391, 1943.7, 583], 0.006, new THREE.MeshLambertMaterial({ color: '#ece9e2' }));
  const warmWood = mat('#b6895b', 'matte'), darkTrim = mat('#262b33', 'matte'), darkWood = mat('#5c3a21', 'matte');
  const chrome = mat('#cbd5e1', 'matte'), plantG = mat('#15803d', 'matte'), treeG = mat('#166534', 'matte');
  const santaRed = mat('#dc2626', 'matte'), goldM = mat('#facc15', 'matte'), blkChair = mat('#1f2937', 'matte');

  const wallSign = (w, h, fn, x, y, z, ry) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * (h / w));
    fn(c.getContext('2d'), c.width, c.height);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t }));
    p.position.set(x, y, z); p.rotation.y = ry; scene.add(p);
  };

  // L-образный стол ресепшн — повёрнут на 90° по часовой стрелке и стоит ближе к южной стене (y = 482..572)
  // Основная стойка вдоль Z (лицом на восток +X к главному входу)
  box(fixed, M(1728), 0, M(527), M(28), 0.76, M(90), warmWood);
  box(fixed, M(1740), 0.76, M(527), M(6), 0.3, M(90), darkTrim);
  box(fixed, M(1740), 1.06, M(527), M(12), 0.04, M(92), warmWood);
  // Боковое крыло L-стола (return уходит на запад -X вдоль южного края)
  box(fixed, M(1689), 0, M(558), M(54), 0.76, M(28), warmWood);
  staticObs.push([M(1712), M(480), M(1746), M(575)], [M(1660), M(542), M(1718), M(575)]);
  // Монитор, клавиатура, прозрачный диспенсер берушей и табличка EMPLOYEES ONLY на стойке
  box(fixed, M(1728), 0.76, M(518), 0.04, 0.34, 0.56, darkTrim);
  box(fixed, M(1726), 0.8, M(518), 0.015, 0.27, 0.5, mat('#38bdf8', 'glow'));
  box(fixed, M(1718), 0.76, M(518), 0.15, 0.025, 0.44, darkTrim);
  box(fixed, M(1740), 1.1, M(555), 0.14, 0.24, 0.16, mat('#bae6fd', 'clear'));
  box(fixed, M(1740), 1.1, M(496), 0.03, 0.12, 0.32, mat('#dc2626', 'matte'));
  // Офисное кресло за L-столом (лицом на восток +X)
  box(fixed, M(1698), 0, M(518), 0.48, 0.46, 0.48, blkChair);
  box(fixed, M(1690), 0.46, M(518), 0.08, 0.54, 0.46, blkChair);

  // Западная стена приёмной рядом со стойкой: вывеска FMW, круглый логотип, МФУ и ролл-ап
  wallSign(1.85, 0.52, (g, W, H) => {
    g.fillStyle = '#9c6b3b'; g.fillRect(0, 0, W, H); g.strokeStyle = '#3f2814'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 44px Arial, sans-serif'; g.fillText('FMW', W / 2, H * 0.34);
    g.font = '700 26px Arial, sans-serif'; g.fillText('FINE MACHINE WORKS INC', W / 2, H * 0.72);
  }, M(1591.5), 1.85, M(536), Math.PI / 2);

  wallSign(0.95, 0.95, (g, W, H) => {
    g.fillStyle = '#ece9e2'; g.fillRect(0, 0, W, H);
    g.beginPath(); g.arc(W / 2, H / 2, W * 0.44, 0, Math.PI * 2); g.fillStyle = '#1e293b'; g.fill();
    g.lineWidth = 18; g.strokeStyle = '#dc2626'; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 130px Arial, sans-serif'; g.fillText('FMW', W / 2, H / 2);
  }, M(1591.5), 1.9, M(462), Math.PI / 2);

  // Офисное МФУ под логотипом FMW + ролл-ап баннер рядом
  box(fixed, M(1608), 0, M(462), 0.66, 1.08, 0.72, fixt);
  box(fixed, M(1608), 0.78, M(462), 0.68, 0.16, 0.74, darkTrim);
  staticObs.push([M(1592), M(446), M(1624), M(478)]);
  box(fixed, M(1606), 0, M(492), 0.22, 0.08, 0.85, chrome);
  wallSign(0.82, 1.92, (g, W, H) => {
    g.fillStyle = '#0f172a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#dc2626'; g.fillRect(0, 0, W, H * 0.16);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 72px Arial, sans-serif'; g.fillText('FMW', W / 2, H * 0.11);
    g.fillStyle = '#94a3b8'; for (let i = 0; i < 4; i++) g.fillRect(W * 0.18, H * (0.28 + i * 0.15), W * 0.64, H * 0.08);
    g.fillStyle = '#e2e8f0'; g.font = '700 32px Arial, sans-serif'; g.fillText('PRECISION CNC', W / 2, H * 0.9);
  }, M(1607), 1.04, M(492), Math.PI / 2);

  // СЕВЕРНАЯ стена приёмной (зона ожидания): стеклянная витрина, напольные часы, постер EL CAZADOR, 2 кресла, ёлка и Санта
  box(fixed, M(1620), 0, M(406), 0.95, 0.14, 0.45, darkTrim);
  box(fixed, M(1620), 1.88, M(406), 0.95, 0.08, 0.45, darkTrim);
  box(fixed, M(1620), 0.14, M(406), 0.92, 1.74, 0.42, mat('#e0f2fe', 'clear'));
  for (let i = 0; i < 4; i++) {
    const sy = 0.48 + i * 0.36;
    box(fixed, M(1620), sy, M(406), 0.88, 0.02, 0.38, mat('#bae6fd', 'clear'));
    for (let j = -1; j <= 1; j++) {
      const partM = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 10), chrome);
      partM.position.set(M(1620) + j * 0.24, sy + 0.09, M(406)); fixed.add(partM);
    }
  }
  staticObs.push([M(1598), M(393), M(1642), M(418)]);

  // Напольные деревянные часы (Grandfather clock) на северной стене рядом с витриной
  box(fixed, M(1656), 0, M(405), 0.5, 2.02, 0.36, darkWood);
  box(fixed, M(1656), 1.48, M(413), 0.34, 0.34, 0.04, fixt);
  box(fixed, M(1656), 0.72, M(413), 0.06, 0.55, 0.03, goldM);
  staticObs.push([M(1644), M(393), M(1668), M(416)]);

  // Постер парусника EL CAZADOR на северной стене (смотрит на юг +Z)
  wallSign(0.9, 0.65, (g, W, H) => {
    g.fillStyle = '#0c4a6e'; g.fillRect(0, 0, W, H); g.strokeStyle = '#1e293b'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14);
    g.fillStyle = '#f8fafc'; g.beginPath(); g.moveTo(W * 0.45, H * 0.16); g.lineTo(W * 0.7, H * 0.62); g.lineTo(W * 0.32, H * 0.62); g.fill();
    g.fillStyle = '#78350f'; g.fillRect(W * 0.26, H * 0.64, W * 0.48, H * 0.12);
    g.fillStyle = '#fde68a'; g.textAlign = 'center'; g.font = '800 34px Georgia, serif'; g.fillText('EL CAZADOR', W / 2, H * 0.88);
  }, M(1696), 1.55, M(392), 0);

  // Два чёрных гостевых кресла + полки с растениями и деталями вдоль северной стены (y = 415)
  for (const cx of [1832, 1866]) {
    box(fixed, M(cx), 0, M(432), 0.58, 0.44, 0.56, blkChair);
    box(fixed, M(cx), 0.44, M(422), 0.56, 0.52, 0.09, blkChair);
    box(fixed, M(cx), 1.38, M(419), 0.62, 0.04, 0.22, darkWood);
    box(fixed, M(cx) - 0.14, 1.42, M(419), 0.14, 0.14, 0.14, darkTrim);
    box(fixed, M(cx) - 0.14, 1.56, M(419), 0.18, 0.16, 0.18, plantG);
    box(fixed, M(cx) + 0.15, 1.42, M(419), 0.12, 0.14, 0.12, chrome);
  }
  staticObs.push([M(1818), M(416), M(1884), M(446)]);

  // Новогодняя ёлка и Санта-Клаус в северо-восточном углу приёмной (на северной стене)
  const tx = M(1920), tz = M(435);
  box(fixed, tx, 0, tz, 0.36, 0.12, 0.36, darkWood);
  for (let i = 0; i < 4; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.58 - i * 0.11, 0.62, 10), treeG);
    cone.position.set(tx, 0.45 + i * 0.42, tz); fixed.add(cone);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldM); star.position.set(tx, 2.08, tz); fixed.add(star);
  for (let i = 0; i < 8; i++) {
    const a = i * 0.85, r = 0.42 - (i % 3) * 0.1;
    const orn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), i % 2 ? santaRed : goldM);
    orn.position.set(tx + Math.cos(a) * r, 0.55 + (i % 4) * 0.32, tz + Math.sin(a) * r); fixed.add(orn);
  }
  const sxS = M(1896), szS = M(434);
  box(fixed, sxS, 0, szS, 0.28, 0.58, 0.24, santaRed);
  box(fixed, sxS, 0.58, szS, 0.18, 0.18, 0.18, mat('#f1c8a5', 'matte'));
  box(fixed, sxS, 0.56, szS + 0.08, 0.16, 0.14, 0.06, fixt);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 8), santaRed); hat.position.set(sxS, 0.86, szS); fixed.add(hat);
  staticObs.push([M(1888), M(416), M(1940), M(456)]);

  // Чёрные двери, вывеска EMPLOYEES ONLY над коридором и детали главного входа на восточной стене
  box(fixed, M(1727), 0, M(343), 0.06, 2.15, M(34), darkTrim); // чёрная дверь Men's W/R
  wallSign(0.9, 0.22, (g, W, H) => {
    g.fillStyle = '#dc2626'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 44px Arial, sans-serif'; g.fillText('EMPLOYEES ONLY', W / 2, H / 2);
  }, M(1785), 2.28, M(583), Math.PI);
  // Главная входная дверь (чёрная со стеклом + вертикальная фрамуга + клавиатура сигнализации + сертификат + огнетушитель)
  box(walls[2].full, M(1943.7) - 0.04, 0, M(485), 0.08, 2.15, M(38), darkTrim);
  box(walls[2].full, M(1943.7) - 0.06, 0.9, M(485), 0.06, 1.05, M(22), mat('#bae6fd', 'matte'));
  box(walls[2].full, M(1943.7) - 0.04, 0.1, M(456), 0.08, 2.05, M(14), mat('#bae6fd', 'matte'));
  box(walls[2].full, M(1943.7) - 0.05, 1.35, M(440), 0.05, 0.18, 0.12, fixt); // alarm keypad
  box(walls[2].full, M(1943.7) - 0.04, 1.5, M(418), 0.03, 0.36, 0.28, fixt); // certificate
  const ext = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.48, 10), santaRed);
  ext.position.set(M(1934), 0.32, M(512)); fixed.add(ext);
  doorArc(1943.7, 466, 36, Math.PI / 2, Math.PI);
  label('RECEPTION AREA', 1805, 445, 0.38);

  // 3) Южная часть: Lunch Room (y = 583..863.3), Tool Room (153.6" × 264.6", x = 1591..1744.6, y = 863.3..1127.9), коридор, 3 офиса
  const TR_X0 = 1591, TR_W = 153.6, TR_X1 = TR_X0 + TR_W, TR_L = 264.6, TR_Z1 = 1127.9, TR_Z0 = TR_Z1 - TR_L;
  part(1591, 583, TR_X1, 589); part(1591, TR_Z0 - 6, TR_X1, TR_Z0);
  part(TR_X1 - 6, 583, TR_X1, 650); part(TR_X1 - 6, 686, TR_X1, TR_Z0 + 4.3);
  part(TR_X1 - 6, TR_Z0 + 60.3, TR_X1, TR_Z1);
  doorArc(TR_X1, 650, 34, 0, Math.PI / 2); doorArc(TR_X1, TR_Z0 + 4.3, 56, 0, Math.PI / 2);
  // Вторая дверь 56" на западной стене Tool Room (DZ0 = 4.3"..60.3")
  doorArc(TR_X0, TR_Z0 + 4.3, 56, 0, Math.PI / 2);
  // Lunch Room: кухонная столешница, холодильник, микроволновка, стол и стулья
  box(fixed, M(1655), 0, M(605), 2.6, 0.88, 0.65, furn);
  box(fixed, M(1630), 0.88, M(605), 0.56, 0.34, 0.42, mat('#334155', 'matte'));
  box(fixed, M(1722), 0, M(608), 0.78, 1.85, 0.76, fixt);
  box(fixed, M(1668), 0, M(735), 1.9, 0.74, 1.0, desk);
  for (const [cx, cz] of [[1648, 705], [1688, 705], [1648, 765], [1688, 765]]) {
    box(fixed, M(cx), 0, M(cz), 0.42, 0.45, 0.42, mat('#475569', 'matte'));
  }
  label('LUNCH ROOM', 1668, 815, 0.38);

  // Tool Room 1:1 из toolroom-3d-demo (Xicang Smart Tool Room: 13 шкафов + укороченный остров + угловая колонна)
  plane([TR_X0, TR_Z0, TR_X1, TR_Z1], 0.006, new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));
  const trBlue = mat('#1d6fe0', 'matte'), trDark = mat('#2c323a', 'matte'), trTop = mat('#d4b07c', 'matte'), trSteel = mat('#d8dde4', 'matte');
  const trSeam = mat('#94a3b8', 'matte'), trBack = mat('#1e293b', 'matte'), trGl = mat('#bae6fd', 'matte');
  const ACCENT = { A: mat('#1d6fe0', 'matte'), B: mat('#0f9d68', 'matte'), C: mat('#d97706', 'matte'), G36: mat('#b45309', 'matte'), G1005: mat('#0e7490', 'matte'), G1002: mat('#0e7490', 'matte') };
  const trBox = (lx, y, lz, w, h, d, m) => box(fixed, M(TR_X0) + lx, y, M(TR_Z0) + lz, w, h, d, m);
  // Угловая колонна COL (0..11.8" × 245.3..264.6")
  trBox(M(5.9), 0, M((245.3 + TR_L) / 2), M(11.8), 2.4, M(TR_L - 245.3), mat('#64748b', 'matte'));
  // Укороченный остров ISL (x: 67.60..153.6", z: 60.316..87.316", h: 49.0")
  const islW = M(TR_W - 67.6), islD = M(27.0), islH = M(49.0), islX = M(67.6) + islW / 2, islZ = M(60.316) + islD / 2;
  trBox(islX, 0, islZ, islW, islH - 0.05, islD, mat('#334155', 'matte'));
  trBox(islX, islH - 0.05, islZ, islW + 0.03, 0.05, islD + 0.03, trTop);
  label('SHORTENED ISLAND (86″×27″)', TR_X0 + 110.6, TR_Z0 + 73.8, 0.22, '#1e3a8a');

  // Сборка одного шкафа Xicang с точной детализацией фасада (wall: W=+X, E=-X, S=-Z, N=+Z)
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
    // Корпус, цоколь 80 мм и цветная верхняя шапка
    box(g, 0, 0, 0, w - 0.01, 0.08, d - 0.01, trDark);
    box(g, 0, 0.08, 0, w - 0.008, h - 0.16, d - 0.008, trSteel);
    box(g, 0, h - 0.08, 0, w - 0.006, 0.08, d - 0.006, ACCENT[cfg]);
    const fz = d / 2;
    if (isGCT) {
      // 15 ящиков (80..1480 мм) с ручками + 3 верхние ячейки (1480..1850 мм)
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
      // Сетка открытых ячеек: 4×9 для G36, 10×10 для G100
      const cols = is36 ? 4 : 10, rows = is36 ? 9 : 10;
      const cw = (w - 0.06) / cols, ch = (h - 0.2) / rows;
      box(g, 0, 0.09, fz + 0.002, w - 0.05, h - 0.19, 0.008, trBack);
      for (let c = 0; c <= cols; c++) box(g, -(w - 0.06) / 2 + c * cw, 0.09, fz + 0.008, 0.012, h - 0.19, 0.012, trSteel);
      for (let r = 0; r <= rows; r++) box(g, 0, 0.09 + r * ch, fz + 0.008, w - 0.05, 0.012, 0.012, trSteel);
    }
    fixed.add(g);
  }
  const GCT_W = 740 / 25.4, GCT_D = 700 / 25.4, G36_W = 880 / 25.4, G100_W = 1080 / 25.4, D500 = 525 / 25.4;
  // West wall: 5 × XC-GCT480 ["B","B","C","C","B"]
  ['B', 'B', 'C', 'C', 'B'].forEach((c, i) => addXicang('W', TR_L - D500 - 5 * GCT_W + i * GCT_W, c));
  // East wall: 3 × XC-GCT480 ["A","A","A"]
  ['A', 'A', 'A'].forEach((c, i) => addXicang('E', 125.2 + i * GCT_W, c));
  // South wall: ["G36", "G1005", "G36"]
  let sx = GCT_D;
  for (const [c, sw] of [['G36', G36_W], ['G1005', G100_W], ['G36', G36_W]]) { addXicang('S', sx, c); sx += sw; }
  // North wall: ["G1002", "G1002"]
  const nx0 = (TR_W - 2 * G100_W) / 2;
  addXicang('N', nx0, 'G1002'); addXicang('N', nx0 + G100_W, 'G1002');
  label('TOOL ROOM', TR_X0 + TR_W / 2, TR_Z0 + 150, 0.38, '#1e3a8a');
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
        const show = mode === 'walk' || (mode !== 'plan' && !out);
        w.full.visible = show; w.low.visible = !show;
      }
    },
  };
}
