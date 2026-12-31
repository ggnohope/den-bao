// Plays one whole game in a real browser with real clicks, taps and drags, following the medium bot's advice.
//   node test/playthrough.mjs [width] [height] [rivals] [seed] [folder for screenshots] [teams]
// Chrome in CI has no graphics card, so drawing is paused between screenshots; the game's clock runs at full speed.
import { launch, openPage } from './browser.mjs';
import { Bots, Engine as E } from './load.mjs';

const [width = 1440, height = 900, rivals = 2, seed = 20261, shots, teams] = process.argv.slice(2);
const touch = +width < 900, browser = await launch();
const { page, errors } = await openPage(browser, { width: +width, height: +height, touch, prefs: { quality: 'low', rivals: +rivals, level: 1, teams: teams ? 1 : 0, learned: true } });

const drawing = on => page.evaluate(v => { View.opt.hold = !v; }, on);
const shoot = async name => { if (!shots) return; await drawing(true); await page.waitForTimeout(700); await page.screenshot({ path: `${shots}/${name}.png` }); await drawing(false); };
const center = id => page.evaluate(b => { const r = document.querySelector(`.tag[data-battle="${b}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
const openSea = () => page.evaluate(() => {
  const dock = document.getElementById('dock').getBoundingClientRect().top;
  for (let y = dock * .9; y > 120; y -= 12) for (let x = innerWidth * .3; x < innerWidth * .7; x += 20) if (document.elementFromPoint(x, y)?.id === 'sea') return [x, y];
});

// Turning the table and turning the phone: plates and labels stay with what they name, and leave no trail
const settled = still => page.evaluate(async still => {
  const frame = () => new Promise(r => requestAnimationFrame(r)), v = new THREE.Vector3(), wrong = [];
  for (let n = 0; n < 6; n++) {
    await frame();
    for (const box of document.querySelectorAll('.mover')) { // the box that moves holds the whole shadow and has none itself
      const a = box.getBoundingClientRect(), b = box.firstChild.getBoundingClientRect(), css = getComputedStyle(box);
      if (css.filter !== 'none' || css.boxShadow !== 'none' || b.left - a.left < 60 || a.right - b.right < 60 || b.top - a.top < 60 || a.bottom - b.bottom < 60) wrong.push('a moving box without room for its shadow');
    }
    if (!document.body.classList.contains('compact')) document.querySelectorAll('#tags .seat').forEach((el, i) => {
      const r = el.getBoundingClientRect(), f = View.opt.free, p = View.toScreen(v.copy(View.seats[i + 1].at).setY(2.35)), x = Math.max(8, Math.min(innerWidth - r.width - 8, p.x - r.width / 2)), y = Math.max(f.y - 6, Math.min(f.y + f.h - r.height, p.y - r.height / 2)), name = el.innerText.split('\n')[0];
      const buttons = [...document.querySelectorAll('#top button')].map(b => b.getBoundingClientRect()).filter(b => b.width), low = Math.max(...buttons.map(b => b.bottom));
      if (Math.abs(r.x - x) > 2 || r.y < y - 2 || r.y > Math.max(y, low + 4) + r.height * 2 + 6) wrong.push(`${name} is ${Math.round(r.x - x)}, ${Math.round(r.y - y)} px from its player`); // lower is fine: it makes room for another plate or the buttons
      if (buttons.some(b => r.right > b.left && r.left < b.right && r.top < b.bottom && r.bottom > b.top)) wrong.push(`${name} is under a button`);
    });
    const dock = document.getElementById('dock').getBoundingClientRect(); if (Math.round(dock.bottom) !== innerHeight || dock.top < innerHeight * .3 || Math.round(dock.width) !== innerWidth) wrong.push('the hand is off the screen');
  }
  const plates = still ? [...document.querySelectorAll('#tags .seat')] : [];
  plates.forEach((a, i) => { for (const b of plates.slice(0, i)) { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 6 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 6) wrong.push('two plates lie on each other'); } });
  if (still) for (const a of document.querySelectorAll('.tag')) for (const b of document.querySelectorAll('.seat, #top button')) {
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), ox = Math.min(p.right, q.right) - Math.max(p.left, q.left), oy = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (ox > 10 && oy > 10) wrong.push(`the label of battle ${a.dataset.battle} is under ${b.id || b.innerText.split('\n')[0]}`);
  }
  return [...new Set(wrong)];
}, still);
async function turn() {
  const [x, y] = await openSea(), check = async name => { const wrong = await settled(true); await shoot(name); if (wrong.length) throw new Error(`${name}: ${wrong.join(', ')}`); };
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(x + i * 22, y - i * 12); const wrong = await settled(); if (wrong.length) throw new Error('while the table turns: ' + wrong.join(', ')); }
  await page.mouse.up(); await page.waitForTimeout(900); await check('turned');
  await page.setViewportSize({ width: +height, height: +width }); await page.waitForTimeout(1500); await check('sideways');
  await page.setViewportSize({ width: +width, height: +height }); await page.waitForTimeout(1500); await check('upright');
  await page.evaluate(() => View.resetCamera()); await page.waitForTimeout(900);
}

await drawing(false);
await page.click('summary');
await page.fill('#seed', String(seed));
await page.click('#b-start');

const rand = E.rng(5), kinds = {};
let moves = 0, retries = 0;
for (;;) {
  await page.waitForFunction(() => denBao.waiting || !document.getElementById('over').hidden, null, { timeout: 120000, polling: 60 });
  if (await page.evaluate(() => !document.getElementById('over').hidden)) break;
  const s = await page.evaluate(() => JSON.parse(JSON.stringify(denBao.state)));
  if (!E.audit(s)) throw new Error('cards lost');
  const a = Bots.pick(E.view(s, 0), 1, rand);
  if (a.t === 'draw') await page.click('#b-draw');
  else {
    const label = await page.evaluate(id => [...document.querySelectorAll('.card')].find(x => x._ids.includes(id)).getAttribute('aria-label'), a.card);
    const card = page.locator(`.card[aria-label="${label}"]`).first(), corner = { position: { x: 16, y: 16 } };
    if (a.t === 'discard') { await card.click(corner); await page.click('#b-draw'); }
    else if (touch || moves % 2) { // pick the card, then the ship or the water
      await card.click(corner);
      await page.waitForTimeout(60);
      await page.mouse.click(...(a.battle ? await center(a.battle) : await openSea()));
    } else { // drag it there
      const box = await card.boundingBox(), to = a.battle ? await center(a.battle) : await openSea();
      await page.mouse.move(box.x + 16, box.y + 16);
      await page.mouse.down();
      await page.mouse.move(box.x + 21, box.y - 24);
      await page.mouse.move(...to, { steps: 4 });
      await page.mouse.up();
    }
  }
  const accepted = await page.waitForFunction(n => denBao.state.phase === 'over' || denBao.state.turns !== n || !denBao.waiting, s.turns, { timeout: 4000 }).catch(() => null);
  if (!accepted) { if (++retries > 3) throw new Error(`stuck on ${JSON.stringify(a)}: ${await page.textContent('#toast')}`); continue; }
  kinds[a.t] = (kinds[a.t] || 0) + 1;
  if (++moves % 5 === 0 && moves <= 20) await shoot(`move-${moves}`);
  if (moves === 8) { await page.waitForFunction(() => denBao.waiting || !document.getElementById('over').hidden, null, { timeout: 120000 }); await turn(); }
}
await shoot('over');

const { s, ms } = await page.evaluate(() => ({ s: JSON.parse(JSON.stringify(denBao.state)), ms: denBao.botMs }));
await browser.close();
ms.sort((x, y) => x - y);
const median = ms[ms.length >> 1];
console.log({ size: `${width}x${height}`, players: +rivals + 1, teams: !!s.teams, turns: s.turns, moves, kinds, retries, scores: E.scores(s).map(x => x.total), botTurnMs: { median, max: ms.at(-1) } });
if (!E.audit(s)) throw new Error('cards lost');
if (s.players !== +rivals + 1 || !!s.teams !== !!teams) throw new Error('the page started another kind of game');
if (median > 1500) throw new Error(`bot turns take ${median} ms, the limit is 1500`);
if (errors.length) throw new Error('the page reported errors:\n' + errors.join('\n'));
