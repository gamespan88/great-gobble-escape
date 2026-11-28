// random.js — a seeded random number generator (mulberry32) so a run, a
// spawn pattern or a screenshot scene is exactly reproducible from its
// seed, plus the small helpers every module reaches for.
(function (G) {
  "use strict";

  // Turns any number or string into a 32-bit seed, so scene URLs can say
  // seed=7 and level names hash to stable values.
  function seedFrom(value) {
    if (typeof value === "number" && isFinite(value)) return value >>> 0;
    var s = String(value);
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // mulberry32: tiny, fast, and good enough for spawn patterns and confetti.
  function create(value) {
    var state = seedFrom(value);
    function next() {
      state = (state + 0x6d2b79f5) | 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return {
      next: next,
      // A float in [min, max).
      range: function (min, max) { return min + next() * (max - min); },
      // An integer in [min, max], both ends included.
      int: function (min, max) { return min + Math.floor(next() * (max - min + 1)); },
      // True with probability p.
      chance: function (p) { return next() < p; },
      // A random element of a non-empty array.
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      // -1 or +1, for particle drift.
      sign: function () { return next() < 0.5 ? -1 : 1; }
    };
  }

  G.Random = { create: create, seedFrom: seedFrom };
})(window.GGE = window.GGE || {});
