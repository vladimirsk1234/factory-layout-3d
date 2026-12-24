import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds, directionalGap, overlaps, rectPoly, rotateAroundCenter, rotatePoint, transformRects } from '../src/geom.js';
import { ITEMS, STRUCT, defaultState, footprint } from '../src/data.js';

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

test('15 станков, у каждого есть источник и размеры; LITZ убран', () => {
  const m = ITEMS.filter((i) => i.io);
  assert.equal(m.length, 15);
  assert.ok(!ITEMS.some((i) => /litz/i.test(i.id + i.name))); assert.ok(!STRUCT.rooms.some((r) => r.r[0] < 660));
  for (const i of m) { assert.ok(i.w && i.d && i.h && i.src.length, i.id); if (i.mesh) assert.match(i.src[0].t, /^STEP/); }
});

test('в данных нет русского текста', () => assert.doesNotMatch(JSON.stringify([ITEMS, STRUCT]), /[а-яё]/i));

const walls = [...STRUCT.walls.map((w) => w.slice(0, 4)), ...STRUCT.rooms.map((r) => r.r), ...STRUCT.posts].map((r) => [rectPoly(r.map((v) => v * IN))]);
test('новая расстановка: ничего не пересекается', () => {
  const st = defaultState(), all = ITEMS.map((i) => ({ id: i.id, p: transformRects(footprint(i), st[i.id]) })), bad = [];
  all.forEach((a, i) => {
    if (walls.some((w) => overlaps(a.p, w))) bad.push(`${a.id}×стена`);
    all.slice(i + 1).forEach((b) => overlaps(a.p, b.p) && bad.push(`${a.id}×${b.id}`));
  });
  assert.deepEqual(bad, []);
});

test('станки стоят по новому чертежу', () => {
  // Центры контуров, снятые с чертежа, в дюймах
  const C = { p700: [101, 753], p400: [319, 817], p2600a: [541, 739], p2600b: [426, 886], p300: [263, 1040], l2100: [1094, 848], l300: [1307, 381], feeler: [1100, 477], mori: [1336, 535], dnm750: [1111, 611], vx500: [1347, 732], dnm6700: [964, 1028], f650: [1168, 1031], f500: [1359, 950], cmm: [1487, 197], hwacheon: [926, 443], saw1: [806, 108], saw2: [751, 240] };
  const st = defaultState();
  for (const id in C) {
    const b = bounds(transformRects(footprint(ITEMS.find((i) => i.id === id)), st[id])), c = [(b[0] + b[2]) / 2 / IN, (b[1] + b[3]) / 2 / IN];
    assert.ok(Math.hypot(c[0] - C[id][0], c[1] - C[id][1]) < 12, `${id}: ${c.map(Math.round)} вместо ${C[id]}`);
  }
});

test('пилы стоят под антресолью', () => {
  const st = defaultState(), deck = [rectPoly([671.7, 12, 803.7, 216].map((v) => v * IN))];
  for (const id of ['saw1', 'saw2']) assert.ok(overlaps(transformRects(footprint(ITEMS.find((i) => i.id === id)), st[id]), deck), id);
});

test('поворот вокруг центра контура не сдвигает асимметричный станок', () => {
  const st = defaultState();
  for (const id of ['l2100', 'hwacheon', 'p700']) {
    const rects = footprint(ITEMS.find((i) => i.id === id)), s0 = st[id];
    const center = (s) => { const b = bounds(transformRects(rects, s)); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
    const [cx0, cz0] = center(s0);
    for (const deg of [90, -90, 180]) {
      const [cx1, cz1] = center(rotateAroundCenter(rects, s0, s0.r + deg));
      near(cx1, cx0, 1e-6); near(cz1, cz0, 1e-6);
    }
  }
});
