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
