// Screenshot staging: each shot plays the REAL rules forward from a fresh
// world with a fixed seed, steered by an autopilot, so every frame is what a
// real game looks like — and the same seed always gives the same frame.
// ?shot=start|play|draft|end (&seed=N, default 11) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.

var SHOT_SEED = 11;

// Steer toward the next ring (or the runway centre on landing), climb toward
// its altitude, slow down for the runway. Returns {steer, climb, throttle}.
function autopilot(state) {
  var targetX = 0;
  var targetAlt = 420;
  var throttle = 0.55;
  if (state.phase === 'landing') {
    targetX = 0;
    var dz = state.runwayZ - state.z;
    // Slow down EARLY: the runway only accepts a slow plane, and the
    // approach is short — brake from 1200 out, crawl the last 600.
    targetAlt = dz > 1200 ? 320 : dz > 600 ? 220 : Math.max(60, 60 + dz * 0.35);
    throttle = dz > 1200 ? 0.55 : dz > 600 ? 0.35 : 0.12;
  } else {
    var ring = state.rings[state.ringIndex];
    if (ring) {
      targetX = ring.x;
      targetAlt = ring.alt;
      var dzr = ring.z - state.z;
      if (dzr < 250) throttle = 0.4;
    }
  }
  // Stay above the islands: if land is close ahead and low, climb.
  var ground = 0;
  for (var i = 0; i < state.islands.length; i += 1) {
    var isl = state.islands[i];
    var dz = isl.z - state.z;
    if (dz > 0 && dz < 600 && Math.abs(isl.x - state.x) < isl.size * 0.6) {
      var h = isl.kind === 'runway' ? 40 : 150;
      if (h > ground) ground = h;
    }
  }
  if (state.alt < ground + 90 && state.phase !== 'landing') targetAlt = Math.max(targetAlt, ground + 140);
  var steer = Math.max(-1, Math.min(1, (targetX - state.x) / 220));
  var climb = Math.max(-1, Math.min(1, (targetAlt - state.alt) / 130));
  return { steer: steer, climb: climb, throttle: throttle };
}

function playLeg(world, maxSeconds) {
  var steps = Math.floor(maxSeconds / STEP);
  for (var i = 0; i < steps; i += 1) {
    var state = world.getState();
    if (state.screen !== 'play') break;
    var ap = autopilot(state);
    var ev = world.step(STEP, ap.steer, ap.climb, ap.throttle, false);
    if (ev & EVENT_OVER) break;
    if (ev & EVENT_DRAFT) break;
  }
}

// Draft = finish leg 1 AND leg 2, stop on the draft screen after leg 2.
function stageDraft(world) {
  playLeg(world, 400);
  var state = world.getState();
  if (state.screen === 'draft') {
    world.applyUpgrade('speed');
    world.nextLeg();
    playLeg(world, 400);
  }
  return world.getState();
}

// End = finish all three legs, stop on the win screen.
function stageEnd(world) {
  stageDraft(world);
  var state = world.getState();
  if (state.screen === 'draft') {
    world.applyUpgrade('tank');
    world.nextLeg();
    playLeg(world, 500);
  }
  return world.getState();
}

// Play = finish leg 1, draft, then fly leg 2 until ring 7 is passed.
function stagePlay(world) {
  playLeg(world, 400);
  var state = world.getState();
  if (state.screen === 'draft') {
    world.applyUpgrade('speed');
    world.nextLeg();
  }
  var steps = Math.floor(400 / STEP);
  for (var i = 0; i < steps; i += 1) {
    state = world.getState();
    if (state.screen !== 'play') break;
    if (state.legIndex === 1 && state.ringIndex >= 7) break;
    var ap = autopilot(state);
    var ev = world.step(STEP, ap.steer, ap.climb, ap.throttle, false);
    if (ev & (EVENT_OVER | EVENT_DRAFT)) break;
  }
  return world.getState();
}

function stageShot(name, world, seed) {
  world.reset(seed || SHOT_SEED);
  var state = world.getState();
  // The staged legs are REAL play: the world must be on the play screen,
  // or playLeg breaks at once and the overlays below would be faked.
  if (name === 'play' || name === 'draft' || name === 'end') state.screen = 'play';
  if (name === 'play') {
    stagePlay(world);
  } else if (name === 'draft') {
    stageDraft(world);
  } else if (name === 'end') {
    stageEnd(world);
  } else {
    // start: attract flight for 8 seconds behind the title screen.
    for (var i = 0; i < Math.floor(8 / STEP); i += 1) {
      world.step(STEP, 0, 0, 0.55, true);
    }
  }
  // Report the screen the sim actually reached — never a requested one.
  state = world.getState();
  // A staged win beats the staged best (8,400), so the live game would
  // show the NEW BEST badge — mirror that here instead of hiding it.
  if (state.screen === 'over' && state.endReason === 'delivered' && state.score > 8400) state.newBest = true;
  return { screen: state.screen, best: 8400 };
}
