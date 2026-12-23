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
assert.equal(await p.locator('#list h3').first().textContent(), 'Станки в цехе · 15');
assert.ok(await p.locator('.dm:visible').count() > 15, 'размеры видны сразу');

const a = await st('l2100'); await drag('l2100', -30, 40); const c = await st('l2100');
assert.ok(Math.hypot(c.x - a.x, c.z - a.z) > 0.5, 'станок перетаскивается в 3D'); assert.equal(await p.locator('#info h2').textContent(), 'LYNX 2100');
const g1 = await p.locator('#gaps').textContent(); await click('[data-r="15"]'); assert.equal((await st('l2100')).r, 15); assert.notEqual(await p.locator('#gaps').textContent(), g1, 'размеры пересчитались');
await p.keyboard.press('KeyE'); await wait(700); assert.equal((await st('l2100')).r, 0);
await click('[data-m="plan"]'); await wait(800); const f0 = await st('f650'); await drag('f650', -30, -14); const f1 = await st('f650');
assert.ok(f0.x - f1.x > 0.5 && f0.z - f1.z > 0.2, 'станок перетаскивается на плане');
await drag('dnm6700', 100, 5); assert.ok((await p.evaluate(() => __fmw.hits)).includes('dnm6700'), 'пересечение подсвечено'); await wait(700);
const d1 = await st('dnm6700'); await p.keyboard.press('Control+KeyZ'); await wait(700); assert.notDeepEqual(await st('dnm6700'), d1, 'отмена работает'); assert.ok(!(await p.evaluate(() => __fmw.hits)).includes('dnm6700'));
await click('[data-u="in"]'); assert.match(await p.locator('#gaps').textContent(), /″/); await click('[data-u="mm"]');
await p.fill('[data-p="r"]', '30'); await p.keyboard.press('Enter'); await wait(500); assert.equal((await st('dnm6700')).r, 30); await p.keyboard.press('Escape'); 
await click('[data-s="dnm750"]'); await p.selectOption('[data-v]', 'L'); await wait(800); assert.match(await p.locator('.dims').textContent(), /4\s900/);

await p.reload(); await p.waitForFunction(() => window.__fmw); await wait(2000);
const f2 = await st('f650'); assert.ok(Math.abs(f2.x - f1.x) < 1e-9 && Math.abs(f2.z - f1.z) < 1e-9, 'расстановка сохранилась'); assert.equal((await st('dnm750')).v, 'L');
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-a="save"]')]); const file = await dl.path();
await click('[data-a="old"]'); assert.equal((await st('hermle')).hide, true); await click('[data-a="concrete"]');
await p.setInputFiles('#file', file); await wait(900); assert.ok(Math.abs((await st('f650')).x - f1.x) < 1e-9, 'файл открывается');
await click('[data-a="now"]'); await click('[data-m="orbit"]'); await click('[data-s="hermle"]'); await wait(1200); assert.match(await p.locator('#info').textContent(), /ещё не привезли/); await p.keyboard.press('Escape');
await click('[data-t="lock"]'); const m0 = await st('mori'); await drag('mori', 60, 30); assert.deepEqual(await st('mori'), m0, 'закрепление работает'); await click('[data-t="lock"]');
await click('[data-m="walk"]'); await p.keyboard.down('KeyW'); await wait(1500); await p.keyboard.up('KeyW'); await p.mouse.move(700, 350); await p.mouse.down(); await p.mouse.move(1000, 360, { steps: 20 }); await p.mouse.up(); await wait(900);
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
assert.deepEqual(errs, []); await ctx.close();

const m = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await m.goto(url); await m.waitForFunction(() => window.__fmw); await m.waitForTimeout(1500);
assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (process.env.SHOT) await m.screenshot({ path: process.env.SHOT.replace('.png', '-m.png') });
await b.close(); console.log('e2e: всё прошло');
