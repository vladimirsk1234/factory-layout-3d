import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DIRS, IN, bounds, fmtLen, nearest, overlaps, rectPoly, rotateAroundCenter, rotatePoint, transformRects } from './geom.js';
import { CONF, ITEMS, STRUCT, byId, defaultState, footprint, specOf } from './data.js';
import { buildModel } from './models.js';
import { buildBuilding } from './building.js';
import { buildWorkers } from './workers.js';

const KEY = 'fmw-layout-v10', SAVED = 'fmw-layout-saved-v10', PREF = 'fmw-layout-prefs';
const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const small = () => innerWidth <= 820;

// ---------- Состояние ----------
const MIGRATE_SKIP = new Set(['fixshelf', 'ibarmia', 'l2100']);
function clean(raw, skip) {
  const st = defaultState();
  if (raw && typeof raw === 'object') {
    for (const it of ITEMS) {
      if (skip?.has(it.id)) continue;
      const s = raw[it.id];
      if (!s || ![s.x, s.z, s.r].every(Number.isFinite)) continue;
      const entry = { x: s.x, z: s.z, r: s.r, hide: !!s.hide, v: it.variants?.some((q) => q.k === s.v) ? s.v : it.variants?.[0].k };
      if (s.deleted) entry.deleted = true;
      if ((it.off || it.dup) && Number.isFinite(s.w) && s.w >= 200) entry.w = s.w;
      if ((it.off || it.dup) && Number.isFinite(s.d) && s.d >= 200) entry.d = s.d;
      st[it.id] = entry;
    }
    for (const [id, s] of Object.entries(raw)) {
      if (byId[id] || !s || !s.cloneOf || !byId[s.cloneOf]?.dup || ![s.x, s.z, s.r].every(Number.isFinite)) continue;
      const entry = { x: s.x, z: s.z, r: s.r, hide: !!s.hide, cloneOf: s.cloneOf, name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : `${byId[s.cloneOf].name} copy` };
      if (Number.isFinite(s.w) && s.w >= 200) entry.w = s.w;
      if (Number.isFinite(s.d) && s.d >= 200) entry.d = s.d;
      st[id] = entry;
    }
  }
  return st;
}
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
let state = clean(read(KEY));
const itemOf = (id) => byId[id] || (state[id]?.cloneOf && byId[state[id].cloneOf] ? { ...byId[state[id].cloneOf], id, name: state[id].name } : null);
const allItems = () => [...ITEMS, ...Object.keys(state).filter((id) => !byId[id]).map(itemOf).filter(Boolean)].filter((i) => !state[i.id]?.deleted);
const pref = { dims: 'all', unit: 'mm', names: true, list: !small(), over: true, workers: true, ...read(PREF) };
let mode = 'orbit', editing = false, sel = null, undo = [], redo = [];
const snap = () => JSON.stringify(state);
function commit(before) {
  if (before === snap()) return;
  undo.push(before); if (undo.length > 100) undo.shift(); redo = []; write(KEY, state); ui();
}
function restore(json) { state = clean(JSON.parse(json)); if (sel && (!state[sel] || state[sel].deleted)) sel = null; write(KEY, state); syncAll(); ui(); }

// ---------- Сцена ----------
// Кадр рисуется сразу на экран, без постобработки: её буферы HalfFloat ×4 MSAA вместе с картой теней 4096 роняли контекст WebGL
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio || 1, 1.5); renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMappingExposure = 1.08;
$('#view').append(renderer.domElement);
const BG = new THREE.Color('#e6ecf3'), BG_PLAN = new THREE.Color('#f1f5f9');
const scene = new THREE.Scene();
const C = new THREE.Vector3((STRUCT.w * IN) / 2 - 4, 0, (STRUCT.h * IN) / 2), K = 0.13;
scene.add(new THREE.HemisphereLight('#f4f7fb', '#b4aea6', 1.6));
const sun = new THREE.DirectionalLight('#fff3e2', 1.5); sun.position.set(C.x + 70 * K, 430 * K, C.z + 120 * K); sun.target.position.copy(C); sun.castShadow = true;
sun.shadow.mapSize.setScalar(2048); sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.07; sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 26, bottom: -26, near: 20, far: 100 });
const fill = new THREE.DirectionalLight('#d6e6ff', 0.35); fill.position.set(C.x - 120 * K, 260 * K, C.z - 160 * K); fill.target.position.copy(C);
scene.add(sun, sun.target, fill, fill.target);
const bld = buildBuilding(scene), workers = buildWorkers(scene, bld.staticObs);
// Привязка бетонных плит к дефолтному положению Hermle / Ibarmia
const DEF = defaultState();
for (const id in bld.slabs) {
  const p = bld.slabs[id], u = p.userData, d = DEF[id];
  u.r0 = d.r; u.ox = u.scx - d.x; u.oz = u.scz - d.z;
  u.inner.position.set(u.ox, 0.012, u.oz);
  u.rect = [[u.ox - u.hw, u.oz - u.hh, u.ox + u.hw, u.oz + u.hh]];
}
const persp = new THREE.PerspectiveCamera(46, 1, 0.25, 500), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
let cam = persp;
const orbit = new OrbitControls(persp, renderer.domElement), flat = new OrbitControls(ortho, renderer.domElement);
const FREE_MIN_POLAR = Math.PI / 2 - 1.48, FREE_MAX_POLAR = Math.PI / 2 - 0.08;
const TILTS = { free: null, low: THREE.MathUtils.degToRad(70), mid: THREE.MathUtils.degToRad(55), high: THREE.MathUtils.degToRad(35) };
let tilt = 'free', spin = false, tiltAnim = null;
orbit.minPolarAngle = FREE_MIN_POLAR; orbit.maxPolarAngle = FREE_MAX_POLAR; orbit.minDistance = 2; orbit.maxDistance = 190; orbit.zoomSpeed = 2; orbit.screenSpacePanning = false;
orbit.autoRotateSpeed = 1.6;
flat.enableRotate = false; flat.minZoom = 0.6; flat.maxZoom = 14;
flat.mouseButtons.LEFT = THREE.MOUSE.PAN; flat.touches.ONE = THREE.TOUCH.PAN;
function draw() {
  const plan = mode === 'plan';
  renderer.toneMapping = plan ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; scene.background = plan ? BG_PLAN : BG;
  renderer.render(scene, cam);
}
// dirty — нужен кадр, stale — нужно заново разложить подписи. При движении камеры подписи только сдвигаются
let dirty = true, stale = true, movedAt = 0; const redraw = () => { dirty = stale = true; }, moved = () => { dirty = true; movedAt = performance.now(); };
orbit.addEventListener('change', moved); flat.addEventListener('change', moved);
// После сброса видеокарты three.js пересоздаёт буферы сам, а тени и кадр надо запросить
let lostTimer;
renderer.domElement.addEventListener('webglcontextlost', () => { lostTimer = setTimeout(() => toast('The graphics card reset the 3D view. Reload the page'), 3000); });
renderer.domElement.addEventListener('webglcontextrestored', () => { clearTimeout(lostTimer); ratio = 1; renderer.shadowMap.needsUpdate = true; resize(); });

