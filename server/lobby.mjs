// Routes messages to rooms and hands out short room codes.
import { randomInt } from 'node:crypto';
import { Room } from './room.mjs';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const HOUR = 3_600_000;

export class Lobby {
  constructor(now = Date.now, limit = 500) { Object.assign(this, { now, limit, rooms: new Map(), roomOf: new Map() }); }

  message(conn, m) {
    if (!m || typeof m !== 'object') return conn.send({ t: 'error', code: 'bad_message' });
    if (m.t === 'ping') return conn.send({ t: 'pong' });
    if (m.t === 'create') {
      if (this.rooms.size >= this.limit) this.sweep(0);
      if (this.rooms.size >= this.limit) return conn.send({ t: 'error', code: 'busy' });
      const room = new Room(this.newCode(), this.now);
      this.rooms.set(room.code, room);
      return this.enter(conn, room, m);
    }
    if (m.t === 'join') {
      const room = this.rooms.get(String(m.code ?? '').trim().toUpperCase());
      return room ? this.enter(conn, room, m) : conn.send({ t: 'error', code: 'no_room' });
    }
    const room = this.roomOf.get(conn);
    if (!room) return conn.send({ t: 'error', code: 'not_joined' });
    room.handle(conn, m);
    if (m.t === 'leave') this.roomOf.delete(conn);
  }

  enter(conn, room, m) {
    const old = this.roomOf.get(conn);
    if (old && old !== room) old.leave(conn);
    this.roomOf.set(conn, room);
    room.join(conn, m.name, typeof m.token === 'string' ? m.token : null);
    if (room.seatOf(conn) < 0) this.roomOf.delete(conn);
  }

  close(conn) {
    this.roomOf.get(conn)?.disconnect(conn);
    this.roomOf.delete(conn);
  }

  tick() { for (const room of this.rooms.values()) try { room.tick(); } catch (e) { console.error(`room ${room.code}:`, e); } }

  /** Empty rooms go after an hour in the lobby and a day with a game in progress. */
  sweep(grace = 1) { for (const [code, r] of this.rooms) if (r.idle && this.now() - r.lastActive > grace * (r.playing ? 24 : 1) * HOUR) this.rooms.delete(code); }

  newCode() { for (;;) { const code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); if (!this.rooms.has(code)) return code; } }
}
