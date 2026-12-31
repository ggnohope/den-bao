// Hill-climbs the hard bot's weights against a frozen copy of the current best
import { Engine as E, Bots } from '../test/load.mjs'; import { duel } from './levels.mjs';
const rand = E.rng(7), W = Bots.W; let best = { ...W.hard }; const T0 = Date.now(), LIMIT = +process.argv[2] * 1000;
const keys = Object.keys(best).filter(k => k !== 'noise'); let round = 0;
const by = w => (v, r) => Bots.evaluate(v, w, r)[0].a;
while (Date.now() - T0 < LIMIT) {
  const cand = { ...best }; for (const k of keys) if (rand() < .4) cand[k] = +(cand[k] * Math.exp((rand() - .5) * 1.1)).toFixed(3);
  let score = 0; round++;
  for (const n of [2, 3, 4, 5]) score += duel(by(cand), by(best), n, 120, 1000 * round).margin;
  if (score > 5) { let s2 = 0; for (const n of [2, 3, 4, 5]) s2 += duel(by(cand), by(best), n, 400, 900000 + 1000 * round).margin;
    if (s2 > 1.2) { best = cand; console.log(round, s2.toFixed(2), JSON.stringify(best)); } }
}
console.log('best', JSON.stringify(best));