function home() {
  const k = Math.max(1, 1.75 / (innerWidth / innerHeight)), d = 47 * k, yaw = -0.2, pitch = 0.9;
  persp.position.set(C.x + 0.5 + d * Math.cos(pitch) * Math.sin(yaw), d * Math.sin(pitch), C.z + d * Math.cos(pitch) * Math.cos(yaw)); orbit.target.set(C.x + 0.5, 0, C.z); orbit.update();
  ortho.position.set(C.x + 4, 60, C.z); ortho.up.set(0, 0, -1); flat.target.set(C.x + 4, 0, C.z); ortho.zoom = 1; ortho.updateProjectionMatrix(); flat.update(); redraw();
}
function resize() {
  const w = innerWidth, h = innerHeight, a = w / h, ox = pref.list && !small() ? -133 : 0, oy = -Math.round($('#top').offsetHeight / 2);
  document.body.style.setProperty('--top', `${$('#top').offsetHeight + 20}px`);
  orbit.rotateSpeed = (0.0055 * h) / (2 * Math.PI); orbit.panSpeed = (0.0018 * h) / (2 * Math.tan(THREE.MathUtils.degToRad(23)));
  persp.setViewOffset(w, h, ox, oy, w, h); ortho.setViewOffset(w, h, ox, oy, w, h);
  renderer.setPixelRatio(ratio); renderer.setSize(w, h); persp.aspect = a; persp.updateProjectionMatrix();
  const hh = Math.max(17.8, small() ? 27 / a : (27 / a) * (w / (w - 270))); Object.assign(ortho, { left: -hh * a, right: hh * a, top: hh, bottom: -hh }); ortho.updateProjectionMatrix(); redraw();
}

// ---------- Станки ----------
const nodes = {};
const ringMat = { sel: new THREE.LineBasicMaterial({ color: '#1d6fe0' }), hit: new THREE.LineBasicMaterial({ color: '#dc2626' }), plan: new THREE.LineDashedMaterial({ color: '#dc2626', dashSize: 0.25, gapSize: 0.14 }) };
const fillMat = { sel: new THREE.MeshBasicMaterial({ color: '#1d6fe0', transparent: true, opacity: 0.22, depthWrite: false }), hit: new THREE.MeshBasicMaterial({ color: '#dc2626', transparent: true, opacity: 0.45, depthWrite: false }) };
function build(it) {
  const old = nodes[it.id];
  if (old) { scene.remove(old.g); old.g.traverse((o) => o.geometry?.dispose()); }
  const st = state[it.id], base = specOf(it, st.v), sx = st.w ? st.w / base.w : 1, sz = st.d ? st.d / base.d : 1;
  const spec = { ...base, w: Math.round(base.w * sx), d: Math.round(base.d * sz) };
  const rects = footprint(base).map(([a, b, c, d]) => [a * sx, b * sz, c * sx, d * sz]), g = new THREE.Group();
  const mdl = buildModel(base); mdl.scale.set(sx, 1, sz); g.add(mdl);
  const marks = new THREE.Group(), fills = [], rings = [];
  for (const [a, b, c, d] of rects) {
    const q = 0.05, pg = new THREE.PlaneGeometry(c - a + 2 * q, d - b + 2 * q); pg.rotateX(-Math.PI / 2);
    const f = new THREE.Mesh(pg, fillMat.sel); f.position.set((a + c) / 2, 0.025, (b + d) / 2); fills.push(f);
    const r = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[a - q, b - q], [c + q, b - q], [c + q, d + q], [a - q, d + q]].map(([x, z]) => new THREE.Vector3(x, 0.03, z))), ringMat.plan);
    r.computeLineDistances(); rings.push(r); marks.add(f, r);
  }
  g.add(marks); g.traverse((o) => { o.userData.id = it.id; }); scene.add(g);
  nodes[it.id] = { it, spec, rects, g, fills, rings, variant: st.v, sw: st.w, sd: st.d, polys: [] };
}
function sync(id, skipNav = false) {
  if (!state[id]) return;
  const st = state[id];
  if (!nodes[id] || nodes[id].variant !== st.v || nodes[id].sw !== st.w || nodes[id].sd !== st.d) build(itemOf(id));
  const n = nodes[id], s = state[id], vis = !s.hide && !s.deleted;
  n.g.position.set(s.x, 0, s.z); n.g.rotation.y = THREE.MathUtils.degToRad(s.r); n.g.visible = vis;
  const sl = bld.slabs[id];
  if (sl) { sl.position.set(s.x, 0, s.z); sl.rotation.y = THREE.MathUtils.degToRad(s.r - sl.userData.r0); sl.visible = vis; }
  n.polys = transformRects(n.rects, s); measureCache = null; renderer.shadowMap.needsUpdate = true;
  if (!skipNav) workers.rebuildRoutes(state, nodes);
  redraw();
}
function syncAll() {
  for (const id of Object.keys(nodes)) if (!state[id] || state[id].deleted) { scene.remove(nodes[id].g); nodes[id].g.traverse((o) => o.geometry?.dispose()); delete nodes[id]; if (bld.slabs[id]) bld.slabs[id].visible = false; }
  allItems().forEach((i) => sync(i.id, true));
  workers.rebuildRoutes(state, nodes);
}

