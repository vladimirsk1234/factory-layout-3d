import * as THREE from 'three';
import { IN, rotatePoint } from './geom.js';

// ~31 лёгкий стилизованный рабочий на общих геометриях и материалах (без скиннинга).
export function buildWorkers(scene) {
  const group = new THREE.Group();
  const M = (color) => new THREE.MeshLambertMaterial({ color });
  const skin = M('#e8be9e'), hair = M('#2d2a26'), glass = M('#93c5fd'), pants = M('#2b3442'), boot = M('#1b1f24');
  const shirts = [M('#1d3557'), M('#2b4c7e'), M('#374151'), M('#1f4e5f'), M('#334155'), M('#475569')];
  const vest = M('#d97706'), boxMat = M('#c69c6d'), tapeMat = M('#e5d3b3'), doorMat = M('#94a3b8'), woodDoor = M('#b08968');
  const cncDoorMat = M('#2b3138'), cncWinMat = M('#7dd3fc'), mopStick = M('#c7a47c'), mopHead = M('#e2e8f0'), bucketMat = M('#eab308');
  const cartMat = M('#2563eb'), cartWheel = M('#1e293b');

  const gHead = new THREE.BoxGeometry(0.21, 0.23, 0.21);
  const gGlass = new THREE.BoxGeometry(0.22, 0.055, 0.05);
  const gHair = new THREE.BoxGeometry(0.22, 0.08, 0.22);
  const gTorso = new THREE.BoxGeometry(0.4, 0.56, 0.22);
  const gVest = new THREE.BoxGeometry(0.415, 0.44, 0.235);
  const gArm = new THREE.BoxGeometry(0.11, 0.54, 0.11);
  const gLeg = new THREE.BoxGeometry(0.14, 0.76, 0.15);
  const gBoot = new THREE.BoxGeometry(0.15, 0.1, 0.22);

  function makePerson(idx, hiVis = false) {
    const root = new THREE.Group();
    const shirt = shirts[idx % shirts.length];

    const makeLeg = (sx) => {
      const p = new THREE.Group(); p.position.set(sx, 0.82, 0);
      const leg = new THREE.Mesh(gLeg, pants); leg.position.y = -0.38; leg.castShadow = true;
      const bt = new THREE.Mesh(gBoot, boot); bt.position.set(0, -0.77, 0.03);
      p.add(leg, bt); root.add(p); return p;
    };
    const lLeg = makeLeg(-0.11), rLeg = makeLeg(0.11);

    const upper = new THREE.Group(); upper.position.y = 0.82; root.add(upper);
    const torso = new THREE.Mesh(gTorso, shirt); torso.position.y = 0.29; torso.castShadow = true; upper.add(torso);
    if (hiVis) { const v = new THREE.Mesh(gVest, vest); v.position.y = 0.3; upper.add(v); }

    const head = new THREE.Group(); head.position.y = 0.69; upper.add(head);
    const hm = new THREE.Mesh(gHead, skin); hm.castShadow = true; head.add(hm);
    const hr = new THREE.Mesh(gHair, hair); hr.position.set(0, 0.1, -0.01); head.add(hr);
    const gl = new THREE.Mesh(gGlass, glass); gl.position.set(0, 0.02, 0.1); head.add(gl);

    const makeArm = (sx) => {
      const p = new THREE.Group(); p.position.set(sx, 0.52, 0);
      const a = new THREE.Mesh(gArm, shirt); a.position.y = -0.25; a.castShadow = true;
      p.add(a); upper.add(p); return p;
    };
    const lArm = makeArm(-0.27), rArm = makeArm(0.27);
    group.add(root);
    return { root, upper, head, lArm, rArm, lLeg, rLeg };
  }

  function makeCncDoor(w, h) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), cncDoorMat);
    const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, h * 0.52, 0.06), cncWinMat);
    win.position.y = h * 0.08;
    g.add(frame, win); group.add(g);
    return g;
  }

  // 1) Привязанные к станкам/участкам рабочие (19 человек) — двигаются и поворачиваются вместе со станком!
  const anchored = [
    // 14 операторов ЧПУ
    { id: 'p700', lx: -0.2, lz: 1.82, lr: Math.PI, role: 'cnc', ph: 0.2, door: { lx: -0.3, ly: 1.5, lz: 1.46, w: 1.15, h: 1.2, slide: 0.8 } },
    { id: 'p400', lx: 0.1, lz: 1.56, lr: Math.PI, role: 'cnc', ph: 1.1, door: { lx: -0.1, ly: 1.4, lz: 1.2, w: 0.9, h: 1.0, slide: 0.6 } },
    { id: 'p2600a', lx: 0.1, lz: 1.32, lr: Math.PI, role: 'cnc', ph: 1.8, door: { lx: -0.2, ly: 1.35, lz: 0.98, w: 0.85, h: 0.95, slide: 0.6 } },
    { id: 'p2600b', lx: 0.1, lz: 1.32, lr: Math.PI, role: 'cnc', ph: 2.5, door: { lx: -0.2, ly: 1.35, lz: 0.98, w: 0.85, h: 0.95, slide: 0.6 } },
    { id: 'p300', lx: 0.1, lz: 1.32, lr: Math.PI, role: 'cnc', ph: 3.2, door: { lx: -0.1, ly: 1.3, lz: 0.97, w: 0.85, h: 0.95, slide: 0.55 } },
    { id: 'dnm750', lx: 0.1, lz: 2.08, lr: Math.PI, role: 'cnc', ph: 0.0, door: { lx: -0.1, ly: 1.5, lz: 1.72, w: 0.95, h: 1.1, slide: 0.7 } },
    { id: 'dnm6700', lx: 0.1, lz: 1.65, lr: Math.PI, role: 'cnc', ph: 0.9, door: { lx: -0.1, ly: 1.5, lz: 1.3, w: 0.9, h: 1.05, slide: 0.65 } },
    { id: 'f650', lx: 0.1, lz: 1.62, lr: Math.PI, role: 'cnc', ph: 2.8, door: { lx: -0.1, ly: 1.45, lz: 1.28, w: 0.9, h: 1.05, slide: 0.65 } },
    { id: 'f500', lx: 0.1, lz: 1.68, lr: Math.PI, role: 'cnc', ph: 3.7, door: { lx: -0.1, ly: 1.45, lz: 1.34, w: 0.88, h: 1.05, slide: 0.6 } },
    { id: 'vx500', lx: 0.1, lz: 1.52, lr: Math.PI, role: 'cnc', ph: 4.5, door: { lx: -0.1, ly: 1.45, lz: 1.18, w: 0.85, h: 1.0, slide: 0.6 } },
    { id: 'l2100', lx: 0.1, lz: 1.22, lr: Math.PI, role: 'cnc', ph: 5.1, door: { lx: -0.15, ly: 1.3, lz: 0.86, w: 0.8, h: 0.9, slide: 0.55 } },
    { id: 'l300', lx: 0.1, lz: 1.24, lr: Math.PI, role: 'cnc', ph: 5.8, door: { lx: -0.15, ly: 1.25, lz: 0.89, w: 0.8, h: 0.85, slide: 0.5 } },
    { id: 'hwacheon', lx: 0.1, lz: 0.72, lr: Math.PI, role: 'cnc', ph: 4.1, door: { lx: -0.1, ly: 1.45, lz: 0.34, w: 0.9, h: 1.05, slide: 0.6 } },
    { id: 'feeler', lx: 0.25, lz: 1.22, lr: Math.PI, role: 'cnc', ph: 2.2, door: { lx: 0.25, ly: 1.25, lz: 0.86, w: 0.8, h: 0.85, slide: 0.5 } },
    // Пила, зачистка, упаковка, распаковка коробок, CMM
    { id: 'saw1', lx: 0.15, lz: 1.42, lr: Math.PI, role: 'saw', ph: 2.1, hiVis: true },
    { id: 'debur', lx: -1.15, lz: 0.0, lr: Math.PI / 2, role: 'debur', ph: 0.8 },
    { id: 'packing', lx: 0.0, lz: 1.55, lr: Math.PI, role: 'pack', ph: 1.3 },
    { id: 'carton1', lx: 0.0, lz: 0.75, lr: Math.PI, role: 'pack', ph: 3.1 },
    { id: 'cmm', lx: -0.35, lz: 0.35, lr: -Math.PI / 2, role: 'inspect', ph: 1.9 },
  ].map((o, i) => ({
    ...o,
    p: makePerson(i, !!o.hiVis),
    doorMesh: o.door ? makeCncDoor(o.door.w, o.door.h) : null,
  }));

  // Анимированная пильная рама и вспышка реза на Saw 1
  const sawArm = new THREE.Group();
  const sawBar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.16), M('#64748b')); sawBar.position.set(0.65, 0, 0);
  const sawSpark = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: '#facc15' })); sawSpark.position.set(0.75, -0.14, 0.08);
  sawArm.add(sawBar, sawSpark); group.add(sawArm);

  // 2) Анимированные распашные двери (Shop W/R и Lunch Room)
  function makeSwingDoor(hxIn, hzIn, wIn, matD) {
    const pivot = new THREE.Group(); pivot.position.set(hxIn * IN, 0, hzIn * IN);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(wIn * IN, 2.15, 0.05), matD); leaf.position.set((wIn * IN) / 2, 1.075, 0);
    pivot.add(leaf); group.add(pivot); return pivot;
  }
  const lunchDoor = makeSwingDoor(1765, 650, 34, woodDoor);
  const wrDoor = makeSwingDoor(1459, 675, 36, doorMat);

  // 3) Стационарные сценки в помещениях (7 человек: 2 в Tool Room, 2 в Lunch Room, 1 в Shop W/R, 2 в Office)
  // 3a. Tool Room (2 мастера: у верстака и у пресеттера)
  const tr1 = makePerson(19, false); tr1.root.position.set(1642 * IN, 0, 985 * IN); tr1.root.rotation.y = Math.PI / 2;
  const tr2 = makePerson(20, false); tr2.root.position.set(1715 * IN, 0, 1082 * IN); tr2.root.rotation.y = 0;

  // 3b. Lunch Room (2 обедающих за столом друг напротив друга)
  const diner1 = makePerson(21, false);
  diner1.root.position.set(1655 * IN, -0.34, 695 * IN); diner1.root.rotation.y = 0;
  diner1.lLeg.rotation.x = -Math.PI / 2; diner1.rLeg.rotation.x = -Math.PI / 2;
  const plate1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.03, 14), M('#f8fafc')); plate1.position.set(1655 * IN, 0.76, 712 * IN); group.add(plate1);
  const mug1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.11, 10), M('#dc2626')); mug1.position.set(0, -0.48, 0.08); diner1.rArm.add(mug1);

  const diner2 = makePerson(22, false);
  diner2.root.position.set(1695 * IN, -0.34, 755 * IN); diner2.root.rotation.y = Math.PI;
  diner2.lLeg.rotation.x = -Math.PI / 2; diner2.rLeg.rotation.x = -Math.PI / 2;
  const plate2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.03, 14), M('#f8fafc')); plate2.position.set(1695 * IN, 0.76, 738 * IN); group.add(plate2);

  // 3c. Shop W/R: рабочий сидит на белом унитазе
  const wrPerson = makePerson(23, false);
  wrPerson.root.position.set(1525 * IN, -0.36, 613 * IN); wrPerson.root.rotation.y = 0;
  wrPerson.lLeg.rotation.x = -Math.PI / 2; wrPerson.rLeg.rotation.x = -Math.PI / 2;
  wrPerson.lArm.rotation.x = -0.85; wrPerson.rArm.rotation.x = -0.85;
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.02), M('#1e293b'));
  phone.position.set(0, 0.25, 0.34); phone.rotation.x = -0.5; wrPerson.upper.add(phone);

  // 3d. Офис (администратор в Reception Area + менеджер в кабинете)
  const rec = makePerson(24, false); rec.root.position.set(1755 * IN, 0, 468 * IN); rec.root.rotation.y = 0;
  const mgr = makePerson(25, false); mgr.root.position.set(1878 * IN, -0.34, 675 * IN); mgr.root.rotation.y = Math.PI / 2;
  mgr.lLeg.rotation.x = -Math.PI / 2; mgr.rLeg.rotation.x = -Math.PI / 2;

  // 4) Ходящие по цеху (5 человек → всего 31 человек)
  // 4a. Носильщик коробок
  const carrier = makePerson(26, false);
  const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.38), boxMat);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.05, 0.08), tapeMat); tape.position.y = 0.155; parcel.add(tape);
  parcel.position.set(0, 0.32, 0.34); carrier.upper.add(parcel);

  // 4b. Мойщик пола со шваброй и жёлтым ведром
  const mopper = makePerson(27, true);
  const mop = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.55, 8), mopStick); stick.position.set(0.05, 0.0, 0.36); stick.rotation.x = 0.32;
  const headM = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.16), mopHead); headM.position.set(0.05, -0.72, 0.6);
  mop.add(stick, headM); mopper.upper.add(mop);
  const bucket = new THREE.Group();
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.32), bucketMat); bBody.position.y = 0.19;
  const bRim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.34), M('#334155')); bRim.position.y = 0.38;
  bucket.add(bBody, bRim); bucket.position.set(32.5, 0, 14.5); group.add(bucket);

  // 4c. Открыватель двери у Lunch Room
  const doorWalker = makePerson(28, false);

  // 4d. Рабочий, катящий синюю цеховую тележку по северному проходу
  const cartPusher = makePerson(29, true);
  const cart = new THREE.Group();
  const cTop = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.85), cartMat); cTop.position.set(0, 0.82, 0.72);
  const cBot = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.85), cartMat); cBot.position.set(0, 0.25, 0.72);
  const cBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.34), boxMat); cBox.position.set(0, 0.97, 0.72);
  cart.add(cTop, cBot, cBox);
  for (const sx of [-0.24, 0.24]) for (const sz of [0.34, 1.1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.7, 0.04), cartMat); leg.position.set(sx, 0.48, sz);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), cartWheel); wh.rotation.z = Math.PI / 2; wh.position.set(sx, 0.06, sz);
    cart.add(leg, wh);
  }
  cartPusher.root.add(cart);

  // 4e. Патрульный рабочий в левом пролёте
  const patrol = makePerson(30, false);

  function makeWalker(person, pts, speed, ph) {
    const segs = []; let total = 0;
    for (let j = 0; j < pts.length; j++) {
      const a = pts[j], b = pts[(j + 1) % pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      segs.push({ a, b, len, acc: total }); total += len;
    }
    return { p: person, segs, total, speed, ph };
  }
  const walkers = [
    makeWalker(carrier, [[28.4, 1.8], [28.4, 5.4], [30.5, 5.4], [28.4, 5.4]], 0.85, 0),
    makeWalker(mopper, [[31.7, 11.0], [31.7, 18.8], [31.7, 11.0]], 0.55, 1.2),
    makeWalker(doorWalker, [[45.5, 14.5], [45.5, 17.0], [43.2, 17.0], [45.5, 17.0]], 0.75, 0.4),
    makeWalker(cartPusher, [[23.2, 6.6], [35.0, 6.6], [23.2, 6.6]], 0.85, 2.0),
    makeWalker(patrol, [[5.4, 17.6], [5.4, 23.2], [13.5, 22.2], [5.4, 23.2]], 0.9, 3.5),
  ];

  scene.add(group);

  function update(tSec, state) {
    if (!group.visible) return;

    for (const o of anchored) {
      const s = state?.[o.id], vis = !!s && !s.hide;
      o.p.root.visible = vis;
      if (o.doorMesh) o.doorMesh.visible = vis;
      if (!vis) continue;

      const [wx, wz] = rotatePoint(o.lx, o.lz, s.r);
      o.p.root.position.set(s.x + wx, 0, s.z + wz);
      o.p.root.rotation.y = THREE.MathUtils.degToRad(s.r) + o.lr;

      const t = tSec + o.ph, { head, lArm, rArm, upper } = o.p;
      if (o.role === 'cnc') {
        const cycle = (Math.sin(t * 0.65) + 1) * 0.5;
        const openAmt = Math.max(0, (cycle - 0.55) / 0.45);
        head.rotation.y = Math.sin(t * 0.7) * 0.35;
        rArm.rotation.x = -0.6 - openAmt * 0.75;
        lArm.rotation.x = -0.35 - openAmt * 0.5;
        upper.rotation.x = 0.04 + openAmt * 0.14;
        if (o.doorMesh) {
          const d = o.door, [dx, dz] = rotatePoint(d.lx + openAmt * d.slide, d.lz, s.r);
          o.doorMesh.position.set(s.x + dx, d.ly, s.z + dz);
          o.doorMesh.rotation.y = THREE.MathUtils.degToRad(s.r);
        }
      } else if (o.role === 'debur' || o.role === 'pack') {
        head.rotation.x = 0.25;
        lArm.rotation.x = -0.95 + Math.sin(t * 4.2) * 0.15;
        rArm.rotation.x = -0.95 + Math.cos(t * 4.2) * 0.2;
        upper.rotation.x = 0.12;
      } else if (o.role === 'inspect') {
        head.rotation.y = Math.sin(t * 0.6) * 0.4;
        rArm.rotation.x = -0.65 + Math.sin(t * 1.1) * 0.2;
      } else if (o.role === 'saw') {
        head.rotation.y = Math.sin(t * 0.9) * 0.25;
        rArm.rotation.x = -0.75 + Math.sin(t * 1.6) * 0.25;
        lArm.rotation.x = -0.55 + Math.cos(t * 1.6) * 0.15;
        const cut = (Math.sin(t * 0.9) + 1) * 0.5;
        const [sx, sz] = rotatePoint(-0.7, 0.05, s.r);
        sawArm.visible = true;
        sawArm.position.set(s.x + sx, 1.02, s.z + sz);
        sawArm.rotation.y = THREE.MathUtils.degToRad(s.r);
        sawArm.rotation.z = 0.28 - cut * 0.26;
        sawSpark.visible = cut > 0.72 && Math.sin(t * 28) > 0;
      }
    }
    if (!state?.saw1 || state.saw1.hide) sawArm.visible = false;

    for (const w of walkers) {
      const d = ((tSec * w.speed + w.ph) % w.total + w.total) % w.total;
      const seg = w.segs.find((s) => d >= s.acc && d <= s.acc + s.len) || w.segs[0];
      const u = seg.len > 1e-6 ? (d - seg.acc) / seg.len : 0;
      const x = seg.a[0] + (seg.b[0] - seg.a[0]) * u, z = seg.a[1] + (seg.b[1] - seg.a[1]) * u;
      w.p.root.position.set(x, 0, z);
      w.p.root.rotation.y = Math.atan2(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]);
      const sw = Math.sin(tSec * w.speed * 5.2 + w.ph) * 0.55;
      w.p.lLeg.rotation.x = sw; w.p.rLeg.rotation.x = -sw;
      if (w.p === carrier || w.p === cartPusher) {
        w.p.lArm.rotation.x = -1.05; w.p.rArm.rotation.x = -1.05;
      } else if (w.p === mopper) {
        const ms = Math.sin(tSec * 3.6);
        w.p.lArm.rotation.x = -0.8 + ms * 0.15; w.p.rArm.rotation.x = -0.8 - ms * 0.15;
        mop.rotation.y = ms * 0.35;
      } else {
        w.p.lArm.rotation.x = -sw * 0.7; w.p.rArm.rotation.x = sw * 0.7;
      }
      w.p.root.position.y = Math.abs(Math.sin(tSec * w.speed * 5.2 + w.ph)) * 0.03;
    }

    const distLunch = Math.hypot(doorWalker.root.position.x - 1765 * IN, doorWalker.root.position.z - 668 * IN);
    lunchDoor.rotation.y = distLunch < 1.6 ? -Math.PI * 0.45 * (1 - distLunch / 1.6) : 0;
    wrDoor.rotation.y = -Math.max(0, Math.sin(tSec * 0.45)) * 0.35;

    tr1.rArm.rotation.x = -0.8 + Math.sin(tSec * 2.2) * 0.25; tr1.lArm.rotation.x = -0.6;
    tr2.rArm.rotation.x = -0.9 + Math.cos(tSec * 1.5) * 0.2; tr2.head.rotation.y = Math.sin(tSec * 0.8) * 0.3;
    diner1.rArm.rotation.x = -0.75 - Math.max(0, Math.sin(tSec * 1.4)) * 0.65;
    diner2.lArm.rotation.x = -0.75 - Math.max(0, Math.sin(tSec * 1.2 + 1.5)) * 0.6;
    wrPerson.head.rotation.x = 0.32 + Math.sin(tSec * 0.8) * 0.06;
    rec.head.rotation.y = Math.sin(tSec * 0.7) * 0.4;
    mgr.lArm.rotation.x = -0.85; mgr.rArm.rotation.x = -0.85 + Math.sin(tSec * 3.0) * 0.08;
  }

  return { group, update };
}
