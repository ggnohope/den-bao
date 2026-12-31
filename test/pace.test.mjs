import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pace } from './load.mjs';

const PIXELS = [4, 2.25, 1.32, 1, .64]; // the five quality levels of src/view.js
// Runs `seconds` of frames; cost(level) is what one frame takes in ms, screens wait for the next 60 Hz tick
function run(cost, seconds = 60, start = 0) {
  const p = Pace.create(4), seen = new Set([start]);
  let level = start;
  for (let t = 0; t < seconds;) { const dt = Math.ceil(cost(level, t) / 16.67 - .01) * 16.67 / 1000; t += dt; level = p.next(dt, level); seen.add(level); }
  return { level, seen: [...seen] };
}

test('a fast machine keeps the best picture', () => assert.deepEqual(run(() => 8), { level: 0, seen: [0] }));
test('a browser that limits itself to 30 frames gets its picture back', () => {
  const r = run(() => 33);
  assert.equal(r.level, 0);
  assert.ok(!r.seen.includes(4), 'it never reaches the worst picture');
  assert.equal(run(() => 33, 300).level, 0, 'and it does not start again');
  assert.equal(run(() => 33, 60, 3).level, 3);
});
test('a busy graphics card gets fewer pixels, as many as it can draw in time', () => {
  assert.equal(run(l => 8 * PIXELS[l]).level, 2);  // 32 ms at best
  assert.equal(run(l => 15 * PIXELS[l]).level, 3); // 60 ms
  assert.equal(run(l => 22 * PIXELS[l]).level, 4); // 88 ms
});
test('one long pause changes nothing', () => {
  let paused = false;
  assert.equal(run((l, t) => (t > 5 && !paused ? (paused = true, 3000) : 10)).level, 0);
});
