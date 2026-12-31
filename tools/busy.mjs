import { Bots, Engine as E } from '../test/load.mjs';

// The busiest moment on seat 0 in a run of bot games
export function busy(players, teams = false) {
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
