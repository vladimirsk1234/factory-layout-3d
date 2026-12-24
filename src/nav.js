import { IN, bounds, overlaps, rectPoly } from './geom.js';
import { STRUCT } from './data.js';

const CELL = 0.35, MARGIN = 0.35;
const GW = Math.ceil((STRUCT.w * IN) / CELL), GH = Math.ceil((STRUCT.h * IN) / CELL);

export function createNav(staticObs) {
  const grid = new Uint8Array(GW * GH);
  const idx = (gx, gz) => gz * GW + gx;
  const toG = (v, lim) => Math.max(0, Math.min(lim - 1, Math.floor(v / CELL)));
  const toW = (g) => (g + 0.5) * CELL;

  let livePolys = [], wallBoxes = [];

  function blockRect(x0, z0, x1, z1, m = MARGIN) {
    const gx0 = toG(x0 - m, GW), gx1 = toG(x1 + m, GW);
    const gz0 = toG(z0 - m, GH), gz1 = toG(z1 + m, GH);
    for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) grid[idx(gx, gz)] = 1;
  }

  function rebuild(state, nodes) {
    grid.fill(0);
    // Вне L-образного контура здания (левый верхний вырез)
    blockRect(0, 0, 660 * IN, 540 * IN, 0);
    wallBoxes = [];
    for (const w of STRUCT.walls) {
      const r = [w[0] * IN, w[1] * IN, w[2] * IN, w[3] * IN];
      wallBoxes.push(r); blockRect(...r, 0.25);
    }
    for (const p of STRUCT.posts) {
      const r = [p[0] * IN, p[1] * IN, p[2] * IN, p[3] * IN];
      wallBoxes.push(r); blockRect(...r, 0.25);
    }
    for (const r of staticObs) { wallBoxes.push(r); blockRect(...r, 0.22); }

    livePolys = [];
    for (const id in nodes) {
      const s = state[id]; if (!s || s.hide || s.deleted) continue;
      const n = nodes[id]; if (n.it.plan) continue; // будущие станки ещё не стоят, но для маршрутов ниже учтём
      livePolys.push({ id, polys: n.polys });
      const b = bounds(n.polys);
      const gx0 = toG(b[0] - MARGIN, GW), gx1 = toG(b[2] + MARGIN, GW);
      const gz0 = toG(b[1] - MARGIN, GH), gz1 = toG(b[3] + MARGIN, GH);
      for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
        if (grid[idx(gx, gz)]) continue;
        const cx = toW(gx), cz = toW(gz);
        const box = [rectPoly([cx - MARGIN, cz - MARGIN, cx + MARGIN, cz + MARGIN])];
        if (overlaps(n.polys, box, 0)) grid[idx(gx, gz)] = 1;
      }
    }
  }

  function isFree(gx, gz) { return gx >= 0 && gx < GW && gz >= 0 && gz < GH && !grid[idx(gx, gz)]; }

  function nearestFree(wx, wz, maxSteps = 10) {
    const sx = toG(wx, GW), sz = toG(wz, GH);
    if (isFree(sx, sz)) return [wx, wz];
    let best = null, bestD = Infinity;
    for (let r = 1; r <= maxSteps; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const gx = sx + dx, gz = sz + dz;
        if (!isFree(gx, gz)) continue;
        const x = toW(gx), z = toW(gz), d = Math.hypot(x - wx, z - wz);
        if (d < bestD) { bestD = d; best = [x, z]; }
      }
      if (best) return best;
    }
    return [wx, wz];
  }

  function lineClear(ax, az, bx, bz) {
    const dist = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(dist / 0.14));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, x = ax + (bx - ax) * u, z = az + (bz - az) * u;
      if (!isFree(toG(x, GW), toG(z, GH))) return false;
    }
    return true;
  }

  const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]];

  function findPath(ax, az, bx, bz) {
    const [sx0, sz0] = nearestFree(ax, az), [ex0, ez0] = nearestFree(bx, bz);
    const sx = toG(sx0, GW), sz = toG(sz0, GH), ex = toG(ex0, GW), ez = toG(ez0, GH);
    if (sx === ex && sz === ez) return [[sx0, sz0], [ex0, ez0]];
    if (lineClear(sx0, sz0, ex0, ez0)) return [[sx0, sz0], [ex0, ez0]];

    const N = GW * GH, gScore = new Float32Array(N).fill(1e9), fScore = new Float32Array(N).fill(1e9);
    const prev = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const sId = idx(sx, sz), eId = idx(ex, ez);
    gScore[sId] = 0; fScore[sId] = Math.hypot(ex - sx, ez - sz);
    const open = [sId];

    let found = false;
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (fScore[open[i]] < fScore[open[bi]]) bi = i;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (cur === eId) { found = true; break; }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % GW, cz = (cur / GW) | 0, cg = gScore[cur];
      for (const [dx, dz, cost] of D8) {
        const nx = cx + dx, nz = cz + dz;
        if (!isFree(nx, nz)) continue;
        if (dx && dz && (!isFree(cx + dx, cz) || !isFree(cx, cz + dz))) continue;
        const nid = idx(nx, nz);
        if (closed[nid]) continue;
        const ng = cg + cost;
        if (ng < gScore[nid]) {
          prev[nid] = cur; gScore[nid] = ng; fScore[nid] = ng + Math.hypot(ex - nx, ez - nz);
          open.push(nid);
        }
      }
    }
    if (!found) return null;

    const raw = [];
    for (let c = eId; c !== -1; c = prev[c]) raw.push([toW(c % GW), toW((c / GW) | 0)]);
    raw.reverse();
    // Сглаживание с проверкой свободного луча по сетке
    const smooth = [raw[0]];
    let i = 0;
    while (i < raw.length - 1) {
      let j = raw.length - 1;
      while (j > i + 1 && !lineClear(raw[i][0], raw[i][1], raw[j][0], raw[j][1])) j--;
      smooth.push(raw[j]); i = j;
    }
    return smooth;
  }

  // Точная проверка для автотеста: не пересекает ли точка (x, z) с радиусом r ни один станок или стену
  function hitsAny(x, z, r = 0.14) {
    const me = [rectPoly([x - r, z - r, x + r, z + r])];
    for (const w of wallBoxes) if (x + r > w[0] && x - r < w[2] && z + r > w[1] && z - r < w[3]) return 'wall';
    for (const { id, polys } of livePolys) if (overlaps(polys, me, 0)) return id;
    return null;
  }

  return { rebuild, nearestFree, findPath, hitsAny };
}
