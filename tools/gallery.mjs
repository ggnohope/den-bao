// Takes the pictures in docs/gallery: npm run gallery [name …]
// Everything is drawn by the game's own renderer. Only the camera is moved by hand and the interface is hidden.
import fs from 'node:fs';
import { launch, openPage } from '../test/browser.mjs';
import { busy } from './busy.mjs';

const out = new URL('../docs/gallery/', import.meta.url).pathname, only = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const wanted = name => !only.length || only.includes(name);
const browser = await launch();
// twice the size, scaled down, for smooth edges
const big = { width: 1920, height: 1080, scale: 2 };
const save = (page, name) => page.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 88, scale: 'css', timeout: 180000 });

/* A battle: its gold, its owner, and per side [player, faction, ships, captain?].
   A camera looks from → to, measured from the middle of the table, or from a battle (at) or a player (seat). */
const scenes = {
  siege: {
    mark: true, lit: true, players: 5, turn: 4, from: [10, 4.2, 14], to: [-1.4, 1.95, 0], fov: 30,
    battles: [{ gold: 8, owner: 0, admiral: 1, sides: [[1, 0, [4], 1], [2, 1, [3, 1]], [3, 2, [4]], [4, 3, [3], 1]] }, { gold: 4, owner: 3, sides: [[1, 0, [2]]] }, { gold: 5, owner: 2 }],
    captured: [[7], [3, 6], [5], [2, 4], [6]],
  },
  'between-two-fires': {
    players: 4, turn: 2, from: [.9, 1.6, 7.3], to: [-.3, 1.25, 0], fov: 46,
    battles: [{ gold: 6, owner: 2, sides: [[1, 0, [4, 3], 1], [3, 1, [4, 2], 1]] }], captured: [[7], [3, 6], [5, 5], [2, 4]],
  },
  admiral: {
    players: 3, turn: 2, at: 1, from: [4.5, 2.3, 5.7], to: [-.35, 2, -1], fov: 35,
    battles: [{ gold: 7, owner: 0, admiral: 1, sides: [[1, 2, [3], 1], [2, 3, [2]]] }, { gold: 3, owner: 2 }], captured: [[8], [6], [5, 4]],
  },
  lantern: {
    players: 6, turn: 3, lit: true, seat: 3, from: [3.7, 1.5, 5.1], to: [-.25, 1.1, 0], fov: 30,
    battles: [{ gold: 5, owner: 3, sides: [[2, 1, [2]]] }, { gold: 3, owner: 1 }, { gold: 2, owner: 5, sides: [[4, 3, [1]]] }], captured: [[8], [6, 3], [7, 4], [5, 5, 4], [5, 2], [6, 3]],
  },
  'taking-the-gold': {
    players: 4, turn: 2, lit: true, at: 1, from: [2.6, 3.1, 7.6], to: [1, 1.6, -1.2], fov: 42, take: 820,
    battles: [{ gold: 8, owner: 2, sides: [[1, 0, [3]], [3, 3, [2]]] }, { gold: 4, owner: 0 }], captured: [[7], [3, 6], [5], [2, 4]],
  },
  'six-captains': {
    players: 6, teams: true, turn: 2, lit: true, from: [3, 14, 18], to: [0, -.6, .8], fov: 38,
    battles: [{ gold: 8, owner: 0, sides: [[2, 0, [4, 2], 1], [4, 2, [3]]] }, { gold: 5, owner: 1, admiral: 1, sides: [[3, 1, [4]]] }, { gold: 7, owner: 2, sides: [[0, 3, [3, 2], 1], [5, 1, [3]]] },
      { gold: 3, owner: 3, sides: [[4, 2, [2]]] }, { gold: 6, owner: 4, sides: [[1, 0, [3]], [2, 1, [2, 2], 1]] }, { gold: 4, owner: 5, sides: [[0, 3, [4]]] }], captured: [[4, 3], [6, 3], [5, 4], [5], [5, 2], [4, 2]],
  },
};

