// Runs the engine and bot scripts exactly as they are in the built page.
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
for (const id of ['engine', 'bots', 'pace']) {
  const code = html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
  vm.runInThisContext(code, { filename: id });
}
export const { Engine, Bots, Pace } = globalThis;

// Plays one bot-only game. levels: 0, 1, 2 or a function (view, rand) → action for each seat.
export function play(seed, levels, { check, teams = false } = {}) {
  const s = Engine.create({ seed, players: levels.length, teams });
  const rand = Engine.rng(seed ^ 0x5bd1e995);
  let steps = 0;
  while (s.phase !== 'over') {
    if (++steps > 2000) throw new Error('deadlock, seed ' + seed);
    Engine.begin(s);
    check?.(s);
    if (s.phase === 'begin') continue; // a partner without cards sits out
    const level = levels[s.turn], view = Engine.view(s, s.turn);
    Engine.act(s, typeof level === 'function' ? level(view, rand) : Bots.pick(view, level, rand));
    check?.(s);
  }
  return { s, steps };
}