// ---------- Расстояния ----------
const toM = (r) => [rectPoly(r.map((v) => v * IN))];
const WALLS = [...STRUCT.walls.map((w) => ({ name: 'wall', wall: 1, polys: toM(w.slice(0, 4)) })), ...STRUCT.rooms.map((r) => ({ name: r.name || 'wall', wall: 1, polys: toM(r.r) }))];
const POSTS = STRUCT.posts.map((r) => ({ name: 'post', polys: toM(r) }));
const live = () => allItems().filter((i) => !state[i.id].hide);
let measureCache = null, hits = new Set();
function gapsOf(id, dirs = DIRS) {
  const obs = live().filter((i) => i.id !== id).map((i) => ({ id: i.id, name: i.name, polys: nodes[i.id].polys })).concat(WALLS, POSTS);
  return dirs.map((d) => ({ dir: d, any: nearest(nodes[id].polys, obs, d.v), wall: nearest(nodes[id].polys, WALLS, d.v) }));
}
function measure() {
  if (measureCache) return measureCache;
  const L = live(), out = [], seen = new Set(); hits = new Set();
  L.forEach((a, i) => {
    if ([...WALLS, ...POSTS].some((w) => overlaps(nodes[a.id].polys, w.polys, 0.015))) hits.add(a.id);
    L.slice(i + 1).forEach((b) => { if (overlaps(nodes[a.id].polys, nodes[b.id].polys, 0.015)) { hits.add(a.id); hits.add(b.id); } });
  });
  const push = (g, o) => { if (g && g.d > 0.02) out.push({ ...g, ...o }); };
  if (sel && pref.dims !== 'off' && !state[sel].hide) {
    for (const g of gapsOf(sel)) {
      push(g.any, { sel: 1, wall: g.any?.to.wall }); if (g.any) seen.add([sel, g.any.to.id].sort().join('|'));
      if (g.wall && g.any && !g.any.to.wall) push(g.wall, { sel: 1, wall: 1, far: 1 });
    }
    const sl = bld.slabs[sel];
    if (sl) {
      const s = state[sel], sp = transformRects(sl.userData.rect, { x: s.x, z: s.z, r: s.r - sl.userData.r0 });
      for (const d of DIRS) push(nearest(sp, WALLS, d.v), { sel: 1, wall: 1, slab: 1 });
    }
  }
  if (pref.dims === 'all') for (const a of L) {
    if (a.eq || a.off || a.id === sel) continue;
    for (const { dir, any } of gapsOf(a.id)) {
      if (!any || any.d > 12) continue;
      const k = any.to.id ? [a.id, any.to.id].sort().join('|') : `${a.id}|${dir.key}`;
      if (seen.has(k)) continue; seen.add(k); push(any, { wall: any.to.wall });
    }
  }
  for (const id in nodes) {
    const n = nodes[id], h = hits.has(id), s = id === sel;
    n.fills.forEach((f) => { f.visible = h || s; f.material = h ? fillMat.hit : fillMat.sel; });
    n.rings.forEach((r) => { r.visible = h || s || !!n.it.plan; r.material = h ? ringMat.hit : s ? ringMat.sel : ringMat.plan; });
  }
  drawLines(out);
  return (measureCache = out);
}
const lineGroup = new THREE.Group(); scene.add(lineGroup);
const lm = { n: new THREE.MeshBasicMaterial({ color: '#2f72cf' }), w: new THREE.MeshBasicMaterial({ color: '#d07a1c' }), s: new THREE.MeshBasicMaterial({ color: '#0f4fa8', depthTest: false }), sw: new THREE.MeshBasicMaterial({ color: '#b45309', depthTest: false }), sl: new THREE.MeshBasicMaterial({ color: '#be123c', depthTest: false }) };
const bars = Object.fromEntries(Object.entries(lm).map(([k, m]) => { const o = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, 600); o.count = 0; o.frustumCulled = false; if (k[0] === 's') o.renderOrder = 5; lineGroup.add(o); return [k, o]; }));
const barM = new THREE.Matrix4();
function drawLines(list) {
  for (const k in bars) bars[k].count = 0;
  for (const m of list) {
    const o = bars[m.slab ? 'sl' : m.sel ? (m.wall ? 'sw' : 's') : m.wall ? 'w' : 'n'], th = m.slab ? 0.065 : m.sel ? 0.05 : 0.028, y = m.slab ? 0.13 : m.far ? 0.1 : 0.07, hx = Math.abs(m.b[0] - m.a[0]) > Math.abs(m.b[1] - m.a[1]);
    const add = (x, z, w, d) => { if (o.count < 600) o.setMatrixAt(o.count++, barM.makeScale(w, th * 0.6, d).setPosition(x, y, z)); };
    add((m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2, hx ? m.d : th, hx ? th : m.d);
    for (const p of [m.a, m.b]) add(p[0], p[1], hx ? th : 0.34, hx ? 0.34 : th);
  }
  for (const k in bars) bars[k].instanceMatrix.needsUpdate = true;
}

// Где отрезок o→e входит в габаритные коробки станка (0…1) или null. Намного дешевле луча по сетке
function enter(id, o, e, f = 1) {
  const s = state[id], n = nodes[id], H = (n.spec.h / 1000) * f, [ax, az] = rotatePoint(o.x - s.x, o.z - s.z, -s.r), [bx, bz] = rotatePoint(e.x - s.x, e.z - s.z, -s.r);
  let best = null;
  for (const r of n.rects) {
    let t0 = 0, t1 = 1, ok = true;
    for (const [a, b, lo, hi] of [[ax, bx, r[0], r[2]], [az, bz, r[1], r[3]], [o.y, e.y, 0, H]]) {
      const d = b - a; if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) ok = false; continue; }
      const p = (lo - a) / d, q = (hi - a) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    if (ok && t0 < t1 && (best === null || t0 < best)) best = t0;
  }
  return best;
}
function hidden(x, z) {
  if (mode === 'plan') return false;
  const e = { x, y: 0.1, z };
  return live().some((i) => { if (i.plan || OPEN.has(i.id)) return false; const t = enter(i.id, cam.position, e, 0.9); return t !== null && t < 0.995; });
}