function studio() {
  const css = document.createElement('style');
  css.textContent = `body.shoot > *:not(#sea):not(#mark) { visibility: hidden !important } body.shoot::before, body.shoot::after { display: none !important }
    #mark { position: fixed; left: 92px; top: 74px; z-index: 9 } #mark h1 { font-size: 190px; padding: .1em .1em .12em; margin: 0 0 0 -.12em; line-height: 1; letter-spacing: -.015em; color: transparent; background: var(--t-gilt); background-size: 240px; -webkit-background-clip: text; background-clip: text; filter: drop-shadow(0 3px 0 #5a2f0c) drop-shadow(0 8px 14px #000c) }
    #mark p { margin: 0; font-size: 34px; font-weight: 500; color: #f8ebcd; text-shadow: 0 2px 6px #000 }`;
  document.head.append(css); document.body.classList.add('shoot');
  View.hooks.coin = View.hooks.prize = null;
  // the camera: the game sets its own on every frame, this one has the last word
  const old = THREE.Camera.prototype.updateMatrixWorld, v = a => new THREE.Vector3(...a);
  THREE.Camera.prototype.updateMatrixWorld = function (force) {
    if (window.shot && this.far === 400) { this.clearViewOffset(); this.fov = shot.fov; this.updateProjectionMatrix(); this.position.copy(v(shot.from)); this.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(this.position, v(shot.to), this.up)); }
    return old.call(this, force);
  };
  // draws exactly one frame, however long it takes
  let step = 0, done; View.hooks.frame = () => { if (step === 1) { View.opt.hold = false; step = 2; } else if (step === 2) { View.opt.hold = true; step = 0; done(); } };
  window.snap = () => new Promise(r => { done = r; step = 1; });
}
async function stage(q) {
  const s = Engine.create({ seed: 5, players: q.players, teams: !!q.teams }), used = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const take = (t, v, k) => { const c = Engine.CARDS.find(x => x.type === t && (v == null || x.value === v) && (k == null || x.color === k) && !used.includes(x.id)); if (!c) throw new Error(`the deck has no ${t} ${v ?? ''} left`); used.push(c.id); return c.id; };
  s.battles = q.battles.map((b, i) => ({ id: i + 1, ship: take('merchant', b.gold), owner: b.owner, teams: s.teams, admiral: b.admiral || 0, sides: (b.sides || []).map(([player, color, ships, captain]) => ({ player, color, captain: captain ? 1 : 0, cards: [...ships.map(v => take('pirate', v, color)), ...(captain ? [take('captain', null, color)] : [])] })) }));
  s.captured = s.captured.map((_, p) => q.captured[p].map(v => take('merchant', v))); s.turn = q.turn;
  View.opt.hold = true; View.opt.looks = null; View.opt.free = { x: 0, y: 0, w: innerWidth, h: innerHeight };
  View.show(s); View.setMode('play'); View.setActive(q.turn);
  for (const seat of View.seats) { const set = seat.lan.set; if (q.lit) seat.lan.set = (_, dt) => set.call(seat.lan, 1, dt); }
  await wait(1500);
  const o = q.at ? View.battles.get(q.at).pos : q.seat != null ? View.seats[q.seat].at : { x: 0, z: 0 }, move = ([x, y, z]) => [x + o.x, y, z + o.z];
  window.shot = { fov: q.fov, from: move(q.from), to: move(q.to) };
  if (q.mark) { const m = document.createElement('div'); m.id = 'mark'; m.innerHTML = '<h1>Đèn Bão</h1><p>A pirate card game on a captain’s table, by lantern light.</p>'; document.body.append(m); } else document.getElementById('mark')?.remove();
  if (q.take) { View.capture([{ battle: { id: 1 }, gold: q.battles[0].gold }], q.battles[0].owner, 1500, true); await wait(q.take); }
  await snap();
}
for (const [name, q] of Object.entries(scenes)) if (wanted(name)) {
  const { page, errors } = await openPage(browser, { ...big, prefs: { quality: 'high', auto: false, learned: true } });
  await page.evaluate(studio); await page.evaluate(stage, q); await save(page, name); if (errors.length) throw new Error(errors.join('\n')); await page.close();
}

/* Every card once, on the table */
if (wanted('deck')) {
  const { page } = await openPage(browser, { ...big, prefs: { quality: 'high', learned: true } });
  await page.evaluate(async () => {
    View.opt.hold = true; View.hooks.frame = null; document.body.replaceChildren(document.getElementById('sea'), ...document.querySelectorAll('body > svg'));
    const css = document.createElement('style'); css.textContent = '#deck { position: fixed; inset: 0; z-index: 9; background: radial-gradient(ellipse at 50% 42%, #0000 38%, #000a), var(--t-wood); background-size: auto, 560px; --cw: 196px; --ch: 300px } #deck .card { cursor: default; transform-origin: 50% 210%; box-shadow: inset 0 0 0 2px #ffe9bd55, 0 10px 22px #000b, 0 2px 4px #000a } #deck .no { font-size: 46px; left: 10px } #deck .no svg { width: 32px; height: 32px } #deck .art { top: 54px; left: 10px; width: calc(100% - 20px); height: calc(100% - 94px) } #deck .nm { font-size: 22px; bottom: 7px }';
    const deck = document.createElement('div'); deck.id = 'deck'; document.head.append(css); document.body.append(deck);
    const fan = (x, y, size) => { const el = document.createElement('div'); el.style.cssText = `position:absolute;left:${x - 98 * size}px;top:${y}px;scale:${size};transform-origin:0 0`; deck.append(el); return el; };
    const place = async (to, c, x, turn) => { const el = cardFace(c); el.style.left = x + 'px'; el.style.transform = `rotate(${turn}deg)`; el.querySelector('.art').src = await new Promise(r => View.portrait([c.type, c.value ?? 0, c.color ?? -1], 380, 440, r)); to.append(el); };
    const C = Engine.CARDS, one = (t, v, k) => C.find(c => c.type === t && (v == null || c.value === v) && (k == null || c.color === k));
    const ships = fan(830, 132, 1.08), admiral = fan(1610, 150, 1.08);
    for (let i = 0; i < 7; i++) await place(ships, one('merchant', 2 + i), (i - 3) * 108, (i - 3) * 3.4);
    await place(admiral, one('admiral'), 0, 5);
    for (let k = 0; k < 4; k++) { const hand = fan(240 + k * 480, 632, .9); for (let i = 0; i < 5; i++) await place(hand, i < 4 ? one('pirate', 1 + i, k) : one('captain', null, k), 0, (i - 2) * 7.6); }
  });
  await save(page, 'deck'); await page.close();
}

