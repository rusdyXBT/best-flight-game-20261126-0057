// Deterministic random numbers: every run from the same seed plays the same
// world, so a screenshot staged from a seed is a real game frame, not a pose.
function createRandom(seed) {
  var s = seed >>> 0;
  if (s === 0) s = 0x9e3779b9;
  function next() {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  }
  return {
    next: next,
    range: function (a, b) { return a + (b - a) * next(); },
    int: function (a, b) { return a + Math.floor(next() * (b - a + 1)); },
    pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
  };
}
