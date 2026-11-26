// Canvas 2D pseudo-3D renderer: golden-hour sky, sea, islands, rings, runway,
// the KAKATUA-7 in chase view, and a dense HUD. No Math.random anywhere —
// every decorative element is a pure function of a fixed index or of state.time,
// so the same state always paints the same frame.
var SCREEN_TITLE = 'title';
var SCREEN_PLAY = 'play';
var SCREEN_PAUSED = 'paused';
var SCREEN_DRAFT = 'draft';
var SCREEN_OVER = 'over';

function createRenderer(canvas) {
  var ctx = canvas.getContext('2d');

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  // Project a world point (x, altitude, z) to the screen.
  // Returns the RAW dz so callers can skip things behind the camera.
  function project(x, alt, z, state) {
    var dz = z - state.z;
    var clamped = dz < 30 ? 30 : dz;
    var scale = FOCAL / (FOCAL + clamped);
    var sx = VIEW_W / 2 + (x - state.x) * scale * 1.15;
    var sy = HORIZON_Y - (alt - state.alt) * scale * 0.9;
    return { x: sx, y: sy, s: scale, dz: dz };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function panel(x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(8, 20, 34, ' + (alpha || 0.62) + ')';
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 190, 90, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || '700') + ' ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = color || '#fff';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawSky(state) {
    var storm = state.leg.storm;
    var g = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 40);
    if (storm) {
      g.addColorStop(0, '#2c3550'); g.addColorStop(0.6, '#5a4a52'); g.addColorStop(1, '#c97e4a');
    } else {
      g.addColorStop(0, '#1e4d7a'); g.addColorStop(0.55, '#e08a3c'); g.addColorStop(1, '#ffc46b');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, HORIZON_Y + 40);
    // Sun: low, big, amber, with a glow.
    var sunX = 960, sunY = 250;
    var glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
    glow.addColorStop(0.35, 'rgba(255, 170, 80, 0.55)');
    glow.addColorStop(1, 'rgba(255, 170, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath(); ctx.arc(sunX, sunY, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffcf6e';
    ctx.beginPath(); ctx.arc(sunX, sunY, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(sunX, sunY, 40, 0, Math.PI * 2); ctx.fill();
    // Clouds: soft lit ellipses, drifting slowly with time.
    for (var i = 0; i < 9; i += 1) {
      var cx = ((hash(i * 3 + 1) * 1500 - 110 + state.time * (4 + hash(i) * 6)) % 1500 + 1500) % 1500 - 110;
      var cy = 60 + hash(i * 7 + 2) * 190;
      var cw = 90 + hash(i * 5 + 3) * 150;
      ctx.fillStyle = storm ? 'rgba(70, 70, 90, 0.75)' : 'rgba(255, 235, 205, 0.75)';
      ctx.beginPath(); ctx.ellipse(cx, cy, cw, 16 + hash(i * 11) * 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + cw * 0.3, cy + 8, cw * 0.6, 12, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Distant mountain ridge silhouettes on the horizon.
    for (var layer = 0; layer < 2; layer += 1) {
      ctx.fillStyle = layer === 0 ? 'rgba(90, 70, 110, 0.55)' : 'rgba(60, 60, 95, 0.7)';
      ctx.beginPath();
      ctx.moveTo(0, HORIZON_Y + 2);
      for (var px = 0; px <= VIEW_W; px += 64) {
        var h = (layer === 0 ? 34 : 58) * (0.5 + hash(px * 0.13 + layer * 57));
        ctx.lineTo(px, HORIZON_Y + 2 - h);
      }
      ctx.lineTo(VIEW_W, HORIZON_Y + 2);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawSea(state) {
    var g = ctx.createLinearGradient(0, HORIZON_Y, 0, VIEW_H);
    g.addColorStop(0, '#e8964a'); g.addColorStop(0.18, '#2e7f8a'); g.addColorStop(1, '#0d4a63');
    ctx.fillStyle = g;
    ctx.fillRect(0, HORIZON_Y, VIEW_W, VIEW_H - HORIZON_Y);
    // Sun glitter: bright horizontal streaks under the sun.
    for (var i = 0; i < 26; i += 1) {
      var gy = HORIZON_Y + 14 + hash(i * 13) * 330;
      var gw = 30 + hash(i * 17) * 150;
      var gx = 960 + (hash(i * 19) - 0.5) * (140 + (gy - HORIZON_Y) * 1.6);
      var flick = 0.10 + 0.22 * Math.abs(Math.sin(state.time * 1.7 + i * 2.3));
      ctx.fillStyle = 'rgba(255, 220, 140, ' + flick.toFixed(3) + ')';
      ctx.fillRect(gx - gw / 2, gy, gw, 2.5);
    }
    // Wave lines scrolling with speed.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 2;
    for (var w = 0; w < 14; w += 1) {
      var wy = HORIZON_Y + 30 + ((w * 47 + state.z * 0.35) % 380);
      ctx.beginPath();
      ctx.moveTo(60 + hash(w) * 200, wy);
      ctx.lineTo(300 + hash(w) * 300, wy + 3);
      ctx.stroke();
    }
  }

  function drawPalm(x, y, s, lean) {
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = Math.max(2, 4 * s);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + lean * 14 * s, y - 22 * s, x + lean * 20 * s, y - 34 * s); ctx.stroke();
    ctx.strokeStyle = '#2f9e4f';
    ctx.lineWidth = Math.max(1.5, 3 * s);
    for (var i = 0; i < 5; i += 1) {
      var a = -Math.PI * (0.15 + i * 0.18) + lean * 0.3;
      ctx.beginPath();
      ctx.moveTo(x + lean * 20 * s, y - 34 * s);
      ctx.quadraticCurveTo(x + lean * 20 * s + Math.cos(a) * 22 * s, y - 34 * s + Math.sin(a) * 14 * s, x + lean * 20 * s + Math.cos(a) * 34 * s, y - 34 * s + Math.sin(a) * 26 * s);
      ctx.stroke();
    }
  }

  function drawIsland(isl, state) {
    var p = project(isl.x, 0, isl.z, state);
    if (p.dz < 40 || p.dz > VIEW_DIST || p.x < -400 || p.x > VIEW_W + 400) return;
    var s = p.s;
    var w = isl.size * s;
    var groundY = p.y;
    // Beach ellipse + green dome.
    ctx.fillStyle = '#e8c98a';
    ctx.beginPath(); ctx.ellipse(p.x, groundY, w * 0.62, w * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f9e57';
    ctx.beginPath(); ctx.ellipse(p.x, groundY - w * 0.05, w * 0.5, w * 0.22, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#2c7d43';
    ctx.beginPath(); ctx.ellipse(p.x - w * 0.18, groundY - w * 0.09, w * 0.22, w * 0.12, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#57b96e';
    ctx.beginPath(); ctx.ellipse(p.x + w * 0.2, groundY - w * 0.07, w * 0.18, w * 0.1, 0, Math.PI, 0); ctx.fill();
    // Palms.
    for (var i = 0; i < isl.palms.length; i += 1) {
      var pl = isl.palms[i];
      drawPalm(p.x + pl.dx * w * 0.5, groundY - w * 0.04 + pl.dz * w * 0.06, s * (0.8 + pl.h * 0.5) * 2.2, pl.dx > 0 ? 1 : -1);
    }
    // Hut.
    if (isl.hut && s > 0.25) {
      var hx = p.x + w * 0.28, hy = groundY - w * 0.1;
      ctx.fillStyle = '#8a5a2e'; ctx.fillRect(hx - 12 * s, hy - 14 * s, 24 * s, 14 * s);
      ctx.fillStyle = '#c96f2e';
      ctx.beginPath(); ctx.moveTo(hx - 16 * s, hy - 14 * s); ctx.lineTo(hx, hy - 28 * s); ctx.lineTo(hx + 16 * s, hy - 14 * s); ctx.closePath(); ctx.fill();
    }
    // Lighthouse with a beam.
    if (isl.light) {
      var lx = p.x - w * 0.3, ly = groundY - w * 0.08;
      ctx.fillStyle = '#f2ede0'; ctx.fillRect(lx - 7 * s, ly - 52 * s, 14 * s, 52 * s);
      ctx.fillStyle = '#d64545'; ctx.fillRect(lx - 7 * s, ly - 40 * s, 14 * s, 10 * s);
      ctx.fillStyle = '#ffd76e';
      ctx.beginPath(); ctx.arc(lx, ly - 54 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 230, 140, 0.16)';
      ctx.beginPath(); ctx.moveTo(lx, ly - 54 * s); ctx.lineTo(lx - 260 * s, ly - 90 * s); ctx.lineTo(lx - 260 * s, ly - 30 * s); ctx.closePath(); ctx.fill();
    }
  }

  function drawRunway(state, screen) {
    var rz = state.runwayZ;
    var near = project(0, 0, rz - 420, state);
    var far = project(0, 0, rz + 420, state);
    if (near.dz > VIEW_DIST || far.dz < 30) return;
    var wNear = 300 * near.s, wFar = 300 * far.s;
    // Strip.
    ctx.fillStyle = '#3a3f46';
    ctx.beginPath();
    ctx.moveTo(near.x - wNear / 2, near.y); ctx.lineTo(near.x + wNear / 2, near.y);
    ctx.lineTo(far.x + wFar / 2, far.y); ctx.lineTo(far.x - wFar / 2, far.y);
    ctx.closePath(); ctx.fill();
    // Centre dashes.
    ctx.fillStyle = '#f5f0dc';
    for (var i = 0; i < 8; i += 1) {
      var dz0 = rz - 380 + i * 105;
      var d0 = project(0, 0, dz0, state);
      var d1 = project(0, 0, dz0 + 55, state);
      ctx.fillRect(d0.x - 3 * d0.s - 2, d1.y, 6 * d0.s + 4, d0.y - d1.y);
    }
    // Threshold stripes + "07" numbers.
    text('07', far.x, far.y - 14 * far.s, Math.max(10, 26 * far.s), '#f5f0dc', 'center');
    // Beacon: a column of light while landing is the goal (play screen only —
    // the draft/win overlays already say what happened).
    if (state.phase === 'landing' && screen === SCREEN_PLAY) {
      var b = project(0, 0, rz, state);
      var pulse = 0.35 + 0.25 * Math.sin(state.time * 5);
      ctx.fillStyle = 'rgba(255, 190, 80, ' + pulse.toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(b.x - 8 * b.s, b.y); ctx.lineTo(b.x - 60 * b.s, b.y - 260 * b.s); ctx.lineTo(b.x + 60 * b.s, b.y - 260 * b.s); ctx.lineTo(b.x + 8 * b.s, b.y); ctx.closePath(); ctx.fill();
      text('LAND HERE', b.x, b.y - 280 * b.s, Math.max(12, 30 * b.s), '#ffd76e', 'center');
    }
  }

  function drawRing(ring, state) {
    var p = project(ring.x, ring.alt, ring.z, state);
    if (p.dz > VIEW_DIST || p.dz < 40) return;
    var r = ring.r * p.s * 1.35;
    if (r < 3) return;
    var col = ring.hit ? '#5be07a' : ring.missed ? '#8a94a0' : '#ffb347';
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = ring.hit || ring.missed ? 0.55 : 1;
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(3, r * 0.16);
    ctx.shadowColor = col; ctx.shadowBlur = 22;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.92, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1.5, r * 0.05);
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.82, r * 0.75, 0, 0, Math.PI * 2); ctx.stroke();
    if (!ring.hit && !ring.missed) {
      // Chevron cheering the pilot through.
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.35); ctx.lineTo(r * 0.22, 0); ctx.lineTo(0, r * 0.35); ctx.lineTo(-r * 0.22, 0);
      ctx.closePath(); ctx.fill();
    }
    if (ring.hit) {
      ctx.fillStyle = '#5be07a';
      ctx.font = '700 ' + Math.max(12, r * 0.5) + 'px Verdana, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('✓', 0, 0);
    }
    ctx.restore();
  }

  function drawPlane(state, screen) {
    var cx = VIEW_W / 2, cy = 478;
    var roll = -state.heading * 0.006;
    // Shadow on the sea far below.
    var groundY = HORIZON_Y + state.alt * 0.9;
    if (groundY < VIEW_H - 4) {
      ctx.fillStyle = 'rgba(10, 30, 45, 0.35)';
      ctx.beginPath(); ctx.ellipse(cx, Math.min(groundY, VIEW_H - 14), 150, 14, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(roll);
    // Wings (far side first).
    ctx.fillStyle = '#e8552d';
    ctx.beginPath(); ctx.moveTo(-30, -6); ctx.lineTo(-330, 26); ctx.lineTo(-330, 44); ctx.lineTo(-30, 18); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(30, -6); ctx.lineTo(330, 26); ctx.lineTo(330, 44); ctx.lineTo(30, 18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76e';
    ctx.fillRect(-330, 26, 26, 18); ctx.fillRect(304, 26, 26, 18);
    // Nav lights.
    ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(-332, 34, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#34d17b'; ctx.beginPath(); ctx.arc(332, 34, 7, 0, Math.PI * 2); ctx.fill();
    // Tail fin: swept vertical stabiliser with a yellow tip.
    ctx.fillStyle = '#e8552d';
    ctx.beginPath(); ctx.moveTo(-22, -48); ctx.lineTo(-8, -124); ctx.lineTo(16, -124); ctx.lineTo(22, -48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76e';
    ctx.beginPath(); ctx.moveTo(-8, -124); ctx.lineTo(16, -124); ctx.lineTo(13, -104); ctx.lineTo(-5, -104); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c93a1c';
    ctx.beginPath(); ctx.moveTo(-120, -40); ctx.lineTo(-16, -52); ctx.lineTo(-16, -34); ctx.lineTo(-120, -28); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(120, -40); ctx.lineTo(16, -52); ctx.lineTo(16, -34); ctx.lineTo(120, -28); ctx.closePath(); ctx.fill();
    // Fuselage: cream body, orange stripe, courier name.
    ctx.fillStyle = '#f7ead0';
    roundRect(-34, -72, 68, 190, 30); ctx.fill();
    ctx.fillStyle = '#e8552d';
    ctx.fillRect(-34, -20, 68, 16);
    // Livery name across the wings (the fuselage is too narrow for it).
    ctx.fillStyle = '#fff';
    ctx.font = '700 17px Verdana, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('KAKATUA-7', -180, 26);
    ctx.fillText('AURORA', 180, 26);
    // Cockpit windows (seen from behind: the rear canopy glint).
    ctx.fillStyle = '#7ec8e8';
    roundRect(-22, -64, 44, 26, 10); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(-18, -60, 12, 5);
    // Engine exhaust shimmer.
    ctx.fillStyle = 'rgba(255, 200, 110, 0.5)';
    ctx.beginPath(); ctx.ellipse(-14, 122, 8, 16 + 6 * Math.sin(state.time * 22), 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(14, 122, 8, 16 + 6 * Math.cos(state.time * 22), 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function fmtTime(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var m = Math.floor(s / 60);
    return (m < 10 ? '0' : '') + m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }

  function drawHUD(state) {
    // Top-left: instruments.
    panel(18, 14, 330, 96, 0.66);
    text('ALT', 34, 34, 13, '#ffb347');
    text(Math.round(state.alt * ALT_SCALE) + ' ft', 34, 60, 26, '#fff');
    text('SPD', 158, 34, 13, '#ffb347');
    text(Math.round(state.speed) + ' kt', 158, 60, 26, '#fff');
    text('HDG', 278, 34, 13, '#ffb347');
    var hdg = (360 + Math.round(state.heading)) % 360;
    text((hdg < 10 ? '00' : hdg < 100 ? '0' : '') + hdg + '°', 278, 60, 26, '#fff');
    text('▲ climb  ▼ dive   ◀ ▶ steer   SHIFT boost', 34, 94, 12, '#cfe3ee');
    // Top-centre: timer + leg + ring pips.
    panel(470, 14, 340, 96, 0.66);
    text('LEG ' + (state.legIndex + 1) + ' — ' + state.leg.name + '  ·  ' + state.leg.island.toUpperCase(), 640, 34, 15, '#ffd76e', 'center');
    text(fmtTime(state.legTime), 640, 64, 30, state.legTime < 30 ? '#ff6b5e' : '#fff', 'center');
    for (var i = 0; i < state.leg.rings; i += 1) {
      var ring = state.rings[i];
      ctx.fillStyle = ring && ring.hit ? '#5be07a' : ring && ring.missed ? '#ff6b5e' : 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(540 + i * 17.5, 94, 6, 0, Math.PI * 2); ctx.fill();
    }
    // Top-right: score, coins, combo.
    panel(932, 14, 330, 96, 0.66);
    text('SCORE', 948, 34, 13, '#ffb347');
    text(String(state.score), 948, 60, 26, '#fff');
    text('COINS', 1080, 34, 13, '#ffb347');
    text('◉ ' + state.coins, 1080, 60, 24, '#ffd76e');
    if (state.combo >= 2) {
      ctx.fillStyle = '#ff9d2e';
      roundRect(1160, 38, 86, 34, 8); ctx.fill();
      text('COMBO x' + state.combo, 1203, 56, 16, '#1d1206', 'center');
    }
    // Bottom-left: fuel + wind.
    panel(18, 606, 330, 96, 0.66);
    text('FUEL', 34, 626, 13, '#ffb347');
    var fw = 200 * (state.fuel / state.fuelMax);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(34, 640, 200, 18, 6); ctx.fill();
    ctx.fillStyle = state.fuel < 25 ? '#ff6b5e' : state.fuel < 50 ? '#ffb347' : '#5be07a';
    if (fw > 0) { roundRect(34, 640, fw, 18, 6); ctx.fill(); }
    text(Math.round(state.fuel) + '%', 244, 650, 18, '#fff');
    var windDir = state.leg.wind > 0 ? '→' : state.leg.wind < 0 ? '←' : '—';
    text('WIND ' + windDir + ' ' + Math.abs(state.leg.wind) + ' kt' + (state.leg.storm ? '   ⚡ STORM FRONT' : ''), 34, 684, 14, state.leg.storm ? '#ff9d9d' : '#cfe3ee');
    // Bottom-right: lives + parcels.
    panel(932, 606, 330, 96, 0.66);
    text('LIVES', 948, 626, 13, '#ffb347');
    for (var l = 0; l < 4; l += 1) {
      ctx.fillStyle = l < state.lives ? '#ff8a5c' : 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.moveTo(952 + l * 30, 652); ctx.lineTo(962 + l * 30, 640); ctx.lineTo(972 + l * 30, 652); ctx.lineTo(962 + l * 30, 660); ctx.closePath(); ctx.fill();
    }
    text('PARCELS ' + state.parcels + ' / 3  ✈', 948, 684, 15, '#cfe3ee');
    text('RINGS ' + state.ringsHit + ' / 36', 1130, 684, 15, '#cfe3ee');
    // Centre flash message.
    if (state.messageT > 0 && state.message) {
      var a = Math.min(1, state.messageT);
      ctx.globalAlpha = a;
      text(state.message, 640, 200, 34, state.message.indexOf('MISSED') >= 0 || state.message.indexOf('DITCHED') >= 0 || state.message.indexOf('CLIPPED') >= 0 || state.message.indexOf('OVERSHOT') >= 0 ? '#ff6b5e' : '#5be07a', 'center');
      ctx.globalAlpha = 1;
    }
    // Next-ring director arrow.
    var next = state.rings[state.ringIndex];
    if (state.phase === 'rings' && next) {
      var p = project(next.x, next.alt, next.z, state);
      var dx = p.x - 640, dy = p.y - 430;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 260) {
        var ang = Math.atan2(dy, dx);
        var ax = 640 + Math.cos(ang) * 240, ay = 430 + Math.sin(ang) * 170;
        ctx.save();
        ctx.translate(ax, ay); ctx.rotate(ang);
        ctx.fillStyle = 'rgba(255, 179, 71, 0.9)';
        ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill();
        ctx.restore();
        text('NEXT RING ' + Math.round(next.z - state.z) + ' m', ax, ay + 26, 13, '#ffd76e', 'center');
      }
    }
    if (state.phase === 'landing') {
      text('▼  LINE UP — SLOW DOWN & DESCEND ONTO THE RUNWAY  ▼', 640, 150, 20, '#ffd76e', 'center');
    }
  }

  function drawStorm(state) {
    if (!state.leg.storm) return;
    // Rain streaks (deterministic from time + index).
    ctx.strokeStyle = 'rgba(200, 220, 255, 0.35)';
    ctx.lineWidth = 1.5;
    for (var i = 0; i < 70; i += 1) {
      var rx = (hash(i * 7) * 1400 + state.time * 260) % 1400 - 60;
      var ry = (hash(i * 11) * 800 + state.time * 520) % 800 - 40;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 12, ry + 26); ctx.stroke();
    }
    // Lightning flash when the storm's sine peaks.
    var flash = Math.sin(state.time * 0.9) > 0.985 ? 0.16 : 0;
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255, 250, 220, ' + flash + ')';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  function chip(x, y, w, label) {
    panel(x, y, w, 34, 0.7);
    text(label, x + w / 2, y + 18, 14, '#fff', 'center');
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(6, 16, 30, 0.42)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('AURORA COURIER', 640, 108, 64, '#ffd76e', 'center');
    text('—  ISLAND RING RUN  —', 640, 152, 22, '#fff', 'center');
    text('Fly the courier plane through the rings, deliver the parcels, land before the fuel runs out.', 640, 188, 18, '#e8f2f8', 'center');
    // Route cards.
    var routes = [
      { name: 'PALM', diff: '★☆☆  CALM', desc: 'Gentle rings, no wind' },
      { name: 'CORAL', diff: '★★☆  BREEZY', desc: 'Crosswind, tighter rings' },
      { name: 'STORM', diff: '★★★  STORM', desc: 'Gusts, lightning, rain' },
    ];
    for (var i = 0; i < 3; i += 1) {
      var x = 290 + i * 240;
      var sel = state.route === i;
      ctx.fillStyle = sel ? 'rgba(255, 179, 71, 0.92)' : 'rgba(8, 20, 34, 0.72)';
      roundRect(x, 220, 210, 110, 12); ctx.fill();
      ctx.strokeStyle = sel ? '#fff' : 'rgba(255,190,90,0.5)'; ctx.lineWidth = sel ? 3 : 1.5; ctx.stroke();
      text(routes[i].name, x + 105, 248, 24, sel ? '#1d1206' : '#ffd76e', 'center');
      text(routes[i].diff, x + 105, 278, 15, sel ? '#1d1206' : '#fff', 'center');
      text(routes[i].desc, x + 105, 304, 13, sel ? '#3a2a12' : '#cfe3ee', 'center');
      text(sel ? '◉ SELECTED' : 'press ' + (i + 1), x + 105, 322, 12, sel ? '#1d1206' : '#9fb8c8', 'center');
    }
    // How-to chips.
    chip(240, 360, 250, '◀ ▶  /  A D — steer');
    chip(515, 360, 250, '▲ ▼  /  W S — climb · dive');
    chip(790, 360, 250, 'SHIFT — boost throttle');
    chip(365, 406, 250, 'MOUSE — steer too');
    chip(640, 406, 250, 'P — pause    M — mute');
    // Win / lose.
    text('WIN:  deliver all 3 parcels — land every leg, 36 rings, before the clock or the fuel runs out.', 640, 470, 17, '#8fe6a8', 'center');
    text('LOSE:  fuel hits 0, the timer hits 0, or you crash 3 times.', 640, 498, 17, '#ff9d9d', 'center');
    text('BEST SCORE  ' + best + '    ·    3 LEGS  ·  36 RINGS  ·  3 PARCELS', 640, 536, 16, '#ffd76e', 'center');
    var blink = Math.sin(state.time * 4) > -0.2;
    if (blink) text('PRESS SPACE OR CLICK TO FLY', 640, 596, 24, '#fff', 'center');
    text('Pilot Rani  ·  KAKATUA-7  ·  an original game — no commercial art, names or music', 640, 668, 13, '#9fb8c8', 'center');
  }

  function drawDraft(state, best) {
    ctx.fillStyle = 'rgba(6, 16, 30, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('LEG ' + (state.legIndex + 1) + ' CLEARED — ' + state.leg.name, 640, 96, 44, '#5be07a', 'center');
    text('Parcel delivered  ·  +' + SCORE.legBonus + ' leg bonus' + (state.legRings === state.leg.rings ? '  ·  PERFECT LEG +' + SCORE.perfectBonus : ''), 640, 140, 18, '#fff', 'center');
    text('SCORE ' + state.score + '   ·   RINGS ' + state.ringsHit + ' / 36   ·   COINS ◉ ' + state.coins + '   ·   FUEL ' + Math.round(state.fuel) + '%', 640, 176, 18, '#ffd76e', 'center');
    text('PICK ONE UPGRADE — press 1, 2 or 3', 640, 224, 20, '#fff', 'center');
    var cards = state.draftCards;
    for (var i = 0; i < cards.length; i += 1) {
      var x = 290 + i * 240;
      ctx.fillStyle = 'rgba(8, 20, 34, 0.8)';
      roundRect(x, 250, 210, 150, 12); ctx.fill();
      ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.stroke();
      text('[' + cards[i].key + ']', x + 105, 282, 18, '#ffb347', 'center');
      text(cards[i].name, x + 105, 314, 22, '#fff', 'center');
      text(cards[i].desc, x + 105, 348, 15, '#cfe3ee', 'center');
    }
    text('REROLL — 25 coins (press R)   ·   coins ◉ ' + state.coins, 640, 440, 16, '#ffd76e', 'center');
    text('Next: LEG ' + (state.legIndex + 2) + ' — ' + LEGS[state.legIndex + 1].name + '  ·  ' + LEGS[state.legIndex + 1].island, 640, 478, 18, '#fff', 'center');
    text('PRESS SPACE TO CONTINUE', 640, 540, 22, '#fff', 'center');
  }

  function drawOver(state, best, runs) {
    ctx.fillStyle = 'rgba(6, 16, 30, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    var won = state.endReason === 'delivered';
    text(won ? 'DELIVERED!' : 'FLIGHT OVER', 640, 88, 56, won ? '#5be07a' : '#ff6b5e', 'center');
    var reason = { delivered: 'All 3 parcels delivered — the islands eat tonight.', time: 'OUT OF TIME — the clock beat the courier.', crashed: '3 CRASHES — KAKATUA-7 is in the hangar.' }[state.endReason] || state.endReason;
    text(reason, 640, 132, 18, '#fff', 'center');
    // Grade + score.
    panel(440, 160, 400, 110, 0.75);
    text('GRADE', 480, 190, 14, '#ffb347');
    text(state.grade, 480, 232, 54, '#ffd76e');
    text('SCORE', 600, 190, 14, '#ffb347');
    text(String(state.score), 600, 232, 40, '#fff');
    if (state.newBest) {
      ctx.fillStyle = '#ff9d2e';
      roundRect(700, 196, 120, 34, 8); ctx.fill();
      text('★ NEW BEST', 760, 214, 15, '#1d1206', 'center');
    }
    // Stats grid.
    panel(280, 292, 720, 150, 0.7);
    var stats = [
      ['RINGS', state.ringsHit + ' / 36'], ['PARCELS', state.parcels + ' / 3'],
      ['PERFECT RINGS', String(state.perfectRings)], ['CRASHES', String(state.crashes)],
      ['TIME', fmtTime(state.totalTime)], ['COINS', '◉ ' + state.coins],
    ];
    for (var i = 0; i < stats.length; i += 1) {
      var sx = 300 + (i % 3) * 240;
      var sy = 322 + Math.floor(i / 3) * 62;
      text(stats[i][0], sx, sy, 13, '#ffb347');
      text(stats[i][1], sx, sy + 26, 24, '#fff');
    }
    // Feats.
    text('FEATS  ' + state.feats.length + ' / 6', 640, 470, 16, '#ffd76e', 'center');
    for (var f = 0; f < state.feats.length; f += 1) {
      text('★ ' + state.feats[f], 640, 494 + f * 20, 15, '#e8f2f8', 'center');
    }
    // Last runs + next goal + press-to-fly, laid out after the feats so
    // nothing ever overlaps, however many feats there are.
    var below = 494 + state.feats.length * 20 + 16;
    var runsLine = runs && runs.length ? runs.slice(0, 3).map(function (r) { return r.score + ' (' + r.grade + ')'; }).join('   ·   ') : '—';
    text('LAST RUNS:  ' + runsLine, 640, below, 14, '#9fb8c8', 'center');
    text('NEXT GOAL:  beat STORM route on HARD — 36/36 rings, no crash', 640, below + 24, 15, '#ffd76e', 'center');
    text('PRESS SPACE TO FLY AGAIN', 640, below + 58, 22, '#fff', 'center');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6, 16, 30, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('PAUSED', 640, 330, 52, '#fff', 'center');
    text('Press P or Space to keep flying', 640, 380, 18, '#cfe3ee', 'center');
  }

  function draw(state, screen, best, runs) {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    drawSky(state);
    drawSea(state);
    // Islands far to near, then runway, then rings far to near.
    var islands = state.islands.slice().sort(function (a, b) { return b.z - a.z; });
    for (var i = 0; i < islands.length; i += 1) drawIsland(islands[i], state);
    drawRunway(state, screen);
    var rings = state.rings.slice().sort(function (a, b) { return b.z - a.z; });
    for (var r = 0; r < rings.length; r += 1) drawRing(rings[r], state);
    drawPlane(state, screen);
    drawStorm(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHUD(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_DRAFT) drawDraft(state, best);
    else if (screen === SCREEN_OVER) drawOver(state, best, runs);
    else if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw: draw, SCREEN_TITLE: SCREEN_TITLE, SCREEN_PLAY: SCREEN_PLAY, SCREEN_PAUSED: SCREEN_PAUSED, SCREEN_DRAFT: SCREEN_DRAFT, SCREEN_OVER: SCREEN_OVER };
}