// ---------- Подписи ----------
const pool = []; let shown = []; const v3 = new THREE.Vector3();
const proj = (x, y, z) => { const W = innerWidth, H = innerHeight; v3.set(x, y, z).project(cam); return v3.z < 1 && v3.z > -1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05 ? [(v3.x + 1) * W / 2, (1 - v3.y) * H / 2] : null; };
function place(l) {
  const p = proj(...l.at); if (l.el.hidden !== !p) l.el.hidden = !p;
  if (p) l.el.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px) translate(-50%,-50%)`;
}
function labels() {
  const list = [];
  const near = (x, z) => (mode === 'walk' ? Math.hypot(x - cam.position.x, z - cam.position.z) < 11 : true);
  for (const m of measure()) {
    const f = m.slab ? 0.35 : m.far ? 0.72 : 0.5, x = m.a[0] + (m.b[0] - m.a[0]) * f, z = m.a[1] + (m.b[1] - m.a[1]) * f, p = near(x, z) && (m.sel || !hidden(x, z)) && proj(x, 0.1, z);
    const txt = m.slab ? `SLAB ${(m.d / IN).toFixed(1)}″ · ${Math.round(m.d * 1000).toLocaleString('en-US')} mm` : fmtLen(m.d, pref.unit).replace(/ \(.*/, '');
    if (p) list.push({ p, at: [x, 0.1, z], c: m.slab ? 'lb dm slab' : `lb dm${m.wall ? ' wall' : ''}${m.sel ? ' sel' : ''}${m.d < 0.6 ? ' tight' : ''}`, t: txt, pr: m.sel ? 0 : m.wall ? 4 : 3 });
  }
  if (pref.names) for (const i of live()) {
    if (i.off && i.id !== sel) continue;
    const s = state[i.id], y = mode === 'walk' ? Math.min(2.2, i.h / 1000) : i.h / 1000 + 0.15, p = near(s.x, s.z) && proj(s.x, y, s.z), on = i.id === sel;
    if (p) list.push({ p, at: [s.x, y, s.z], c: `lb nm${i.eq ? ' eq' : ''}${i.plan ? ' plan' : ''}${on ? ' sel' : ''}`, t: i.plan ? `Planned: ${i.name}` : i.name, pr: on ? 0 : i.eq ? 5 : 2 });
  }
  // Подписи с меньшим приоритетом уступают место, чтобы текст не накладывался
  list.sort((a, b) => a.pr - b.pr); const taken = []; let n = 0; shown = [];
  for (const l of list) {
    const w = l.t.length * (l.c.includes('sel') ? 8 : 6.7) + 14, h = 20, r = [l.p[0] - w / 2, l.p[1] - h / 2, l.p[0] + w / 2, l.p[1] + h / 2];
    if (l.pr && taken.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
    taken.push(r);
    const el = (pool[n] ??= $('#labels').appendChild(document.createElement('div'))); n++;
    if (el.className !== l.c) el.className = l.c; if (el.textContent !== l.t) el.textContent = l.t;
    l.el = el; shown.push(l); place(l);
  }
  for (; n < pool.length; n++) if (!pool[n].hidden) pool[n].hidden = true;
}

// ---------- Мышь и касания ----------
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ptr = new THREE.Vector2();
const aim = (e) => { ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); ray.setFromCamera(ptr, cam); };
const pick = () => ray.intersectObjects(live().map((i) => nodes[i.id].g), true).find((h) => h.object.isMesh && h.object.visible)?.object.userData.id ?? null;
const hover = () => {
  const o = ray.ray.origin, e = ray.ray.at(300, new THREE.Vector3()); let id = null, best = 1;
  for (const i of live()) { const t = enter(i.id, o, e); if (t !== null && t < best) { best = t; id = i.id; } }
  return id;
};
const hitGround = (y) => { ground.constant = -y; return ray.ray.intersectPlane(ground, new THREE.Vector3()); };
let drag = null, look = null; const fingers = new Set(), el = renderer.domElement;
const ctl = () => (mode === 'plan' ? flat : orbit);
el.addEventListener('pointerdown', (e) => {
  fingers.add(e.pointerId);
  if (fingers.size > 1) { if (drag?.moved) { state = JSON.parse(drag.before); sync(drag.id); } drag = null; if (mode !== 'walk') ctl().enabled = true; return; }
  if (e.button !== 0) return;
  aim(e); const id = pick();
  if (mode === 'walk') { look = { x: e.clientX, y: e.clientY, id, moved: 0 }; el.setPointerCapture(e.pointerId); return; }
  drag = { id, sx: e.clientX, sy: e.clientY, moved: false, before: snap() };
  if (id && editing && !itemOf(id).lock) {
    // Плоскость на высоте захвата, чтобы станок не «убегал» из-под курсора
    const h = mode !== 'plan' && ray.intersectObject(nodes[id].g, true).find((q) => q.object.isMesh), p = mode === 'plan' ? hitGround(0) : h.point;
    Object.assign(drag, { move: true, y: mode === 'plan' ? 0 : p.y, ox: state[id].x - p.x, oz: state[id].z - p.z });
    ctl().enabled = false; el.setPointerCapture(e.pointerId);
  }
}, { capture: true });
el.addEventListener('pointermove', (e) => {
  if (look) {
    const dx = e.clientX - look.x, dy = e.clientY - look.y; look.moved += Math.abs(dx) + Math.abs(dy); look.x = e.clientX; look.y = e.clientY;
    walk.yaw += dx * 0.005; walk.pitch = Math.max(-0.8, Math.min(0.8, walk.pitch - dy * 0.004)); moved(); return;
  }
  if (!drag) { if (e.pointerType === 'mouse' && !e.buttons && mode !== 'walk') { aim(e); const id = hover(); el.style.cursor = id ? (editing && !itemOf(id).lock ? 'grab' : 'pointer') : ''; } return; }
  if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) { if (!drag.moved && drag.move && sel !== drag.id) select(drag.id); drag.moved = true; }
  if (!drag.move || !drag.moved) return;
  aim(e); const p = hitGround(drag.y); if (!p) return;
  const s = state[drag.id], q = (v) => Math.round(v / IN) * IN;
  s.x = Math.max(0, Math.min(STRUCT.w * IN, e.altKey ? p.x + drag.ox : q(p.x + drag.ox))); s.z = Math.max(0, Math.min(STRUCT.h * IN, e.altKey ? p.z + drag.oz : q(p.z + drag.oz)));
  el.style.cursor = 'grabbing'; sync(drag.id); infoLive();
});
const up = (e) => {
  fingers.delete(e.pointerId);
  if (look) { if (look.moved < 5) select(look.id); look = null; return; }
  if (!drag) return; const d = drag; drag = null; ctl().enabled = true; el.style.cursor = '';
  if (!d.moved) select(d.id); else if (d.move) commit(d.before);
};
el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

// ---------- Прогулка ----------
const walk = { x: 24, z: 21.9, yaw: 0.75, pitch: -0.1 }, keys = new Set();
const OPEN = new Set(['mezz', 'crane', 'cmm']);
const inside = (x, z) => { const me = [rectPoly([x - 0.25, z - 0.25, x + 0.25, z + 0.25])]; return live().some((i) => !i.plan && !OPEN.has(i.id) && overlaps(nodes[i.id].polys, me, 0)); };
// Сквозь станки не проходим, а вдоль них скользим. Если станок поставили прямо на человека, выйти можно
function step(dx, dz) {
  const stuck = inside(walk.x, walk.z);
  if (stuck || !inside(walk.x + dx, walk.z)) walk.x += dx;
  if (stuck || !inside(walk.x, walk.z + dz)) walk.z += dz;
}
function setTilt(k) {
  if (k !== 'free' && mode !== 'orbit') setMode('orbit', true);
  tilt = k;
  const tp = TILTS[k];
  if (tp == null) {
    tiltAnim = null;
    orbit.minPolarAngle = FREE_MIN_POLAR; orbit.maxPolarAngle = FREE_MAX_POLAR;
  } else {
    const sph = new THREE.Spherical().setFromVector3(persp.position.clone().sub(orbit.target));
    orbit.minPolarAngle = Math.min(sph.phi, tp); orbit.maxPolarAngle = Math.max(sph.phi, tp);
    tiltAnim = { from: sph.phi, to: tp, t0: performance.now(), dur: 320 };
  }
  ui(); redraw();
}
function toggleSpin() {
  if (mode !== 'orbit') setMode('orbit', true);
  spin = !spin; orbit.autoRotate = spin; ui(); redraw();
}
function setMode(m, keepTilt = false) {
  mode = m; cam = m === 'plan' ? ortho : persp; orbit.enabled = m === 'orbit'; flat.enabled = m === 'plan';
  $('#pad').hidden = m !== 'walk'; keys.clear();
  if (m !== 'orbit' || !keepTilt) {
    if (m !== 'orbit') { tilt = 'free'; tiltAnim = null; spin = false; orbit.autoRotate = false; orbit.minPolarAngle = FREE_MIN_POLAR; orbit.maxPolarAngle = FREE_MAX_POLAR; }
    if (m === 'orbit' && !keepTilt) home();
  }
  if (m === 'walk') toast(matchMedia('(pointer:coarse)').matches ? 'Drag to look around, use the arrows below to walk' : 'WASD or arrow keys to walk, drag to look around'); ui(); redraw();
}
function zoom(f) {
  if (mode === 'walk') { const q = f < 1 ? 0.6 : -0.6; for (let i = 0; i < 2; i++) step(Math.sin(walk.yaw) * q, -Math.cos(walk.yaw) * q); }
  else if (mode === 'plan') { ortho.zoom = Math.max(0.6, Math.min(14, ortho.zoom / f)); ortho.updateProjectionMatrix(); flat.update(); }
  else { persp.position.sub(orbit.target).multiplyScalar(f).add(orbit.target); orbit.update(); }
  redraw();
}

// ---------- Правки ----------
function edit(id, fn) { if (!editing) return; if (itemOf(id)?.lock) { toast('This room is fixed'); return; } const b = snap(); fn(state[id]); sync(id); commit(b); }
function duplicate(id) {
  const it = itemOf(id), s = state[id];
  if (!editing || !it?.dup || !s) return;
  const b = snap(), base = s.cloneOf || id, prefId = base.replace(/\d+$/, ''), baseName = it.name.replace(/ \d+$/, '');
  let n = 2; while (state[`${prefId}${n}`]) n++;
  const nid = `${prefId}${n}`, [dx, dz] = rotatePoint(0, 1.0, s.r);
  const nx = Math.max(0.5, Math.min(STRUCT.w * IN - 0.5, s.x + dx));
  const nz = Math.max(0.5, Math.min(STRUCT.h * IN - 0.5, s.z + (s.z + dz > STRUCT.h * IN - 0.6 ? -dz : dz)));
  const nm = `${baseName} ${n}`;
  state[nid] = { x: nx, z: nz, r: s.r, hide: false, cloneOf: base, name: nm };
  sync(nid); sel = nid; commit(b); toast(`Added ${nm}`);
}
function setEditing(v) {
  if (drag?.moved && drag.move) { commit(drag.before); drag = null; ctl().enabled = true; }
  editing = v; document.body.classList.toggle('editing', v); if (v && mode === 'walk') setMode('orbit'); ui(); resize();
  toast(v ? 'Edit mode: drag machines to move them, Q / E to rotate' : 'Edit mode is off. Machines are locked');
}
// Заменяет расстановку целиком; отменяется одним шагом
function removeItem(id) {
  const it = itemOf(id), s = state[id];
  if (!editing || !it || !s || it.lock) return;
  const b = snap(), nm = it.name;
  if (s.cloneOf) delete state[id];
  else state[id].deleted = true;
  if (nodes[id]) { scene.remove(nodes[id].g); nodes[id].g.traverse((o) => o.geometry?.dispose()); delete nodes[id]; }
  if (bld.slabs[id]) bld.slabs[id].visible = false;
  sel = null; measureCache = null; renderer.shadowMap.needsUpdate = true;
  workers.rebuildRoutes(state, nodes);
  commit(b); redraw(); toast(`Deleted ${nm}`);
}
function replace(next, msg) { const b = snap(); state = clean(next); if (sel && (!state[sel] || state[sel].deleted)) sel = null; syncAll(); commit(b); toast(msg); }
const norm = (r) => { r = ((r % 360) + 360) % 360; return r > 180 ? r - 360 : r; };
const turn = (id, s, deg) => Object.assign(s, rotateAroundCenter(nodes[id].rects, s, norm(deg)));
const rotate = (id, d) => edit(id, (s) => { turn(id, s, s.r + d); });
function select(id) { sel = id; measureCache = null; redraw(); ui(); }
let tt; function toast(t) { const o = $('#toast'); o.textContent = t; o.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => o.classList.remove('on'), 3200); }

// ---------- Интерфейс ----------
function listUI() {
  const sec = [['Machines', (i) => i.io], ['Planned machines', (i) => i.plan], ['Areas and equipment', (i) => i.eq], ['Office & Reception', (i) => i.off]];
  const items = allItems();
  $('#list').innerHTML = sec.map(([t, f]) => { const a = items.filter(f); return `<h3>${t} · ${a.length}</h3>` + a.map((i) => `<div class="it${i.id === sel ? ' sel' : ''}${state[i.id].hide ? ' off' : ''}"><button data-s="${i.id}" title="${esc(i.model)}"><span class="dot" style="background:${CONF[i.conf].c}"></span>${esc(i.name)}</button><button class="eye" data-h="${i.id}">${state[i.id].hide ? 'show' : 'hide'}</button></div>`).join(''); }).join('');
}
const L = (mm) => fmtLen(mm / 1000, pref.unit).replace(/ \(.*/, '');
function gapRows(id) {
  return gapsOf(id).map(({ dir, any, wall }) => `<tr><td title="${dir.name} on the plan">${dir.arrow}</td><td>${any ? `<b>${fmtLen(any.d, pref.unit)}</b><br>${esc(any.to.name)}` : '—'}</td><td>${wall ? fmtLen(wall.d, pref.unit) : '—'}</td></tr>`).join('');
}
function slabWallRows(id) {
  const sl = bld.slabs[id]; if (!sl) return '';
  const s = state[id], polys = transformRects(sl.userData.rect, { x: s.x, z: s.z, r: s.r - sl.userData.r0 });
  const names = { left: 'West', right: 'East', up: 'North', down: 'South' };
  return DIRS.map((d) => {
    const w = nearest(polys, WALLS, d.v);
    const txt = w ? `${(w.d / IN).toFixed(1)}″ (${Math.round(w.d * 1000).toLocaleString('en-US')} mm)` : '—';
    return `<tr><td>${d.arrow} ${names[d.key]}</td><td><b>${txt}</b></td></tr>`;
  }).join('');
}
const cornerOf = (id) => { const b = bounds(nodes[id].polys); return [b[0], b[1]]; };
const inUnit = (m) => (pref.unit === 'in' ? (m / IN).toFixed(1) : Math.round(m * 1000));
function infoUI() {
  const o = $('#info'); o.hidden = !sel; document.body.classList.toggle('has-info', !!sel); if (!sel) return;
  const i = itemOf(sel), n = nodes[sel], s = n.spec, st = state[sel], e = CONF[i.conf], [x, z] = cornerOf(sel), lk = i.lock, dis = editing ? '' : ' disabled';
  o.innerHTML = `<button class="x" data-a="close" aria-label="Close">×</button><h2>${esc(i.name)}</h2><p>${esc(s.model)} · ${esc(i.type)}</p>
  ${editing && !lk ? `<div class="rot-box"><div class="rot"><button data-r="90" aria-label="Rotate 90° left">↺ 90° Left</button><button data-r="180" aria-label="Rotate 180°">↻ 180°</button><button data-r="-90" aria-label="Rotate 90° right">↻ 90° Right</button></div><div class="rot-fine"><button data-r="15" aria-label="Rotate 15° left">↺ 15°</button><button data-r="-15" aria-label="Rotate 15° right">↻ 15°</button></div><div class="act-row">${i.dup ? '<button data-a="dup" class="dup-btn">Duplicate</button>' : ''}<button data-a="del" class="del-btn" aria-label="Delete item">Delete</button></div></div>` : ''}
  <span class="tag" style="background:${e.c}" title="${e.d}">size: ${e.t}</span>${i.plan ? '<span class="tag" style="background:#dc2626">space cleared, machine not delivered yet</span>' : ''}
  <div class="dims"><div><small>Length</small><b>${L(s.w)}</b></div><div><small>Depth</small><b>${L(s.d)}</b></div><div><small>Height</small><b>${L(s.h)}</b></div></div>
  ${editing && (i.off || i.dup) ? `<h4>Resize (mm)</h4><div class="ctl"><label>Length, mm<input data-sz="w" type="number" step="50" min="200" max="8000" value="${s.w}"></label><label>Depth, mm<input data-sz="d" type="number" step="50" min="200" max="8000" value="${s.d}"></label></div>` : ''}
  ${s.conv ? `<p>The conveyor adds ${L(s.conv.len)} to the length.</p>` : ''}${i.ls ? `<p>Outline on the drawing: ${L(i.ls[0])} × ${L(i.ls[1])}.</p>` : ''}${i.note ? `<p>${esc(i.note)}</p>` : ''}
  ${i.variants ? `<h4>Model variant</h4><select data-v${dis}>${i.variants.map((v) => `<option value="${v.k}"${v.k === st.v ? ' selected' : ''}>${esc(v.t)}</option>`).join('')}</select>` : ''}
  ${lk ? '' : `<h4>Position and rotation</h4><div class="ctl"><label>from left edge, ${pref.unit === 'in' ? 'in' : 'mm'}<input data-p="x" type="number"${dis} value="${inUnit(x)}"></label><label>from top edge, ${pref.unit === 'in' ? 'in' : 'mm'}<input data-p="z" type="number"${dis} value="${inUnit(z)}"></label><label>angle, °<br><input data-p="r" type="number" step="5"${dis} value="${+st.r.toFixed(1)}"></label></div>
  ${editing ? '' : '<p>Press Edit to move or rotate.</p>'}`}
  ${bld.slabs[sel] ? `<h4>Concrete slab to walls (pour layout)</h4><table><tbody id="slab-gaps">${slabWallRows(sel)}</tbody></table>` : ''}
  <h4>Clearances on the plan</h4><table><thead><tr><th></th><th>to nearest</th><th>to wall</th></tr></thead><tbody id="gaps">${gapRows(sel)}</tbody></table>
  ${i.ask ? `<div class="ask"><b>To confirm:</b> ${esc(i.ask)}</div>` : ''}
  ${i.src.length ? `<h4>Size sources</h4><ul>${i.src.map((q) => `<li>${q.u ? `<a href="${esc(q.u)}" target="_blank" rel="noopener">${esc(q.t)}</a>` : esc(q.t)}</li>`).join('')}</ul>` : ''}`;
}
function infoLive() { if (!sel) return; const [x, z] = cornerOf(sel), g = $('#gaps'); if (g) g.innerHTML = gapRows(sel); const sg = $('#slab-gaps'); if (sg) sg.innerHTML = slabWallRows(sel); const a = $('[data-p=x]'), b = $('[data-p=z]'), r = $('[data-p=r]'); if (a) a.value = inUnit(x); if (b) b.value = inUnit(z); if (r) r.value = +state[sel].r.toFixed(1); }
function ui() {
  $$('[data-d]').forEach((b) => b.classList.toggle('on', b.dataset.d === pref.dims)); $$('[data-u]').forEach((b) => b.classList.toggle('on', b.dataset.u === pref.unit)); $$('[data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === mode));
  $$('[data-tilt]').forEach((b) => b.classList.toggle('on', mode === 'orbit' && b.dataset.tilt === tilt));
  const sb = $('#spin'); if (sb) { sb.classList.toggle('on', spin); sb.setAttribute('aria-pressed', spin); }
  $$('[data-t]').forEach((b) => { b.classList.toggle('on', !!pref[b.dataset.t]); b.setAttribute('aria-pressed', !!pref[b.dataset.t]); });
  const eb = $('#edit'); eb.textContent = editing ? 'Done' : 'Edit'; eb.setAttribute('aria-pressed', editing); $('#tools').hidden = !editing; $('[data-a=saved]').disabled = !read(SAVED);
  $('[data-a=undo]').disabled = !undo.length; $('[data-a=redo]').disabled = !redo.length;
  $('#list').hidden = !pref.list || (small() && !!sel); listUI(); infoUI(); redraw();
}
const setPref = (k, v) => { pref[k] = v; if (k === 'list') resize(); write(PREF, pref); measureCache = null; ui(); };
const ACT = {
  in: () => zoom(0.8), out: () => zoom(1.25), home: () => (mode === 'walk' ? setMode('orbit') : home()), close: () => select(null), edit: () => setEditing(!editing), reset: () => replace(null, 'Layout reset to the drawing'), dup: () => duplicate(sel), del: () => removeItem(sel), spin: () => toggleSpin(),
  undo: () => { if (editing && undo.length) { redo.push(snap()); restore(undo.pop()); } }, redo: () => { if (editing && redo.length) { undo.push(snap()); restore(redo.pop()); } },
  save: () => {
    const kept = write(SAVED, state), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'fmw-layout', v: 10, items: state }, null, 1)], { type: 'application/json' })); a.download = 'fmw-layout.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    ui(); toast(kept ? 'Saved in this browser and as fmw-layout.json' : 'Saved as fmw-layout.json. This browser does not allow storage');
  },
  saved: () => { const q = read(SAVED); if (q) replace(q, 'Saved arrangement opened. Press Edit to change it'); },
  load: () => $('#file').click(),
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.a) ACT[d.a](); else if (d.tilt) setTilt(d.tilt); else if (d.d) setPref('dims', d.d); else if (d.u) setPref('unit', d.u); else if (d.m) setMode(d.m); else if (d.t) setPref(d.t, !pref[d.t]);
  else if (d.r) rotate(sel, +d.r); else if (d.h) { const c = snap(); state[d.h].hide = !state[d.h].hide; if (sel === d.h) sel = null; sync(d.h); commit(c); }
  else if (d.s) { select(d.s); if (state[d.s].hide) return; const p = state[d.s]; if (mode === 'orbit') { const o = new THREE.Vector3(p.x, 0.5, p.z).sub(orbit.target); orbit.target.add(o); persp.position.add(o); orbit.update(); } else if (mode === 'plan') { ortho.position.x = flat.target.x = p.x; ortho.position.z = flat.target.z = p.z; flat.update(); } redraw(); }
});
$('#info').addEventListener('change', (e) => {
  const t = e.target; if (!editing) return; if (t.matches('[data-v]')) { const b = snap(); state[sel].v = t.value; sync(sel); commit(b); return; }
  if (t.dataset.sz) { const v = Math.round(parseFloat(t.value)); if (Number.isFinite(v)) edit(sel, (s) => { s[t.dataset.sz] = Math.max(200, Math.min(8000, v)); }); infoUI(); return; }
  const k = t.dataset.p, v = parseFloat(t.value); if (!k || !Number.isFinite(v)) { infoUI(); return; }
  edit(sel, (s) => { if (k === 'r') turn(sel, s, v); else { const c = cornerOf(sel)[k === 'x' ? 0 : 1]; s[k] = Math.max(0, Math.min((k === 'x' ? STRUCT.w : STRUCT.h) * IN, s[k] + (pref.unit === 'in' ? v * IN : v / 1000) - c)); } }); infoLive();
});
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const j = JSON.parse(await f.text()); if (j.app !== 'fmw-layout') throw 0; replace(j.items, 'Arrangement opened. Press Edit to change it'); } catch { toast('This file does not fit. Choose a file saved by this app'); }
});
addEventListener('keydown', (e) => {
  if (e.target.matches('input,select')) return;
  if ((e.ctrlKey || e.metaKey) && ['KeyZ', 'KeyY'].includes(e.code)) { e.preventDefault(); ACT[e.code === 'KeyY' || e.shiftKey ? 'redo' : 'undo'](); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Escape') { select(null); return; }
  if (mode === 'walk') { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); redraw(); return; }
  if (!sel || !editing) return; const st = (e.shiftKey ? 10 : 1) * IN, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.code];
  if (mv) { e.preventDefault(); edit(sel, (s) => { s.x += mv[0]; s.z += mv[1]; }); } else if (e.code === 'KeyQ') rotate(sel, e.shiftKey ? 90 : 15); else if (e.code === 'KeyE') rotate(sel, e.shiftKey ? -90 : -15); else if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); removeItem(sel); }
});
$$('#pad button').forEach((b) => { b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); keys.add(b.dataset.k); redraw(); }; b.onpointerup = b.onpointercancel = () => keys.delete(b.dataset.k); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); addEventListener('resize', () => { resize(); ui(); });

// ---------- Цикл: кадр рисуется только при изменениях ----------
let last = 0, laidAt = 0, slow = 0, frames = 0, animAt = 0;
renderer.setAnimationLoop((t) => {
  const raw = t - last, dt = Math.min(0.05, raw / 1000); last = t;
  if (mode === 'walk') {
    const has = (...k) => (k.some((q) => keys.has(q)) ? 1 : 0), f = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown'), r = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft');
    if (f || r) { const v = 1.9 * dt * (has('ShiftLeft', 'ShiftRight') ? 2.5 : 1); step((Math.sin(walk.yaw) * f + Math.cos(walk.yaw) * r) * v, (-Math.cos(walk.yaw) * f + Math.sin(walk.yaw) * r) * v); moved(); }
    walk.x = Math.max(0.6, Math.min(39.7, walk.x)); walk.z = Math.max(walk.x < 17.3 ? 14.4 : 0.6, Math.min(28.3, walk.z));
    persp.position.set(walk.x, 1.63, walk.z); persp.lookAt(walk.x + Math.sin(walk.yaw) * Math.cos(walk.pitch), 1.63 + Math.sin(walk.pitch), walk.z - Math.cos(walk.yaw) * Math.cos(walk.pitch));
  }
  if (mode === 'orbit' && tiltAnim) {
    const u = Math.min(1, (performance.now() - tiltAnim.t0) / tiltAnim.dur), e = 1 - (1 - u) ** 3;
    const sph = new THREE.Spherical().setFromVector3(persp.position.clone().sub(orbit.target));
    sph.phi = tiltAnim.from + (tiltAnim.to - tiltAnim.from) * e;
    persp.position.copy(orbit.target).add(new THREE.Vector3().setFromSpherical(sph));
    if (u >= 1) { orbit.minPolarAngle = orbit.maxPolarAngle = tiltAnim.to; tiltAnim = null; }
    orbit.update(); moved();
  }
  if (mode === 'orbit' && spin && !fingers.size) {
    const sph = new THREE.Spherical().setFromVector3(persp.position.clone().sub(orbit.target));
    sph.theta += dt * 0.28;
    persp.position.copy(orbit.target).add(new THREE.Vector3().setFromSpherical(sph));
    orbit.update(); moved();
  }
  const now = performance.now(), moving = now - movedAt < 160;
  const showW = pref.workers && mode !== 'plan';
  workers.group.visible = showW;
  if (showW && (dirty || now - animAt >= 40)) { workers.update(t / 1000, state); animAt = now; dirty = true; }
  if (movedAt && (!moving || (mode === 'walk' && now - laidAt > 300))) { if (!moving) movedAt = 0; dirty = stale = true; }
  if (!dirty) { slow = frames = 0; return; } dirty = false;
  bld.cutaway(cam.position, mode); bld.over.visible = pref.over && (mode === 'walk' || (mode === 'orbit' && cam.position.distanceTo(orbit.target) > 22)); measure(); draw();
  if (stale) { stale = false; laidAt = now; labels(); } else if (moving) shown.forEach(place);
  // Если видеокарта не успевает, один-два раза снижаем чёткость вместо рывков
  if (moving) { slow += raw; if (++frames === 24) { if (slow / 24 > 30 && ratio > 0.75) { ratio = Math.max(0.75, ratio * 0.75); resize(); } slow = frames = 0; } }
});
syncAll(); resize(); home(); ui();
// Точка входа для автоматических проверок
window.__fmw = { view: (x, z, h, dx, dz) => { orbit.target.set(x, 1, z); persp.position.set(x + dx, h, z + dz); orbit.update(); }, get state() { return state; }, nodes, workers, select, setMode, measure, redraw, get editing() { return editing; }, get cam() { return cam; }, orbit, get hits() { measure(); return [...hits]; }, renderer, THREE, screen: (id) => { const s = state[id], v = new THREE.Vector3(s.x, mode === 'plan' ? 0 : itemOf(id).h / 2000, s.z).project(cam); return [(v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2]; } };
