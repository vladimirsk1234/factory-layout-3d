import test from 'node:test';
import assert from 'node:assert/strict';
import { directionalGap, overlaps, rectPoly, rotatePoint, transformRects } from '../src/geom.js';
import { ITEMS, STRUCT, footprint, presetState } from '../src/data.js';

const IN = 0.0254;
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('поворот +90° направляет перед станка вправо по плану', () => {
  const [x, z] = rotatePoint(0, 1, 90);
  near(x, 1); near(z, 0);
});

test('зазор вдоль оси измеряется между ближайшими гранями', () => {
  const g = directionalGap([rectPoly([0, 0, 1, 1])], [rectPoly([3, 0.5, 4, 5])], [1, 0]);
  near(g.d, 2); near(g.a[1], 0.75, 1e-3);
  assert.equal(directionalGap([rectPoly([0, 0, 1, 1])], [rectPoly([3, 2, 4, 5])], [1, 0]), null);
});

test('зазор до повёрнутого станка измеряется до его угла', () => {
  const B = transformRects([[-1, -1, 1, 1]], { x: 5, z: 0, r: 45 });
  near(directionalGap([rectPoly([-1, -1, 1, 1])], B, [1, 0]).d, 4 - Math.SQRT2, 1e-6);
});

test('на доске Machine IO 15 станков, у каждого есть источник и размеры', () => {
  const m = ITEMS.filter((i) => i.io);
  assert.equal(m.length, 15);
  for (const i of m) { assert.ok(i.w && i.d && i.h && i.src.length, i.id); assert.ok(i.src.some((q) => q.u?.startsWith('https://')), i.id); if (i.mesh) assert.match(i.src[0].t, /^STEP/); }
});

const walls = [...STRUCT.walls.map((w) => w.slice(0, 4)), ...STRUCT.rooms.map((r) => r.r), ...STRUCT.posts].map((r) => [rectPoly(r.map((v) => v * IN))]);
for (const preset of ['now', 'concrete', 'old']) {
  test(`план «${preset}»: ничего не пересекается`, () => {
    const st = presetState(preset);
    const on = ITEMS.filter((i) => !st[i.id].hide).map((i) => ({ id: i.id, p: transformRects(footprint(i), st[i.id]) }));
    const bad = [];
    on.forEach((a, i) => {
      if (walls.some((w) => overlaps(a.p, w))) bad.push(`${a.id}×стена`);
      on.slice(i + 1).forEach((b) => overlaps(a.p, b.p) && bad.push(`${a.id}×${b.id}`));
    });
    assert.deepEqual(bad, []);
  });
}

test('порядок по видео: 750 → 2100 → 650 → F500 → VX500 при повороте камеры влево из центра', () => {
  const st = presetState('now'), eye = [1230 * IN, 850 * IN];
  const ang = ['dnm750', 'l2100', 'f650', 'f500', 'vx500'].map((id) => Math.atan2(st[id].x - eye[0], st[id].z - eye[1]));
  let prev = null, turn = 0;
  for (const a of ang) { if (prev !== null) { const d = ((a - prev) + 2 * Math.PI) % (2 * Math.PI); assert.ok(d < Math.PI); turn += d; } prev = a; }
  assert.ok(turn < 2 * Math.PI);
});
