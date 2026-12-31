// Takes the pictures in docs/img from the real game: npm run shots
import fs from 'node:fs';
import { launch, openPage } from '../test/browser.mjs';
import { Bots, Engine as E } from '../test/load.mjs';

const out = new URL('../docs/img/', import.meta.url).pathname;
fs.mkdirSync(out, { recursive: true });
const browser = await launch();
const save = (page, name) => page.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 82 });
const sheet = async (page, name, script) => { const data = await page.evaluate(script); fs.writeFileSync(`${out}${name}.jpg`, Buffer.from(data.split(',')[1], 'base64')); };

// The busiest moment on seat 0 in a run of bot games
function busy(players, teams = false) {
  let best;
  for (let seed = 1; seed <= 60; seed++) {
    const s = E.create({ seed, players, teams }), rand = E.rng(seed), actions = [];
    while (s.phase !== 'over') {
      E.begin(s);
      if (s.phase === 'begin') continue;
      const v = s.battles.reduce((n, b) => n + 2 + b.sides.length + (b.admiral ? 3 : 0) + b.sides.filter(x => x.captain).length * 3, 0);
      if (!s.turn && s.hands[0].length >= 6 && s.battles.length < 6 && (!best || v > best.v)) best = { v, save: { seed, players, teams, level: 1, actions: actions.slice() } };
      const a = Bots.pick(E.view(s, s.turn), 2, rand);
      actions.push(a);
      E.act(s, a);
    }
  }
  return best.save;
}

async function table(name, size, game) {
  const { page } = await openPage(browser, { ...size, prefs: { quality: 'high', auto: false } });
  if (name === 'table') { await page.waitForTimeout(1500); await save(page, 'title'); }
  await page.evaluate(g => localStorage.setItem('denbao.save', JSON.stringify(g)), game);
  await page.reload();
  await page.waitForFunction(() => window.denBao && !document.getElementById('load'), null, { timeout: 120000 });
  await page.evaluate(() => document.getElementById('b-resume').click()); // a click event, not a waiting click: high quality is slow without a graphics card
  await page.waitForFunction(() => denBao.waiting, null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  await save(page, name);
  return page;
}

// What friends see: made by hand from a room message, no server needed
async function lobby() {
  const { page } = await openPage(browser, { width: 1440, height: 900, prefs: { quality: 'high' } });
  await page.evaluate(() => { Net.on.room({ t: 'room', you: 0, code: 'K7QMA', host: 0, started: false, over: false, chat: [], settings: { timer: 45, teams: true }, seats: [['Lan'], ['Minh'], ['Khoa'], ['Tư Lửa', 1], ['Bảy Sóng', 2], ['Út Mắm', 0]].map(([name, bot = null]) => ({ name, bot, online: true, out: false })) }); document.getElementById('invite').value = 'https://den-bao.onrender.com/?room=K7QMA'; });
  await page.waitForTimeout(1500);
  await save(page, 'lobby');
  await page.close();
}

await lobby();
for (const [name, size, game] of [['pairs', { width: 1440, height: 900 }, busy(6, true)], ['phone', { width: 390, height: 844, touch: true }, busy(4)]]) await (await table(name, size, game)).close();
const page = await table('table', { width: 1440, height: 900 }, busy(4));
await page.evaluate(() => { View.opt.hold = true; });

await sheet(page, 'pieces', async () => {
  const kinds = [...[2, 3, 4, 5, 6, 7, 8].map(g => ['merchant', g, -1]), ...[0, 1, 2, 3].flatMap(c => [1, 2, 3, 4].map(v => ['pirate', v, c])), ...[0, 1, 2, 3].map(c => ['captain', 0, c]), ['admiral', 0, -1], ...[0, 1, 2, 3, 4, 5].map(p => ['face', p])];
  const w = 170, h = 178, cols = 8, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = cols * w; c.height = Math.ceil(kinds.length / cols) * h; g.fillStyle = '#26140f'; g.fillRect(0, 0, c.width, c.height);
  await Promise.all(kinds.map((k, i) => new Promise(done => View.portrait(k, 220, 230, async url => { const im = new Image(); im.src = url; await im.decode(); g.drawImage(im, (i % cols) * w + 4, Math.floor(i / cols) * h + 4, w - 8, h - 8); done(); }))));
  return c.toDataURL('image/jpeg', .86);
});
await sheet(page, 'materials', () => {
  const wood = Art.materials().woodCanvas, water = Tex.water(), mark = (g, N) => Art.emblem(g, FACTIONS[1], N / 2, N / 2, N * .56, '#fff0cf');
  const list = [['walnut table', wood], ['sailcloth', Tex.sail(FACTIONS[1].hex, FACTIONS[1].dark, mark)], ['rope', Tex.rope().color], ['bearing ring', Tex.brassBand()], ['chart', Tex.chart(768, 576)], ['parchment', Tex.paper(512, 512)], ['leather', Tex.leather()], ['gilt', Tex.gilt()], ['torn label', Tex.torn(['#d6b87c', '#f6e8c6'])], ['brass plaque', Tex.plaque(wood, false)], ['water normals', water.normal]];
  const w = 250, h = 250, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 6 * w; c.height = 2 * h; g.fillStyle = '#26140f'; g.fillRect(0, 0, c.width, c.height); g.font = '800 19px "Alegreya Sans"'; g.textAlign = 'center';
  list.forEach(([name, t], i) => { const x = (i % 6) * w, y = Math.floor(i / 6) * h, k = Math.min(t.width, t.height), s = name === 'walnut table' ? 640 : k; g.drawImage(t, 0, 0, s, s, x + 8, y + 8, w - 16, h - 44); g.fillStyle = '#f8ebcd'; g.fillText(name, x + w / 2, y + h - 13); });
  return c.toDataURL('image/jpeg', .86);
});
await browser.close();
console.log(fs.readdirSync(out).map(f => `${f} ${(fs.statSync(out + f).size / 1024).toFixed(0)} KB`).join('\n'));
