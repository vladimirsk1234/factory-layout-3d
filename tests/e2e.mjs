// Проверка в браузере: node tests/e2e.mjs [url] [папка для видео]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const url = process.argv[2] || pathToFileURL('index.html').href, dir = process.argv[3], size = { width: 1440, height: 810 };
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: size, acceptDownloads: true, ...(dir && { recordVideo: { dir, size } }) });
await ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div'), k = document.createElement('div');
  c.style.cssText = 'position:fixed;left:0;top:0;width:20px;height:20px;margin:-10px;border-radius:50%;background:#ef444499;border:2px solid #fff;box-shadow:0 0 4px #000;pointer-events:none;z-index:99';
  k.style.cssText = 'position:fixed;top:60px;left:50%;padding:6px 14px;border-radius:8px;background:#000c;color:#fff;font:700 18px sans-serif;pointer-events:none;z-index:99;opacity:0';
  document.body.append(c, k); addEventListener('pointermove', (e) => { c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }, true);
  let t; addEventListener('keydown', (e) => { if (!e.ctrlKey && e.key.length === 1 && e.target.matches('input')) return; k.textContent = (e.ctrlKey ? 'Ctrl+' : '') + (e.shiftKey ? 'Shift+' : '') + e.code.replace('Key', ''); k.style.opacity = 1; clearTimeout(t); t = setTimeout(() => { k.style.opacity = 0; }, 1000); }, true);
}));
const p = await ctx.newPage(), errs = [];
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const st = (id) => p.evaluate((i) => ({ ...__fmw.state[i] }), id), pos = (id) => p.evaluate((i) => __fmw.screen(i), id), wait = (t) => p.waitForTimeout(t);
const click = async (s) => { await p.hover(s); await wait(250); await p.click(s); await wait(700); };
const drag = async (id, dx, dy) => { const [x, y] = await pos(id); await p.mouse.move(x, y, { steps: 8 }); await wait(300); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 18 }); await p.mouse.up(); await wait(700); };

await p.goto(url); await p.waitForFunction(() => window.__fmw); await wait(2500);
const noRu = async (w) => assert.doesNotMatch(await p.evaluate(() => document.title + document.body.innerText + [...document.querySelectorAll('[title],[aria-label]')].map((e) => e.title + e.ariaLabel).join()), /[а-яё]/i, `${w}: английский интерфейс`);
const cam = () => p.evaluate(() => __fmw.cam.position.toArray()), all = () => p.evaluate(() => JSON.stringify(__fmw.state));
const pixel = () => p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => { __fmw.redraw(); requestAnimationFrame(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 112; const g = c.getContext('2d'); g.drawImage(__fmw.renderer.domElement, 0, 0, 200, 112); const d = g.getImageData(0, 0, 200, 112).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3; ok(s / (d.length / 4)); }); })));
assert.equal(await p.locator('#list h3').first().textContent(), 'Machines · 15'); assert.doesNotMatch(await p.locator('#list').textContent(), /LITZ/i);
assert.ok(await p.locator('.dm:visible').count() > 15, 'размеры видны сразу'); await noRu('старт');
assert.ok(await pixel() > 130, 'сцена светлая');

// Без Edit станки не двигаются, а вид вращается
const start = await all(), c0 = await cam(); await drag('l2100', -120, 40); assert.equal(await all(), start, 'без Edit станок стоит'); assert.notDeepEqual(await cam(), c0, 'вид вращается');
await click('[data-s="l2100"]'); await noRu('карточка'); assert.ok(await p.locator('[data-p="x"]').isDisabled()); assert.equal(await p.locator('[data-r]').count(), 0);
for (const k of ['KeyE', 'KeyQ', 'ArrowLeft', 'Control+KeyZ']) await p.keyboard.press(k); assert.equal(await all(), start, 'клавиши без Edit не работают');
await click('[data-a="home"]'); await click('[data-m="plan"]'); await drag('f650', -30, -14); assert.equal(await all(), start, 'на плане тоже'); await click('[data-m="orbit"]');