/* The game as it looks while playing */
const play = async (size, game, prefs = {}) => {
  const { page } = await openPage(browser, { ...size, prefs: { quality: 'high', auto: false, learned: true, ...prefs } });
  await page.evaluate(g => { View.opt.hold = true; localStorage.setItem('denbao.save', JSON.stringify(g)); }, game); await page.reload();
  await page.waitForFunction(() => window.denBao && !document.getElementById('load'), null, { timeout: 180000 });
  await page.evaluate(() => { View.opt.hold = true; document.getElementById('b-resume').click(); });
  await page.waitForFunction(() => denBao.waiting, null, { timeout: 60000 }); await page.waitForTimeout(2500);
  await one(page); return page;
};
const one = page => page.evaluate(() => new Promise(r => { const old = View.hooks.frame; let n = 0; View.hooks.frame = dt => { old(dt); if (n++ === 0) View.opt.hold = false; else { View.opt.hold = true; View.hooks.frame = old; r(); } }; }));
if (wanted('game-screen')) { const page = await play(big, busy(6, true)); await save(page, 'game-screen'); await page.close(); }
if (wanted('phones')) {
  const size = { width: 390, height: 844, scale: 2, touch: true }, shots = [];
  const phone = async page => { shots.push((await page.screenshot({ type: 'jpeg', quality: 92 })).toString('base64')); await page.close(); };
  const start = (await openPage(browser, { ...size, prefs: { quality: 'high' } })).page; await start.evaluate(() => { View.opt.hold = true; }); await start.waitForTimeout(800); await one(start); await phone(start);
  await phone(await play(size, busy(4)));
  const room = (await openPage(browser, { ...size, prefs: { quality: 'high' } })).page;
  await room.evaluate(() => { View.opt.hold = true; Net.on.room({ t: 'room', you: 0, code: 'K7QMA', host: 0, started: false, over: false, chat: [], settings: { timer: 45, teams: false }, seats: [['Lan'], ['Minh'], ['Khoa'], ['Tư Lửa', 1]].map(([name, bot = null]) => ({ name, bot, online: true, out: false })) }); document.getElementById('invite').value = 'https://den-bao.onrender.com/?room=K7QMA'; });
  await room.waitForTimeout(1200); await one(room); await phone(room);
  const { page } = await openPage(browser, { width: 1920, height: 1080, scale: 2, prefs: { quality: 'low' } });
  await page.evaluate(async shots => {
    View.opt.hold = true; View.hooks.frame = null; document.body.replaceChildren();
    const css = document.createElement('style'); css.textContent = '#phones { position: fixed; inset: 0; display: flex; justify-content: center; align-items: center; gap: 96px; background: radial-gradient(ellipse at 50% 45%, #0000 40%, #000b), var(--t-wood); background-size: auto, 560px } #phones img { width: 438px; border-radius: 46px; border: 9px solid #120a07; box-shadow: 0 0 0 2px #b9853f, 0 26px 50px #000c } #phones img:nth-child(2) { margin-top: -28px }';
    const box = document.createElement('div'); box.id = 'phones'; document.head.append(css); document.body.append(box);
    for (const s of shots) { const im = new Image(); im.src = 'data:image/jpeg;base64,' + s; await im.decode(); box.append(im); }
  }, shots);
  await save(page, 'phones'); await page.close();
}
await browser.close();
console.log(fs.readdirSync(out).map(f => `${f} ${(fs.statSync(out + f).size / 1024).toFixed(0)} KB`).join('\n'));
