// The flight simulation: legs, rings, fuel, wind, landings, scoring.
// One leg = 12 rings, then a runway landing. Three legs = one run.
// Everything random comes from the seeded RNG, so a seed replays exactly.

var EVENT_RING = 1;
var EVENT_CRASH = 2;
var EVENT_LAND = 4;
var EVENT_OVER = 8;
var EVENT_DRAFT = 16;

var ALT_SCALE = 2; // displayed feet per world unit of altitude
var Z_PER_KT = 2.4; // world units per second per knot of speed

function createWorld(rng) {
  var state = null;

  // One island for the backdrop: position, size, kind, decorations.
  function makeIsland(z, x, size, kind, r) {
    var palms = [];
    var n = r.int(3, 7);
    for (var i = 0; i < n; i += 1) {
      palms.push({ dx: r.range(-0.7, 0.7), dz: r.range(-0.5, 0.5), h: r.range(0.5, 1) });
    }
    return { z: z, x: x, size: size, kind: kind, palms: palms, hut: r.next() < 0.7, light: kind === 'light' };
  }

  // Rings for one leg: a gentle slalom that climbs, dips and weaves.
  function makeRings(leg, r) {
    var rings = [];
    var x = 0;
    var alt = 420;
    for (var i = 0; i < leg.rings; i += 1) {
      x += r.range(-260, 260);
      if (x > 520) x = 520; if (x < -520) x = -520;
      alt += r.range(-120, 140);
      if (alt > 780) alt = 780; if (alt < 260) alt = 260;
      rings.push({ z: 900 + i * PLANE.ringGap, x: x, alt: alt, r: leg.ringR, hit: false, missed: false, passed: false });
    }
    return rings;
  }

  function makeIslands(leg, r) {
    var islands = [];
    var kinds = ['palm', 'hill', 'palm', 'light', 'hill', 'palm'];
    for (var i = 0; i < 6; i += 1) {
      var z = 700 + i * 950 + r.range(-200, 200);
      var x = r.pick([-1, 1]) * r.range(650, 1150);
      islands.push(makeIsland(z, x, r.range(260, 520), kinds[i], r));
    }
    // The runway island: dead ahead, big, flat, with a strip.
    islands.push(makeIsland(900 + leg.rings * PLANE.ringGap + 900, 0, 620, 'runway', r));
    return islands;
  }

  // Gusts for the leg: a fixed list of (time, push) so replays match.
  function makeGusts(leg, r) {
    var gusts = [];
    if (leg.gust === 0) return gusts;
    for (var t = 5; t < leg.time; t += r.range(4, 9)) {
      gusts.push({ t: t, dx: r.range(-leg.gust, leg.gust), dy: r.range(-leg.gust * 0.5, leg.gust * 0.5), dur: r.range(0.8, 1.8) });
    }
    return gusts;
  }

  function startLeg(index, keep) {
    var leg = LEGS[index];
    var r = createRandom((state.seed + index * 7919) >>> 0);
    var fresh = {
      legIndex: index,
      leg: leg,
      rings: makeRings(leg, r),
      islands: makeIslands(leg, r),
      gusts: makeGusts(leg, r),
      ringIndex: 0,
      legTime: leg.time,
      legTimeTotal: leg.time,
      legScore: 0,
      legRings: 0,
      legPerfect: true,
      phase: 'rings',
      runwayZ: 900 + leg.rings * PLANE.ringGap + 900,
      landed: false,
    };
    if (keep) {
      state.legIndex = fresh.legIndex; state.leg = fresh.leg; state.rings = fresh.rings;
      state.islands = fresh.islands; state.gusts = fresh.gusts; state.ringIndex = 0;
      state.legTime = fresh.legTime; state.legTimeTotal = fresh.legTimeTotal;
      state.legScore = 0; state.legRings = 0; state.legPerfect = true;
      state.phase = 'rings'; state.runwayZ = fresh.runwayZ; state.landed = false;
      state.draftPicked = false;
      state.z = 0; state.x = 0; state.alt = 420; state.speed = leg.speed;
      state.heading = 0; state.time = 0;
    }
    return fresh;
  }

  function reset(seed) {
    state = {
      seed: seed || 11,
      screen: 'title',
      legIndex: 0,
      leg: LEGS[0],
      rings: [],
      islands: [],
      gusts: [],
      ringIndex: 0,
      legTime: LEGS[0].time,
      legTimeTotal: LEGS[0].time,
      legScore: 0,
      legRings: 0,
      legPerfect: true,
      phase: 'rings',
      runwayZ: 0,
      landed: false,
      z: 0, x: 0, alt: 420, speed: LEGS[0].speed, heading: 0, time: 0, totalTime: 0,
      score: 0, coins: 0, combo: 0, maxCombo: 0,
      fuel: FUEL_MAX, fuelMax: FUEL_MAX,
      lives: LIVES, parcels: 0, ringsHit: 0, ringsMissed: 0,
      perfectRings: 0, crashes: 0, perfectLegs: 0,
      upgrades: [], rerolls: 0,
      grade: '', newBest: false, feats: [],
      endReason: '',
      route: 1, // 0 PALM / 1 CORAL / 2 STORM — route picked on the title screen
      draftCards: UPGRADES.slice(0, 3),
      message: '', messageT: 0,
    };
    startLeg(0, true);
    return state;
  }

  function terrainHeightAt(x, z) {
    // Height of the land under (x, z), in world units; 0 = open sea.
    var h = 0;
    for (var i = 0; i < state.islands.length; i += 1) {
      var isl = state.islands[i];
      var dz = z - isl.z;
      var dx = x - isl.x;
      var d = Math.sqrt(dx * dx + dz * dz * 0.6);
      var rr = isl.size * 0.5;
      if (d < rr) {
        var dome = (1 - d / rr) * (isl.kind === 'runway' ? 25 : 150);
        if (dome > h) h = dome;
      }
    }
    return h;
  }

  function gustAt(t) {
    var gx = 0, gy = 0;
    for (var i = 0; i < state.gusts.length; i += 1) {
      var g = state.gusts[i];
      if (t >= g.t && t <= g.t + g.dur) { gx += g.dx; gy += g.dy; }
    }
    return { x: gx, y: gy };
  }

  function applyUpgrade(id) {
    // One pick per draft screen; staged autopilot calls this once per draft.
    if (state.screen === 'draft') {
      if (state.draftPicked) return;
      state.draftPicked = true;
    }
    if (id === 'tank') { state.fuelMax = Math.round(state.fuelMax * 1.4); state.fuel = state.fuelMax; }
    if (id === 'speed') { state.speedBoost = (state.speedBoost || 0) + 0.15; }
    if (id === 'magnet') { state.magnet = (state.magnet || 1) * 1.25; }
    if (id === 'life') { state.lives = Math.min(4, state.lives + 1); }
    if (id === 'climb') { state.climbBoost = (state.climbBoost || 0) + 0.1; }
    if (id === 'sail') { state.comboSave = true; }
    state.upgrades.push(id);
  }

  function computeFeats() {
    var feats = [];
    if (state.ringsHit === 36) feats.push('RING MASTER — all 36 rings');
    if (state.crashes === 0) feats.push('NO CRASH — clean run');
    if (state.maxCombo >= 8) feats.push('COMBO x8 — unstoppable');
    if (state.endReason === 'delivered' && state.fuel > 50) feats.push('FUEL SAVER — landed with fuel to spare');
    if (state.perfectLegs > 0) feats.push('PERFECT LEG — 12/12 rings');
    if (state.parcels === 3) feats.push('ALL PARCELS DELIVERED');
    return feats;
  }

  function gradeFor(score) {
    for (var i = 0; i < GRADES.length; i += 1) {
      if (score >= GRADES[i].min) return GRADES[i].grade;
    }
    return 'D';
  }

  function endRun(reason) {
    state.endReason = reason;
    state.grade = gradeFor(state.score);
    state.feats = computeFeats();
    state.screen = 'over';
    return EVENT_OVER;
  }

  function landPlane() {
    state.parcels += 1;
    state.coins += SCORE.parcelCoin;
    var bonus = SCORE.legBonus;
    if (state.legRings === state.leg.rings) { bonus += SCORE.perfectBonus; state.perfectLegs += 1; }
    state.score += bonus;
    state.legScore += bonus;
    state.landed = true;
    if (state.legIndex === 2) return endRun('delivered');
    state.screen = 'draft';
    return EVENT_DRAFT;
  }

  function crashPlane(why) {
    state.crashes += 1;
    state.lives -= 1;
    state.combo = 0;
    state.message = why;
    state.messageT = 2.5;
    if (state.lives <= 0) return endRun('crashed');
    // Respawn just behind the next ring, with fuel and a gentle speed.
    // On the landing stretch, respawn just before the runway instead.
    var next = state.rings[state.ringIndex];
    if (state.phase === 'landing' || !next) {
      state.z = Math.max(0, state.runwayZ - 1400);
      state.x = 0;
      state.alt = 320;
    } else {
      state.z = Math.max(0, next.z - 500);
      state.x = next.x;
      state.alt = next.alt;
    }
    state.speed = state.leg.speed;
    state.fuel = Math.max(state.fuel, 40);
    return EVENT_CRASH;
  }

  // One fixed step. steer -1..1 (left/right), climb -1..1 (down/up),
  // throttle 0..1. attract = title-screen demo flight (no scoring).
  function step(dt, steer, climb, throttle, attract) {
    if (!state) return 0;
    var events = 0;
    state.time += dt;
    state.totalTime += dt;

    var leg = state.leg;
    var maxSpeed = PLANE.maxSpeed * (1 + (state.speedBoost || 0));
    var targetSpeed = PLANE.minSpeed + throttle * (maxSpeed - PLANE.minSpeed);
    state.speed += (targetSpeed - state.speed) * Math.min(1, dt * 0.8);

    var gust = gustAt(state.time);
    var windPush = leg.wind * 0.9 + gust.x;
    state.x += (steer * PLANE.turn + windPush) * dt;
    if (state.x > 900) state.x = 900; if (state.x < -900) state.x = -900;
    state.heading = Math.max(-45, Math.min(45, state.heading + steer * 38 * dt - state.heading * 0.4 * dt));

    var climbRate = PLANE.climb * (1 + (state.climbBoost || 0));
    state.alt += (climb * climbRate + gust.y) * dt;
    if (state.alt > PLANE.maxAlt / ALT_SCALE) state.alt = PLANE.maxAlt / ALT_SCALE;
    if (state.alt < 40) state.alt = 40;

    state.z += state.speed * Z_PER_KT * dt;

    if (attract) {
      // Title demo: gentle weave, rings scroll past, nothing scores.
      state.x = Math.sin(state.time * 0.25) * 220;
      state.alt = 420 + Math.sin(state.time * 0.4) * 60;
      return 0;
    }

    // Fuel drains with speed; empty tank = engine out, then a ditching.
    state.fuel -= SCORE.fuelDrain * (state.speed / PLANE.cruise) * dt;
    if (state.fuel <= 0) {
      state.fuel = 0;
      state.speed = Math.max(60, state.speed - 40 * dt);
      state.alt = Math.max(40, state.alt - 60 * dt);
      if (state.speed <= 65) return crashPlane('OUT OF FUEL — DITCHED');
    }

    // Timer.
    state.legTime -= dt;
    if (state.legTime <= 0) {
      state.legTime = 0;
      return endRun('time');
    }

    // Rings.
    var ring = state.rings[state.ringIndex];
    if (ring && state.phase === 'rings' && state.z >= ring.z) {
      var rr = ring.r * (state.magnet || 1);
      var dx = Math.abs(state.x - ring.x);
      var dy = Math.abs(state.alt - ring.alt);
      ring.passed = true;
      if (dx < rr && dy < rr) {
        ring.hit = true;
        state.ringIndex += 1;
        state.legRings += 1;
        state.ringsHit += 1;
        state.combo = Math.min(8, state.combo + 1);
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        var pts = SCORE.ringBase * state.combo;
        state.score += pts;
        state.legScore += pts;
        state.coins += SCORE.ringCoin;
        state.fuel = Math.min(state.fuelMax, state.fuel + SCORE.fuelPerRing);
        if (state.combo >= 5) state.perfectRings += 1;
        state.message = 'RING +' + pts;
        state.messageT = 1.2;
        events |= EVENT_RING;
        if (state.ringIndex >= state.rings.length) state.phase = 'landing';
      } else {
        ring.missed = true;
        state.ringIndex += 1;
        state.ringsMissed += 1;
        if (!state.comboSave) state.combo = 0; else state.comboSave = false;
        state.legPerfect = false;
        state.message = 'RING MISSED';
        state.messageT = 1.2;
        if (state.ringIndex >= state.rings.length) state.phase = 'landing';
      }
    }

    // Terrain collision.
    var ground = terrainHeightAt(state.x, state.z);
    if (state.alt < ground + 12) {
      return crashPlane(state.alt <= 52 ? 'DITCHED IN THE SEA' : 'CLIPPED AN ISLAND');
    }

    // Landing: on the runway strip, low and slow.
    if (state.phase === 'landing') {
      var rz = state.runwayZ;
      if (state.z >= rz - 600 && state.z <= rz + 600) {
        if (state.alt < 110 && state.speed < 125 && Math.abs(state.x) < 150) {
          return landPlane();
        }
      }
      if (state.z > rz + 700) {
        return crashPlane('OVERSHOT THE RUNWAY');
      }
    }

    if (state.messageT > 0) state.messageT -= dt;
    return events;
  }

  function startRun(route) {
    reset();
    state.route = route;
    state.screen = 'play';
    return state;
  }

  function nextLeg() {
    startLeg(state.legIndex + 1, true);
    state.screen = 'play';
    return state;
  }

  function rerollDraft() {
    if (state.coins < REROLL_COST) return false;
    state.coins -= REROLL_COST;
    state.rerolls += 1;
    var pool = [
      { key: '1', name: 'EXTRA LIFE', desc: '+1 life (max 4)', apply: 'life' },
      { key: '2', name: 'LIGHT FRAME', desc: '+10% climb rate', apply: 'climb' },
      { key: '3', name: 'WIND SAIL', desc: 'save combo once', apply: 'sail' },
    ];
    state.draftCards = pool;
    return true;
  }

  function getState() { return state; }

  return { reset: reset, step: step, startRun: startRun, nextLeg: nextLeg, applyUpgrade: applyUpgrade, rerollDraft: rerollDraft, getState: getState, terrainHeightAt: terrainHeightAt };
}
