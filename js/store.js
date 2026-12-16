/* Game state: load/save (localStorage + optional cloud db), learning ladder (Leitner-style rungs). */
(function (G) {
  var KEY = 'spellcity.v1';
  G.today = function (d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  G.weekKey = function (d) { d = new Date(d || Date.now()); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - d.getDay()); return G.today(d); }; // week starts Sunday (Israel)

  function fresh() {
    return {
      v: 1, savedAt: 0, created: Date.now(),
      list: G.DEFAULT_LIST.slice(), custom: {}, words: {},
      coins: 0, xp: 0, owned: ['car_scooter', 'paint_white', 'glow_none', 'city_downtown'],
      equip: { car: 'car_scooter', paint: 'paint_white', glow: 'glow_none', city: 'city_downtown' },
      days: {}, missions: {}, chests: {}, log: [], reports: [], tests: [],
      rewards: [{ id: 'r1', name: '30 דקות מסך נוספות', cost: 600 }, { id: 'r2', name: 'ערב פיצה', cost: 2000 }],
      requests: [], pin: '123456',
      settings: { prompt: 'en', rate: 0.9, sound: true, ai: true, voice: 'auto' },
      badges: {}, seenIntro: false, mastered: {},
      fuel: 60, up: {}, drive: { best: 0, bestScore: 0, runs: 0 }
    };
  }

  G.load = function () {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
    G.st = Object.assign(fresh(), s || {});
    G.st.settings = Object.assign(fresh().settings, G.st.settings || {});
    G.st.equip = Object.assign(fresh().equip, G.st.equip || {});
    G.st.up = G.st.up || {}; G.st.drive = Object.assign({ best: 0, bestScore: 0, runs: 0 }, G.st.drive || {});
    if (typeof G.st.fuel !== 'number') G.st.fuel = 30;
    // older saves stored "minutes per 10 answers": convert to explicit seconds per answer
    var ss = G.st.settings; if (ss.fuelSec == null && ss.playMin) ss.fuelSec = ss.playMin * 6; delete ss.playMin; delete ss.fuelMul;
    if (!G.st.pin) G.st.pin = '123456';
    G.ensureWords();
    return G.st;
  };

  G.ensureWords = function () {
    G.st.list.forEach(function (w) {
      if (!G.st.words[w]) G.st.words[w] = { rung: 0, right: 0, wrong: 0, tags: {}, okDays: [], okFull: 0, last: 0 };
    });
  };

  var timer = null, cloud = null, uid = null;
  G.save = function () {
    G.st.savedAt = Date.now();
    if (G.st.log.length > 250) G.st.log = G.st.log.slice(-250);
    if (G.st.reports.length > 12) G.st.reports = G.st.reports.slice(-12);
    try { localStorage.setItem(KEY, JSON.stringify(G.st)); } catch (e) { }
    if (cloud && uid) { clearTimeout(timer); timer = setTimeout(pushCloud, 1500); }
  };
  function pushCloud() {
    try { cloud.doc('data/users/' + uid + '/save').set({ json: JSON.stringify(G.st), at: G.st.savedAt }).catch(function () { }); } catch (e) { }
  }

  // Cloud sync when running as a claude.ai artifact (db + user capabilities). Never required.
  G.initCloud = function (onNewer) {
    if (!window.claude || !claude.use) return;
    Promise.all([claude.use('db'), claude.use('user')]).then(function (r) {
      var db = r[0], user = r[1];
      if (!db || !user || !user.id) return;
      return user.id().then(function (id) {
        if (!id) return;
        cloud = db; uid = id;
        return db.doc('data/users/' + id + '/save').get().then(function (snap) {
          if (snap && snap.exists) {
            var d = snap.data();
            if (d && d.at > (G.st.savedAt || 0)) {
              try { G.st = Object.assign(fresh(), JSON.parse(d.json)); G.ensureWords(); onNewer && onNewer(); } catch (e) { }
            }
          } else if (!(snap && snap.metadata && snap.metadata.fromCache)) { pushCloud(); }
        });
      });
    }).catch(function () { });
  };

  /* ---------- Learning ladder ----------
     rung 0 meet -> 1 choose -> 2 tiles -> 3 missing letters -> 4 full typing from audio.
     Mastered = 3 correct full recalls on at least 2 different days. */
  G.MODES = ['meet', 'choose', 'tiles', 'missing', 'type'];
  G.MODE_HE = { meet: 'הכרות', choose: 'בחירה', tiles: 'אריחים', missing: 'השלמה', type: 'הכתבה' };

  G.isMastered = function (w) { var x = G.st.words[w]; return !!x && x.okFull >= 3 && x.okDays.length >= 2; };

  G.record = function (w, mode, ok, res, extra) {
    var x = G.st.words[w]; if (!x) return { mastered: false };
    var was = G.isMastered(w);
    x.last = Date.now();
    if (ok) {
      x.right++;
      if (mode === 'type' && !(extra && extra.hint)) {
        x.okFull++;
        var d = G.today(); if (x.okDays.indexOf(d) < 0) x.okDays.push(d);
      }
      if (mode !== 'meet' && x.rung < 4 && !(extra && extra.retry)) x.rung++;
    } else {
      x.wrong++;
      if (x.rung > 1) x.rung--;
      (res && res.tags || []).forEach(function (t) { x.tags[t] = (x.tags[t] || 0) + 1; });
      if (mode === 'type' && x.okFull > 0) x.okFull = Math.max(0, x.okFull - 1);
    }
    G.st.log.push({ w: w, m: mode, ok: ok, a: extra && extra.typed || '', tags: res && res.tags || [], at: Date.now(), hint: !!(extra && extra.hint) });
    var now = G.isMastered(w);
    if (now && !was) { G.st.mastered[w] = Date.now(); return { mastered: true }; }
    return { mastered: false };
  };

  // Need score: lower rung, more recent errors, not mastered => more practice.
  function need(w) {
    var x = G.st.words[w], s = (4 - x.rung) * 3 + x.wrong * 0.5 - x.right * 0.2;
    if (G.isMastered(w)) s -= 8;
    if (Date.now() - x.last > 864e5) s += 2;
    return s + Math.random() * 2;
  }

  G.buildRound = function (n) {
    n = n || 12;
    var list = G.st.list.slice();
    var sorted = list.sort(function (a, b) { return need(b) - need(a); });
    // introduce at most 4 new words per round (meet card), so new lists are not overwhelming
    var fresh = sorted.filter(function (w) { return G.st.words[w].rung === 0; }).slice(0, 4);
    var pool = sorted.filter(function (w) { return G.st.words[w].rung > 0 || fresh.indexOf(w) > -1; });
    if (!pool.length) pool = sorted.slice(0, 4);
    var q = [], i = 0, prev = null;
    fresh.forEach(function (w) { q.push({ w: w, mode: 'meet' }); });
    while (q.filter(function (x) { return x.mode !== 'meet'; }).length < n && i < 200) {
      var w = pool[i % pool.length]; i++;
      if (w === prev && pool.length > 1) continue;
      var r = Math.max(1, G.st.words[w].rung);
      if (G.isMastered(w)) r = 4;
      // after a meet card the word starts at "choose"
      q.push({ w: w, mode: G.MODES[r] }); prev = w;
    }
    // interleave: meet card directly before first practice of that word
    var out = [], met = {};
    q.filter(function (x) { return x.mode !== 'meet'; }).forEach(function (x) {
      if (fresh.indexOf(x.w) > -1 && !met[x.w]) { out.push({ w: x.w, mode: 'meet' }); met[x.w] = 1; }
      out.push(x);
    });
    return out;
  };
})(window.G);
