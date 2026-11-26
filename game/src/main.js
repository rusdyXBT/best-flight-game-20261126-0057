// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. The game moves between
// five screens: title, play, paused, draft (upgrade between legs) and game over.
//
// ?seed=N fixes the world. ?shot=start|play|draft|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
var MAX_FRAME = 0.25;

var params = new URLSearchParams(window.location.search);
var shot = params.get('shot');
var seedParam = parseInt(params.get('seed') || '', 10);
var seed = isNaN(seedParam) ? 11 : seedParam;

var canvas = document.getElementById('game');
var statusEl = document.getElementById('status');
var world = createWorld(createRandom(seed));
var renderer = createRenderer(canvas);
var audio = createAudio();

function readBest() {
  try { return parseInt(window.localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch (e) {}
}
function readRuns() {
  try { return JSON.parse(window.localStorage.getItem(RUNS_KEY) || '[]'); } catch (e) { return []; }
}
function saveRun(score, grade) {
  try {
    var runs = readRuns();
    runs.unshift({ score: score, grade: grade });
    window.localStorage.setItem(RUNS_KEY, JSON.stringify(runs.slice(0, 3)));
  } catch (e) {}
}

function runShot(name) {
  var scene = stageShot(name, world, seed);
  var state = world.getState();
  var painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, scene.best, readRuns());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  var input = createInput(canvas);
  var best = readBest();
  var screen = SCREEN_TITLE;
  var accumulator = 0;
  var last = performance.now();

  function announce(message) { statusEl.textContent = message; }

  function startGame(route) {
    audio.unlock();
    world.startRun(route);
    screen = SCREEN_PLAY;
    announce('Flying leg 1 — PALM. Through the rings, land on the runway.');
  }

  function endGame() {
    var state = world.getState();
    screen = SCREEN_OVER;
    if (state.score > best) {
      best = state.score;
      state.newBest = true;
      saveBest(best);
    }
    saveRun(state.score, state.grade);
    announce('Flight over. Score ' + state.score + '. Best ' + best + '.');
  }

  function handleActions() {
    var actions = input.takeActions();
    var state = world.getState();
    if (actions & 4) audio.toggleMute();
    if (screen === SCREEN_TITLE) {
      if (actions & 8) state.route = 0;
      if (actions & 16) state.route = 1;
      if (actions & 32) state.route = 2;
      if (actions & ACTION_CONFIRM) startGame(state.route);
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) { screen = SCREEN_PAUSED; announce('Paused.'); }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) { screen = SCREEN_PLAY; announce('Playing.'); }
    } else if (screen === SCREEN_DRAFT) {
      // Pick an upgrade (1/2/3), reroll with R, then Space to fly the next leg.
      if (actions & 8) { world.applyUpgrade(state.draftCards[0].apply); audio.click(); announce('Upgrade taken — press Space to fly leg ' + (state.legIndex + 2) + '.'); }
      else if (actions & 16) { world.applyUpgrade(state.draftCards[1].apply); audio.click(); announce('Upgrade taken — press Space to fly leg ' + (state.legIndex + 2) + '.'); }
      else if (actions & 32) { world.applyUpgrade(state.draftCards[2].apply); audio.click(); announce('Upgrade taken — press Space to fly leg ' + (state.legIndex + 2) + '.'); }
      else if (actions & 64) { if (world.rerollDraft()) { audio.click(); announce('Rerolled — pick one.'); } else announce('Not enough coins to reroll.'); }
      else if (actions & ACTION_CONFIRM) { world.nextLeg(); screen = SCREEN_PLAY; announce('Flying leg ' + (state.legIndex + 1) + '.'); }
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) { world.reset(); screen = SCREEN_TITLE; announce('Aurora Courier. Press Space or click to start.'); }
    }
  }

  function step() {
    var state = world.getState();
    if (screen === SCREEN_TITLE) {
      world.step(STEP, 0, 0, 0.55, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    var dir = input.direction();
    var events = world.step(STEP, dir.steer, dir.climb, dir.throttle, false);
    audio.engine(state.speed / PLANE.maxSpeed);
    if (events & EVENT_RING) audio.ring();
    if (events & EVENT_CRASH) audio.crash();
    if (events & EVENT_LAND) audio.land();
    if (events & EVENT_DRAFT) { screen = SCREEN_DRAFT; announce('Leg cleared! Pick an upgrade.'); }
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_CRASH) announce(world.getState().message + '. ' + world.getState().lives + ' lives left.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    var state = world.getState();
    renderer.draw(state, screen, best, readRuns());
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Aurora Courier. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
