// One table: up to six seats sharing one game. No sockets here: a connection is anything with send(object), close() and open.
// The room owns the rules (src/engine.js) and the time, and sends every seat only what that player may know.
import { randomBytes, randomInt } from 'node:crypto';
import '../src/engine.js';
import '../src/bots.js';

const { Engine: E, Bots } = globalThis;

export const MIN_SEATS = 2, MAX_SEATS = 6;
export const TIMERS = [0, 20, 30, 45, 60, 90];
export const BOT_NAMES = ['Tư Lửa', 'Bảy Sóng', 'Út Mắm', 'Ba Gió', 'Tám Lưới', 'Chín Chèo', 'Năm Rạng'];
/** A player who has been disconnected this long gets their moves made for them. */
export const AWAY_MS = 15_000;
/** A host who has been away this long hands the room to the first player still here. */
export const HOST_MS = 30_000;
/** How long the table needs to show a move or a capture; clocks and bots start after it. */
const SHOW_MOVE = 700, SHOW_CAPTURE = 1900, SHOW_BOT_CAPTURE = 750;
const BOT_MS = 350, BOT_MORE_MS = 400;

const newToken = () => randomBytes(18).toString('base64url');
const clean = (name, i) => String(name ?? '').replace(/[\p{Cc}<>&"'`]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim() || `Khách ${i + 1}`;
const level = v => ([0, 1, 2].includes(v) ? v : 1);

export class Room {
  constructor(code, now = Date.now) {
    Object.assign(this, { code, now, seats: [], host: 0, settings: { timer: 45, teams: false }, game: null, chat: [], chatSeq: 0, seq: 0, lastActive: now(), clock: null, asleep: false });
  }

  get idle() { return !this.seats.some(s => this.online(s)); }
  get playing() { return !!this.game && this.game.phase !== 'over'; }
  online(s) { return !!s.conn?.open; }
  seatOf(conn) { return this.seats.findIndex(s => s.conn === conn); }

  // ── coming and going
  join(conn, name, token) {
    this.lastActive = this.now();
    let i = token ? this.seats.findIndex(s => s.token === token && s.bot === null) : -1;
    if (i >= 0 && this.seats[i].out) return this.fail(conn, 'kicked');
    if (i < 0) {
      if (this.game) return this.fail(conn, 'game_started');
      if (this.seats.length >= MAX_SEATS) return this.fail(conn, 'room_full');
      this.seats.push({ name: clean(name, this.seats.length), token: newToken(), conn: null, since: this.now(), bot: null, out: false, left: false });
      i = this.seats.length - 1;
      if (this.seats[this.host].bot !== null) this.host = i; // only computers were left: the first person back runs the room
    } else if (this.seats[i].conn && this.seats[i].conn !== conn) {
      const old = this.seats[i].conn; // the same seat opened in another tab or on another device
      this.seats[i].conn = null;
      old.send({ t: 'replaced' });
      old.close();
    }
    const seat = this.seats[i];
    seat.conn = conn;
    seat.left = false;
    conn.send({ t: 'joined', code: this.code, token: seat.token });
    if (this.asleep) this.wake();
    this.tell();
    if (this.game) this.sync(i);
  }

  leave(conn) {
    const i = this.seatOf(conn);
    if (i < 0) return;
    Object.assign(this.seats[i], { conn: null, since: this.now(), left: true });
    if (!this.game) this.remove(i);
    this.tell();
  }

  disconnect(conn) {
    const i = this.seatOf(conn);
    if (i < 0) return;
    Object.assign(this.seats[i], { conn: null, since: this.now() });
    this.tell();
  }

  remove(i) {
    this.seats.splice(i, 1);
    if (this.host === i) this.host = Math.max(0, this.seats.findIndex(s => s.bot === null));
    else if (this.host > i) this.host--;
    if (this.seats.length < MAX_SEATS) this.settings.teams = false;
  }

  // ── messages
  handle(conn, m) {
    this.lastActive = this.now();
    const i = this.seatOf(conn);
    if (i < 0) return this.fail(conn, 'not_joined');
    const isHost = i === this.host, lobby = isHost && !this.game, target = Number.isInteger(m.seat) && this.seats[m.seat] ? m.seat : -1;
    switch (m.t) {
      case 'settings':
        if (!lobby) return this.fail(conn, 'host_only');
        if (TIMERS.includes(m.timer)) this.settings.timer = m.timer;
        if (typeof m.teams === 'boolean') this.settings.teams = m.teams && this.seats.length === MAX_SEATS;
        break;
      case 'rename':
        if (!this.game) this.seats[i].name = clean(m.name, i);
        break;
      case 'addBot':
        if (!lobby) return this.fail(conn, 'host_only');
        if (this.seats.length >= MAX_SEATS) return this.fail(conn, 'room_full');
        this.seats.push({ name: BOT_NAMES.find(n => !this.seats.some(s => s.name === n)), token: newToken(), conn: null, since: 0, bot: level(m.level), out: false, left: false });
        break;
      case 'botLevel':
        if (!lobby) return this.fail(conn, 'host_only');
        if (target < 0 || this.seats[target].bot === null) return this.fail(conn, 'bad_param');
        this.seats[target].bot = level(m.level);
        break;
      case 'swap': { // who sits next to whom decides the pairs
        const other = Number.isInteger(m.with) && this.seats[m.with] ? m.with : -1;
        if (!lobby) return this.fail(conn, 'host_only');
        if (target < 0 || other < 0) return this.fail(conn, 'bad_param');
        const h = this.seats[this.host];
        [this.seats[target], this.seats[other]] = [this.seats[other], this.seats[target]];
        this.host = this.seats.indexOf(h);
        break;
      }
      case 'kick': return this.kick(conn, i, target);
      case 'start':
        if (!lobby) return this.fail(conn, 'host_only');
        if (this.seats.length < MIN_SEATS) return this.fail(conn, 'need_players');
        this.start(randomInt(1, 1_000_000));
        break;
      case 'restart':
        if (!isHost || !this.game || this.playing) return this.fail(conn, 'host_only');
        this.game = this.clock = null;
        for (let k = this.seats.length - 1; k >= 0; k--) if (this.seats[k].out || (this.seats[k].left && this.seats[k].bot === null)) this.remove(k);
        break;
      case 'act': return this.act(conn, i, m.a);
      case 'sync': if (this.game) this.sync(i); return;
      case 'chat': {
        const text = String(m.text ?? '').replace(/\p{Cc}/gu, ' ').trim().slice(0, 160);
        if (!text) return this.fail(conn, 'bad_param');
        this.chat.push({ id: ++this.chatSeq, seat: i, name: this.seats[i].name, text });
        if (this.chat.length > 60) this.chat.shift();
        break;
      }
      case 'leave': return this.leave(conn);
      default: return;
    }
    this.tell();
  }

  /** In the lobby the seat goes; in a game the seat stays and the computer plays it from then on. */
  kick(conn, i, target) {
    if (i !== this.host) return this.fail(conn, 'host_only');
    if (target < 0 || target === i || this.seats[target].out) return this.fail(conn, 'bad_param');
    const seat = this.seats[target], old = seat.conn;
    seat.conn = null;
    if (this.game) seat.out = true; else this.remove(target);
    old?.send({ t: 'kicked' });
    this.tell();
  }

  // ── the game
  start(seed) {
    this.game = E.create({ seed, players: this.seats.length, teams: this.settings.teams && this.seats.length === MAX_SEATS });
    this.asleep = false;
    this.clock = { start: this.now() + 1600 };
    this.seats.forEach((_, i) => this.sync(i));
    this.next();
  }

  /** The next player's turn begins: they collect what they have won, and their clock starts once that has been shown. */
  next() {
    const g = this.game;
    do {
      const caps = E.begin(g).map(c => ({ player: c.player, id: c.battle.id, gold: c.gold }));
      this.wind(!caps.length ? 0 : this.seats[g.turn].bot === null ? SHOW_CAPTURE : SHOW_BOT_CAPTURE);
      this.step({ kind: 'begin', caps });
    } while (g.phase === 'begin');
  }

  wind(show) {
    const start = Math.max(this.clock?.start ?? 0, this.now()) + show;
    this.clock = { start, bot: start + BOT_MS + randomInt(BOT_MORE_MS), end: this.settings.timer ? start + this.settings.timer * 1000 : Infinity };
  }

  act(conn, i, a) {
    const g = this.game;
    if (!this.playing) return this.fail(conn, 'not_started');
    if (g.turn !== i || g.phase !== 'act') return this.fail(conn, 'not_your_turn');
    if (!a || typeof a.t !== 'string' || (a.t !== 'draw' && !Number.isInteger(a.card))) return this.fail(conn, 'bad_param');
    const move = E.legal(g).find(x => x.t === a.t && x.card === (a.t === 'draw' ? undefined : a.card) && x.battle === (a.battle ?? undefined));
    if (!move) return this.fail(conn, 'bad_move');
    this.move(move);
  }

  move(a, auto = false) {
    const g = this.game, p = g.turn;
    E.act(g, a);
    this.wind(SHOW_MOVE);
    this.step({ kind: 'act', p, a, auto });
    if (g.phase === 'begin') this.next();
    else this.tell();
  }

  /** Called a few times a second: bots, people who are away or removed, time running out, a host who is gone. */
  tick() {
    const now = this.now();
    this.moveHost(now);
    if (!this.playing) return;
    if (!this.seats.some(s => this.online(s) && !s.out)) { this.asleep = true; return; } // wait rather than play to empty seats
    const g = this.game, seat = this.seats[g.turn], late = now >= this.clock.end;
    const helped = seat.bot !== null || seat.out || seat.left || (!this.online(seat) && now - seat.since > AWAY_MS);
    if (!late && !(helped && now >= this.clock.bot)) return;
    this.move(Bots.pick(E.view(g, g.turn), seat.bot ?? 1, Math.random), seat.bot === null);
  }

  /** Somebody is back at an empty table: the turn gets its full time again. */
  wake() {
    this.asleep = false;
    if (this.playing) { this.clock = null; this.wind(0); }
  }

  moveHost(now) {
    const h = this.seats[this.host];
    if (!h || (h.bot === null && !h.out && (this.online(h) || now - h.since < HOST_MS))) return;
    const i = this.seats.findIndex(s => this.online(s) && !s.out);
    if (i >= 0 && i !== this.host) { this.host = i; this.tell(); }
  }

  // ── what each page is sent
  get left() { return this.playing && this.clock.end !== Infinity ? Math.max(0, this.clock.end - this.now()) : null; }

  /** Names, seats, settings, chat. */
  tell() {
    const seats = this.seats.map(s => ({ name: s.name, online: s.bot !== null || this.online(s), bot: s.bot, out: s.out }));
    this.seats.forEach((s, i) => s.conn?.send({ t: 'room', you: i, code: this.code, host: this.host, seats, settings: this.settings, started: !!this.game, over: !!this.game && !this.playing, chat: this.chat }));
  }

  /** The whole table at once: at the start and after a reconnect. */
  sync(i) { this.seats[i].conn?.send({ t: 'sync', seq: this.seq, game: E.seen(this.game, i), timer: this.settings.timer, left: this.left }); }

  /** One thing that happened, and the table after it. A drawn card is shown to nobody but its owner (and partner), through their own view. */
  step({ kind, p, caps, a, auto }) {
    this.seq++;
    const n = this.seats.length;
    this.seats.forEach((s, i) => {
      if (!s.conn) return;
      const turn = q => (q - i + n) % n, m = { t: 'step', seq: this.seq, kind, game: E.seen(this.game, i), left: this.left };
      if (kind === 'begin') m.caps = caps.map(c => ({ ...c, player: turn(c.player) }));
      else Object.assign(m, { p: turn(p), a, auto });
      s.conn.send(m);
    });
  }

  fail(conn, code) { conn.send({ t: 'error', code }); }
}
