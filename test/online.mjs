// Friends at one table, in real browsers against the real server:
//   npm run online                      starts a server of its own
//   BASE_URL=https://… npm run online   plays on a running one
// One makes a room, one comes by the invite link, a bot takes a chair, and they play a whole game by clicking.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { launch, openPage } from './browser.mjs';
import { Bots, Engine as E } from './load.mjs';

const shots = process.argv[2];
let server;
if (!process.env.BASE_URL) {
  server = spawn(process.execPath, [new URL('../server/index.mjs', import.meta.url).pathname], { env: { ...process.env, PORT: '8099' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(done => server.stdout.once('data', done));
  process.env.BASE_URL = 'http://localhost:8099/';
}
const browser = await launch(), quiet = p => p.page.evaluate(() => { View.opt.hold = true; }), prefs = { quality: 'low', learned: true };
const shoot = async (p, name) => { if (!shots) return; await p.page.evaluate(() => { View.opt.hold = false; }); await p.page.waitForTimeout(900); await p.page.screenshot({ path: `${shots}/${name}.png` }); await quiet(p); };
const lobbyText = p => p.page.locator('#chairs').innerText();
try {
  const host = await openPage(browser, { width: 1280, height: 800, prefs });
  await quiet(host);
  await host.page.click('#b-online');
  await host.page.fill('#nick', 'Lan <b>');
  await host.page.waitForFunction(() => !document.getElementById('b-create').disabled);
  await shoot(host, 'online');
  await host.page.click('#b-create');
  await host.page.waitForFunction(() => document.body.dataset.screen === 'lobby');
  const link = await host.page.inputValue('#invite'), code = await host.page.innerText('#room-code');
  assert.match(link, new RegExp(`\\?room=${code}$`));

  const guest = await openPage(browser, { width: 390, height: 844, touch: true, prefs, path: `?room=${code}` });
  await quiet(guest);
  assert.match(await guest.page.innerText('#invited'), new RegExp(code));
  await shoot(guest, 'invited');
  await guest.page.fill('#nick', 'Minh');
  await guest.page.waitForFunction(() => !document.getElementById('b-join').disabled);
  await guest.page.click('#b-join');
  await guest.page.waitForFunction(() => document.body.dataset.screen === 'lobby');
  await host.page.waitForFunction(() => document.getElementById('chairs').innerText.includes('Minh'));
  assert.match(await lobbyText(host), /Lan b/);
  assert.equal(await guest.page.isVisible('#b-go'), false, 'only the host can start');
  await host.page.locator('#chairs [data-do=addBot]').first().click();
  await guest.page.waitForFunction(() => document.getElementById('chairs').innerText.includes('Tư Lửa'));
  await host.page.locator('#p-timer label', { hasText: 'Thong thả' }).click();
  await guest.page.locator('#b-chat').click();
  await guest.page.locator('#phrases button').first().click();
  await host.page.waitForFunction(() => document.getElementById('unread').textContent === '1');
  await guest.page.locator('#chat [data-close]').click();
  await shoot(host, 'lobby');
  await shoot(guest, 'lobby-phone');
  await host.page.click('#b-go');

  const rand = E.rng(11), people = [host, guest], moves = new Map(people.map(p => [p, 0]));
  let reloaded = false;
  const state = p => p.page.evaluate(() => ({ s: denBao.state && JSON.parse(JSON.stringify(denBao.state)), waiting: denBao.waiting, over: !document.getElementById('over').hidden }));
  for (let idle = 0; idle < 600;) {
    const now = await Promise.all(people.map(state));
    if (now.every(x => x.over)) break;
    const i = now.findIndex(x => x.waiting && !x.over);
    if (i < 0) { idle++; await host.page.waitForTimeout(80); continue; }
    idle = 0;
    const p = people[i], { s } = now[i];
    s.hands.forEach((h, q) => q && assert.ok(h.every(c => c === null), 'a hidden card reached the page'));
    const a = Bots.pick(E.view(s, 0), 1, rand);
    if (a.t === 'draw') await p.page.click('#b-draw');
    else {
      await p.page.evaluate(id => [...document.querySelectorAll('.card')].find(x => x._ids.includes(id)).click(), a.card);
      if (a.t === 'discard') await p.page.click('#b-draw');
      else if (a.battle) await p.page.evaluate(b => document.querySelector(`.tag[data-battle="${b}"]`).click(), a.battle);
      else { const at = await p.page.evaluate(() => { const top = document.getElementById('dock').getBoundingClientRect().top; for (let y = top * .9; y > 120; y -= 10) for (let x = innerWidth * .3; x < innerWidth * .7; x += 16) if (document.elementFromPoint(x, y)?.id === 'sea') return [x, y]; }); await p.page.mouse.click(...at); }
    }
    await p.page.waitForFunction(n => denBao.state.turns !== n || denBao.state.phase === 'over' || !denBao.waiting, s.turns, { timeout: 8000 });
    moves.set(p, moves.get(p) + 1);
    if (moves.get(host) === 9 && p === host) { await shoot(host, 'table'); await shoot(guest, 'table-phone'); }
    if (!reloaded && moves.get(guest) === 6) { // the phone loses the page: the same seat is waiting
      reloaded = true;
      const before = (await state(guest)).s.hands[0].length;
      await guest.page.reload();
      await guest.page.waitForFunction(() => window.denBao?.state?.hands && document.body.dataset.screen === 'play', null, { timeout: 60000 });
      await quiet(guest);
      assert.ok(Math.abs((await state(guest)).s.hands[0].length - before) <= 1);
    }
  }
  const ends = await Promise.all(people.map(state));
  assert.ok(ends.every(x => x.over), 'the game did not end');
  const totals = ends.map(({ s }) => E.scores(s).map(r => [(r.player + s.base) % s.players, r.total]).sort((a, b) => a[0] - b[0]).join(' '));
  assert.equal(totals[0], totals[1], 'both pages count the same result');
  await shoot(host, 'result');
  assert.equal(await guest.page.isDisabled('#b-again'), true);
  await host.page.click('#b-again');
  await guest.page.waitForFunction(() => document.body.dataset.screen === 'lobby');
  await guest.page.click('#b-away');
  await host.page.waitForFunction(() => !document.getElementById('chairs').innerText.includes('Minh'));
  const errors = people.flatMap(p => p.errors);
  assert.deepEqual(errors, []);
  console.log({ code, moves: [...moves.values()], reloaded, result: totals[0] });
} finally {
  await browser.close();
  server?.kill();
}
