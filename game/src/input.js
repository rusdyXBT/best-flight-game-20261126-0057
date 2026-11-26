// Keyboard + mouse input. Arrows/WASD steer and climb, W/S or Shift throttle,
// Space/Enter confirms, P pauses, 1-3 pick an upgrade card, M mutes.
var ACTION_CONFIRM = 1;
var ACTION_PAUSE = 2;

function createInput(canvas) {
  var keys = {};
  var actions = 0;
  var mouseX = 0.5;
  var mouseActive = false;

  function onKeyDown(e) {
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code === 'Space' || e.code === 'Enter') { actions |= ACTION_CONFIRM; e.preventDefault(); }
    if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION_PAUSE;
    if (e.code === 'KeyM') actions |= 4;
    if (e.code === 'Digit1') actions |= 8;
    if (e.code === 'Digit2') actions |= 16;
    if (e.code === 'Digit3') actions |= 32;
    if (e.code === 'KeyR') actions |= 64;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
  }
  function onKeyUp(e) { keys[e.code] = false; }
  function onMouse(e) {
    var rect = canvas.getBoundingClientRect();
    mouseX = (e.clientX - rect.left) / rect.width;
    mouseActive = true;
  }
  function onClick() { actions |= ACTION_CONFIRM; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouse);
  canvas.addEventListener('mousedown', onClick);

  // steer -1..1, climb -1..1 (up is positive), throttle 0..1.
  function direction() {
    var steer = 0;
    if (keys['ArrowLeft'] || keys['KeyA']) steer -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) steer += 1;
    if (mouseActive && !keys['ArrowLeft'] && !keys['KeyA'] && !keys['ArrowRight'] && !keys['KeyD']) {
      steer = Math.max(-1, Math.min(1, (mouseX - 0.5) * 2.4));
    }
    var climb = 0;
    if (keys['ArrowUp'] || keys['KeyW']) climb += 1;
    if (keys['ArrowDown'] || keys['KeyS']) climb -= 1;
    var throttle = 0.55;
    if (keys['ShiftLeft'] || keys['ShiftRight']) throttle = 1;
    if (keys['ControlLeft'] || keys['ControlRight']) throttle = 0.25;
    return { steer: steer, climb: climb, throttle: throttle };
  }

  function takeActions() {
    var a = actions;
    actions = 0;
    return a;
  }

  return { direction: direction, takeActions: takeActions };
}
