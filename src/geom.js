// Чистая 2D-геометрия плана. Метры; x — вправо по плану, z — вниз по плану.
export const IN = 0.0254;

export function rectPoly([x0, z0, x1, z1]) {
  return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
}

// Поворот совпадает с three.js rotation.y: положительный угол — против часовой стрелки на плане.
export function rotatePoint(x, z, deg) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [x * c + z * s, -x * s + z * c];
}

export function transformRects(rects, { x, z, r }) {
  return rects.map((rc) => rectPoly(rc).map(([px, pz]) => {
    const [qx, qz] = rotatePoint(px, pz, r);
    return [qx + x, qz + z];
  }));
}

export function envelope(rects) {
  return [
    Math.min(...rects.map((r) => r[0])), Math.min(...rects.map((r) => r[1])),
    Math.max(...rects.map((r) => r[2])), Math.max(...rects.map((r) => r[3])),
  ];
}

export function bounds(polys) {
  const p = polys.flat();
  return [
    Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])),
    Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1])),
  ];
}

// Положение опорной точки, при котором центр габарита (с конвейером) попадает в центр контура на чертеже.
export function placeByEnvelope(rects, cx, cz, r) {
  const e = envelope(rects);
  const [ox, oz] = rotatePoint((e[0] + e[2]) / 2, (e[1] + e[3]) / 2, r);
  return { x: cx - ox, z: cz - oz, r };
}

// Поворачивает модель к углу nextDeg вокруг центра её собственного контура.
export function rotateAroundCenter(rects, { x, z, r }, nextDeg) {
  const e = envelope(rects);
  const [ox, oz] = rotatePoint((e[0] + e[2]) / 2, (e[1] + e[3]) / 2, r);
  return placeByEnvelope(rects, x + ox, z + oz, nextDeg);
}

// Глубина пересечения двух выпуклых полигонов (0 — не пересекаются), теорема о разделяющей оси.
export function penetration(A, B) {
  let depth = Infinity;
  for (const poly of [A, B]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % poly.length];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const nx = (z2 - z1) / len, nz = (x1 - x2) / len;
      const pa = A.map(([x, z]) => x * nx + z * nz), pb = B.map(([x, z]) => x * nx + z * nz);
      const o = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
      if (o <= 0) return 0;
      depth = Math.min(depth, o);
    }
  }
  return depth;
}

export function overlaps(polysA, polysB, tol = 0.01) {
  return polysA.some((a) => polysB.some((b) => penetration(a, b) > tol));
}

function rayEdge(px, pz, dx, dz, [ax, az], [bx, bz]) {
  const ex = bx - ax, ez = bz - az;
  const den = dx * ez - dz * ex;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((ax - px) * ez - (az - pz) * ex) / den;
  const u = ((ax - px) * dz - (az - pz) * dx) / den;
  return t >= -1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? Math.max(0, t) : null;
}

// Свободный зазор между A и B, если двигать A вдоль единичного вектора dir.
export function directionalGap(polysA, polysB, [dx, dz]) {
  let best = Infinity, hits = [];
  const add = (t, x, z) => {
    if (t < best - 1e-3) { best = t; hits = [[x, z]]; } else if (t <= best + 1e-3) hits.push([x, z]);
  };
  const cast = (from, to, sx, sz, flip) => {
    for (const p of from) for (const [vx, vz] of p) for (const q of to) {
      for (let i = 0; i < q.length; i++) {
        const t = rayEdge(vx, vz, sx, sz, q[i], q[(i + 1) % q.length]);
        if (t !== null) add(t, flip ? vx + sx * t : vx, flip ? vz + sz * t : vz);
      }
    }
  };
  cast(polysA, polysB, dx, dz, false);
  cast(polysB, polysA, -dx, -dz, true);
  if (!hits.length) return null;
  const lat = hits.map(([x, z]) => x * -dz + z * dx);
  const lo = lat.indexOf(Math.min(...lat)), hi = lat.indexOf(Math.max(...lat));
  const a = [(hits[lo][0] + hits[hi][0]) / 2, (hits[lo][1] + hits[hi][1]) / 2];
  return { d: best, a, b: [a[0] + dx * best, a[1] + dz * best] };
}

export const DIRS = [
  { key: 'left', v: [-1, 0], arrow: '←', name: 'left' },
  { key: 'right', v: [1, 0], arrow: '→', name: 'right' },
  { key: 'up', v: [0, -1], arrow: '↑', name: 'up' },
  { key: 'down', v: [0, 1], arrow: '↓', name: 'down' },
];

export function nearest(polys, obstacles, dir) {
  let best = null;
  for (const o of obstacles) {
    const g = directionalGap(polys, o.polys, dir);
    if (g && (!best || g.d < best.d)) best = { ...g, to: o };
  }
  return best;
}

export function fmtLen(m, unit) {
  if (unit === 'in') {
    const t = m / IN, ft = Math.floor(t / 12);
    return `${t.toFixed(1)}″` + (t >= 36 ? ` (${ft}′ ${Math.round(t - ft * 12)}″)` : '');
  }
  return `${Math.round(m * 1000).toLocaleString('en-US')} mm`;
}
