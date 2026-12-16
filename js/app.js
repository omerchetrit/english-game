/* Spell City — screens, game modes, rewards. */
(function (G) {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var info = function (w) { return G.wordInfo(w, G.st.custom); };

  var I = {
    coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffd43d"/><circle cx="12" cy="12" r="7" fill="none" stroke="#b87800" stroke-width="2"/><path d="M12 8v8M10 10h3.5a1.5 1.5 0 010 3H10" stroke="#b87800" stroke-width="1.8" fill="none"/></svg>',
    sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8a5 5 0 010 8M19 5a9 9 0 010 14"/></svg>',
    mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>',
    speak: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8a5 5 0 010 8"/></svg>',
    slow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="7"/><path d="M12 13V9M12 13l3 2M10 3h4"/></svg>',
    car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 15v-3l2-5h11l3 5h2v3z"/><circle cx="7.5" cy="16" r="2" fill="currentColor"/><circle cx="17" cy="16" r="2" fill="currentColor"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 01-10 0zM7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 14v4M8 20h8"/></svg>',
    coach: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z"/></svg>',
    test: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M8.5 10l1.5 1.5L13 8.5M8.5 16h7"/></svg>',
    gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13M12 8S10 3 7.5 4.5 9 8 12 8zM12 8s2-5 4.5-3.5S15 8 12 8z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0012 3z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M5 12l5 5 9-10"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    chest: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 10a5 5 0 015-5h8a5 5 0 015 5v9H3zM3 12h18"/><rect x="10" y="10" width="4" height="5" rx="1" fill="currentColor"/></svg>',
    fuel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 21V5a2 2 0 012-2h6a2 2 0 012 2v16M3 21h12M6.5 7h5v4h-5zM14 11h2a2 2 0 012 2v4a1.5 1.5 0 003 0V9l-3-3"/></svg>',
    wheel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 14.5V21M9.8 11L3.5 9.5M14.2 11l6.3-1.5"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 7 7 .6-5.3 4.7L18.3 22 12 18l-6.3 4 1.6-7.7L2 9.6 9 9z"/></svg>'
  };
  G.I = I;

  var view = $('#view'), hud = $('#hud');
  var R = null; // current round
  var screen = 'home';

  /* ---------------- HUD ---------------- */
  function renderHud() {
    var lp = G.levelProgress();
    hud.innerHTML =
      '<div class="brand"><div class="lvl" style="--p:' + lp.pct.toFixed(0) + '"><b>' + lp.l + '</b></div>' +
      '<div class="rank"><b>' + esc(G.RANKS[lp.l - 1] || G.RANKS[G.RANKS.length - 1]) + '</b><small dir="ltr">' + lp.cur + ' / ' + lp.need + ' XP</small></div></div>' +
      '<div class="pill fuel" id="fuelPill" aria-label="דלק">' + I.fuel + '<span id="fuelN" dir="ltr">' + G.fmtFuel(G.st.fuel) + '</span></div>' +
      '<div class="pill coin" id="coinPill" aria-label="מטבעות">' + I.coin + '<span id="coinN">' + G.st.coins + '</span></div>' +
      '<button class="ibtn" id="sndBtn" aria-label="צליל">' + (G.st.settings.sound ? I.sound : I.mute) + '</button>' +
      '<button class="ibtn' + (pendingParent() ? ' dot' : '') + '" id="parBtn" aria-label="אזור הורים">' + I.lock + '</button>';
    $('#sndBtn').onclick = function () { G.st.settings.sound = !G.st.settings.sound; G.save(); renderHud(); };
    $('#parBtn').onclick = function () { parentGate(parentPanel); };
  }
  function pendingParent() { return G.st.requests.some(function (q) { return q.status === 'wait'; }) || !!G.st.pendingPaper; }
  function bumpCoins() { var n = $('#coinN'); if (n) n.textContent = G.st.coins; }
  function fuelPop(sec, full) {
    var p = $('#fuelPill'); if (!p) return; var r = p.getBoundingClientRect(), el = document.createElement('div');
    el.className = 'fuelpop'; el.textContent = full ? (sec > 0.5 ? '+' + G.fmtFuel(sec) + ' · ' : '') + 'המיכל מלא' : '+' + G.fmtFuel(sec);
    el.style.left = (r.left + r.width / 2) + 'px'; el.style.top = (r.bottom + 4) + 'px'; document.body.appendChild(el); setTimeout(function () { el.remove(); }, 1300);
  }
  function bumpFuel(pulse) { var n = $('#fuelN'); if (n) n.textContent = G.fmtFuel(G.st.fuel); var p = $('#fuelPill'); if (p && pulse) { p.classList.remove('pulse'); void p.offsetWidth; p.classList.add('pulse'); } }

  function flyCoins(fromEl, n) {
    var pill = $('#coinPill'); if (!pill || !fromEl) return;
    var a = fromEl.getBoundingClientRect(), b = pill.getBoundingClientRect();
    var k = Math.min(10, Math.max(3, n));
    for (var i = 0; i < k; i++) (function (i) {
      var s = document.createElement('div'); s.className = 'fly'; s.innerHTML = I.coin;
      s.style.left = (a.left + a.width / 2 + (Math.random() - 0.5) * 80) + 'px'; s.style.top = (a.top + a.height / 2 + (Math.random() - 0.5) * 30) + 'px';
      document.body.appendChild(s);
      setTimeout(function () { s.style.transform = 'translate(' + (b.left - parseFloat(s.style.left)) + 'px,' + (b.top - parseFloat(s.style.top)) + 'px) scale(.8)'; }, 20 + i * 45);
      setTimeout(function () { s.remove(); G.sfx.coin(i % 5); bumpCoins(); }, 840 + i * 45);
    })(i);
  }
  function flash(txt, cls) {
    var f = document.createElement('div'); f.className = 'flash'; f.innerHTML = '<b class="' + (cls || '') + '">' + esc(txt) + '</b>';
    document.body.appendChild(f); setTimeout(function () { f.remove(); }, 950);
  }
  function overlay(html, onBind) {
    var o = document.createElement('div'); o.className = 'overlay'; o.innerHTML = '<div class="panel stack">' + html + '</div>';
    document.body.appendChild(o);
    var close = function () { o.remove(); };
    onBind && onBind(o, close);
    return close;
  }

  /* ---------------- Home ---------------- */
  function home() {
    screen = 'home'; R = null; G.sceneCruise(140);
    renderHud();
    var goal = G.nextGoal(), d = G.dayRec(), wd = G.weekDays(), ms = G.missionState();
    var mastered = G.st.list.filter(G.isMastered).length;
    var dayNames = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'], todayIdx = new Date().getDay(), wk = G.weekKey();
    var weekHtml = dayNames.map(function (n, i) {
      var dt = new Date(wk + 'T12:00'); dt.setDate(dt.getDate() + i);
      var rec = G.st.days[G.today(dt)];
      return '<b class="' + (rec && rec.rounds ? 'on' : '') + (i === todayIdx ? ' now' : '') + '">' + n + '</b>';
    }).join('');
    var capped = (d.q || 0) >= G.FULL_Q;
    view.className = 'home';
    var mDone = ms.filter(function (x) { return x.claimed; }).length, mReady = ms.some(function (x) { return x.val >= x.m.goal && !x.claimed; });
    view.innerHTML =
      '<div class="title"><div class="logo">SPELL<span>CITY</span></div><div class="tag">עיר האיות · הכנה להכתבה באנגלית</div></div>' +
      '<div class="sheet stack"><div class="panel stack">' +
      (goal ? '<div class="row" style="justify-content:space-between"><span>היעד הבא: <b>' + esc(goal.he) + '</b></span><span class="coin" dir="ltr">' + Math.min(G.st.coins, goal.price) + ' / ' + goal.price + '</span></div><div class="bar gold"><i style="width:' + Math.min(100, G.st.coins / Math.max(1, goal.price) * 100) + '%"></i></div>' : '<div>קנית את כל מה שזמין כרגע! פריטים חדשים מגיעים כל שבוע.</div>') +
      '<button class="btn go big" id="goBtn">' + I.play + 'סע! סבב אימון</button>' +
      (G.driveStart ? '<div class="grid2"><button class="btn cy big" id="drvBtn"' + (G.st.fuel < 3 || G.playLeft() <= 0 ? ' disabled' : '') + '>' + I.wheel + 'נהיגה חופשית</button><button class="btn gold big" id="raceBtn"' + (G.st.fuel < 3 || G.playLeft() <= 0 ? ' disabled' : '') + '>' + I.trophy + 'מרוץ</button></div>' +
        '<div class="row small" style="justify-content:center">' + I.fuel.replace('<svg', '<svg width="18" height="18" style="color:var(--ok)"') + '<span class="tank"><i style="width:' + (G.st.fuel / G.tankMax() * 100) + '%"></i></span><b dir="ltr">' + G.fmtFuel(G.st.fuel) + '</b></div>' +
        (G.playLeft() <= 0 ? '<div class="note">סיימת את זמן המשחק של היום. הדלק שצברת נשמר למחר.</div>' : G.st.fuel < 3 ? '<div class="note">המיכל ריק. כל תשובה נכונה בסבב אימון מוסיפה זמן נהיגה.</div>' : '') : '') +
      '<div class="note">' + (G.driveStart ? 'כל תשובה נכונה = <b dir="ltr">+' + G.fmtFuel(G.fuelPerAnswer(false)) + '</b> דקות נהיגה. ' : '') + (capped ? 'ענית היום על ' + G.FULL_Q + ' שאלות — מעכשיו רבע מטבעות (הדלק לא מושפע).' : '') + '</div>' +
      '<div class="grid4">' +
      '<button class="tile" id="shopBtn">' + I.car + 'מוסך</button>' +
      '<button class="tile" id="testBtn">' + I.test + 'מבחן<span class="note" dir="ltr">' + mastered + '/' + G.st.list.length + '</span></button>' +
      '<button class="tile" id="colBtn">' + I.trophy + 'אוסף</button>' +
      '<button class="tile" id="coachBtn">' + I.coach + 'מאמן</button>' +
      '</div>' +
      '<div class="week">' + weekHtml + '</div>' +
      (wd >= 5 && !G.st.chests[wk] ? '<button class="btn gold" id="chestBtn">' + I.chest + 'פתח את תיבת השבוע!</button>' : '') +
      '<button class="btn' + (mReady ? ' gold' : '') + '" id="misBtn">' + I.star + 'משימות היום <span dir="ltr">' + mDone + '/' + ms.length + '</span>' + (mReady ? ' — יש פרס לאסוף!' : '') + '</button>' +
      '</div></div>';
    $('#misBtn').onclick = missions;
    if ($('#drvBtn')) $('#drvBtn').onclick = function () { G.unlockAudio(); driveScreen(); };
    if ($('#raceBtn')) $('#raceBtn').onclick = function () { G.unlockAudio(); raceMenu(); };
    $('#goBtn').onclick = function () { G.unlockAudio(); startRound(); };
    $('#shopBtn').onclick = function () { shop('car'); };
    $('#testBtn').onclick = testMenu;
    $('#colBtn').onclick = collection;
    $('#coachBtn').onclick = coachScreen;
    var cb = $('#chestBtn'); if (cb) cb.onclick = function () { var n = G.claimWeekChest(); G.save(); G.sfx.level(); flyCoins(cb, n); setTimeout(home, 900); };
    if (!G.st.seenIntro) intro();
  }

  function missions() {
    var ms = G.missionState();
    overlay('<h2>משימות היום</h2><div style="text-align:start">' + ms.map(function (s) {
      var done = s.val >= s.m.goal;
      return '<div class="mission"><span class="check ' + (s.claimed ? 'on' : '') + '">' + (s.claimed ? I.check : '') + '</span><span style="flex:1">' + esc(s.m.he) + '</span>' +
        (done && !s.claimed ? '<button class="btn gold" data-m="' + s.m.id + '" style="min-height:40px">קבל ' + G.EARN.mission + '</button>' : '<div class="bar"><i style="width:' + (s.val / s.m.goal * 100) + '%"></i></div><span class="small mute" dir="ltr">' + s.val + '/' + s.m.goal + '</span>') + '</div>';
    }).join('') + '</div><p class="small mute">5 ימי אימון בשבוע = תיבת שבוע עם ' + G.EARN.weekStreak + ' מטבעות. יום שמפספסים לא מוחק כלום.</p><button class="btn cy" id="cl">סגור</button>', function (o, close) {
      $('#cl', o).onclick = function () { close(); home(); };
      $$('[data-m]', o).forEach(function (b) { b.onclick = function () { var n = G.claimMission(b.dataset.m); G.save(); G.sfx.buy(); flyCoins(b, n); setTimeout(function () { close(); home(); }, 900); }; });
    });
  }

  function intro() {
    overlay('<div class="logo" style="font-size:42px">SPELL<span>CITY</span></div>' +
      '<p>כל מילה שתכתוב נכון ממלאת <b style="color:var(--ok)">דלק</b> ומרוויחה <b class="coin">מטבעות</b>.</p><p>עם הדלק יוצאים ל<b>נהיגה חופשית</b> בעיר: פניות, מכוניות, מכשולים ויהלומים.</p>' +
      '<p>במטבעות קונים רכבים, שדרוגי מנוע וצמיגים, צבעים ושכונות. אין כאן קניות בכסף אמיתי — רק מה שהרווחת בעצמך.</p>' +
      '<p class="small mute">בסוף כל סבב המאמן מסביר איפה כדאי להתחזק. בהצלחה בהכתבה!</p>' +
      '<button class="btn go big" id="introGo">יאללה, נוסעים</button>', function (o, close) {
        $('#introGo', o).onclick = function () { G.st.seenIntro = true; G.save(); G.unlockAudio(); close(); };
      });
  }

  /* ---------------- Round ---------------- */
  function startRound() {
    R = { q: G.buildRound(12), i: 0, att: [], fuel: 0, coins: 0, combo: 0, best: 0, missed: {}, mastered: [], startLvl: G.level() };
    screen = 'round'; G.sceneCruise(220);
    next();
  }

  function advance(counts) {
    R.i++;
    if (counts) R.since = (R.since || 0) + 1;
    next();
  }
  function practiceCount() { return R.q.filter(function (x) { return x.mode !== 'meet'; }).length; }
  function trackHtml() {
    var k = 0, cur = 0, items = [];
    R.q.forEach(function (x, j) { if (x.mode === 'meet') return; if (j === R.i) cur = k; items.push(x); k++; });
    return '<div class="track">' + items.map(function (x, j) { return '<i class="' + (x.res === true ? 'ok' : x.res === false ? 'no' : (R.q[R.i] === x ? 'cur' : '')) + '"></i>'; }).join('') + '</div>';
  }

  function next() {
    if (R.i >= R.q.length) return endRound();
    var it = R.q[R.i], w = it.w, x = G.st.words[w];
    if (it.mode !== 'meet') it.mode = it.force || (G.isMastered(w) ? 'type' : G.MODES[Math.max(1, x.rung)]);
    it.hint = false; it.retry = false;
    ({ meet: modeMeet, choose: modeChoose, tiles: modeTiles, missing: modeMissing, type: modeType })[it.mode](it);
  }

  function frame(it, body) {
    view.className = '';
    var top = '<div class="row" style="justify-content:space-between"><button class="ibtn" id="quit" aria-label="חזרה">' + I.back + '</button>' +
      '<span class="mode">' + (it.mode === 'meet' ? '<b>מילה חדשה</b>' : 'שלב: <b>' + G.MODE_HE[it.mode] + '</b>') + '</span>' +
      '<span class="combo">' + (R.combo >= 2 ? 'קומבו x' + R.combo : '') + '</span></div>' + trackHtml();
    view.innerHTML = '<div class="sheet"><div class="panel stack" id="card">' + top + body + '</div></div>';
    $('#quit').onclick = function () {
      overlay('<h2>לצאת מהסבב?</h2><p class="mute">המטבעות שכבר הרווחת נשמרים.</p><div class="grid2"><button class="btn" id="stay">להמשיך</button><button class="btn go" id="leave">לצאת</button></div>', function (o, close) {
        $('#stay', o).onclick = close; $('#leave', o).onclick = function () { close(); G.save(); home(); };
      });
    };
  }
  function hearBtns() { return '<div class="hear"><button class="btn cy" id="say" aria-label="השמע">' + I.speak + 'שמע</button><button class="btn" id="sayS" aria-label="השמע לאט">' + I.slow + 'לאט</button></div>'; }
  function bindHear(w, s) {
    var i = info(w);
    var a = $('#say'), b = $('#sayS');
    if (a) a.onclick = function () { G.dictate(w, s ? i.sent : '', false); };
    if (b) b.onclick = function () { G.say(w, true); };
  }
  function chunked(w) {
    var i = info(w), p = i.trap ? w.indexOf(i.trap) : -1;
    if (p < 0) return esc(w);
    return esc(w.slice(0, p)) + '<span class="trap">' + esc(i.trap) + '</span>' + esc(w.slice(p + i.trap.length));
  }
  function promptLine(w) {
    var i = info(w);
    return G.st.settings.prompt === 'he' && i.he ? '<div class="ask">כתוב באנגלית: <b>' + esc(i.he) + '</b></div>' : '<div class="he">' + (i.he ? esc(i.he) : '&nbsp;') + '</div>';
  }

  // Meet: see, hear, meaning, tricky chunk, memory trick
  function modeMeet(it) {
    var i = info(it.w);
    frame(it, '<div class="word">' + chunked(it.w) + '</div><div class="he">' + esc(i.he) + '</div>' + hearBtns() +
      (i.tip ? '<div class="small"><b>החלק הקשה (בצהוב):</b> ' + esc(i.tip) + '</div>' : '') +
      (i.memo ? '<div class="memo"><b>טריק לזכירה:</b> ' + esc(i.memo) + '</div>' : '') +
      (i.sent ? '<div class="en small mute" style="text-align:center;font-family:Rubik">' + esc(i.sent) + '</div>' : '') +
      '<button class="btn go big" id="nx">הבנתי, נמשיך</button>');
    bindHear(it.w, true); G.say(it.w);
    $('#nx').onclick = function () { G.record(it.w, 'meet', true); if (G.st.words[it.w].rung < 1) G.st.words[it.w].rung = 1; R.i++; next(); };
  }

  // Choose: hear, pick the correct spelling among 3
  function modeChoose(it) {
    var i = info(it.w), opts = shuffle([it.w].concat(shuffle(i.wrong).slice(0, 2)));
    frame(it, '<div class="ask">איך כותבים את המילה ששמעת?</div>' + hearBtns() + promptLine(it.w) +
      '<div class="opts">' + opts.map(function (o) { return '<button class="opt" data-o="' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div>');
    bindHear(it.w); G.say(it.w);
    $$('.opt').forEach(function (b) {
      b.onclick = function () {
        $$('.opt').forEach(function (x) { x.disabled = true; if (x.dataset.o === it.w) x.classList.add('ok'); });
        if (b.dataset.o !== it.w) b.classList.add('no');
        answer(it, b.dataset.o, b);
      };
    });
  }

  // Tiles: build the word from letter tiles (+distractors once the word is familiar)
  function modeTiles(it) {
    var w = it.w, extra = G.st.words[w].right > 2 ? 'aeiou'.replace(/./g, function (c) { return w.indexOf(c) < 0 ? c : ''; }).slice(0, 2) : '';
    var letters = shuffle((w + extra).split('')), placed = [];
    frame(it, '<div class="ask">בנה את המילה מהאותיות</div>' + hearBtns() + promptLine(w) +
      '<div class="slots" id="slots"></div><div class="tiles" id="tiles">' + letters.map(function (l, k) { return '<button class="ltile" data-k="' + k + '">' + esc(l) + '</button>'; }).join('') + '</div>' +
      '<div class="row" style="justify-content:center"><button class="btn" id="undo">מחק אחרון</button></div>');
    bindHear(w); G.say(w);
    function draw() {
      var s = ''; for (var j = 0; j < w.length; j++) s += '<div class="slot' + (j === placed.length ? ' cur' : '') + '">' + (placed[j] != null ? esc(letters[placed[j]]) : '') + '</div>';
      $('#slots').innerHTML = s;
      $$('.ltile').forEach(function (b) { b.classList.toggle('used', placed.indexOf(+b.dataset.k) > -1); });
    }
    draw();
    $$('.ltile').forEach(function (b) {
      b.onclick = function () {
        if (placed.length >= w.length) return;
        G.sfx.tap(); placed.push(+b.dataset.k); draw();
        if (placed.length === w.length) answer(it, placed.map(function (k) { return letters[k]; }).join(''), $('#slots'));
      };
    });
    $('#undo').onclick = function () { placed.pop(); draw(); };
  }

  // Keyboard (custom: no autocorrect leaks, big keys)
  var keyHandler = null;
  function keyboard(onKey, withEnter) {
    var rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
    var html = (withEnter ? '<button class="btn cy big kbgo" data-k="enter">' + I.check + 'בדוק</button>' : '') + '<div class="kb">' + rows.map(function (r, k) {
      return '<div>' + (k === 2 ? '<button class="wide" data-k="back" aria-label="מחק">⌫</button>' : '') + r.split('').map(function (c) { return '<button data-k="' + c + '">' + c + '</button>'; }).join('') + (k === 2 ? '<span class="wide"></span>' : '') + '</div>';
    }).join('') + '</div>';
    setTimeout(function () {
      $$('.kb button, .kbgo').forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); b.classList.add('hit'); setTimeout(function () { b.classList.remove('hit'); }, 110); G.sfx.tap(); onKey(b.dataset.k); }); });
    }, 0);
    keyHandler = function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[a-zA-Z]$/.test(e.key)) { onKey(e.key.toLowerCase()); e.preventDefault(); }
      else if (e.key === 'Backspace') { onKey('back'); e.preventDefault(); }
      else if (e.key === 'Enter') { onKey('enter'); e.preventDefault(); }
    };
    return html;
  }
  document.addEventListener('keydown', function (e) { if (keyHandler && !e.target.closest('input,textarea')) keyHandler(e); });

  // Missing: fill the tricky chunk
  function modeMissing(it) {
    var w = it.w, i = info(it.w), p = w.indexOf(i.trap), len = i.trap.length;
    if (p < 0 || len >= w.length) { p = 1; len = Math.min(3, w.length - 1); }
    var typed = '';
    frame(it, '<div class="ask">השלם את האותיות החסרות</div>' + hearBtns() + promptLine(w) + '<div class="slots" id="slots"></div>' +
      '<div class="row" style="justify-content:center"><button class="btn" id="hint">' + I.bulb + 'רמז</button></div>' + keyboard(function (k) {
        if (k === 'back') typed = typed.slice(0, -1);
        else if (k === 'enter') { if (typed.length === len) done(); return; }
        else if (typed.length < len) typed += k;
        draw(); if (typed.length === len) setTimeout(done, 150);
      }));
    bindHear(w); G.say(w);
    var finished = false;
    function draw() {
      var s = '';
      for (var j = 0; j < w.length; j++) {
        if (j < p || j >= p + len) s += '<div class="slot fixed">' + esc(w[j]) + '</div>';
        else { var q = j - p; s += '<div class="slot' + (q === typed.length ? ' cur' : '') + '">' + esc(typed[q] || '') + '</div>'; }
      }
      $('#slots').innerHTML = s;
    }
    function done() { if (finished) return; finished = true; keyHandler = null; answer(it, w.slice(0, p) + typed + w.slice(p + len), $('#slots')); }
    draw();
    $('#hint').onclick = function () { it.hint = true; typed = w.substr(p, typed.length + 1).slice(0, len); if (typed.length >= len) typed = typed.slice(0, len - 1); draw(); $('#hint').disabled = true; };
  }

  // Type: full dictation from audio
  function modeType(it) {
    var w = it.w, typed = '';
    frame(it, '<div class="ask">' + (G.st.settings.prompt === 'he' ? '' : 'הקשב וכתוב את המילה') + '</div>' + hearBtns() + promptLine(w) +
      '<div class="typed" id="typed"></div><div class="row" style="justify-content:center"><button class="btn" id="hint">' + I.bulb + 'רמז (חצי פרס)</button></div>' + keyboard(function (k) {
        if (k === 'back') typed = typed.slice(0, -1);
        else if (k === 'enter') { if (typed.length) { keyHandler = null; answer(it, typed, $('#typed')); } return; }
        else if (typed.length < 20) typed += k;
        draw();
      }, true));
    bindHear(w, true); G.say(w);
    function draw() { $('#typed').innerHTML = esc(typed) + '<span class="caret"></span>'; }
    draw();
    $('#hint').onclick = function () {
      it.hint = true; $('#hint').disabled = true;
      var n = w.length; $('#hint').innerHTML = 'מתחילה ב-<b class="en">' + esc(w[0]) + '</b> · ' + n + ' אותיות';
    };
  }

  /* ---------- Answer handling ---------- */
  function rewardFor(it, w) {
    var E = G.EARN, f = G.roundFactor();
    if (G.isMastered(w) && it.mode === 'type') return E.masteredType * f;
    var base = it.mode === 'type' ? (it.hint ? E.typeHelped : E.type) : E[it.mode] || 1;
    if (it.mode !== 'type' && it.hint) base = base / 2;
    if (it.retry) base = base / 2;
    return base * f;
  }

  function answer(it, typed, el) {
    var w = it.w, inf = info(w), res = G.analyze(w, typed, inf);
    if (!(res.almost && !it.retry && (it.mode === 'type' || it.mode === 'missing')) || res.ok) { var dq = G.dayRec(); dq.q = (dq.q || 0) + 1; }
    if (res.ok) {
      var wasMissed = R.missed[w], d0 = G.dayRec();
      var rec = G.record(w, it.mode, true, res, { typed: typed, hint: it.hint, retry: it.retry });
      var c = G.earn(rewardFor(it, w));
      R.combo++; R.best = Math.max(R.best, R.combo);
      if (R.combo % 5 === 0) { c += G.earn(G.EARN.combo5 * G.roundFactor()); }
      if (rec.mastered) { c += G.earn(G.EARN.mastered); R.mastered.push(w); }
      var fu = G.fuelPerAnswer(it.hint || it.retry) + (rec.mastered ? G.fuelCfg().fuelMastered : 0), got = G.addFuel(fu);
      R.fuel += got; d0.fuelEarned = (d0.fuelEarned || 0) + got; bumpFuel(true); fuelPop(got, got < fu - 0.5);
      R.coins += c;
      var d = G.dayRec();
      if (it.mode === 'type' && !it.hint) d.typed = (d.typed || 0) + 1;
      if (wasMissed) { d.fixed = (d.fixed || 0) + 1; delete R.missed[w]; }
      if (it.res === undefined) it.res = true;
      R.att.push({ w: w, mode: it.mode, ok: true, typed: typed, tags: [], hint: it.hint });
      G.save();
      G.sfx.good(); G.sceneBoost(it.mode === 'type' ? 1 : 0.7);
      flash(rec.mastered ? 'שולט במילה!' : ['מעולה!', 'אש!', 'בול!', 'יפה מאוד!', 'כל הכבוד!'][Math.floor(Math.random() * 5)]);
      if (c) flyCoins(el, c);
      if (el && el.classList) $$('.slot', el.parentNode).forEach(function (s) { if (!s.classList.contains('fixed')) s.classList.add('ok'); });
      setTimeout(function () { advance(true); }, rec.mastered ? 1500 : 1000);
      return;
    }
    // almost: one letter off -> one retry at half reward (typing modes only)
    if (res.almost && !it.retry && (it.mode === 'type' || it.mode === 'missing')) {
      it.retry = true; G.sfx.almost(); flash('כמעט!', 'al');
      var box = document.createElement('div'); box.className = 'memo small'; box.style.textAlign = 'center';
      box.textContent = 'כמעט! כתבת "' + typed + '" — יש אות אחת לא במקום. נסה שוב (חצי פרס).';
      // re-open the same task for one retry
      setTimeout(function () { ({ missing: modeMissing, type: modeType })[it.mode](it); var card = $('#card'); if (card) card.insertBefore(box, card.children[2]); }, 900);
      return;
    }
    // wrong
    it.res = false; R.combo = 0; R.missed[w] = 1;
    G.record(w, it.mode, false, res, { typed: typed, hint: it.hint });
    R.att.push({ w: w, mode: it.mode, ok: false, typed: typed, tags: res.tags, hint: it.hint });
    G.save(); G.sfx.bad(); G.sceneBump();
    // re-queue this word 3 items later (one rung lower)
    var at = Math.min(R.q.length, R.i + 4);
    R.q.splice(at, 0, { w: w, mode: 'auto', rq: true });
    setTimeout(function () { explain(it, typed, res); }, it.mode === 'choose' ? 700 : 200);
  }

  function explain(it, typed, res) {
    var w = it.w, i = info(w), tagsHe = res.tags.map(function (t) { return G.TAGS[t] ? G.TAGS[t].he : ''; }).filter(Boolean);
    var copy = '', miss = 0;
    frame(it, '<div class="row" style="justify-content:center;gap:8px"><b>בוא נתקן ביחד</b><button class="btn cy" id="say" style="min-height:40px">' + I.speak + 'שמע</button></div>' +
      '<div class="diff">' + res.diff.map(function (d) { return '<span class="' + (d.s === 'ok' ? '' : d.s) + '">' + esc(d.c) + '</span>'; }).join('') + '</div>' +
      '<div class="row" style="justify-content:center"><span class="yours">' + esc(typed) + '</span>' + tagsHe.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>' +
      '<div class="small">' + esc(res.fb) + (i.memo ? '<br><b style="color:var(--gold)">טריק:</b> ' + esc(i.memo) : '') + '</div>' +
      '<div class="small mute" style="text-align:center">עכשיו הקלד את <span class="en" style="color:var(--gold)">' + chunked(w) + '</span> אות אחרי אות:</div>' +
      '<div class="typed" id="typed"></div>' + keyboard(function (k) {
        if (k === 'back' || k === 'enter') return;
        if (k === w[copy.length]) { copy += k; miss = 0; draw(); }
        else { miss++; G.sfx.bad(); var t = $('#typed'); t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake'); draw(); }
        if (copy === w) { keyHandler = null; G.sfx.good(); setTimeout(function () { advance(true); }, 500); }
      }));
    bindHear(w);
    G.say(w, true);
    function draw() { var t = $('#typed'); t.innerHTML = esc(copy) + '<span class="caret"></span>' + (miss >= 2 && copy.length < w.length ? '<span class="ghost">' + esc(w[copy.length]) + '</span>' : ''); }
    draw();
  }

  /* ---------- End of round ---------- */
  function endRound() {
    view.className = '';
    keyHandler = null;
    var d = G.dayRec(), first = d.rounds === 0, bonus = 0;
    d.rounds++;
    if (first) bonus += G.earn(G.EARN.firstRound);
    R.coins += bonus;
    var legends = G.checkLegends();
    var lvlUp = G.level() > R.startLvl;
    var n = R.att.filter(function (a) { return a.mode !== 'meet'; }), okFirst = R.q.filter(function (x) { return x.mode !== 'meet' && !x.rq && x.res === true; }).length;
    var total = R.q.filter(function (x) { return x.mode !== 'meet' && !x.rq && x.res !== undefined; }).length;
    var rep = G.localReport(R.att);
    G.st.reports.push(rep); G.save();
    screen = 'end'; G.sceneCruise(300);
    renderHud();
    view.innerHTML = '<div class="sheet"><div class="panel stack" id="endCard">' +
      '<h2 style="text-align:center">הסבב הושלם!</h2>' +
      '<div class="grid3" style="text-align:center"><div><div class="burst" id="tally">0</div><div class="small mute">מטבעות</div></div><div><div class="burst" dir="ltr" style="color:var(--cyan)">' + okFirst + '/' + total + '</div><div class="small mute">נכון</div></div><div><div class="burst" dir="ltr" style="color:var(--pink)">x' + R.best + '</div><div class="small mute">קומבו שיא</div></div></div>' +
      (first ? '<div class="note" style="text-align:center">כולל בונוס סבב ראשון היום: +' + G.EARN.firstRound + '</div>' : '') +
      (R.mastered.length ? '<div class="memo" style="text-align:center"><b>מילים חדשות בשליטה:</b> ' + R.mastered.map(function (w) { return '<span class="chip en">' + esc(w) + '</span>'; }).join(' ') + ' (+' + G.EARN.mastered + ' לכל אחת)</div>' : '') +
      '<div class="memo row" style="justify-content:center"><b style="color:var(--ok)">+' + Math.round(R.fuel) + ' דלק</b><span class="tank"><i style="width:' + (G.st.fuel / G.tankMax() * 100) + '%"></i></span><span dir="ltr" class="small">' + Math.round(G.st.fuel) + '/' + G.tankMax() + '</span>' + (G.st.fuel >= G.tankMax() ? '<span class="small">המיכל מלא!</span>' : '') + '</div>' +
      '<div id="rep"></div>' +
      (G.driveStart && G.st.fuel >= 3 ? '<button class="btn cy big" id="drvB">' + I.wheel + 'יאללה לנהיגה!</button>' : '') +
      '<div class="grid2"><button class="btn" id="homeB">לעיר</button><button class="btn go" id="again">' + I.play + 'עוד סבב</button></div></div></div>';
    if ($('#drvB')) $('#drvB').onclick = driveScreen;
    var k = 0, tg = R.coins, el = $('#tally'), iv = setInterval(function () { k = Math.min(tg, k + Math.max(1, Math.ceil(tg / 25))); el.textContent = k; if (k % 3 === 0) G.sfx.coin(k % 5); if (k >= tg) clearInterval(iv); }, 40);
    showReport($('#rep'), rep, true);
    $('#homeB').onclick = home;
    $('#again').onclick = startRound;
    if (lvlUp) setTimeout(function () { levelUp(); }, 1200);
    legends.forEach(function (it, j) { setTimeout(function () { legendPop(it); }, 1800 + j * 400); });
    // AI coach: fetch automatically once the parent enabled it and the child already consented once
    var btn = document.createElement('button'); btn.className = 'btn cy'; btn.innerHTML = I.coach + 'ניתוח מעמיק של המאמן (AI)';
    var holder = $('#rep');
    G.aiAvailable().then(function (ok) {
      if (!ok || !G.st.settings.ai || !holder.isConnected) return;
      var att = R ? R.att.slice() : [];
      holder.appendChild(btn);
      btn.onclick = function () { runAi(att, holder, btn); };
      if (G.st.aiConsented) runAi(att, holder, btn);
    });
  }

  function runAi(att, holder, btn) {
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> המאמן מנתח…';
    G.aiRound(att).then(function (rep) {
      G.st.aiConsented = true; G.st.reports.push(rep); G.save();
      btn.remove(); holder.innerHTML = ''; showReport(holder, rep, true);
    }).catch(function (e) {
      btn.disabled = false; btn.textContent = e && e.code === 'rate_limited' ? 'המאמן עמוס — נסה בעוד דקה' : 'לא הצלחתי להגיע למאמן. נסה שוב';
    });
  }

  function showReport(el, rep, kid) {
    if (!rep) { el.innerHTML = '<p class="mute">עוד אין ניתוח. שחק סבב אחד.</p>'; return; }
    var box = document.createElement('div'); box.className = 'stack';
    var h = document.createElement('div'); h.className = 'row';
    h.innerHTML = '<b>' + (rep.ai ? 'המאמן (AI)' : 'המאמן') + '</b>';
    box.appendChild(h);
    var p = document.createElement('div'); p.textContent = rep.summary; box.appendChild(p);
    (rep.patterns || []).forEach(function (pt) {
      var d = document.createElement('div'); d.className = 'pat';
      var b = document.createElement('b'); b.textContent = pt.name; d.appendChild(b);
      var ws = document.createElement('div'); (pt.words || []).forEach(function (w) { var c = document.createElement('span'); c.className = 'chip en'; c.textContent = w; ws.appendChild(c); }); d.appendChild(ws);
      var t = document.createElement('div'); t.className = 'small'; t.textContent = pt.tip; d.appendChild(t);
      box.appendChild(d);
    });
    if (rep.perWord && rep.perWord.length && rep.ai) {
      rep.perWord.forEach(function (pw) { var d = document.createElement('div'); d.className = 'small'; var b = document.createElement('b'); b.className = 'en'; b.textContent = pw.w + ': '; d.appendChild(b); d.appendChild(document.createTextNode(pw.fb)); box.appendChild(d); });
    }
    if (!kid && rep.parent) { var pn = document.createElement('div'); pn.className = 'memo'; pn.textContent = 'להורה: ' + rep.parent; box.appendChild(pn); }
    el.appendChild(box);
  }

  function levelUp() {
    var l = G.level(), unlocked = G.CATALOG.filter(function (it) { return it.lvl === l; });
    G.sfx.level();
    overlay('<div class="burst">' + l + '</div><h2>עלית דרגה!</h2><p>עכשיו אתה <b>' + esc(G.RANKS[l - 1] || '') + '</b></p>' +
      (unlocked.length ? '<p>נפתחו בחנות: ' + unlocked.map(function (u) { return '<span class="chip">' + esc(u.he) + '</span>'; }).join(' ') + '</p>' : '') +
      '<button class="btn go big" id="ok">מגניב!</button>', function (o, close) { $('#ok', o).onclick = close; });
  }
  function legendPop(it) {
    G.sfx.level();
    overlay('<div class="burst">' + I.star.replace('<svg', '<svg width="80" height="80" style="color:#ffd43d"') + '</div><h2>פריט אגדי נפתח!</h2><p><b>' + esc(it.he) + '</b> — הרווחת אותו בזכות שליטה אמיתית במילים.</p><button class="btn gold big" id="ok">לקחתי!</button>', function (o, close) { $('#ok', o).onclick = close; });
  }

  /* ---------------- Shop / Garage ---------------- */
  function shop(tab) {
    view.className = '';
    screen = 'shop'; G.sceneCruise(90); renderHud();
    var tabs = ['car', 'up', 'paint', 'glow', 'city', 'real'];
    var names = { car: 'דגמים', up: 'שדרוגים', paint: 'צבע', glow: 'ניאון', city: 'שכונות', real: 'פרסים אמיתיים' };
    var body = '';
    if (tab === 'real') {
      body = '<p class="small mute">פרסים שההורים הגדירו. כשמבקשים — המטבעות נשמרים בצד עד שההורה מאשר (ואם לא — הם חוזרים).</p><div class="stack">' +
        (G.st.rewards.length ? G.st.rewards.map(function (r) {
          return '<div class="row panel" style="padding:10px"><span style="flex:1"><b>' + esc(r.name) + '</b></span><span class="coin">' + r.cost + '</span><button class="btn ' + (G.st.coins >= r.cost ? 'gold' : '') + '" data-r="' + esc(r.id) + '" ' + (G.st.coins >= r.cost ? '' : 'disabled') + '>' + I.gift + 'בקש</button></div>';
        }).join('') : '<p>ההורים עוד לא הגדירו פרסים.</p>') +
        G.st.requests.slice(-5).reverse().map(function (q) { return '<div class="small">' + esc(q.name) + ' — ' + (q.status === 'wait' ? 'ממתין לאישור הורה' : q.status === 'ok' ? '<span class="ok-t">אושר!</span>' : '<span class="bad-t">לא אושר, המטבעות הוחזרו</span>') + '</div>'; }).join('') + '</div>';
    } else if (tab === 'up') {
      body = '<p class="small mute">שדרוגים משפיעים על הנהיגה החופשית וחלים על כל הרכבים.</p><div class="stack">' + G.UPGRADES.map(function (u) {
        var l = G.upLvl(u.id), mx = u.prices.length, pr = u.prices[l];
        return '<div class="panel row" style="padding:10px"><div style="flex:1"><b>' + esc(u.he) + '</b><div class="small mute">' + esc(u.desc) + '</div><div class="ladder" style="justify-content:flex-start">' + u.prices.map(function (_, k) { return '<i class="' + (k < l ? 'on' : '') + '"></i>'; }).join('') + '</div></div>' +
          (l >= mx ? '<span class="chip">מקסימום</span>' : '<button class="btn ' + (G.st.coins >= pr ? 'gold' : '') + '" data-up="' + u.id + '"' + (G.st.coins >= pr ? '' : ' disabled') + '>' + I.coin + pr + '</button>') + '</div>';
      }).join('') + '</div>';
    } else {
      var items = G.CATALOG.filter(function (it) { return it.cat === tab; });
      body = '<div class="items">' + items.map(function (it) {
        var s = G.itemStatus(it), eq = G.st.equip[it.cat] === it.id;
        var act = s === 'owned' ? (eq ? '<button class="btn" disabled>' + I.check + 'בשימוש</button>' : '<button class="btn cy" data-eq="' + it.id + '">השתמש</button>')
          : s === 'buy' ? '<button class="btn gold" data-buy="' + it.id + '">' + I.coin + it.price + '</button>'
            : s === 'poor' ? '<button class="btn" disabled>' + I.coin + it.price + '</button><div class="lock">עוד ' + (it.price - G.st.coins) + ' מטבעות</div>'
              : s === 'lvl' ? '<div class="lock">' + I.lock + 'נפתח בדרגה ' + it.lvl + ' · ' + it.price + '</div>'
                : s === 'week' ? '<div class="lock">' + I.lock + 'מגיע לחנות בשבוע ' + (it.wk + 1) + '</div>'
                  : '<div class="lock">' + I.star + esc(G.LEGEND_HE[it.legend]) + '</div>';
        var prev = it.cat === 'car' ? '<canvas data-car="' + it.id + '"></canvas>' : it.cat === 'paint' || it.cat === 'glow' ? '<canvas data-' + it.cat + '="' + it.id + '"></canvas>' : '<div class="sw" style="background:' + cityBg(it.id) + '"></div>';
        return '<div class="item t' + it.tier + (eq ? ' eq' : '') + '">' + prev + '<div class="in"><div class="nm">' + esc(it.he) + '</div>' + act + '</div></div>';
      }).join('') + '</div>';
    }
    view.innerHTML = '<div class="sheet"><div class="panel stack"><div class="row"><button class="ibtn" id="bk" aria-label="חזרה">' + I.back + '</button><h2 style="flex:1">מוסך וחנות</h2><span class="pill coin">' + I.coin + G.st.coins + '</span></div>' +
      '<div class="tabs">' + tabs.map(function (t) { return '<button class="' + (t === tab ? 'on' : '') + '" data-t="' + t + '">' + names[t] + '</button>'; }).join('') + '</div>' + body + '</div></div>';
    $('#bk').onclick = home;
    $$('[data-t]').forEach(function (b) { b.onclick = function () { shop(b.dataset.t); }; });
    $$('[data-buy]').forEach(function (b) {
      b.onclick = function () {
        var it = G.item(b.dataset.buy);
        overlay('<h2>לקנות את ' + esc(it.he) + '?</h2><p>מחיר: <b class="coin">' + it.price + '</b> מטבעות. יישארו לך ' + (G.st.coins - it.price) + '.</p><div class="grid2"><button class="btn" id="no">לא עכשיו</button><button class="btn gold" id="yes">קנה!</button></div>', function (o, close) {
          $('#no', o).onclick = close;
          $('#yes', o).onclick = function () { close(); if (G.buy(it.id)) { G.sfx.buy(); flash('חדש במוסך!'); if (it.cat === 'city') G.sceneSetCity(it.id); G.sceneBoost(0.8); shop(tab); } };
        });
      };
    });
    $$('[data-up]').forEach(function (b) { b.onclick = function () { if (G.buyUpgrade(b.dataset.up)) { G.sfx.buy(); flash('שודרג!'); G.sceneBoost(0.8); shop('up'); } }; });
    $$('[data-eq]').forEach(function (b) { b.onclick = function () { var it = G.item(b.dataset.eq); G.st.equip[it.cat] = it.id; G.save(); if (it.cat === 'city') G.sceneSetCity(it.id); G.sfx.tap(); shop(tab); }; });
    $$('[data-r]').forEach(function (b) { b.onclick = function () { if (G.requestReward(b.dataset.r)) { G.sfx.buy(); flash('הבקשה נשלחה להורים'); shop('real'); renderHud(); } }; });
    requestAnimationFrame(function () {
      $$('canvas[data-car]').forEach(function (c) { var own = G.st.owned.indexOf(c.dataset.car) > -1; G.drawPreview(c, Object.assign({}, G.st.equip, { car: c.dataset.car }, own ? {} : { paint: G.carShow(c.dataset.car) })); });
      $$('canvas[data-paint]').forEach(function (c) { G.drawPreview(c, Object.assign({}, G.st.equip, { paint: c.dataset.paint })); });
      $$('canvas[data-glow]').forEach(function (c) { G.drawPreview(c, Object.assign({}, G.st.equip, { glow: c.dataset.glow })); });
    });
  }
  function cityBg(id) {
    return { city_downtown: 'linear-gradient(#1d0a45,#ff4f7b)', city_harbor: 'linear-gradient(#06264a,#2ec7c9)', city_desert: 'linear-gradient(#4b0f5e,#ffb347)', city_sky: 'linear-gradient(#3b3f9e,#ffd1e8)', city_aurora: 'linear-gradient(#04203a,#3dffb5)' }[id];
  }

  /* ---------------- Free drive (uses fuel earned by correct answers) ---------------- */
  var driveKeys = {};
  function steerFromKeys() { G.driveSteer && G.driveSteer((driveKeys.r ? 1 : 0) - (driveKeys.l ? 1 : 0)); }
  document.addEventListener('keydown', function (e) { if (screen !== 'drive') return; if (e.key === 'ArrowLeft' || e.key === 'a') { driveKeys.l = 1; steerFromKeys(); e.preventDefault(); } if (e.key === 'ArrowRight' || e.key === 'd') { driveKeys.r = 1; steerFromKeys(); e.preventDefault(); } if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') { G.driveBoost && G.driveBoost(true); e.preventDefault(); } if (e.key === 'ArrowDown' || e.key === 's') { G.driveBrake && G.driveBrake(true); e.preventDefault(); } });
  document.addEventListener('keyup', function (e) { if (e.key === 'ArrowLeft' || e.key === 'a') driveKeys.l = 0; if (e.key === 'ArrowRight' || e.key === 'd') driveKeys.r = 0; if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') G.driveBoost && G.driveBoost(false); if (e.key === 'ArrowDown' || e.key === 's') G.driveBrake && G.driveBrake(false); if (screen === 'drive') steerFromKeys(); });

  function raceMenu() {
    var d = G.st.drive, lv = G.st.settings.raceLevel == null ? 1 : G.st.settings.raceLevel;
    overlay('<h2>מרוץ</h2><p>2 קילומטר, 5 יריבים, מסלול מלא פיתולים. מתחילים אחרונים.</p>' +
      '<p class="small mute">' + (d.races ? 'ניצחונות: ' + (d.wins || 0) + ' מתוך ' + d.races + (d.bestRace ? ' · זמן שיא: <span dir="ltr">' + Math.floor(d.bestRace / 60) + ':' + (d.bestRace % 60 < 10 ? '0' : '') + (d.bestRace % 60).toFixed(1) + '</span>' : '') : 'עוד לא התחרית.') + '</p>' +
      '<div class="grid3">' + ['רגיל', 'קשה', 'אלוף'].map(function (n, i) { return '<button class="btn ' + (i === lv ? 'gold' : '') + '" data-lv="' + i + '">' + n + '</button>'; }).join('') + '</div>' +
      '<p class="small">' + (matchMedia('(pointer: coarse)').matches ? 'ג׳ויסטיק: ימינה/שמאלה להיגוי, למעלה בוסט, למטה בלם.' : 'חיצים ימינה/שמאלה להיגוי · חץ למעלה בוסט · חץ למטה בלם.') + ' הבוסט שורף יותר דלק.</p>' +
      '<button class="btn" id="rc">ביטול</button>', function (o, close) {
        $('#rc', o).onclick = close;
        $$('[data-lv]', o).forEach(function (b) { b.onclick = function () { G.st.settings.raceLevel = +b.dataset.lv; G.save(); close(); driveScreen(false, true); }; });
      });
  }
  function driveScreen(brk, race) {
    brk = brk === true && !!R; race = race === true;
    if (!G.driveStart || G.st.fuel < 3 || G.playLeft() <= 0) return brk ? next() : home();
    function resume() { screen = 'round'; G.sceneCruise(220); next(); }
    screen = 'drive'; keyHandler = null; driveKeys = {}; view.className = 'drive'; renderHud();
    var joyB = false, btnB = false, dayR = G.dayRec();
    var spec = G.driveSpec(), run = { score: 0, gems: 0, pass: 0, crashes: 0, dist: 0, over: false, saveT: 0 };
    view.innerHTML = '<div class="dhud"><button class="ibtn" id="dq" aria-label="יציאה">' + I.back + '</button>' +
      '<div class="dg"><div class="row" style="justify-content:space-between"><span>' + I.fuel.replace('<svg', '<svg width="18" height="18"') + ' דלק</span><b id="dfN" dir="ltr"></b></div><div class="tank big"><i id="dfB"></i></div></div>' +
      '<div class="dn"><b id="dsp" dir="ltr">0</b><small>קמ"ש</small></div><div class="dn"><b id="dds" dir="ltr">0</b><small>' + (race ? 'לסיום' : 'מטר') + '</small></div><div class="dn"><b id="dsc" dir="ltr">0</b><small>' + (race ? 'מקום' : 'ניקוד') + '</small></div></div>' +
      '<div class="dmsg" id="dmsg"></div>' +
      '<div class="pad" id="pad"><div class="joy" id="joy"><i id="knob"></i></div><span class="padtip">' + (matchMedia('(pointer: coarse)').matches ? 'גרור כדי להגות · למעלה בוסט · למטה בלם' : 'חיצים ימינה/שמאלה להיגוי · חץ למעלה בוסט · חץ למטה בלם') + '</span></div><button class="boostb" id="sb">בוסט</button>';
    var fN = $('#dfN'), fB = $('#dfB'), sp = $('#dsp'), ds = $('#dds'), sc = $('#dsc'), msg = $('#dmsg'), msgT = 0;
    function say(t, cls) { msg.textContent = t; msg.className = 'dmsg on ' + (cls || ''); msgT = 1.2; }
    function fmtT(x) { return Math.floor(x / 60) + ':' + (x % 60 < 10 ? '0' : '') + (x % 60).toFixed(1); }
    // floating 360 joystick: appears under the thumb; x steers (analog), up = boost, down = brake
    (function () {
      var pad = $('#pad'), joy = $('#joy'), knob = $('#knob'), id = null, cx = 0, cy = 0, R0 = 56;
      function set(dx, dy) {
        var d = Math.hypot(dx, dy), k = d > R0 ? R0 / d : 1; dx *= k; dy *= k;
        knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        var x = dx / R0, y = dy / R0; x = Math.abs(x) < 0.08 ? 0 : x;
        G.driveSteer(Math.sign(x) * Math.pow(Math.abs(x), 1.3)); joyB = y < -0.55; G.driveBoost(joyB || btnB); G.driveBrake(y > 0.55);
      }
      pad.addEventListener('pointerdown', function (e) { if (id !== null) return; id = e.pointerId; try { pad.setPointerCapture(id); } catch (x) { } var r = pad.getBoundingClientRect(); cx = e.clientX; cy = e.clientY; joy.style.left = (cx - r.left) + 'px'; joy.style.top = (cy - r.top) + 'px'; joy.classList.add('on'); set(0, 0); e.preventDefault(); });
      pad.addEventListener('pointermove', function (e) { if (e.pointerId === id) set(e.clientX - cx, e.clientY - cy); });
      var end = function (e) { if (e.pointerId !== id) return; id = null; joy.classList.remove('on'); knob.style.transform = ''; joyB = false; G.driveSteer(0); G.driveBoost(btnB); G.driveBrake(false); };
      pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
      var sb = $('#sb'), on = function (e) { e.preventDefault(); btnB = true; G.driveBoost(true); sb.classList.add('on'); }, off = function () { btnB = false; G.driveBoost(joyB); sb.classList.remove('on'); };
      sb.addEventListener('pointerdown', on); sb.addEventListener('pointerup', off); sb.addEventListener('pointerleave', off); sb.addEventListener('pointercancel', off);
    })();
    G.driveBoost(false); G.driveBrake(false);
    function finish(quit) {
      if (run.over) return; run.over = true;
      var total = Math.round(run.dist / 10) + run.score, d = G.st.drive, rec = total > d.bestScore;
      d.runs++; d.best = Math.max(d.best, Math.round(run.dist)); d.bestScore = Math.max(d.bestScore, total); G.save();
      G.driveBoost(false); G.driveBrake && G.driveBrake(false);
      view.classList.remove('boosting');
      if (quit) { if (brk) return resume(); G.sceneCruise(140); return home(); }
      if (race) {
        var res = run.result, won = res && res.place === 1;
        if (res) { d.races = (d.races || 0) + 1; if (won) d.wins = (d.wins || 0) + 1; if (!d.bestPlace || res.place < d.bestPlace) d.bestPlace = res.place; if (won && (!d.bestRace || res.time < d.bestRace)) d.bestRace = +res.time.toFixed(1); G.save(); }
        if (won) G.sfx.level();
        return overlay('<h2>' + (!res ? (run.dayLimit ? 'נגמר זמן המשחק להיום' : 'נגמר הדלק באמצע המרוץ') : won ? 'ניצחת!' : 'סיימת את המרוץ') + '</h2>' +
          (res ? '<div class="grid2"><div><div class="burst" dir="ltr" style="font-size:44px;color:' + (won ? 'var(--gold)' : 'var(--cyan)') + '">' + res.place + '/' + res.total + '</div><div class="small mute">מקום</div></div><div><div class="burst" dir="ltr" style="font-size:44px;color:var(--pink)">' + fmtT(res.time) + '</div><div class="small mute">זמן</div></div></div>' +
            '<p class="small mute">ניצחונות: ' + (d.wins || 0) + ' מתוך ' + (d.races || 0) + ' מרוצים' + (d.bestRace ? ' · זמן שיא: <span dir="ltr">' + fmtT(d.bestRace) + '</span>' : '') + '</p>' +
            (won ? '' : '<p>היריבים מהירים. טיפ: בלום לפני פנייה חדה, קח אותה מבפנים, ושמור את הבוסט לקטעים הישרים.</p>') : '<p>כל תשובה נכונה = <span dir="ltr">+' + G.fmtFuel(G.fuelPerAnswer(false)) + '</span> נהיגה.</p>') +
          (G.st.fuel >= 20 && G.playLeft() > 0 ? '<button class="btn gold big" id="dr">' + I.trophy + 'מרוץ חוזר</button>' : '') +
          '<button class="btn go big" id="dl">' + I.play + 'סבב אימון = דלק</button><button class="btn" id="dh">לעיר</button>', function (o, close) {
            if ($('#dr', o)) $('#dr', o).onclick = function () { close(); G.sceneCruise(140); driveScreen(false, true); };
            $('#dl', o).onclick = function () { close(); G.sceneCruise(220); startRound(); };
            $('#dh', o).onclick = function () { close(); G.sceneCruise(140); home(); };
          });
      }
      if (rec) G.sfx.level();
      overlay('<h2>' + (run.dayLimit ? 'נגמר זמן המשחק להיום' : G.st.fuel <= 0 ? 'נגמר הדלק!' : 'סוף הנסיעה') + '</h2>' + (rec ? '<div class="chip" style="align-self:center">שיא חדש!</div>' : '') +
        '<div class="grid3"><div><div class="burst" dir="ltr" style="font-size:34px">' + total + '</div><div class="small mute">ניקוד</div></div><div><div class="burst" dir="ltr" style="font-size:34px;color:var(--cyan)">' + Math.round(run.dist) + '</div><div class="small mute">מטרים</div></div><div><div class="burst" dir="ltr" style="font-size:34px;color:var(--pink)">' + run.pass + '</div><div class="small mute">עקיפות</div></div></div>' +
        '<p class="small mute">השיא שלך: <span dir="ltr">' + d.bestScore + '</span> · יהלומים: ' + run.gems + ' · התנגשויות: ' + run.crashes + '</p>' +
        (run.dayLimit ? '<p>הדלק שנשאר (<span dir="ltr">' + G.fmtFuel(G.st.fuel) + '</span>) נשמר למחר.</p>' : '<p>רוצה לנסוע עוד? כל תשובה נכונה = <span dir="ltr">+' + G.fmtFuel(G.fuelPerAnswer(false)) + '</span> נהיגה.</p>') +
        '<button class="btn go big" id="dl">' + I.play + (brk ? 'ממשיכים: עוד שאלות = עוד דלק' : 'סבב אימון = דלק') + '</button><button class="btn" id="dh">לעיר</button>', function (o, close) {
          $('#dl', o).onclick = function () { close(); if (brk) return resume(); G.sceneCruise(220); startRound(); };
          $('#dh', o).onclick = function () { close(); G.sceneCruise(140); home(); };
        });
    }
    $('#dq').onclick = function () { finish(true); };
    if (brk) say('זמן משחק!');
    var cbFn = function (ev, d) {
      if (run.over && ev !== 'tick') return;
      if (ev === 'tick') {
        if (screen !== 'drive') return;
        run.dist = d.dist;
        if (!run.ending && !d.counting) {
          G.st.fuel = Math.max(0, G.st.fuel - spec.burn * (d.boost ? spec.boostBurn : 1) * d.dt);
          dayR.played = (dayR.played || 0) + d.dt;
          if (G.st.fuel <= 0) { run.ending = true; G.driveEnd(); say('נגמר הדלק', 'bad'); msgT = 9; }
          else if (G.playLeft() <= 0) { run.ending = true; run.dayLimit = true; G.driveEnd(); say('נגמר זמן המשחק להיום', 'bad'); msgT = 9; }
        } else if (d.stopped) finish(false);
        run.saveT += d.dt; if (run.saveT > 3) { run.saveT = 0; G.save(); }
        var pct = G.st.fuel / G.tankMax() * 100;
        fN.textContent = G.fmtFuel(G.st.fuel); bumpFuel(); fB.style.width = pct + '%'; fB.className = pct < 20 ? 'low' : '';
        sp.textContent = Math.round(d.speed * 3.6); ds.textContent = race ? Math.round(d.left) : Math.round(d.dist); sc.textContent = race ? d.place + '/' + d.total : Math.round(d.dist / 10) + run.score;
        if (d.boost !== run.fx) { run.fx = d.boost; view.classList.toggle('boosting', !!d.boost); }
        if (msgT > 0) { msgT -= d.dt; if (msgT <= 0) msg.className = 'dmsg'; }
        return;
      }
      if (ev === 'crash') { run.crashes++; G.st.fuel = Math.max(0, G.st.fuel - spec.crash); G.sfx.bad(); say('בום!', 'bad'); }
      else if (ev === 'scrape') { G.st.fuel = Math.max(0, G.st.fuel - 0.5); G.sfx.tap(); }
      else if (ev === 'count') { say(d.n > 0 ? String(d.n) : 'צא!', 'count'); msgT = 0.9; if (d.n > 0) G.sfx.almost(); else G.sfx.level(); }
      else if (ev === 'finish') { run.result = d; run.ending = true; say(d.place === 1 ? 'מקום ראשון!' : 'מקום ' + d.place, d.place === 1 ? '' : 'turn'); msgT = 9; }
      else if (ev === 'reset') { say('חזרה למסלול'); }
      else if (ev === 'cone') { G.st.fuel = Math.max(0, G.st.fuel - G.FUEL.cone); G.sfx.tap(); }
      else if (ev === 'gem') { run.gems++; run.score += 10; G.sfx.coin(run.gems % 5); }
      else if (ev === 'pass') { run.pass++; run.score += 5; if (!race) say('עקיפה! +5'); }
      else if (ev === 'nitro') { G.sfx.boost(); say('ניטרו חינם!'); }
      else if (ev === 'junction') { say('❮  צומת! בחר צד  ❯', 'turn'); msgT = 3.2; G.sfx.almost(); }
      else if (ev === 'turning') { say(d.dir > 0 ? 'פונים ימינה  ❯❯' : '❮❮  פונים שמאלה', 'turn'); G.sfx.boost(); }
      else if (ev === 'turn') { say(d.dir > 0 ? (d.sharp ? 'פנייה חדה ימינה  ❯❯' : 'פנייה ימינה  ❯') : (d.sharp ? '❮❮  פנייה חדה שמאלה' : '❮  פנייה שמאלה'), 'turn'); }
    };
    G.driveStart(spec, cbFn, { race: race, length: 2000, level: G.st.settings.raceLevel });
    bumpFuel();
  }

  /* ---------------- Collection ---------------- */
  function collection() {
    view.className = '';
    screen = 'col'; renderHud();
    var all = Object.keys(G.st.words);
    view.innerHTML = '<div class="sheet"><div class="panel stack"><div class="row"><button class="ibtn" id="bk" aria-label="חזרה">' + I.back + '</button><h2 style="flex:1">האוסף שלי</h2></div>' +
      '<p class="small mute">כל מילה עולה בסולם: הכרות ← בחירה ← אריחים ← השלמה ← הכתבה. מילה "בשליטה" = 3 הכתבות נכונות ב-2 ימים שונים.</p>' +
      '<h3>הרשימה של השבוע</h3><div class="badges">' + G.st.list.map(badge).join('') + '</div>' +
      (all.length > G.st.list.length ? '<h3>מילים מרשימות קודמות</h3><div class="badges">' + all.filter(function (w) { return G.st.list.indexOf(w) < 0; }).map(badge).join('') + '</div>' : '') +
      '<h3>פריטים אגדיים</h3><div class="stack">' + G.CATALOG.filter(function (it) { return it.tier === 4; }).map(function (it) {
        var own = G.st.owned.indexOf(it.id) > -1;
        return '<div class="row"><span class="check ' + (own ? 'on' : '') + '">' + (own ? I.check : '') + '</span><b>' + esc(it.he) + '</b><span class="small mute">' + esc(G.LEGEND_HE[it.legend]) + '</span></div>';
      }).join('') + '</div></div></div>';
    $('#bk').onclick = home;
  }
  function badge(w) {
    var x = G.st.words[w], m = G.isMastered(w), r = m ? 5 : x.rung;
    return '<div class="badge ' + (m ? 'done' : '') + '"><div class="en">' + esc(w) + '</div><div class="small mute">' + esc(info(w).he) + '</div><div class="ladder">' + [1, 2, 3, 4, 5].map(function (k) { return '<i class="' + (r >= k ? 'on' : '') + '"></i>'; }).join('') + '</div>' + (m ? '<div class="small" style="color:var(--gold)">בשליטה</div>' : '') + '</div>';
  }

  /* ---------------- Coach screen ---------------- */
  function coachScreen() {
    view.className = '';
    screen = 'coach'; renderHud();
    var tags = {};
    G.st.list.forEach(function (w) { var t = G.st.words[w].tags; Object.keys(t).forEach(function (k) { tags[k] = (tags[k] || 0) + t[k]; }); });
    var keys = Object.keys(tags).sort(function (a, b) { return tags[b] - tags[a]; }).slice(0, 6), mx = keys.length ? tags[keys[0]] : 1;
    var weak = G.st.list.slice().sort(function (a, b) { return (G.st.words[b].wrong - G.st.words[b].right * 0.3) - (G.st.words[a].wrong - G.st.words[a].right * 0.3); }).slice(0, 4);
    view.innerHTML = '<div class="sheet"><div class="panel stack"><div class="row"><button class="ibtn" id="bk" aria-label="חזרה">' + I.back + '</button><h2 style="flex:1">המאמן</h2></div>' +
      '<div id="rep"></div>' +
      '<h3>איפה הכי הרבה טעויות</h3>' + (keys.length ? keys.map(function (k) { return '<div class="hbar"><span>' + esc(G.TAGS[k].he) + '</span><div class="bar"><i style="width:' + (tags[k] / mx * 100) + '%"></i></div><b>' + tags[k] + '</b></div>'; }).join('') : '<p class="mute">עוד אין טעויות. כל הכבוד (או שעוד לא שיחקת).</p>') +
      '<h3>מילים לחיזוק</h3><div>' + weak.map(function (w) { return '<button class="chip en" data-w="' + esc(w) + '">' + esc(w) + '</button>'; }).join(' ') + '</div><p class="small mute">לחיצה על מילה מציגה את הטריק שלה.</p><div id="wi"></div></div></div>';
    $('#bk').onclick = home;
    showReport($('#rep'), G.st.reports[G.st.reports.length - 1], true);
    $$('[data-w]').forEach(function (b) {
      b.onclick = function () {
        var i = info(b.dataset.w); G.say(b.dataset.w);
        $('#wi').innerHTML = '<div class="memo stack"><div class="word" style="font-size:28px">' + chunked(b.dataset.w) + '</div><div>' + esc(i.tip) + '</div><div><b>טריק:</b> ' + esc(i.memo) + '</div></div>';
      };
    });
  }

  /* ---------------- Tests ---------------- */
  function testMenu() {
    view.className = '';
    screen = 'test'; renderHud();
    var last = G.st.tests.slice(-4).reverse();
    view.innerHTML = '<div class="sheet"><div class="panel stack"><div class="row"><button class="ibtn" id="bk" aria-label="חזרה">' + I.back + '</button><h2 style="flex:1">מבחן אמיתי</h2></div>' +
      '<p>בהכתבה בכיתה כותבים על דף. לכן יש שני סוגים:</p>' +
      '<button class="btn go big" id="paper">' + I.test + 'הכתבה על דף (הכי שווה)</button><p class="small mute">המשחק מקריא, אתה כותב על דף, ובסוף הורה בודק. ' + G.EARN.paperWord + ' מטבעות לכל מילה נכונה, ו-' + G.EARN.paperPerfect + ' בונוס על הכל נכון. 10/10 פותח את צבע הזהב האגדי.</p>' +
      '<button class="btn cy big" id="mock">' + I.play + 'מבחן מוקלד</button><p class="small mute">כמו במבחן: שומעים מילה + משפט + מילה, כותבים, ורק בסוף רואים תוצאות.</p>' +
      (last.length ? '<h3>מבחנים אחרונים</h3>' + last.map(function (t) { return '<div class="row small"><span>' + new Date(t.at).toLocaleDateString('he-IL') + '</span><span>' + (t.kind === 'paper' ? 'דף' : 'מוקלד') + '</span><b>' + t.score + '/' + t.total + '</b></div>'; }).join('') : '') +
      '</div></div>';
    $('#bk').onclick = home;
    $('#mock').onclick = function () { G.unlockAudio(); runTest('typed'); };
    $('#paper').onclick = function () { G.unlockAudio(); runTest('paper'); };
  }

  function testFactor(kind) {
    var d = G.today(); return G.st.tests.some(function (t) { return t.kind === kind && G.today(new Date(t.at)) === d; }) ? 0.25 : 1;
  }

  function runTest(kind) {
    var words = shuffle(G.st.list), k = 0, answers = [];
    screen = 'testrun'; G.sceneCruise(120);
    function step() {
      view.className = '';
      if (k >= words.length) return kind === 'paper' ? paperDone() : typedDone();
      var w = words[k], i = info(w), typed = '';
      var body = '<div class="row" style="justify-content:space-between"><button class="ibtn" id="quit" aria-label="יציאה">' + I.back + '</button><b>מילה ' + (k + 1) + ' מתוך ' + words.length + '</b><span></span></div>' +
        '<div class="track">' + words.map(function (_, j) { return '<i class="' + (j < k ? 'ok' : j === k ? 'cur' : '') + '"></i>'; }).join('') + '</div>' + hearBtns();
      if (kind === 'paper') {
        body += '<div class="ask">כתוב על הדף: מילה מספר ' + (k + 1) + '</div><p class="mute" style="text-align:center">אפשר לשמוע שוב כמה פעמים שצריך.</p><button class="btn go big" id="nx">כתבתי — הבאה</button>';
      } else {
        body += (G.st.settings.prompt === 'he' ? '<div class="ask">' + esc(i.he) + '</div>' : '') + '<div class="typed" id="typed"></div>' + keyboard(function (key) {
          if (key === 'back') typed = typed.slice(0, -1);
          else if (key === 'enter') { if (typed) { keyHandler = null; answers.push({ w: w, a: typed }); k++; step(); } return; }
          else if (typed.length < 20) typed += key;
          $('#typed').innerHTML = esc(typed) + '<span class="caret"></span>';
        }, true);
      }
      view.innerHTML = '<div class="sheet"><div class="panel stack">' + body + '</div></div>';
      if ($('#typed')) $('#typed').innerHTML = '<span class="caret"></span>';
      bindHear(w, true);
      setTimeout(function () { G.dictate(w, i.sent); }, 300);
      $('#quit').onclick = function () { keyHandler = null; testMenu(); };
      if (kind === 'paper') $('#nx').onclick = function () { answers.push({ w: w }); k++; step(); };
    }
    function typedDone() {
      var f = testFactor('typed'), score = 0;
      answers.forEach(function (x) { x.res = G.analyze(x.w, x.a, info(x.w)); if (x.res.ok) score++; G.record(x.w, 'type', x.res.ok, x.res, { typed: x.a }); });
      var c = G.earn((score * G.EARN.mockWord + (score === words.length ? G.EARN.mockPerfect : 0)) * f);
      G.st.tests.push({ kind: 'typed', at: Date.now(), score: score, total: words.length });
      var leg = G.checkLegends(); G.save(); renderHud();
      view.innerHTML = '<div class="sheet"><div class="panel stack"><h2 style="text-align:center">' + score + ' / ' + words.length + '</h2><p style="text-align:center">' + (score === words.length ? 'מושלם! אתה מוכן להכתבה.' : score >= words.length * 0.8 ? 'כמעט מוכן! עוד חיזוק קטן.' : 'יש עוד מה לתרגל — המילים האדומות ייכנסו לסבבים הבאים.') + '</p>' +
        '<table><tr><th>מילה</th><th>כתבת</th><th></th></tr>' + answers.map(function (x) { return '<tr><td class="en">' + esc(x.w) + '</td><td class="en ' + (x.res.ok ? 'ok-t' : 'bad-t') + '">' + esc(x.a) + '</td><td>' + (x.res.ok ? I.check.replace('<svg', '<svg width="20" style="color:#7dff3a"') : esc(x.res.tags.map(function (t) { return G.TAGS[t].he; }).join(', '))) + '</td></tr>'; }).join('') + '</table>' +
        '<p class="coin" style="text-align:center">+' + c + ' מטבעות' + (f < 1 ? ' (מבחן שני היום — רבע)' : '') + '</p><button class="btn go big" id="hm">לעיר</button></div></div>';
      $('#hm').onclick = home; if (c) G.sfx.level();
      leg.forEach(function (it) { legendPop(it); });
    }
    function paperDone() {
      G.st.pendingPaper = { at: Date.now(), words: words.slice() }; G.save(); renderHud();
      view.innerHTML = '<div class="sheet"><div class="panel stack" style="text-align:center"><h2>סיימת את ההכתבה!</h2><p>עכשיו קרא להורה שיבדוק את הדף. הורה יכול להיכנס דרך כפתור המנעול למעלה.</p><button class="btn go big" id="par">הורה כאן — לבדיקה</button><button class="btn" id="hm">אחר כך</button></div></div>';
      $('#par').onclick = function () { parentGate(paperCheck); };
      $('#hm').onclick = home;
    }
    step();
  }

  function paperCheck() {
    view.className = '';
    var p = G.st.pendingPaper; if (!p) return parentPanel();
    var marks = {};
    view.innerHTML = '<div class="sheet"><div class="panel stack"><div class="row"><button class="ibtn" id="bk" aria-label="חזרה">' + I.back + '</button><h2 style="flex:1">בדיקת הכתבה על דף</h2></div>' +
      '<p class="small mute">סמנו לכל מילה נכון/לא נכון. אם לא נכון — אפשר להקליד מה נכתב, והמשחק ינתח את סוג הטעות.</p>' +
      p.words.map(function (w, j) {
        return '<div class="panel stack" style="padding:10px"><div class="row"><b class="en" style="flex:1">' + (j + 1) + '. ' + esc(w) + '</b><button class="btn" data-ok="' + j + '" aria-label="נכון">' + I.check + '</button><button class="btn" data-no="' + j + '" aria-label="לא נכון">' + I.x + '</button></div><input dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="מה נכתב בדף (לא חובה)" data-in="' + j + '" style="display:none"></div>';
      }).join('') + '<button class="btn go big" id="sub" disabled>אישור ומתן פרסים</button></div></div>';
    function upd() { $('#sub').disabled = Object.keys(marks).length < p.words.length; }
    $$('[data-ok]').forEach(function (b) { b.onclick = function () { var j = b.dataset.ok; marks[j] = true; b.className = 'btn cy'; $('[data-no="' + j + '"]').className = 'btn'; $('[data-in="' + j + '"]').style.display = 'none'; upd(); }; });
    $$('[data-no]').forEach(function (b) { b.onclick = function () { var j = b.dataset.no; marks[j] = false; b.className = 'btn go'; $('[data-ok="' + j + '"]').className = 'btn'; $('[data-in="' + j + '"]').style.display = ''; upd(); }; });
    $('#bk').onclick = parentPanel;
    $('#sub').onclick = function () {
      var score = 0, f = testFactor('paper');
      p.words.forEach(function (w, j) {
        var ok = !!marks[j], typed = ($('[data-in="' + j + '"]').value || '').toLowerCase().replace(/[^a-z]/g, '');
        var res = ok ? { ok: true, tags: [] } : (typed ? G.analyze(w, typed, info(w)) : { ok: false, tags: [] });
        if (ok) score++;
        G.record(w, 'type', ok, res, { typed: typed || (ok ? w : '') });
      });
      var c = G.earn((score * G.EARN.paperWord + (score === p.words.length ? G.EARN.paperPerfect : 0)) * f);
      G.st.tests.push({ kind: 'paper', at: Date.now(), score: score, total: p.words.length });
      delete G.st.pendingPaper;
      var leg = G.checkLegends(); G.save(); renderHud(); G.sfx.level();
      overlay('<div class="burst">' + score + '/' + p.words.length + '</div><h2>הכתבה על דף נבדקה</h2><p class="coin">+' + c + ' מטבעות' + (f < 1 ? ' (מבחן דף שני היום — רבע)' : '') + '</p><button class="btn go big" id="ok">מעולה</button>', function (o, close) { $('#ok', o).onclick = function () { close(); home(); leg.forEach(legendPop); }; });
    };
  }

  /* ---------------- Parent area ---------------- */
  function parentGate(then) {
    var pin = G.st.pin || '123456';
    overlay('<h2>אזור הורים</h2><p>הקלידו את הסיסמה:</p><input id="gi" type="password" inputmode="numeric" autocomplete="off">' +
      '<div class="grid2"><button class="btn" id="gc">ביטול</button><button class="btn cy" id="gk">כניסה</button></div><p class="bad-t small" id="ge"></p>', function (o, close) {
        var inp = $('#gi', o); setTimeout(function () { inp.focus(); }, 50);
        function go() { if (inp.value === pin) { close(); then(); } else { $('#ge', o).textContent = 'סיסמה שגויה'; inp.value = ''; } }
        $('#gc', o).onclick = close; $('#gk', o).onclick = go; inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
      });
  }

  var ptab = 'words';
  function parentPanel(tab) {
    view.className = '';
    if (tab) ptab = tab;
    screen = 'parent'; keyHandler = null; renderHud();
    var tabs = { words: 'רשימת מילים', fuel: 'דלק ומשחק', progress: 'התקדמות', rewards: 'פרסים', settings: 'הגדרות' };
    view.innerHTML = '<div class="sheet"><div class="panel stack"><div class="row"><button class="ibtn" id="bk" aria-label="חזרה">' + I.back + '</button><h2 style="flex:1">אזור הורים</h2></div>' +
      (G.st.pendingPaper ? '<button class="btn gold" id="pp">' + I.test + 'יש הכתבה על דף שמחכה לבדיקה</button>' : '') +
      '<div class="tabs">' + Object.keys(tabs).map(function (t) { return '<button class="' + (t === ptab ? 'on' : '') + '" data-t="' + t + '">' + tabs[t] + (t === 'rewards' && G.st.requests.some(function (q) { return q.status === 'wait'; }) ? ' •' : '') + '</button>'; }).join('') + '</div><div id="pb"></div></div></div>';
    $('#bk').onclick = home;
    if ($('#pp')) $('#pp').onclick = paperCheck;
    $$('[data-t]').forEach(function (b) { b.onclick = function () { parentPanel(b.dataset.t); }; });
    ({ words: pWords, fuel: pFuel, progress: pProgress, rewards: pRewards, settings: pSettings })[ptab]($('#pb'));
  }

  function pWords(el) {
    el.innerHTML = '<p class="small">הדביקו את מילות ההכתבה של השבוע (מופרדות בפסיק, רווח או שורה). מילים שכבר תורגלו שומרות את ההתקדמות שלהן.</p>' +
      '<textarea id="wl" rows="4" dir="ltr" spellcheck="false" autocapitalize="off">' + esc(G.st.list.join(', ')) + '</textarea>' +
      '<div class="row"><button class="btn cy" id="sv">שמירת הרשימה</button><button class="btn" id="ai">' + I.coach + 'הכנה עם AI</button><span id="ais" class="small mute"></span></div>' +
      '<p class="note">"הכנה עם AI" מכינה לכל מילה תרגום, החלק הקשה, טריק לזכירה, משפט לדוגמה ושגיאות נפוצות. אתם בודקים ומאשרים לפני שזה נכנס למשחק. 10 המילים של הרשימה הראשונה כבר מוכנות ונבדקו ידנית.</p>' +
      '<div class="scroll"><table id="wt"><tr><th>מילה</th><th>תרגום</th><th>חלק קשה</th><th>טריק</th></tr>' + G.st.list.map(function (w) {
        var i = info(w);
        return '<tr><td class="en">' + esc(w) + '</td><td><input data-f="he" data-w="' + esc(w) + '" value="' + esc(i.he) + '"></td><td><input dir="ltr" data-f="trap" data-w="' + esc(w) + '" value="' + esc(i.trap) + '" style="width:6em"></td><td><input data-f="memo" data-w="' + esc(w) + '" value="' + esc(i.memo) + '"></td></tr>';
      }).join('') + '</table></div><button class="btn" id="svf">שמירת עריכות</button>';
    $('#sv').onclick = function () {
      var l = G.cleanList($('#wl').value); if (!l.length) return;
      G.st.list = l; G.ensureWords(); G.save(); G.sceneRebuild(); $('#ais').textContent = 'נשמר: ' + l.length + ' מילים'; setTimeout(function () { parentPanel('words'); }, 600);
    };
    $('#svf').onclick = function () {
      $$('#wt input').forEach(function (inp) {
        var w = inp.dataset.w, f = inp.dataset.f, v = inp.value.trim();
        if (f === 'trap') v = v.toLowerCase().replace(/[^a-z]/g, '');
        if (f === 'trap' && w.indexOf(v) < 0) return;
        var base = G.BANK[w] && G.BANK[w][f];
        if (v === base) return;
        (G.st.custom[w] = G.st.custom[w] || {})[f] = v;
      });
      G.save(); flash('נשמר');
    };
    G.aiAvailable().then(function (ok) { if (!ok) { $('#ai').disabled = true; $('#ais').textContent = 'AI זמין כשהמשחק פתוח ב-Claude'; } });
    $('#ai').onclick = function () {
      var l = G.cleanList($('#wl').value); if (!l.length) return;
      $('#ai').disabled = true; $('#ais').innerHTML = '<span class="spin"></span> מכין…';
      G.aiPrepare(l).then(function (out) { $('#ai').disabled = false; $('#ais').textContent = ''; review(el, l, out); })
        .catch(function () { $('#ai').disabled = false; $('#ais').textContent = 'לא הצלחתי — נסו שוב בעוד רגע'; });
    };
  }

  function review(el, list, out) {
    el.innerHTML = '<h3>בדיקה ואישור</h3><p class="small">ערכו מה שצריך. רק מה שתאשרו ייכנס למשחק.</p>' + list.map(function (w) {
      var o = out[w] || {};
      return '<div class="panel stack" style="padding:10px" data-rw="' + esc(w) + '"><b class="en">' + esc(w) + '</b>' +
        '<div class="grid2"><label class="small">תרגום<input data-f="he" value="' + esc(o.he || '') + '"></label><label class="small">חלק קשה<input dir="ltr" data-f="trap" value="' + esc(o.trap || '') + '"></label></div>' +
        '<label class="small">למה זה קשה<input data-f="tip" value="' + esc(o.tip || '') + '"></label><label class="small">טריק לזכירה<input data-f="memo" value="' + esc(o.memo || '') + '"></label>' +
        '<label class="small">משפט לדוגמה<input dir="ltr" data-f="sent" value="' + esc(o.sent || '') + '"></label><label class="small">שגיאות נפוצות (פסיקים)<input dir="ltr" data-f="wrong" value="' + esc((o.wrong || []).join(', ')) + '"></label></div>';
    }).join('') + '<div class="grid2"><button class="btn" id="cn">ביטול</button><button class="btn go" id="ap">אישור ושמירה</button></div>';
    $('#cn').onclick = function () { parentPanel('words'); };
    $('#ap').onclick = function () {
      $$('[data-rw]').forEach(function (box) {
        var w = box.dataset.rw, c = {};
        $$('input', box).forEach(function (inp) { c[inp.dataset.f] = inp.value.trim(); });
        c.trap = c.trap.toLowerCase().replace(/[^a-z]/g, ''); if (w.indexOf(c.trap) < 0) c.trap = '';
        c.wrong = c.wrong.split(/[,\s]+/).map(function (x) { return x.toLowerCase().replace(/[^a-z]/g, ''); }).filter(function (x) { return x && x !== w; });
        G.st.custom[w] = c;
      });
      G.st.list = list; G.ensureWords(); G.save(); G.sceneRebuild(); flash('הרשימה מוכנה!'); parentPanel('words');
    };
  }

  function pProgress(el) {
    var tags = {}, rows = G.st.list.map(function (w) {
      var x = G.st.words[w], t = Object.keys(x.tags).sort(function (a, b) { return x.tags[b] - x.tags[a]; });
      t.forEach(function (k) { tags[k] = (tags[k] || 0) + x.tags[k]; });
      var acc = x.right + x.wrong ? Math.round(x.right / (x.right + x.wrong) * 100) + '%' : '—';
      return '<tr><td class="en">' + esc(w) + '</td><td>' + (G.isMastered(w) ? '<b class="ok-t">בשליטה</b>' : esc(G.MODE_HE[G.MODES[x.rung]])) + '</td><td>' + acc + '</td><td>' + esc(t.slice(0, 2).map(function (k) { return G.TAGS[k].he; }).join(', ')) + '</td></tr>';
    }).join('');
    var lastAi = G.st.reports.slice().reverse().filter(function (r) { return r.ai; })[0];
    var days = Object.keys(G.st.days).sort().slice(-7);
    el.innerHTML = '<div class="grid3" style="text-align:center"><div><div class="burst" style="font-size:36px">' + G.st.list.filter(G.isMastered).length + '/' + G.st.list.length + '</div><div class="small mute">בשליטה</div></div><div><div class="burst" style="font-size:36px;color:var(--cyan)">' + G.weekDays() + '</div><div class="small mute">ימי אימון השבוע</div></div><div><div class="burst" style="font-size:36px;color:var(--pink)">' + G.st.tests.length + '</div><div class="small mute">מבחנים</div></div></div>' +
      '<div class="scroll"><table><tr><th>מילה</th><th>שלב</th><th>דיוק</th><th>טעויות עיקריות</th></tr>' + rows + '</table></div>' +
      '<h3>ימים אחרונים</h3>' + (days.length ? days.map(function (d) { var r = G.st.days[d]; return '<div class="row small"><span style="width:7em">' + esc(d) + '</span><span>' + r.rounds + ' סבבים</span><span class="coin">' + r.earned + ' מטבעות</span></div>'; }).join('') : '<p class="mute">עוד אין נתונים.</p>') +
      '<h3>סיכום המאמן להורים</h3><div id="pr"></div>';
    showReport($('#pr'), lastAi || G.st.reports[G.st.reports.length - 1], false);
  }

  function pRewards(el) {
    var waits = G.st.requests.filter(function (q) { return q.status === 'wait'; });
    el.innerHTML = (waits.length ? '<h3>בקשות שממתינות</h3>' + waits.map(function (q) { return '<div class="row panel" style="padding:10px"><span style="flex:1">' + esc(q.name) + ' <span class="coin">(' + q.cost + ')</span></span><button class="btn cy" data-y="' + q.id + '">אישור</button><button class="btn" data-n="' + q.id + '">דחייה</button></div>'; }).join('') : '') +
      '<h3>פרסים אמיתיים שהילד יכול לבקש</h3><p class="small mute">הדרך הבריאה לחבר את המשחק לעולם האמיתי: בלי כסף אמיתי בתוך המשחק, אתם מחליטים מה שווה כמה. סבב מלא מכניס בערך 40–80 מטבעות.</p>' +
      '<div class="stack" id="rl">' + G.st.rewards.map(function (r) { return '<div class="row" data-rid="' + esc(r.id) + '"><input data-f="name" value="' + esc(r.name) + '" style="flex:2"><input data-f="cost" inputmode="numeric" value="' + r.cost + '" style="flex:1"><button class="ibtn" data-del="' + esc(r.id) + '" aria-label="מחיקה">' + I.x + '</button></div>'; }).join('') + '</div>' +
      '<div class="row"><button class="btn" id="add">הוספת פרס</button><button class="btn cy" id="svr">שמירה</button></div>';
    $$('[data-y]').forEach(function (b) { b.onclick = function () { G.answerRequest(b.dataset.y, true); parentPanel('rewards'); }; });
    $$('[data-n]').forEach(function (b) { b.onclick = function () { G.answerRequest(b.dataset.n, false); parentPanel('rewards'); }; });
    function collect() { return $$('[data-rid]').map(function (r) { return { id: r.dataset.rid, name: $('[data-f=name]', r).value.trim(), cost: Math.max(10, parseInt($('[data-f=cost]', r).value, 10) || 0) }; }).filter(function (r) { return r.name; }); }
    $('#add').onclick = function () { G.st.rewards = collect(); G.st.rewards.push({ id: 'r' + Date.now(), name: 'פרס חדש', cost: 500 }); G.save(); parentPanel('rewards'); };
    $('#svr').onclick = function () { G.st.rewards = collect(); G.save(); flash('נשמר'); };
    $$('[data-del]').forEach(function (b) { b.onclick = function () { G.st.rewards = collect().filter(function (r) { return r.id !== b.dataset.del; }); G.save(); parentPanel('rewards'); }; });
  }

  // Full parent control over play time. Everything that affects fuel is on this one screen.
  function pFuel(el) {
    var s = G.st.settings, c = G.fuelCfg(), d = G.dayRec();
    function num(id, label, val, unit, hint) { return '<label class="frow"><span>' + label + (hint ? '<small>' + hint + '</small>' : '') + '</span><span class="fin"><input id="' + id + '" inputmode="decimal" value="' + val + '"><em>' + unit + '</em></span></label>'; }
    el.innerHTML = '<div class="memo" id="fsum"></div>' +
      '<h3>כמה משחק מקבלים</h3>' +
      num('f_sec', 'זמן נהיגה לכל תשובה נכונה', c.fuelSec, 'שניות', 'זהה לכל סוגי השאלות') +
      '<div class="row">' + [[6, 'דקה ל-10'], [18, '3 דק׳ ל-10'], [30, '5 דק׳ ל-10'], [60, '10 דק׳ ל-10'], [120, '20 דק׳ ל-10']].map(function (o) { return '<button class="chip" data-ps="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<label class="frow"><span>תשובה נכונה אחרי רמז או ניסיון שני</span><span class="fin"><select id="f_help">' + [['full', 'זמן מלא'], ['half', 'חצי מהזמן'], ['none', 'בלי זמן']].map(function (o) { return '<option value="' + o[0] + '"' + (c.fuelHelp === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></span></label>' +
      num('f_mas', 'בונוס כשמילה עוברת ל"שליטה"', c.fuelMastered, 'שניות') +
      '<h3>מגבלות</h3>' +
      num('f_tank', 'כמה אפשר לצבור (גודל המיכל)', c.tankMin, 'דקות', 'מעבר לזה תשובות לא מוסיפות') +
      num('f_day', 'מקסימום זמן משחק ביום', c.dayPlayMin, 'דקות', '0 = בלי הגבלה') +
      '<h3>מה שורף דלק בזמן הנהיגה</h3>' +
      num('f_crash', 'התנגשות מורידה', c.crashSec, 'שניות', '0 = בלי קנס') +
      '<label class="frow"><span>בוסט שורף דלק</span><span class="fin"><select id="f_boost">' + [[1, 'רגיל (בלי תוספת)'], [1.5, 'פי 1.5'], [2, 'פי 2'], [3, 'פי 3']].map(function (o) { return '<option value="' + o[0] + '"' + (c.boostBurn == o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></span></label>' +
      '<button class="btn cy big" id="f_save">שמירה</button>' +
      '<h3>המיכל עכשיו</h3><div class="row"><b class="burst" dir="ltr" style="font-size:34px;color:var(--ok)" id="f_now"></b><span class="small mute" id="f_cap"></span></div>' +
      '<div class="row"><button class="btn" data-fa="60">+ דקה</button><button class="btn" data-fa="300">+ 5 דקות</button><button class="btn" data-fa="-60">− דקה</button><button class="btn" data-fa="full">מילוי</button><button class="btn" data-fa="zero">ריקון</button></div>' +
      '<h3>היום</h3><div class="grid3" style="text-align:center"><div><div class="burst" style="font-size:30px">' + (d.q || 0) + '</div><div class="small mute">תשובות</div></div><div><div class="burst" dir="ltr" style="font-size:30px;color:var(--ok)">' + G.fmtFuel(d.fuelEarned || 0) + '</div><div class="small mute">דלק שנצבר</div></div><div><div class="burst" dir="ltr" style="font-size:30px;color:var(--cyan)">' + G.fmtFuel(d.played || 0) + '</div><div class="small mute">זמן משחק</div></div></div>' +
      '<button class="btn" id="f_rst">איפוס מונה המשחק של היום</button>';
    function val(id, lo, hi, def) { var v = parseFloat(String($('#' + id).value).replace(',', '.')); return isNaN(v) ? def : Math.max(lo, Math.min(hi, v)); }
    function read() { return { fuelSec: val('f_sec', 0, 3600, c.fuelSec), fuelHelp: $('#f_help').value, fuelMastered: val('f_mas', 0, 3600, c.fuelMastered), tankMin: val('f_tank', 0.5, 600, c.tankMin), dayPlayMin: val('f_day', 0, 1440, c.dayPlayMin), crashSec: val('f_crash', 0, 600, c.crashSec), boostBurn: +$('#f_boost').value || 1 }; }
    function sum() {
      var n = read(), tank = n.tankMin * 60 + 60 * G.upLvl('tank'), ten = n.fuelSec * 10, eco = G.upLvl('eco');
      $('#fsum').innerHTML = '<b>10 תשובות נכונות = <span dir="ltr">' + G.fmtFuel(ten) + '</span> דקות נהיגה</b> (תשובה אחת = <span dir="ltr">' + G.fmtFuel(n.fuelSec) + '</span>).' +
        '<br>המיכל מתמלא אחרי ' + (n.fuelSec > 0 ? Math.ceil(tank / n.fuelSec) : '∞') + ' תשובות ומחזיק <span dir="ltr">' + G.fmtFuel(tank) + '</span>' + (G.upLvl('tank') ? ' (כולל שדרוג מיכל שהילד קנה)' : '') + '.' +
        (ten > tank ? '<br><b class="bad-t">שימו לב: 10 תשובות נותנות יותר ממה שהמיכל מחזיק. הגדילו את המיכל, אחרת העודף יאבד.</b>' : '') +
        (n.dayPlayMin > 0 ? '<br>מגבלה יומית: ' + n.dayPlayMin + ' דקות משחק.' : '<br>אין מגבלת משחק יומית.') +
        (eco ? '<br>לילד יש שדרוג "חיסכון בדלק" ברמה ' + eco + ': כל שנייה של דלק מספיקה ל-' + (1 / (1 - 0.1 * eco)).toFixed(2) + ' שניות נהיגה.' : '');
      $('#f_now').textContent = G.fmtFuel(G.st.fuel); $('#f_cap').textContent = 'מתוך ' + G.fmtFuel(G.tankMax());
    }
    sum();
    $$('#pb input, #pb select').forEach(function (i) { i.addEventListener('input', sum); });
    $$('[data-ps]').forEach(function (b) { b.onclick = function () { $('#f_sec').value = b.dataset.ps; sum(); }; });
    $('#f_save').onclick = function () { Object.assign(s, read()); G.st.fuel = Math.min(G.st.fuel, G.tankMax()); G.save(); renderHud(); flash('נשמר'); c = G.fuelCfg(); sum(); };
    $$('[data-fa]').forEach(function (b) { b.onclick = function () { var a = b.dataset.fa; G.st.fuel = a === 'full' ? G.tankMax() : a === 'zero' ? 0 : Math.max(0, Math.min(G.tankMax(), G.st.fuel + (+a))); G.save(); renderHud(); sum(); }; });
    $('#f_rst').onclick = function () { d.played = 0; G.save(); parentPanel('fuel'); };
  }

  function pSettings(el) {
    var s = G.st.settings, armed = false;
    el.innerHTML =
      '<label class="stack small">איך המורה מכתיבה?<select id="pm"><option value="en"' + (s.prompt === 'en' ? ' selected' : '') + '>אומרת את המילה באנגלית</option><option value="he"' + (s.prompt === 'he' ? ' selected' : '') + '>אומרת את המילה בעברית</option></select></label>' +
      '<label class="stack small">מהירות הקראה<select id="rt">' + [[0.75, 'איטית'], [0.9, 'רגילה'], [1.05, 'מהירה']].map(function (o) { return '<option value="' + o[0] + '"' + (s.rate == o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<label class="stack small">קול<select id="vc"><option value="auto"' + (s.voice !== 'claude' ? ' selected' : '') + '>הקול של המכשיר</option><option value="claude"' + (s.voice === 'claude' ? ' selected' : '') + '>קול Claude (כשזמין)</option></select></label>' +
      '<button class="btn" id="tv">' + I.speak + 'בדיקת קול</button>' +
      '<label class="row small"><input type="checkbox" id="ai" style="width:auto"' + (s.ai ? ' checked' : '') + '> ניתוח AI בסוף סבב (נשלחות רק המילים והטעויות, בלי שם ובלי פרטים אישיים)</label>' +
      '<label class="stack small">סיסמת הורים (4 ספרות ומעלה)<input id="pin" inputmode="numeric" value="' + esc(G.st.pin) + '"></label>' +
      '<button class="btn cy" id="svs">שמירה</button><hr style="border-color:rgba(255,255,255,.1);width:100%">' +
      '<button class="btn" id="cp">העתקת גיבוי של ההתקדמות</button><button class="btn" id="rs">איפוס כל ההתקדמות</button><p class="note" id="msg"></p><p class="note">מודל הרכב: "Car Concept" מאת Eric Chadwick, © Darmstadt Graphics Group GmbH, רישיון CC-BY 4.0 (עבר פישוט לדפדפן).</p>';
    $('#tv').onclick = function () { G.st.settings.voice = $('#vc').value; G.st.settings.rate = +$('#rt').value; G.say('neighbor'); };
    $('#svs').onclick = function () {
      s.prompt = $('#pm').value; s.rate = +$('#rt').value; s.voice = $('#vc').value; s.ai = $('#ai').checked;
      var p = $('#pin').value.replace(/\D/g, ''); G.st.pin = p.length >= 4 ? p : G.st.pin;
      G.save(); flash('נשמר');
    };
    $('#cp').onclick = function () { try { navigator.clipboard.writeText(JSON.stringify(G.st)).then(function () { $('#msg').textContent = 'הגיבוי הועתק.'; }, function () { $('#msg').textContent = 'ההעתקה נחסמה בדפדפן.'; }); } catch (e) { $('#msg').textContent = 'ההעתקה נחסמה בדפדפן.'; } };
    $('#rs').onclick = function () {
      if (!armed) { armed = true; $('#rs').textContent = 'לחצו שוב לאישור — הכל יימחק'; $('#rs').className = 'btn go'; return; }
      var keep = { list: G.st.list, custom: G.st.custom, rewards: G.st.rewards, pin: G.st.pin, settings: G.st.settings };
      try { localStorage.removeItem('spellcity.v1'); } catch (e) { }
      G.load(); Object.assign(G.st, keep); G.st.seenIntro = true; G.ensureWords(); G.save(); G.sceneSetCity('city_downtown'); home();
    };
  }

  window.__cur = function () { return R && R.q[R.i] && R.q[R.i].w; };
  function focus() { var p = view.querySelector('.sheet'), wide = view.classList.contains('home') && window.innerWidth >= 900; G.sceneFocus(p && !wide ? p.getBoundingClientRect().top : window.innerHeight); }
  new MutationObserver(function () { requestAnimationFrame(focus); }).observe(view, { childList: true });
  window.addEventListener('resize', function () { requestAnimationFrame(focus); });
  /* ---------------- Boot ---------------- */
  G.load();
  G.sceneInit($('#world'));
  G.sceneSetCity(G.st.equip.city);
  G.initTts();
  G.initCloud(function () { G.sceneSetCity(G.st.equip.city); G.sceneRebuild(); if (screen === 'home') home(); else renderHud(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { G.sceneRebuild(); });
  home();
})(window.G);
