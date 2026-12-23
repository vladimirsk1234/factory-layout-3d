import * as THREE from 'three';
import { IN, rotatePoint } from './geom.js';
import { createNav } from './nav.js';

// ~31 человекоподобный рабочий с общими геометриями и строгим A*-обходом препятствий.
export function buildWorkers(scene, staticObs = []) {
  const group = new THREE.Group();
  const nav = createNav(staticObs);
  const M = (color) => new THREE.MeshLambertMaterial({ color });

  const skins = [M('#f1c8a5'), M('#e0ac84'), M('#c68b59'), M('#8d5524')];
  const hairs = [M('#231f1d'), M('#4a3525'), M('#7c5832'), M('#52525b')];
  const shirts = [M('#1d3557'), M('#2b4c7e'), M('#374151'), M('#1f4e5f'), M('#334155'), M('#4b5563'), M('#1e40af')];
  const pantsM = [M('#1f2937'), M('#2b3442'), M('#334155'), M('#3b4252')];
  const caps = [M('#dc2626'), M('#1d4ed8'), M('#334155'), M('#0f766e')];
  const vest = M('#ea580c'), stripe = M('#facc15'), beltM = M('#18181b'), boot = M('#1b1f24');
  const glass = M('#93c5fd'), eyeM = M('#1e293b'), collarM = M('#e2e8f0');
  const boxMat = M('#c69c6d'), tapeMat = M('#e5d3b3'), doorMat = M('#94a3b8'), woodDoor = M('#b08968');
  const cncDoorMat = M('#2b3138'), cncWinMat = M('#7dd3fc'), mopStick = M('#c7a47c'), mopHead = M('#e2e8f0'), bucketMat = M('#eab308');
  const cartMat = M('#2563eb'), cartWheel = M('#1e293b');

  // Общие органические геометрии
  const gHead = new THREE.SphereGeometry(0.11, 12, 10);
  const gNeck = new THREE.CylinderGeometry(0.045, 0.052, 0.08, 8);
  const gHair = new THREE.SphereGeometry(0.116, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const gBun = new THREE.SphereGeometry(0.055, 8, 8);
  const gBrim = new THREE.CylinderGeometry(0.11, 0.11, 0.015, 10, 1, false, -0.8, 1.6);
  const gEye = new THREE.SphereGeometry(0.012, 6, 6);
  const gGlass = new THREE.BoxGeometry(0.17, 0.042, 0.035);
  const gChest = new THREE.CylinderGeometry(0.175, 0.145, 0.34, 12);
  const gWaist = new THREE.CylinderGeometry(0.145, 0.155, 0.2, 12);
  const gShoulder = new THREE.SphereGeometry(0.075, 8, 8);
  const gBelt = new THREE.CylinderGeometry(0.158, 0.158, 0.045, 12);
  const gVest = new THREE.CylinderGeometry(0.184, 0.158, 0.38, 12);
  const gStripe = new THREE.CylinderGeometry(0.188, 0.176, 0.045, 12);
  const gUpperArm = new THREE.CapsuleGeometry(0.048, 0.19, 4, 8);
  const gForeArm = new THREE.CapsuleGeometry(0.04, 0.18, 4, 8);
  const gHand = new THREE.SphereGeometry(0.042, 8, 6);
  const gThigh = new THREE.CapsuleGeometry(0.068, 0.26, 4, 8);
  const gCalf = new THREE.CapsuleGeometry(0.054, 0.27, 4, 8);
  const gBoot = new THREE.CapsuleGeometry(0.056, 0.11, 4, 8); gBoot.rotateX(Math.PI / 2);

  function makePerson(idx, hiVis = false) {
    const root = new THREE.Group();
    const scale = 0.95 + ((idx * 7) % 11) * 0.01; // рост ~1.68..1.84 м
    root.scale.setScalar(scale);

    const sk = skins[idx % skins.length], hr = hairs[(idx * 3) % hairs.length];
    const sh = shirts[idx % shirts.length], pn = pantsM[idx % pantsM.length];

    const makeLeg = (sx) => {
      const hip = new THREE.Group(); hip.position.set(sx, 0.86, 0);
      const th = new THREE.Mesh(gThigh, pn); th.position.y = -0.19; th.castShadow = true; hip.add(th);
      const knee = new THREE.Group(); knee.position.y = -0.4; hip.add(knee);
      const cf = new THREE.Mesh(gCalf, pn); cf.position.y = -0.19; cf.castShadow = true; knee.add(cf);
      const bt = new THREE.Mesh(gBoot, boot); bt.position.set(0, -0.41, 0.045); knee.add(bt);
      root.add(hip);
      return { hip, knee };
    };
    const lLeg = makeLeg(-0.095), rLeg = makeLeg(0.095);

    const upper = new THREE.Group(); upper.position.y = 0.86; root.add(upper);
    const waist = new THREE.Mesh(gWaist, sh); waist.position.y = 0.12; waist.scale.set(1, 1, 0.72); upper.add(waist);
    const belt = new THREE.Mesh(gBelt, beltM); belt.position.y = 0.03; belt.scale.set(1, 1, 0.73); upper.add(belt);
    const chest = new THREE.Mesh(gChest, sh); chest.position.y = 0.37; chest.scale.set(1.08, 1, 0.72); chest.castShadow = true; upper.add(chest);
    const collar = new THREE.Mesh(gNeck, collarM); collar.position.y = 0.55; collar.scale.set(1.5, 0.4, 1.4); upper.add(collar);

    if (hiVis) {
      const v = new THREE.Mesh(gVest, vest); v.position.y = 0.33; v.scale.set(1.09, 1, 0.74); upper.add(v);
      const st = new THREE.Mesh(gStripe, stripe); st.position.y = 0.24; st.scale.set(1.1, 1, 0.75); upper.add(st);
    }

    const head = new THREE.Group(); head.position.y = 0.67; upper.add(head);
    const neck = new THREE.Mesh(gNeck, sk); neck.position.y = -0.09; head.add(neck);
    const hm = new THREE.Mesh(gHead, sk); hm.scale.set(0.92, 1.08, 0.96); hm.castShadow = true; head.add(hm);
    for (const ex of [-0.036, 0.036]) { const e = new THREE.Mesh(gEye, eyeM); e.position.set(ex, 0.015, 0.098); head.add(e); }
    const gl = new THREE.Mesh(gGlass, glass); gl.position.set(0, 0.018, 0.098); head.add(gl);

    const style = idx % 4;
    if (style === 1) { // бейсболка
      const capM = caps[idx % caps.length];
      const dome = new THREE.Mesh(gHair, capM); dome.position.y = 0.02; head.add(dome);
      const brim = new THREE.Mesh(gBrim, capM); brim.position.set(0, 0.035, 0.06); brim.rotation.x = 0.1; head.add(brim);
    } else {
      const hairM = new THREE.Mesh(gHair, hr); hairM.position.set(0, 0.015, -0.008); hairM.scale.set(0.96, 1.08, 1.0); head.add(hairM);
      if (style === 3) { const bun = new THREE.Mesh(gBun, hr); bun.position.set(0, 0.04, -0.12); head.add(bun); }
    }

    const makeArm = (sx) => {
      const shG = new THREE.Group(); shG.position.set(sx, 0.5, 0);
      const capS = new THREE.Mesh(gShoulder, sh); shG.add(capS);
      const ua = new THREE.Mesh(gUpperArm, sh); ua.position.y = -0.14; ua.castShadow = true; shG.add(ua);
      const elbow = new THREE.Group(); elbow.position.y = -0.28; shG.add(elbow);
      const fa = new THREE.Mesh(gForeArm, sk); fa.position.y = -0.13; fa.castShadow = true; elbow.add(fa);
      const hd = new THREE.Mesh(gHand, sk); hd.position.y = -0.26; elbow.add(hd);
      upper.add(shG);
      return { sh: shG, elbow };
    };
    const lArm = makeArm(-0.21), rArm = makeArm(0.21);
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

  // 1) Привязанные к станкам/участкам рабочие (19 человек)
  const anchored = [
    { id: 'p700', lx: -0.2, lz: 1.85, lr: Math.PI, role: 'cnc', ph: 0.2, door: { lx: -0.3, ly: 1.5, lz: 1.46, w: 1.15, h: 1.2, slide: 0.8 } },
    { id: 'p400', lx: 0.1, lz: 1.58, lr: Math.PI, role: 'cnc', ph: 1.1, door: { lx: -0.1, ly: 1.4, lz: 1.2, w: 0.9, h: 1.0, slide: 0.6 } },
    { id: 'p2600a', lx: 0.1, lz: 1.35, lr: Math.PI, role: 'cnc', ph: 1.8, door: { lx: -0.2, ly: 1.35, lz: 0.98, w: 0.85, h: 0.95, slide: 0.6 } },
    { id: 'p2600b', lx: 0.1, lz: 1.35, lr: Math.PI, role: 'cnc', ph: 2.5, door: { lx: -0.2, ly: 1.35, lz: 0.98, w: 0.85, h: 0.95, slide: 0.6 } },
    { id: 'p300', lx: 0.1, lz: 1.35, lr: Math.PI, role: 'cnc', ph: 3.2, door: { lx: -0.1, ly: 1.3, lz: 0.97, w: 0.85, h: 0.95, slide: 0.55 } },
    { id: 'dnm750', lx: 0.1, lz: 2.1, lr: Math.PI, role: 'cnc', ph: 0.0, door: { lx: -0.1, ly: 1.5, lz: 1.72, w: 0.95, h: 1.1, slide: 0.7 } },
    { id: 'dnm6700', lx: 0.1, lz: 1.68, lr: Math.PI, role: 'cnc', ph: 0.9, door: { lx: -0.1, ly: 1.5, lz: 1.3, w: 0.9, h: 1.05, slide: 0.65 } },
    { id: 'f650', lx: 0.1, lz: 1.65, lr: Math.PI, role: 'cnc', ph: 2.8, door: { lx: -0.1, ly: 1.45, lz: 1.28, w: 0.9, h: 1.05, slide: 0.65 } },
    { id: 'f500', lx: 0.1, lz: 1.7, lr: Math.PI, role: 'cnc', ph: 3.7, door: { lx: -0.1, ly: 1.45, lz: 1.34, w: 0.88, h: 1.05, slide: 0.6 } },
    { id: 'vx500', lx: 0.1, lz: 1.55, lr: Math.PI, role: 'cnc', ph: 4.5, door: { lx: -0.1, ly: 1.45, lz: 1.18, w: 0.85, h: 1.0, slide: 0.6 } },
    { id: 'l2100', lx: 0.1, lz: 1.25, lr: Math.PI, role: 'cnc', ph: 5.1, door: { lx: -0.15, ly: 1.3, lz: 0.86, w: 0.8, h: 0.9, slide: 0.55 } },
    { id: 'l300', lx: 0.1, lz: 1.26, lr: Math.PI, role: 'cnc', ph: 5.8, door: { lx: -0.15, ly: 1.25, lz: 0.89, w: 0.8, h: 0.85, slide: 0.5 } },
    { id: 'hwacheon', lx: 0.1, lz: 0.72, lr: Math.PI, role: 'cnc', ph: 4.1, door: { lx: -0.1, ly: 1.45, lz: 0.34, w: 0.9, h: 1.05, slide: 0.6 } },
    { id: 'feeler', lx: 0.25, lz: 1.25, lr: Math.PI, role: 'cnc', ph: 2.2, door: { lx: 0.25, ly: 1.25, lz: 0.86, w: 0.8, h: 0.85, slide: 0.5 } },
    { id: 'saw1', lx: 0.15, lz: 1.45, lr: Math.PI, role: 'saw', ph: 2.1, hiVis: true },
    { id: 'debur', lx: -1.18, lz: 0.0, lr: Math.PI / 2, role: 'debur', ph: 0.8 },
    { id: 'packing', lx: 0.0, lz: 1.55, lr: Math.PI, role: 'pack', ph: 1.3 },
    { id: 'carton1', lx: 0.0, lz: 0.78, lr: Math.PI, role: 'pack', ph: 3.1 },
    { id: 'cmm', lx: -0.35, lz: 0.35, lr: -Math.PI / 2, role: 'inspect', ph: 1.9, inside: true },
  ].map((o, i) => ({ ...o, p: makePerson(i, !!o.hiVis), doorMesh: o.door ? makeCncDoor(o.door.w, o.door.h) : null, pos: [0, 0] }));

  // Анимированная пильная рама и вспышка реза на Saw 1
  const sawArm = new THREE.Group();
  const sawBar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.16), M('#64748b')); sawBar.position.set(0.65, 0, 0);
  const sawSpark = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: '#facc15' })); sawSpark.position.set(0.75, -0.14, 0.08);
  sawArm.add(sawBar, sawSpark); group.add(sawArm);

  // 2) Анимированные распашные двери
  function makeSwingDoor(hxIn, hzIn, wIn, matD) {
    const pivot = new THREE.Group(); pivot.position.set(hxIn * IN, 0, hzIn * IN);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(wIn * IN, 2.15, 0.05), matD); leaf.position.set((wIn * IN) / 2, 1.075, 0);
    pivot.add(leaf); group.add(pivot); return pivot;
  }
  const lunchDoor = makeSwingDoor(1753, 815, 36, woodDoor);
  const wrDoor = makeSwingDoor(1500, 712, 36, doorMat);

  // 3) Стационарные сценки в помещениях (7 человек)
  const sit = (p) => {
    p.lLeg.hip.rotation.x = -Math.PI / 2; p.lLeg.knee.rotation.x = Math.PI / 2;
    p.rLeg.hip.rotation.x = -Math.PI / 2; p.rLeg.knee.rotation.x = Math.PI / 2;
  };
  // 3a. Tool Room (2 мастера у Xicang-шкафов и острова)
  const tr1 = makePerson(19, false); tr1.root.position.set((1591 + 48) * IN, 0, (863.3 + 165) * IN); tr1.root.rotation.y = -Math.PI / 2;
  const tr2 = makePerson(20, false); tr2.root.position.set((1591 + 106) * IN, 0, (863.3 + 106) * IN); tr2.root.rotation.y = Math.PI;

  // 3b. Lunch Room (2 обедающих — привязаны к lunch_table!)
  const diner1 = makePerson(21, false); sit(diner1);
  const mug1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.11, 10), M('#dc2626')); mug1.position.set(0, -0.26, 0.06); diner1.rArm.elbow.add(mug1);
  const diner2 = makePerson(22, false); sit(diner2);

  // 3c. Shop W/R: рабочий сидит на белом унитазе лицом на ВОСТОК (+X, внутри кабинки, 0 клиппинга)
  const wrPerson = makePerson(23, false); wrPerson.root.position.set(1506 * IN, -0.38, 606 * IN); wrPerson.root.rotation.y = Math.PI / 2; sit(wrPerson);
  wrPerson.lArm.sh.rotation.x = -0.65; wrPerson.lArm.elbow.rotation.x = -0.8;
  wrPerson.rArm.sh.rotation.x = -0.65; wrPerson.rArm.elbow.rotation.x = -0.8;
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.018), M('#1e293b'));
  phone.position.set(0, 0.28, 0.32); phone.rotation.x = -0.5; wrPerson.upper.add(phone);

  // 3d. Офис: блондинка-администратор в очках (привязана к rec_desk!) + менеджер (привязан к off_desk2!)
  const rec = makePerson(24, false);
  const blondeM = M('#facc15');
  rec.head.traverse((o) => { if (o.isMesh && o.geometry === gHair) o.material = blondeM; });
  const blondePonytail = new THREE.Mesh(gBun, blondeM); blondePonytail.position.set(0, 0.02, -0.12); rec.head.add(blondePonytail);
  sit(rec);
  const mgr = makePerson(25, false); sit(mgr);

  // Сидячие рабочие, привязанные к своей редактируемой мебели (двигаются и поворачиваются вместе с ней!)
  const seatedAnchors = [
    { p: rec, id: 'rec_desk', lx: -0.15, lz: -0.23, lr: Math.PI / 2, y: -0.34 },
    { p: mgr, id: 'off_ldesk2', lx: -0.12, lz: -0.22, lr: Math.PI / 2, y: -0.34 },
    { p: diner1, id: 'lunch_table', lx: -0.5, lz: -0.76, lr: 0, y: -0.34 },
    { p: diner2, id: 'lunch_table', lx: 0.5, lz: 0.76, lr: Math.PI, y: -0.34 },
  ];

  // 4) Ходящие по A*-маршрутам рабочие (5 человек → итого 31)
  const carrier = makePerson(26, false);
  const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.32, 0.36), boxMat);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.08), tapeMat); tape.position.y = 0.145; parcel.add(tape);
  parcel.position.set(0, 0.28, 0.36); carrier.upper.add(parcel);

  const mopper = makePerson(27, true);
  const mop = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.55, 8), mopStick); stick.position.set(0.05, 0.0, 0.36); stick.rotation.x = 0.32;
  const headM = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.16), mopHead); headM.position.set(0.05, -0.72, 0.6);
  mop.add(stick, headM); mopper.upper.add(mop);
  const bucket = new THREE.Group();
  const bBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.32), bucketMat); bBody.position.y = 0.19;
  const bRim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.34), M('#334155')); bRim.position.y = 0.38;
  bucket.add(bBody, bRim); bucket.position.set(32.5, 0, 14.5); group.add(bucket);

  const doorWalker = makePerson(28, false);

  const cartPusher = makePerson(29, true);
  const cart = new THREE.Group();
  const cTop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.8), cartMat); cTop.position.set(0, 0.82, 0.72);
  const cBot = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.8), cartMat); cBot.position.set(0, 0.25, 0.72);
  const cBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.25, 0.32), boxMat); cBox.position.set(0, 0.97, 0.72);
  cart.add(cTop, cBot, cBox);
  for (const sx of [-0.22, 0.22]) for (const sz of [0.36, 1.08]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.7, 0.04), cartMat); leg.position.set(sx, 0.48, sz);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), cartWheel); wh.rotation.z = Math.PI / 2; wh.position.set(sx, 0.06, sz);
    cart.add(leg, wh);
  }
  cartPusher.root.add(cart);

  const patrol = makePerson(30, false);

  const walkers = [
    // Носильщик коробок (Packing ↔ Carton Shelves ↔ проход)
    { p: carrier, waypoints: [[28.4, 2.0], [28.4, 6.2], [32.0, 6.2]], speed: 0.85, ph: 0, segs: [], total: 0 },
    // Мойщик пола (главный восточный проход)
    { p: mopper, waypoints: [[31.8, 10.5], [31.8, 19.2]], speed: 0.55, ph: 1.2, segs: [], total: 0 },
    // Открыватель двери у Lunch Room (южный коридор 1753..1813 ↔ Lunch Room y = 833)
    { p: doorWalker, waypoints: [[45.3, 15.8], [45.3, 21.1], [43.5, 21.1]], speed: 0.75, ph: 0.4, segs: [], total: 0 },
    // Рабочий с тележкой (северный проход от пил к CMM)
    { p: cartPusher, waypoints: [[23.0, 6.8], [34.5, 6.8]], speed: 0.85, ph: 2.0, segs: [], total: 0 },
    // Патрульный рабочий (левый пролёт: огибает станки по A*)
    { p: patrol, waypoints: [[5.4, 16.5], [5.4, 23.2], [14.2, 22.8]], speed: 0.9, ph: 3.5, segs: [], total: 0 },
  ];

  // Пересчёт навигационной сетки и всех A*-маршрутов при любом изменении расстановки
  function rebuildRoutes(state, nodes) {
    nav.rebuild(state, nodes);
    for (const w of walkers) {
      const pts = [];
      const wps = w.waypoints;
      const loop = [...wps, ...wps.slice(1, -1).reverse()];
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i], b = loop[(i + 1) % loop.length];
        const seg = nav.findPath(a[0], a[1], b[0], b[1]);
        if (seg && seg.length > 1) {
          if (!pts.length) pts.push(seg[0]);
          for (let k = 1; k < seg.length; k++) pts.push(seg[k]);
        }
      }
      w.segs = []; w.total = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len > 1e-4) { w.segs.push({ a, b, len, acc: w.total }); w.total += len; }
      }
    }
    for (const o of anchored) {
      const s = state?.[o.id];
      if (!s || s.hide) continue;
      const [wx, wz] = rotatePoint(o.lx, o.lz, s.r);
      o.pos = o.inside ? [s.x + wx, s.z + wz] : nav.nearestFree(s.x + wx, s.z + wz, 6);
    }
  }

  scene.add(group);

  function update(tSec, state) {
    if (!group.visible) return;

    for (const o of anchored) {
      const s = state?.[o.id], vis = !!s && !s.hide && !s.deleted;
      o.p.root.visible = vis;
      if (o.doorMesh) o.doorMesh.visible = vis;
      if (!vis) continue;

      o.p.root.position.set(o.pos[0], 0, o.pos[1]);
      o.p.root.rotation.y = o.inside ? THREE.MathUtils.degToRad(s.r) + o.lr : Math.atan2(s.x - o.pos[0], s.z - o.pos[1]);

      const t = tSec + o.ph, { head, lArm, rArm, upper } = o.p;
      if (o.role === 'cnc') {
        const cycle = (Math.sin(t * 0.65) + 1) * 0.5, openAmt = Math.max(0, (cycle - 0.55) / 0.45);
        head.rotation.y = Math.sin(t * 0.7) * 0.35;
        rArm.sh.rotation.x = -0.5 - openAmt * 0.75; rArm.elbow.rotation.x = -0.5 - openAmt * 0.3;
        lArm.sh.rotation.x = -0.3 - openAmt * 0.45; lArm.elbow.rotation.x = -0.4;
        upper.rotation.x = 0.04 + openAmt * 0.14;
        if (o.doorMesh) {
          const d = o.door, [dx, dz] = rotatePoint(d.lx + openAmt * d.slide, d.lz, s.r);
          o.doorMesh.position.set(s.x + dx, d.ly, s.z + dz);
          o.doorMesh.rotation.y = THREE.MathUtils.degToRad(s.r);
        }
      } else if (o.role === 'debur' || o.role === 'pack') {
        head.rotation.x = 0.25;
        lArm.sh.rotation.x = -0.65 + Math.sin(t * 4.2) * 0.12; lArm.elbow.rotation.x = -0.7;
        rArm.sh.rotation.x = -0.65 + Math.cos(t * 4.2) * 0.16; rArm.elbow.rotation.x = -0.7;
        upper.rotation.x = 0.12;
      } else if (o.role === 'inspect') {
        head.rotation.y = Math.sin(t * 0.6) * 0.4;
        rArm.sh.rotation.x = -0.5 + Math.sin(t * 1.1) * 0.2; rArm.elbow.rotation.x = -0.55;
      } else if (o.role === 'saw') {
        head.rotation.y = Math.sin(t * 0.9) * 0.25;
        rArm.sh.rotation.x = -0.55 + Math.sin(t * 1.6) * 0.22; rArm.elbow.rotation.x = -0.5;
        lArm.sh.rotation.x = -0.45 + Math.cos(t * 1.6) * 0.15; lArm.elbow.rotation.x = -0.45;
        const cut = (Math.sin(t * 0.9) + 1) * 0.5, [sx, sz] = rotatePoint(-0.7, 0.05, s.r);
        sawArm.visible = true;
        sawArm.position.set(s.x + sx, 1.02, s.z + sz);
        sawArm.rotation.y = THREE.MathUtils.degToRad(s.r);
        sawArm.rotation.z = 0.28 - cut * 0.26;
        sawSpark.visible = cut > 0.72 && Math.sin(t * 28) > 0;
      }
    }
    if (!state?.saw1 || state.saw1.hide) sawArm.visible = false;

    for (const w of walkers) {
      if (!w.total) continue;
      const d = ((tSec * w.speed + w.ph) % w.total + w.total) % w.total;
      const seg = w.segs.find((s) => d >= s.acc && d <= s.acc + s.len) || w.segs[0];
      const u = seg.len > 1e-6 ? (d - seg.acc) / seg.len : 0;
      const x = seg.a[0] + (seg.b[0] - seg.a[0]) * u, z = seg.a[1] + (seg.b[1] - seg.a[1]) * u;
      w.p.root.position.set(x, 0, z);
      w.p.root.rotation.y = Math.atan2(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]);

      const ph = tSec * w.speed * 5.2 + w.ph, sw = Math.sin(ph) * 0.52;
      w.p.lLeg.hip.rotation.x = sw; w.p.lLeg.knee.rotation.x = Math.max(0, -Math.cos(ph)) * 0.55;
      w.p.rLeg.hip.rotation.x = -sw; w.p.rLeg.knee.rotation.x = Math.max(0, Math.cos(ph)) * 0.55;
      w.p.upper.rotation.z = Math.sin(ph) * 0.03;

      if (w.p === carrier || w.p === cartPusher) {
        w.p.lArm.sh.rotation.x = -0.6; w.p.lArm.elbow.rotation.x = -0.75;
        w.p.rArm.sh.rotation.x = -0.6; w.p.rArm.elbow.rotation.x = -0.75;
      } else if (w.p === mopper) {
        const ms = Math.sin(tSec * 3.6);
        w.p.lArm.sh.rotation.x = -0.55 + ms * 0.14; w.p.lArm.elbow.rotation.x = -0.45;
        w.p.rArm.sh.rotation.x = -0.55 - ms * 0.14; w.p.rArm.elbow.rotation.x = -0.45;
        mop.rotation.y = ms * 0.35;
      } else {
        w.p.lArm.sh.rotation.x = -sw * 0.65; w.p.lArm.elbow.rotation.x = -0.25 - Math.max(0, sw) * 0.25;
        w.p.rArm.sh.rotation.x = sw * 0.65; w.p.rArm.elbow.rotation.x = -0.25 - Math.max(0, -sw) * 0.25;
      }
      w.p.root.position.y = Math.abs(Math.sin(ph)) * 0.025;
    }

    const distLunch = Math.hypot(doorWalker.root.position.x - 1753 * IN, doorWalker.root.position.z - 833 * IN);
    lunchDoor.rotation.y = distLunch < 1.6 ? -Math.PI * 0.45 * (1 - distLunch / 1.6) : 0;
    wrDoor.rotation.y = Math.max(0, Math.sin(tSec * 0.45)) * 0.35;

    for (const sa of seatedAnchors) {
      const s = state?.[sa.id], vis = !!s && !s.hide && !s.deleted;
      sa.p.root.visible = vis; if (!vis) continue;
      const [wx, wz] = rotatePoint(sa.lx, sa.lz, s.r);
      sa.p.root.position.set(s.x + wx, sa.y, s.z + wz);
      sa.p.root.rotation.y = THREE.MathUtils.degToRad(s.r) + sa.lr;
    }

    tr1.rArm.sh.rotation.x = -0.55 + Math.sin(tSec * 2.2) * 0.2; tr1.rArm.elbow.rotation.x = -0.55; tr1.lArm.sh.rotation.x = -0.4; tr1.lArm.elbow.rotation.x = -0.4;
    tr2.rArm.sh.rotation.x = -0.6 + Math.cos(tSec * 1.5) * 0.18; tr2.rArm.elbow.rotation.x = -0.6; tr2.head.rotation.y = Math.sin(tSec * 0.8) * 0.3;
    diner1.rArm.sh.rotation.x = -0.5 - Math.max(0, Math.sin(tSec * 1.4)) * 0.5; diner1.rArm.elbow.rotation.x = -0.7 - Math.max(0, Math.sin(tSec * 1.4)) * 0.5;
    diner2.lArm.sh.rotation.x = -0.5 - Math.max(0, Math.sin(tSec * 1.2 + 1.5)) * 0.45; diner2.lArm.elbow.rotation.x = -0.7 - Math.max(0, Math.sin(tSec * 1.2 + 1.5)) * 0.45;
    wrPerson.head.rotation.x = 0.3 + Math.sin(tSec * 0.8) * 0.06;
    rec.head.rotation.y = Math.sin(tSec * 0.7) * 0.25;
    rec.lArm.sh.rotation.x = -0.55; rec.lArm.elbow.rotation.x = -0.65 + Math.sin(tSec * 4.0) * 0.06;
    rec.rArm.sh.rotation.x = -0.55; rec.rArm.elbow.rotation.x = -0.65 + Math.cos(tSec * 4.0) * 0.06;
    mgr.lArm.sh.rotation.x = -0.55; mgr.lArm.elbow.rotation.x = -0.65; mgr.rArm.sh.rotation.x = -0.55; mgr.rArm.elbow.rotation.x = -0.65 + Math.sin(tSec * 3.0) * 0.08;
  }

  // Проверка для автотеста: ни один ходящий рабочий не пересекает станки или стены
  function checkCollisions() {
    const hits = [];
    for (const w of walkers) {
      const h = nav.hitsAny(w.p.root.position.x, w.p.root.position.z);
      if (h) hits.push({ x: +w.p.root.position.x.toFixed(2), z: +w.p.root.position.z.toFixed(2), hit: h });
    }
    return hits;
  }

  return { group, update, rebuildRoutes, checkCollisions };
}
