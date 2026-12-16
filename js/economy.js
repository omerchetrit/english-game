/* Economy: deterministic, transparent, mastery-based. No loot boxes, no real money, no loss streaks. */
(function (G) {
  // Earn table (coins). Hints/retries halve the item; full coins only for the first two rounds... see roundFactor.
  G.EARN = { choose: 1, tiles: 2, missing: 3, type: 6, typeHelped: 3, masteredType: 2, firstRound: 20, mastered: 25, combo5: 5, paperWord: 10, paperPerfect: 50, mockWord: 4, mockPerfect: 25, mission: 15, weekStreak: 100 };
  G.FULL_ROUNDS = 3; G.FULL_Q = 36; // answers per day at full earn; then 25% (a gentle stopping cue)

  G.dayRec = function () { var d = G.today(); return G.st.days[d] || (G.st.days[d] = { rounds: 0, earned: 0, typed: 0, fixed: 0 }); };
  G.roundFactor = function () { return (G.dayRec().q || 0) < G.FULL_Q ? 1 : 0.25; };

  G.earn = function (n, why) {
    n = Math.max(0, Math.round(n));
    if (!n) return 0;
    G.st.coins += n; G.st.xp += n; G.dayRec().earned += n;
    return n;
  };

  // Levels: XP needed grows gently. Level gates shop tiers (visible, so the child sees what is ahead).
  G.LEVELS = [0, 60, 160, 320, 550, 850, 1250, 1750, 2400, 3200, 4200, 5500, 7000, 9000];
  G.level = function () { var x = G.st.xp, l = 1; for (var i = 1; i < G.LEVELS.length; i++) if (x >= G.LEVELS[i]) l = i + 1; return l; };
  G.levelProgress = function () {
    var l = G.level(), a = G.LEVELS[l - 1] || 0, b = G.LEVELS[l] || (a + 2000);
    return { l: l, cur: G.st.xp - a, need: b - a, pct: Math.min(100, (G.st.xp - a) / (b - a) * 100) };
  };
  G.RANKS = ['טירון', 'נהג מתחיל', 'רוכב רחוב', 'נהג לילה', 'שליח מהיר', 'נווט עירוני', 'מלך הכביש', 'אגדת ניאון', 'אלוף העיר', 'מאסטר מילים', 'כוכב-על', 'אגדה', 'אגדה+', 'אגדה++'];

  // Catalog. tier: 1 small (100-200), 2 medium (400-800), 3 big (1500-2500), 4 legendary (not for sale: earned by mastery).
  // lvl = level needed; wk = week number (from first play) when it arrives in the shop (weekly drip of new items).
  G.CATALOG = [
    { id: 'car_scooter', cat: 'car', he: 'סטריט', price: 0, tier: 0 },
    { id: 'car_coupe', cat: 'car', he: 'קופה קלאסית', price: 150, tier: 1, lvl: 1 },
    { id: 'car_hatch', cat: 'car', he: 'דואו-טון', price: 450, tier: 2, lvl: 2 },
    { id: 'car_racer', cat: 'car', he: 'GT סופר-ספורט', price: 700, tier: 2, lvl: 3 },
    { id: 'car_muscle', cat: 'car', he: 'קלאסית כרום', price: 800, tier: 2, lvl: 4, wk: 1 },
    { id: 'car_hover', cat: 'car', he: 'רכב ריחוף', price: 2200, tier: 3, lvl: 6, wk: 1 },
    { id: 'car_comet', cat: 'car', he: 'השביט הזהוב', price: 0, tier: 4, legend: 'master' },

    { id: 'paint_white', cat: 'paint', he: 'לבן פנינה', price: 0, tier: 0, color: '#e9eef7' },
    { id: 'paint_red', cat: 'paint', he: 'אדום לוהט', price: 100, tier: 1, color: '#ff3b4e' },
    { id: 'paint_lime', cat: 'paint', he: 'ליים חשמלי', price: 120, tier: 1, color: '#b6ff2e' },
    { id: 'paint_sky', cat: 'paint', he: 'תכלת קרח', price: 140, tier: 1, color: '#46d4ff' },
    { id: 'paint_violet', cat: 'paint', he: 'סגול לילה', price: 180, tier: 1, lvl: 2, color: '#9b5cff' },
    { id: 'paint_sunset', cat: 'paint', he: 'שקיעה', price: 400, tier: 2, lvl: 3, color: 'sunset' },
    { id: 'paint_chrome', cat: 'paint', he: 'כרום', price: 800, tier: 2, lvl: 5, wk: 1, color: 'chrome' },
    { id: 'paint_gold', cat: 'paint', he: 'זהב 24K', price: 0, tier: 4, legend: 'paper', color: 'gold' },

    { id: 'glow_none', cat: 'glow', he: 'בלי', price: 0, tier: 0, color: '' },
    { id: 'glow_cyan', cat: 'glow', he: 'ניאון טורקיז', price: 120, tier: 1, color: '#22e5ff' },
    { id: 'glow_pink', cat: 'glow', he: 'ניאון ורוד', price: 160, tier: 1, lvl: 2, color: '#ff3df0' },
    { id: 'glow_lime', cat: 'glow', he: 'ניאון ירוק', price: 200, tier: 1, lvl: 3, color: '#7dff3a' },
    { id: 'glow_rainbow', cat: 'glow', he: 'קשת', price: 650, tier: 2, lvl: 5, wk: 1, color: 'rainbow' },

    { id: 'city_downtown', cat: 'city', he: 'מרכז העיר', price: 0, tier: 0 },
    { id: 'city_harbor', cat: 'city', he: 'הנמל', price: 600, tier: 2, lvl: 3 },
    { id: 'city_desert', cat: 'city', he: 'כביש המדבר', price: 1500, tier: 3, lvl: 5, wk: 1 },
    { id: 'city_sky', cat: 'city', he: 'גשר השחקים', price: 2500, tier: 3, lvl: 7, wk: 2 },
    { id: 'city_aurora', cat: 'city', he: 'הרי הזוהר', price: 0, tier: 4, legend: 'streak' }
  ];
  G.CAT_HE = { car: 'דגמים', paint: 'צבע', glow: 'ניאון תחתון', city: 'שכונות' };
  G.LEGEND_HE = {
    master: 'נפתח כשכל המילים ברשימה במצב "שולט"',
    paper: 'נפתח במבחן על דף עם 10/10 (או כל המילים נכונות)',
    streak: 'נפתח אחרי 3 שבועות של 5 ימי אימון'
  };

  G.item = function (id) { for (var i = 0; i < G.CATALOG.length; i++) if (G.CATALOG[i].id === id) return G.CATALOG[i]; return null; };
  G.weekNo = function () { return Math.floor((Date.now() - (G.st.created || Date.now())) / (7 * 864e5)); };

  // status: owned | buy | poor | lvl | week | legend
  G.itemStatus = function (it) {
    if (G.st.owned.indexOf(it.id) > -1) return 'owned';
    if (it.legend) return 'legend';
    if ((it.wk || 0) > G.weekNo()) return 'week';
    if ((it.lvl || 0) > G.level()) return 'lvl';
    return G.st.coins >= it.price ? 'buy' : 'poor';
  };

  G.buy = function (id) {
    var it = G.item(id); if (!it || G.itemStatus(it) !== 'buy') return false;
    G.st.coins -= it.price; G.st.owned.push(id); G.st.equip[it.cat] = id; G.save(); return true;
  };

  // The next thing worth saving for: cheapest affordable-soon item at the child's level.
  G.nextGoal = function () {
    var c = G.CATALOG.filter(function (it) { var s = G.itemStatus(it); return s === 'poor' || s === 'buy'; })
      .sort(function (a, b) { return a.price - b.price; });
    return c[0] || null;
  };

  // Legendary unlock checks (deterministic, earned through mastery)
  G.checkLegends = function () {
    var got = [];
    function give(id) { if (G.st.owned.indexOf(id) < 0) { G.st.owned.push(id); got.push(G.item(id)); } }
    if (G.st.list.length && G.st.list.every(G.isMastered)) give('car_comet');
    if (G.st.tests.some(function (t) { return t.kind === 'paper' && t.score === t.total && t.total >= 5; })) give('paint_gold');
    var wk = {}; Object.keys(G.st.days).forEach(function (d) { if (G.st.days[d].rounds) { var k = G.weekKey(new Date(d + 'T12:00')); wk[k] = (wk[k] || 0) + 1; } });
    if (Object.keys(wk).filter(function (k) { return wk[k] >= 5; }).length >= 3) give('city_aurora');
    return got;
  };

  // Week streak: "5 of 7 days" — nothing is ever lost by missing a day.
  G.weekDays = function () {
    var k = G.weekKey(), n = 0;
    Object.keys(G.st.days).forEach(function (d) { if (G.st.days[d].rounds && G.weekKey(new Date(d + 'T12:00')) === k) n++; });
    return n;
  };
  G.claimWeekChest = function () {
    var k = G.weekKey();
    if (G.weekDays() >= 5 && !G.st.chests[k]) { G.st.chests[k] = 1; return G.earn(G.EARN.weekStreak); }
    return 0;
  };

  // Daily missions (fixed, deterministic)
  G.MISSIONS = [
    { id: 'round', he: 'סיים סבב נסיעה אחד', goal: 1, key: 'rounds' },
    { id: 'typed', he: 'כתוב 6 מילים נכון מהשמיעה', goal: 6, key: 'typed' },
    { id: 'fixed', he: 'תקן 3 מילים שטעית בהן', goal: 3, key: 'fixed' }
  ];
  G.missionState = function () {
    var d = G.dayRec(), done = G.st.missions[G.today()] || {};
    return G.MISSIONS.map(function (m) { return { m: m, val: Math.min(m.goal, d[m.key] || 0), claimed: !!done[m.id] }; });
  };
  G.claimMission = function (id) {
    var s = G.missionState().filter(function (x) { return x.m.id === id; })[0];
    if (!s || s.claimed || s.val < s.m.goal) return 0;
    (G.st.missions[G.today()] = G.st.missions[G.today()] || {})[id] = 1;
    return G.earn(G.EARN.mission);
  };

  /* ---- Fuel + car upgrades (free-drive mode). Fuel comes ONLY from correct answers. ---- */
  // Fuel is measured in seconds of driving and is fully parent-controlled (parent area -> "דלק ומשחק").
  // Nothing hidden: no per-mode weights, no daily reduction. One correct answer = settings.fuelSec seconds.
  G.FUEL = { cone: 1.5 };
  G.FUEL_DEFAULTS = { fuelSec: 18, fuelHelp: 'half', fuelMastered: 20, tankMin: 10, dayPlayMin: 0, crashSec: 5, boostBurn: 2 };
  G.fuelCfg = function () { var s = G.st.settings, o = {}; Object.keys(G.FUEL_DEFAULTS).forEach(function (k) { o[k] = s[k] != null ? s[k] : G.FUEL_DEFAULTS[k]; }); return o; };
  G.fuelPerAnswer = function (helped) { var c = G.fuelCfg(); return c.fuelSec * (helped ? ({ full: 1, half: 0.5, none: 0 })[c.fuelHelp] : 1); };
  G.fmtFuel = function (s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  // daily play-time limit (0 = unlimited)
  G.playLeft = function () { var m = G.fuelCfg().dayPlayMin; return m > 0 ? Math.max(0, m * 60 - (G.dayRec().played || 0)) : Infinity; };
  G.UPGRADES = [
    { id: 'engine', he: 'מנוע', desc: 'מהירות מרבית גבוהה יותר', prices: [120, 300, 650, 1200] },
    { id: 'tank', he: 'מיכל דלק', desc: 'כל רמה מוסיפה דקה למיכל', prices: [100, 250, 550, 1000] },
    { id: 'tires', he: 'צמיגים', desc: 'אחיזה: לוקחים פניות מהר יותר', prices: [90, 220, 480, 900] },
    { id: 'bumper', he: 'פגוש מחוזק', desc: 'התנגשות מבזבזת פחות דלק', prices: [80, 200, 420, 800] },
    { id: 'eco', he: 'חיסכון בדלק', desc: 'המנוע שורף פחות דלק', prices: [110, 280, 600, 1100] }
  ];
  G.upLvl = function (id) { return (G.st.up && G.st.up[id]) || 0; };
  G.tankMax = function () { return G.fuelCfg().tankMin * 60 + 60 * G.upLvl('tank'); };
  G.addFuel = function (n) { var b = G.st.fuel; G.st.fuel = Math.max(0, Math.min(G.tankMax(), G.st.fuel + n)); return G.st.fuel - b; };
  G.buyUpgrade = function (id) {
    var u = G.UPGRADES.filter(function (x) { return x.id === id; })[0], l = G.upLvl(id);
    if (!u || l >= u.prices.length || G.st.coins < u.prices[l]) return false;
    G.st.coins -= u.prices[l]; G.st.up[id] = l + 1; G.save(); return true;
  };
  G.driveSpec = function () {
    var c = G.fuelCfg();
    return { top: 26 + 5 * G.upLvl('engine'), grip: 22 + 3 * G.upLvl('tires'), burn: 1 - 0.1 * G.upLvl('eco'), boostBurn: c.boostBurn, crash: c.crashSec * (1 - 0.2 * G.upLvl('bumper')) };
  };

  // Parent-defined real-world rewards: coins are held when the child asks and refunded if the parent declines.
  G.requestReward = function (rid) {
    var r = G.st.rewards.filter(function (x) { return x.id === rid; })[0];
    if (!r || G.st.coins < r.cost) return false;
    G.st.coins -= r.cost;
    G.st.requests.push({ id: 'q' + Date.now(), rid: rid, name: r.name, cost: r.cost, at: Date.now(), status: 'wait' });
    G.save(); return true;
  };
  G.answerRequest = function (qid, yes) {
    var q = G.st.requests.filter(function (x) { return x.id === qid; })[0];
    if (!q || q.status !== 'wait') return;
    q.status = yes ? 'ok' : 'no';
    if (!yes) G.st.coins += q.cost;
    G.save();
  };
})(window.G);
