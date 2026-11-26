// Synthesised sound: no audio files, everything is WebAudio oscillators.
// Created on the first user gesture (browsers block audio before that).
function createAudio() {
  var ctx = null;
  var muted = false;
  var engineOsc = null;
  var engineGain = null;

  function ensure() {
    if (ctx) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(lp); lp.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.start();
    } catch (e) { ctx = null; }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }

  return {
    unlock: ensure,
    toggleMute: function () { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    engine: function (speed01) {
      if (!ctx || muted || !engineOsc) return;
      engineOsc.frequency.value = 48 + speed01 * 60;
      engineGain.gain.value = 0.028 + speed01 * 0.02;
    },
    ring: function () { tone(880, 0.35, 'sine', 0.14, 1320); tone(1320, 0.25, 'sine', 0.08, 1760); },
    miss: function () { tone(220, 0.3, 'square', 0.06, 140); },
    crash: function () { tone(90, 0.5, 'sawtooth', 0.16, 40); },
    land: function () { tone(520, 0.4, 'sine', 0.14, 780); tone(780, 0.5, 'sine', 0.1, 1040); },
    click: function () { tone(660, 0.08, 'square', 0.06); },
  };
}