await click('#edit'); assert.ok(await p.evaluate(() => __fmw.editing)); await click('[data-s="l2100"]');
const a = await st('l2100'); await drag('l2100', -30, 40); const c = await st('l2100'); assert.ok(Math.hypot(c.x - a.x, c.z - a.z) > 0.3, 'в Edit станок перетаскивается');
const g1 = await p.locator('#gaps').textContent(); await click('[data-r="15"]'); assert.equal((await st('l2100')).r, 15); assert.notEqual(await p.locator('#gaps').textContent(), g1, 'размеры пересчитались');
await p.keyboard.press('KeyE'); await wait(700); assert.equal((await st('l2100')).r, 0);
await click('[data-m="plan"]'); await wait(800); const f0 = await st('f650'); await drag('f650', -30, -14); const f1 = await st('f650'); assert.ok(f0.x - f1.x > 0.5 && f0.z - f1.z > 0.2, 'станок перетаскивается на плане');
await drag('dnm6700', 100, 5); assert.ok((await p.evaluate(() => __fmw.hits)).includes('dnm6700'), 'пересечение подсвечено'); const d1 = await st('dnm6700');
await p.keyboard.press('Control+KeyZ'); await wait(700); assert.notDeepEqual(await st('dnm6700'), d1, 'отмена'); await click('[data-a="redo"]'); assert.deepEqual(await st('dnm6700'), d1, 'возврат'); await click('[data-a="undo"]');
await click('[data-u="in"]'); assert.match(await p.locator('#gaps').textContent(), /″/); await click('[data-u="mm"]');
await p.fill('[data-p="r"]', '30'); await p.keyboard.press('Enter'); await wait(500); assert.equal((await st('dnm6700')).r, 30); await p.keyboard.press('Escape');
await click('[data-s="dnm750"]'); await p.selectOption('[data-v]', 'L'); await wait(800); assert.match(await p.locator('.dims').textContent(), /4,900/); await noRu('правка');

// Сохранение: файл и браузер, затем сброс, открытие и продолжение правки
const saved = await all(); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-a="save"]')]); const file = await dl.path(); await wait(600);
await click('[data-a="reset"]'); assert.equal(await all(), start, 'сброс к чертежу'); await click('#edit'); assert.ok(!(await p.evaluate(() => __fmw.editing)));
await p.reload(); await p.waitForFunction(() => window.__fmw); await wait(2000); assert.ok(!(await p.evaluate(() => __fmw.editing)), 'после загрузки правка выключена'); assert.equal(await all(), start);
await click('[data-a="saved"]'); assert.equal(await all(), saved, 'сохранённое в браузере открывается');
await click('#edit'); await click('[data-a="reset"]'); await p.setInputFiles('#file', file); await wait(900); assert.equal(await all(), saved, 'файл открывается');
await click('[data-s="mori"]'); const m1 = await st('mori'); await p.keyboard.press('KeyQ'); await wait(400); assert.notEqual((await st('mori')).r, m1.r, 'открытую расстановку можно править');
await click('[data-a="reset"]'); await click('#edit'); await click('[data-s="hermle"]'); await wait(900); assert.match(await p.locator('#info').textContent(), /not delivered yet/); await p.keyboard.press('Escape');

// Сброс видеокарты не оставляет пустой экран
await click('[data-m="orbit"]'); await p.evaluate(() => { const x = __fmw.renderer.getContext().getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => x.restoreContext(), 300); }); await wait(2500); assert.ok(await pixel() > 130, 'сцена вернулась');
await click('[data-m="walk"]'); await p.keyboard.down('KeyW'); await wait(1500); await p.keyboard.up('KeyW'); await p.mouse.move(700, 350); await p.mouse.down(); await p.mouse.move(1000, 360, { steps: 20 }); await p.mouse.up(); await wait(900);
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
assert.deepEqual(errs, []); await ctx.close();

const m = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await m.goto(url); await m.waitForFunction(() => window.__fmw); await m.waitForTimeout(1500);
assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (process.env.SHOT) await m.screenshot({ path: process.env.SHOT.replace('.png', '-m.png') });
await b.close(); console.log('e2e: всё прошло');
