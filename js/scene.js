/* Canvas world: parallax neon city, wet road with reflections, customizable car. All procedural, no image files. */
(function (G) {
  var cv, cx, W = 0, H = 0, DPR = 1, layers = {}, t0 = 0, last = 0, dist = 0;
  var speed = 140, target = 140, boostT = 0, shake = 0, rain = [], sparks = [], stars = [];
  var hoverBob = 0, wheelA = 0, carX = 0.24, carTargetX = 0.24, HY = 0, HYT = 0, LH = 420;

  var CITIES = {
    city_downtown: { sky: ['#07031f', '#1d0a45', '#5b1063', '#ff4f7b'], far: '#1a0f3d', mid: '#120a2c', win: ['#ffd36b', '#7ff3ff', '#ff8be0'], neon: ['#ff3df0', '#22e5ff', '#ffe03d', '#7dff3a'], road: '#0d0a1c', rain: true, moon: true, near: 'lamp' },
    city_harbor: { sky: ['#020b1a', '#06264a', '#0d4f6e', '#2ec7c9'], far: '#0b2340', mid: '#081a30', win: ['#ffe9a8', '#8ff7ff'], neon: ['#22e5ff', '#ffb02e', '#ff3df0'], road: '#06121f', rain: false, moon: true, near: 'crane', water: true },
    city_desert: { sky: ['#12052b', '#4b0f5e', '#d1366a', '#ffb347'], far: '#3a1240', mid: '#250b2e', win: ['#ffcf6b'], neon: ['#ff7a2e', '#ff3df0', '#ffe03d'], road: '#1a0b1d', rain: false, sun: true, near: 'cactus' },
    city_sky: { sky: ['#0a1a4a', '#3b3f9e', '#c46cc9', '#ffd1e8'], far: '#5a4a9e', mid: '#2b2766', win: ['#fff3c4', '#c9f6ff'], neon: ['#22e5ff', '#ff6ad5', '#fff'], road: '#1a1840', rain: false, moon: false, near: 'cable', clouds: true },
    city_aurora: { sky: ['#010812', '#04203a', '#0b3b4f', '#1d7a6b'], far: '#0e2b3d', mid: '#08192a', win: ['#bfffe9', '#ffe7a8'], neon: ['#3dffb5', '#b46bff', '#22e5ff'], road: '#06111c', rain: false, aurora: true, near: 'pine' }
  };
  var city = CITIES.city_downtown, cityId = 'city_downtown';

  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.ceil(w * DPR); c.height = Math.ceil(h * DPR); var x = c.getContext('2d'); x.scale(DPR, DPR); return { c: c, x: x, w: w, h: h }; }

  G.sceneInit = function (canvas) {
    cv = canvas; cx = cv.getContext('2d');
    var ro = new ResizeObserver(resize); ro.observe(cv);
    resize();
    requestAnimationFrame(loop);
  };

  function resize() {
    var r = cv.getBoundingClientRect(); if (!r.width) return;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    build();
  }

  G.sceneSetCity = function (id) { if (id !== cityId) { cityId = id; city = CITIES[id] || CITIES.city_downtown; build(); } };
  G.sceneRebuild = function () { build(); };

  function horizon() { return HY || H * 0.64; }
  // The UI tells the scene where its panel starts, so the road and car stay visible above it.
  G.sceneFocus = function (panelTop) {
    if (!H) return;
    var cs = Math.max(0.55, Math.min(1.25, W / 700));
    HYT = Math.max(Math.min(H * 0.3, 64), Math.min(H * 0.66, panelTop - 84));
    if (!HY) HY = HYT;
  };

  function build() {
    if (!W) return;
    LH = Math.max(420, H * 0.72);
    var hy = LH, r = rnd(7), i;
    stars = []; for (i = 0; i < 120; i++) stars.push({ x: r() * W, y: r() * H * 0.55, s: r() * 1.4 + 0.3, p: r() * 6 });
    // far skyline / mountains
    var LW = Math.max(W, 900) * 1.5;
    var far = mk(LW, hy); r = rnd(11);
    far.x.fillStyle = city.far;
    if (cityId === 'city_aurora' || cityId === 'city_desert') {
      far.x.beginPath(); far.x.moveTo(0, hy);
      for (var x = 0; x <= LW; x += 40) far.x.lineTo(x, hy - (cityId === 'city_desert' ? 50 + Math.abs(Math.sin(x / 210)) * 70 * (x % 400 < 250 ? 1 : 0.4) : 80 + Math.sin(x / 130) * 50 + Math.sin(x / 47) * 25));
      far.x.lineTo(LW, hy); far.x.fill();
      if (cityId === 'city_aurora') { // snow caps
        far.x.fillStyle = 'rgba(220,245,255,.25)';
        for (x = 0; x < LW; x += 40) { var yy = hy - (80 + Math.sin(x / 130) * 50 + Math.sin(x / 47) * 25); far.x.fillRect(x, yy, 40, 6); }
      }
    } else {
      for (x = 0; x < LW;) {
        var bw = 30 + r() * 60, bh = hy * (0.25 + r() * 0.45);
        far.x.fillRect(x, hy - bh, bw, bh);
        if (r() > 0.7) far.x.fillRect(x + bw / 2 - 2, hy - bh - 30, 4, 30);
        for (var wy = hy - bh + 8; wy < hy - 6; wy += 9) for (var wx = x + 4; wx < x + bw - 4; wx += 7) if (r() > 0.82) { far.x.fillStyle = 'rgba(255,220,150,.22)'; far.x.fillRect(wx, wy, 3, 3); far.x.fillStyle = city.far; }
        x += bw + 2;
      }
    }
    layers.far = far;
    // mid buildings with windows + neon signs (the week's words)
    var mid = mk(LW, hy); r = rnd(23);
    var words = (G.st && G.st.list) || [];
    var wi = 0;
    for (x = 10; x < LW;) {
      bw = 60 + r() * 90; bh = hy * (cityId === 'city_desert' ? 0.12 + r() * 0.18 : cityId === 'city_aurora' ? 0.1 + r() * 0.12 : 0.3 + r() * 0.42);
      var top = hy - bh;
      var g = mid.x.createLinearGradient(0, top, 0, hy); g.addColorStop(0, shade(city.mid, 18)); g.addColorStop(1, city.mid);
      mid.x.fillStyle = g; mid.x.fillRect(x, top, bw, bh);
      // rim light
      mid.x.fillStyle = 'rgba(255,255,255,.06)'; mid.x.fillRect(x, top, 2, bh);
      if (r() > 0.5) { mid.x.fillStyle = shade(city.mid, 10); mid.x.fillRect(x + bw * 0.2, top - 14, bw * 0.6, 14); }
      // windows
      var wc = city.win[Math.floor(r() * city.win.length)];
      for (wy = top + 12; wy < hy - 10; wy += 14) for (wx = x + 8; wx < x + bw - 10; wx += 12) {
        if (r() > 0.45) { mid.x.globalAlpha = 0.35 + r() * 0.6; mid.x.fillStyle = wc; mid.x.fillRect(wx, wy, 6, 8); }
      }
      mid.x.globalAlpha = 1;
      // neon sign
      if (words.length && r() > 0.35 && bh > 60) {
        var word = words[wi++ % words.length].toUpperCase(), nc = city.neon[Math.floor(r() * city.neon.length)];
        var fs = Math.min(26, (bw - 10) / (word.length * 0.62));
        if (fs > 11) {
          mid.x.save(); mid.x.font = '700 ' + fs + 'px "Bungee", "Rubik", sans-serif'; mid.x.textAlign = 'center';
          var sy = top + 10 + fs;
          mid.x.fillStyle = 'rgba(0,0,0,.55)'; mid.x.fillRect(x + 4, sy - fs - 4, bw - 8, fs + 12);
          mid.x.shadowColor = nc; mid.x.shadowBlur = 14; mid.x.fillStyle = nc;
          mid.x.fillText(word, x + bw / 2, sy); mid.x.shadowBlur = 4; mid.x.fillStyle = '#fff'; mid.x.globalAlpha = 0.7; mid.x.fillText(word, x + bw / 2, sy);
          mid.x.restore();
        }
      }
      x += bw + 6 + r() * 30;
    }
    layers.mid = mid;
  }

  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16), r = Math.min(255, (n >> 16) + amt), g = Math.min(255, ((n >> 8) & 255) + amt), b = Math.min(255, (n & 255) + amt);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  G.sceneBoost = function (power) { target = 900 * (power || 1); boostT = 1.1; shake = 6; carTargetX = 0.32; for (var i = 0; i < 26; i++) sparks.push({ x: W * carX, y: horizon() + H * 0.16, vx: -200 - Math.random() * 300, vy: -Math.random() * 160, l: 0.6 + Math.random() * 0.5, c: Math.random() > 0.5 ? '#ffe03d' : '#ff7a2e' }); };
  G.sceneBump = function () { shake = 10; target = 60; boostT = 0.5; carTargetX = 0.2; };
  G.sceneCruise = function (v) { target = v; };

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!W) return;
    var dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts; t0 += dt;
    if (boostT > 0) { boostT -= dt; if (boostT <= 0) { target = 160; carTargetX = 0.24; } }
    speed += (target - speed) * Math.min(1, dt * 2.2);
    carX += (carTargetX - carX) * Math.min(1, dt * 1.6);
    dist += speed * dt; wheelA += speed * dt / 15; hoverBob += dt;
    shake *= Math.pow(0.02, dt);
    if (HYT) HY += (HYT - HY) * Math.min(1, dt * 4);
    draw(dt);
  }

  function draw(dt) {
    var c = cx; c.setTransform(DPR, 0, 0, DPR, 0, 0);
    var hy = horizon(), sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
    c.save(); c.translate(sx, sy);
    // sky
    var g = c.createLinearGradient(0, 0, 0, hy); city.sky.forEach(function (col, i) { g.addColorStop(i / (city.sky.length - 1), col); });
    c.fillStyle = g; c.fillRect(-10, -10, W + 20, hy + 10);
    // stars
    stars.forEach(function (s) { c.globalAlpha = 0.35 + 0.35 * Math.sin(t0 * 2 + s.p); c.fillStyle = '#fff'; c.fillRect(s.x, s.y, s.s, s.s); });
    c.globalAlpha = 1;
    if (city.moon) { var mg = c.createRadialGradient(W * 0.78, hy * 0.22, 4, W * 0.78, hy * 0.22, 70); mg.addColorStop(0, 'rgba(255,250,230,1)'); mg.addColorStop(0.35, 'rgba(255,240,210,.9)'); mg.addColorStop(0.4, 'rgba(255,200,230,.25)'); mg.addColorStop(1, 'rgba(255,200,230,0)'); c.fillStyle = mg; c.beginPath(); c.arc(W * 0.78, hy * 0.22, 70, 0, 7); c.fill(); }
    if (city.sun) { // striped synth sun
      var sr = Math.min(W, H) * 0.2, scx = W * 0.5, scy = hy - sr * 0.35;
      var sg = c.createLinearGradient(0, scy - sr, 0, scy + sr); sg.addColorStop(0, '#ffe86b'); sg.addColorStop(1, '#ff2e7e');
      c.save(); c.beginPath(); c.arc(scx, scy, sr, 0, 7); c.clip(); c.fillStyle = sg; c.fillRect(scx - sr, scy - sr, sr * 2, sr * 2);
      c.fillStyle = city.sky[2]; for (var k = 0; k < 7; k++) { var yy = scy + k * sr / 7 * 1.1; c.fillRect(scx - sr, yy, sr * 2, 2 + k * 1.3); } c.restore();
    }
    if (city.aurora) {
      for (var a = 0; a < 3; a++) {
        c.beginPath(); c.moveTo(0, hy * 0.3);
        for (var x = 0; x <= W; x += 20) c.lineTo(x, hy * (0.2 + a * 0.08) + Math.sin(x / 120 + t0 * 0.6 + a) * 26);
        for (x = W; x >= 0; x -= 20) c.lineTo(x, hy * (0.42 + a * 0.08) + Math.sin(x / 150 + t0 * 0.5 + a) * 20);
        var ag = c.createLinearGradient(0, hy * 0.15, 0, hy * 0.6); ag.addColorStop(0, a % 2 ? 'rgba(180,107,255,0)' : 'rgba(61,255,181,0)'); ag.addColorStop(0.5, a % 2 ? 'rgba(180,107,255,.28)' : 'rgba(61,255,181,.3)'); ag.addColorStop(1, 'rgba(61,255,181,0)');
        c.fillStyle = ag; c.fill();
      }
    }
    if (city.clouds) { for (k = 0; k < 6; k++) { var cxp = ((k * 260 - dist * 0.05) % (W + 300) + W + 300) % (W + 300) - 150; c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.ellipse(cxp, hy * (0.3 + (k % 3) * 0.12), 120, 22, 0, 0, 7); c.fill(); } }
    // parallax layers
    tile(layers.far, dist * 0.06, hy - LH);
    // horizon glow
    var hg = c.createLinearGradient(0, hy - 120, 0, hy); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(1, hexA(city.sky[3], 0.35));
    c.fillStyle = hg; c.fillRect(0, hy - 120, W, 120);
    tile(layers.mid, dist * 0.22, hy - LH);
    // ground
    var roadTop = hy, roadH = H - hy;
    var rg = c.createLinearGradient(0, roadTop, 0, H); rg.addColorStop(0, shade(city.road, 14)); rg.addColorStop(1, city.road);
    c.fillStyle = rg; c.fillRect(-10, roadTop, W + 20, roadH + 10);
    if (city.water) { // harbor water strip with ripples
      c.fillStyle = 'rgba(46,199,201,.08)'; c.fillRect(0, roadTop, W, 16);
      for (k = 0; k < 40; k++) { var wx2 = ((k * 97 - dist * 0.3) % W + W) % W; c.fillStyle = 'rgba(143,247,255,.18)'; c.fillRect(wx2, roadTop + 3 + (k % 5) * 3, 18, 1.5); }
    }
    // reflections of the city on wet road
    c.save(); c.globalAlpha = 0.18; c.translate(0, hy * 2 + 2); c.scale(1, -1);
    tile(layers.mid, dist * 0.22, hy - LH);
    c.restore();
    // sidewalk edge + lanes
    var curb = roadTop + 18;
    c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(0, curb, W, 3);
    var laneY = roadTop + 84, off = dist % 90;
    c.fillStyle = 'rgba(255,230,140,.8)';
    for (x = -off; x < W; x += 90) c.fillRect(x, laneY, 46, 4);
    c.fillStyle = 'rgba(255,230,140,.12)';
    for (x = -off; x < W; x += 90) c.fillRect(x, laneY + 6, 46, 14);
    // near props
    near(c, curb);
    // car
    var cs = Math.max(0.55, Math.min(1.25, W / 700)), cy = roadTop + 62;
    drawCar(c, W * carX, cy, cs, G.st ? G.st.equip : {}, t0, wheelA, speed);
    // speed lines
    if (speed > 400) { c.strokeStyle = 'rgba(255,255,255,' + Math.min(0.35, (speed - 400) / 1500) + ')'; c.lineWidth = 1.5; for (k = 0; k < 14; k++) { var ly = roadTop - 40 + ((k * 53) % 160), lx = ((k * 137 - dist * 1.6) % W + W) % W; c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx + 60 + speed / 12, ly); c.stroke(); } }
    // sparks
    for (k = sparks.length - 1; k >= 0; k--) { var p = sparks[k]; p.l -= dt; if (p.l <= 0) { sparks.splice(k, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; c.fillStyle = p.c; c.globalAlpha = Math.min(1, p.l * 2); c.fillRect(p.x, p.y, 3, 3); }
    c.globalAlpha = 1;
    // rain
    if (city.rain) {
      if (rain.length < 140) for (k = 0; k < 4; k++) rain.push({ x: Math.random() * W * 1.2, y: -10, v: 500 + Math.random() * 300 });
      c.strokeStyle = 'rgba(170,200,255,.35)'; c.lineWidth = 1; c.beginPath();
      for (k = rain.length - 1; k >= 0; k--) { var d = rain[k]; d.y += d.v * dt; d.x -= (120 + speed * 0.3) * dt; if (d.y > H) { rain.splice(k, 1); continue; } c.moveTo(d.x, d.y); c.lineTo(d.x + 3 + speed * 0.008, d.y - 12); }
      c.stroke();
    }
    // vignette
    var vg = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.3, W / 2, H * 0.55, Math.max(W, H) * 0.8); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
    c.restore();
  }

  function tile(L, off, y, hClip) {
    if (!L) return;
    var w = L.w, o = ((off % w) + w) % w, h = hClip || L.h;
    for (var x = -o; x < W; x += w) cx.drawImage(L.c, 0, 0, L.c.width, h * DPR, x, y, w, h);
  }
  function hexA(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }

  function near(c, curb) {
    var gap = 260, off = dist * 0.9 % gap, kind = city.near;
    for (var x = -off - 40; x < W + 60; x += gap) {
      c.save(); c.translate(x, curb);
      if (kind === 'lamp') {
        c.fillStyle = '#1b1530'; c.fillRect(-3, -150, 6, 150); c.fillRect(-3, -150, 40, 5);
        var lg = c.createRadialGradient(34, -140, 2, 34, -140, 90); lg.addColorStop(0, 'rgba(255,214,140,.55)'); lg.addColorStop(1, 'rgba(255,214,140,0)');
        c.fillStyle = lg; c.beginPath(); c.arc(34, -140, 90, 0, 7); c.fill();
        c.fillStyle = '#ffe2a8'; c.fillRect(26, -146, 16, 5);
        c.fillStyle = 'rgba(255,214,140,.18)'; c.fillRect(24, 10, 22, 60); // reflection on wet road
      } else if (kind === 'crane') {
        c.strokeStyle = '#0f3150'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -170); c.lineTo(90, -170); c.moveTo(0, -150); c.lineTo(60, -170); c.stroke();
        c.fillStyle = Math.sin(t0 * 3 + x) > 0 ? '#ff4040' : '#601010'; c.beginPath(); c.arc(90, -172, 4, 0, 7); c.fill();
      } else if (kind === 'cactus') {
        c.fillStyle = '#1c0a24'; c.fillRect(-6, -70, 12, 70); c.fillRect(-24, -46, 18, 8); c.fillRect(-24, -66, 8, 24); c.fillRect(6, -38, 16, 8); c.fillRect(14, -58, 8, 24);
      } else if (kind === 'cable') {
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -60); c.stroke();
        c.fillStyle = '#22e5ff'; c.shadowColor = '#22e5ff'; c.shadowBlur = 12; c.fillRect(-3, -64, 6, 6); c.shadowBlur = 0;
      } else if (kind === 'pine') {
        c.fillStyle = '#05131f'; c.beginPath(); c.moveTo(0, -110); c.lineTo(28, -20); c.lineTo(-28, -20); c.fill(); c.fillRect(-4, -20, 8, 20);
        c.fillStyle = 'rgba(220,245,255,.5)'; c.beginPath(); c.moveTo(0, -110); c.lineTo(8, -86); c.lineTo(-8, -86); c.fill();
      }
      c.restore();
    }
  }

  /* ---------------- Cars ----------------
     Profiles in a 200x80 box: x 0=rear..200=front, y up from ground. */
  var CARS = {
    car_scooter: { body: [[30, 16], [28, 40], [36, 54], [56, 58], [70, 88], [124, 90], [146, 62], [166, 56], [176, 40], [174, 16]], win: [[76, 84], [120, 85], [138, 62], [70, 62]], wheels: [[58, 14], [148, 14]], r: 14, show: '#46d4ff' },
    car_coupe: { body: [[4, 18], [2, 38], [30, 46], [64, 50], [86, 68], [132, 68], [160, 50], [194, 42], [200, 26], [196, 16]], win: [[90, 64], [130, 64], [150, 50], [80, 50]], wheels: [[44, 16], [160, 16]], r: 16, show: '#ff3b4e' },
    car_hatch: { body: [[6, 16], [6, 56], [18, 66], [60, 70], [118, 68], [150, 48], [190, 42], [198, 26], [194, 14]], win: [[22, 62], [112, 64], [138, 48], [18, 48]], wheels: [[42, 16], [158, 16]], r: 16, spoiler: [[2, 66], [26, 70]], show: '#b6ff2e' },
    car_racer: { body: [[0, 18], [0, 36], [40, 42], [80, 46], [104, 60], [140, 58], [176, 38], [204, 28], [204, 18]], win: [[106, 57], [138, 55], [156, 42], [96, 44]], wheels: [[40, 17], [166, 17]], r: 17, wing: true, show: '#ff7a2e' },
    car_muscle: { body: [[0, 18], [0, 44], [24, 50], [70, 52], [86, 70], [128, 70], [144, 52], [204, 46], [208, 28], [204, 16]], win: [[90, 66], [126, 66], [138, 52], [84, 52]], wheels: [[42, 18], [170, 18]], r: 18, scoop: true, show: '#9b5cff' },
    car_hover: { body: [[0, 30], [6, 46], [50, 54], [84, 74], [130, 74], [166, 54], [204, 44], [208, 32], [150, 22], [40, 22]], win: [[88, 70], [128, 70], [152, 54], [80, 54]], wheels: [], r: 0, hover: true, show: '#22e5ff' },
    car_comet: { body: [[0, 20], [0, 40], [30, 46], [76, 50], [100, 66], [142, 64], [180, 40], [212, 30], [214, 20]], win: [[102, 63], [140, 61], [164, 44], [92, 48]], wheels: [[44, 17], [172, 17]], r: 17, wing: true, fins: true, show: 'gold' }
  };

  function smooth(c, pts, sc, ox, oy) {
    c.beginPath();
    var p = pts.map(function (q) { return [ox + q[0] * sc, oy - q[1] * sc]; });
    c.moveTo((p[0][0] + p[p.length - 1][0]) / 2, (p[0][1] + p[p.length - 1][1]) / 2);
    for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    c.closePath();
  }

  function paintFill(c, paint, x, y, w, h, t) {
    var it = G.item(paint) || {}, col = (paint && paint.charAt(0) === '#' || paint === 'gold') ? paint : (it.color || '#e9eef7'), g = c.createLinearGradient(0, y - h, 0, y);
    if (col === 'sunset') { g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#ff2e7e'); g.addColorStop(0.5, '#ff7a2e'); g.addColorStop(1, '#ffe03d'); return g; }
    if (col === 'chrome') { g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#9aa7b8'); g.addColorStop(0.55, '#f4f7fb'); g.addColorStop(1, '#4a5566'); return g; }
    if (col === 'gold') { g.addColorStop(0, '#fff6c2'); g.addColorStop(0.4, '#ffc93d'); g.addColorStop(0.6, '#fff0a0'); g.addColorStop(1, '#a86a00'); return g; }
    g.addColorStop(0, lighten(col, 0.45)); g.addColorStop(0.45, col); g.addColorStop(1, darken(col, 0.55));
    return g;
  }
  function lighten(h, a) { var n = parseInt(h.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return 'rgb(' + Math.round(r + (255 - r) * a) + ',' + Math.round(g + (255 - g) * a) + ',' + Math.round(b + (255 - b) * a) + ')'; }
  function darken(h, a) { var n = parseInt(h.slice(1), 16); return 'rgb(' + Math.round((n >> 16) * (1 - a)) + ',' + Math.round(((n >> 8) & 255) * (1 - a)) + ',' + Math.round((n & 255) * (1 - a)) + ')'; }

  // drawCar(ctx, centerX, groundY, scale, equip, time, wheelAngle, speed) — also used for shop previews.
  function drawCar(c, x, gy, sc, eq, t, wa, spd) {
    var id = eq.car || 'car_scooter', P = CARS[id] || CARS.car_scooter, w = 210 * sc, ox = x - w / 2, oy = gy;
    if (P.hover) oy -= 18 * sc + Math.sin(t * 3) * 4 * sc;
    var glow = (G.item(eq.glow) || {}).color;
    // shadow
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.ellipse(x, gy + 2, w * 0.48, 7 * sc, 0, 0, 7); c.fill();
    // underglow
    if (glow) {
      var gc = glow === 'rainbow' ? 'hsl(' + ((t * 120) % 360) + ',100%,60%)' : glow;
      c.save(); c.globalCompositeOperation = 'lighter';
      var ug = c.createRadialGradient(x, gy, 4, x, gy, w * 0.62); ug.addColorStop(0, gc); ug.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = 0.55; c.beginPath(); c.ellipse(x, gy + 4, w * 0.62, 22 * sc, 0, 0, 7); c.fillStyle = ug; c.fill();
      c.globalAlpha = 0.3; c.fillRect(ox + 20 * sc, gy + 6, w - 40 * sc, 40 * sc); // reflection streak
      c.restore();
    }
    // headlight beam
    c.save(); c.globalCompositeOperation = 'lighter';
    var hx = ox + 200 * sc, hyy = oy - 30 * sc;
    var bg = c.createLinearGradient(hx, 0, hx + 260 * sc, 0); bg.addColorStop(0, 'rgba(255,245,200,.45)'); bg.addColorStop(1, 'rgba(255,245,200,0)');
    c.fillStyle = bg; c.beginPath(); c.moveTo(hx, hyy - 4 * sc); c.lineTo(hx + 260 * sc, hyy - 30 * sc); c.lineTo(hx + 260 * sc, gy + 30 * sc); c.lineTo(hx, hyy + 6 * sc); c.fill();
    c.restore();
    // hover jets
    if (P.hover) {
      [50, 150].forEach(function (jx) {
        var jg = c.createLinearGradient(0, oy - 22 * sc, 0, gy + 4); jg.addColorStop(0, 'rgba(120,240,255,.9)'); jg.addColorStop(1, 'rgba(120,240,255,0)');
        c.fillStyle = jg; c.beginPath(); c.moveTo(ox + (jx - 14) * sc, oy - 22 * sc); c.lineTo(ox + (jx + 14) * sc, oy - 22 * sc); c.lineTo(ox + (jx + 6) * sc, gy + 4); c.lineTo(ox + (jx - 6) * sc, gy + 4); c.fill();
      });
    }
    // boost flame at rear
    if (spd > 380) {
      var fl = Math.min(1, (spd - 380) / 400), fx = ox + 2 * sc, fy = oy - 24 * sc;
      var fg = c.createLinearGradient(fx, 0, fx - 90 * sc * fl, 0); fg.addColorStop(0, '#fff3b0'); fg.addColorStop(0.3, '#ff9d2e'); fg.addColorStop(1, 'rgba(255,40,80,0)');
      c.fillStyle = fg; c.beginPath(); c.moveTo(fx, fy - 7 * sc); c.lineTo(fx - (70 + Math.random() * 30) * sc * fl, fy); c.lineTo(fx, fy + 7 * sc); c.fill();
    }
    // wing / fins (behind body)
    if (P.wing) { c.fillStyle = '#111'; c.fillRect(ox + 4 * sc, oy - 62 * sc, 40 * sc, 6 * sc); c.fillRect(ox + 18 * sc, oy - 58 * sc, 5 * sc, 18 * sc); }
    // body
    smooth(c, P.body, sc, ox, oy);
    c.fillStyle = paintFill(c, eq.paint, ox, oy, w, 76 * sc, t); c.fill();
    c.lineWidth = 1.5 * sc; c.strokeStyle = 'rgba(255,255,255,.35)'; c.stroke();
    // side line + door
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.2 * sc; c.beginPath(); c.moveTo(ox + 30 * sc, oy - 32 * sc); c.lineTo(ox + 180 * sc, oy - 32 * sc); c.stroke();
    if (P.scoop) { c.fillStyle = '#111'; c.fillRect(ox + 160 * sc, oy - 52 * sc, 26 * sc, 6 * sc); }
    if (P.spoiler) { c.fillStyle = '#111'; c.fillRect(ox + P.spoiler[0][0] * sc, oy - P.spoiler[1][1] * sc, 26 * sc, 5 * sc); }
    if (P.fins) { c.fillStyle = 'rgba(255,240,180,.9)'; c.beginPath(); c.moveTo(ox + 40 * sc, oy - 46 * sc); c.lineTo(ox + 8 * sc, oy - 70 * sc); c.lineTo(ox + 70 * sc, oy - 50 * sc); c.fill(); }
    // window
    smooth(c, P.win, sc, ox, oy);
    var wg = c.createLinearGradient(0, oy - 74 * sc, 0, oy - 44 * sc); wg.addColorStop(0, '#2a3b6b'); wg.addColorStop(1, '#070b1c');
    c.fillStyle = wg; c.fill();
    c.save(); c.clip(); c.strokeStyle = 'rgba(180,220,255,.45)'; c.lineWidth = 6 * sc; c.beginPath(); c.moveTo(ox + 96 * sc, oy - 44 * sc); c.lineTo(ox + 116 * sc, oy - 76 * sc); c.stroke(); c.restore();
    // lights
    c.save(); c.shadowBlur = 16; c.shadowColor = '#fff6c8'; c.fillStyle = '#fffbe6'; c.fillRect(ox + 190 * sc, oy - 34 * sc, 10 * sc, 6 * sc);
    c.shadowColor = '#ff2040'; c.fillStyle = '#ff3050'; c.fillRect(ox + 2 * sc, oy - 36 * sc, 8 * sc, 7 * sc); c.restore();
    // wheels
    P.wheels.forEach(function (wh) {
      var wx = ox + wh[0] * sc, wy = oy - wh[1] * sc, r = P.r * sc;
      c.fillStyle = '#0a0a12'; c.beginPath(); c.arc(wx, wy, r, 0, 7); c.fill();
      var rg = c.createRadialGradient(wx - r * 0.2, wy - r * 0.2, 1, wx, wy, r * 0.62); rg.addColorStop(0, '#f2f5fa'); rg.addColorStop(1, '#6d7686');
      c.fillStyle = rg; c.beginPath(); c.arc(wx, wy, r * 0.6, 0, 7); c.fill();
      c.strokeStyle = '#2b3140'; c.lineWidth = 2 * sc;
      for (var k = 0; k < 5; k++) { var an = wa + k * 1.2566; c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + Math.cos(an) * r * 0.58, wy + Math.sin(an) * r * 0.58); c.stroke(); }
      c.fillStyle = '#1b2030'; c.beginPath(); c.arc(wx, wy, r * 0.15, 0, 7); c.fill();
    });
  }
  G.drawCar = drawCar;

  // Static preview (shop cards, garage)
  G.carShow = function (id) { return (CARS[id] || {}).show; };
  G.drawPreview = function (canvas, eq) {
    var r = canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
    var c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
    var g = c.createLinearGradient(0, 0, 0, r.height); g.addColorStop(0, '#1d0a45'); g.addColorStop(1, '#07031f');
    c.fillStyle = g; c.fillRect(0, 0, r.width, r.height);
    c.fillStyle = '#0d0a1c'; c.fillRect(0, r.height * 0.78, r.width, r.height);
    drawCar(c, r.width / 2, r.height * 0.82, Math.min(r.width / 260, r.height / 110), eq, 1, 0.4, 0);
  };
})(window.G);
