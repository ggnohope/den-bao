/* ───────────── PICTURE QUALITY ─────────────
   Decides when to draw with fewer pixels. Slow frames have two causes: the graphics card is busy, and then fewer pixels
   help, or the browser limits the frame rate (battery saver, hidden window), and then they only make the picture ugly.
   So it steps down, and when two steps bought nothing it goes back to where it started and stays there. */
globalThis.Pace = (() => {
  const SLOW = 24, FRAMES = 90; // ms per frame; frames to look at before the next decision
  function create(last) {
    let ms = 16, n = 0, from = null, settled = false;
    return {
      get ms() { return ms; },
      wait() { n = 0; },
      // One frame took `dt` seconds at `level`: the level to use from now on
      next(dt, level) {
        if (dt > .4) return level;
        ms += (dt * 1000 - ms) * .06;
        if (++n < FRAMES || settled) return level;
        n = 0;
        if (ms <= SLOW) { from = null; return level; }
        from ??= { level, ms };
        const tried = level - from.level >= 2 || level === last;
        if (tried && ms > from.ms * .88) { settled = true; return from.level; }
        return Math.min(last, level + 1);
      },
    };
  }
  return { create };
})();
