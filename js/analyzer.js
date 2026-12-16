/* Local, offline spelling-error classifier. Deterministic: decides correctness; the LLM only explains. */
(function (G) {
  var V = 'aeiouy';
  var isV = function (c) { return !!c && V.indexOf(c) > -1; };

  // Optimal-string-alignment (Damerau) distance with backtrace into edit ops.
  function align(t, a, pi) {
    var n = t.length, m = a.length, d = [], i, j;
    for (i = 0; i <= n; i++) { d[i] = []; d[i][0] = i; }
    for (j = 0; j <= m; j++) d[0][j] = j;
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
      var c = t[i - 1] === a[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && t[i - 1] === a[j - 2] && t[i - 2] === a[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    var ops = []; i = n; j = m;
    while (i > 0 || j > 0) {
      if (i > 1 && j > 1 && t[i - 1] === a[j - 2] && t[i - 2] === a[j - 1] && t[i - 1] !== t[i - 2] && d[i][j] === d[i - 2][j - 2] + 1) {
        ops.unshift({ op: 'swap', t: t[i - 2] + t[i - 1], a: a[j - 2] + a[j - 1], i: i - 2 }); i -= 2; j -= 2;
      } else if (pi && i > 0 && j > 0 && t[i - 1] !== a[j - 1] && d[i][j] === d[i - 1][j] + 1) {
        ops.unshift({ op: 'del', t: t[i - 1], a: '', i: i - 1 }); i--;
      } else if (pi && j > 0 && i > 0 && t[i - 1] !== a[j - 1] && d[i][j] === d[i][j - 1] + 1) {
        ops.unshift({ op: 'ins', t: '', a: a[j - 1], i: i }); j--;
      } else if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (t[i - 1] === a[j - 1] ? 0 : 1)) {
        ops.unshift({ op: t[i - 1] === a[j - 1] ? 'eq' : 'sub', t: t[i - 1], a: a[j - 1], i: i - 1 }); i--; j--;
      } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
        ops.unshift({ op: 'del', t: t[i - 1], a: '', i: i - 1 }); i--;
      } else {
        ops.unshift({ op: 'ins', t: '', a: a[j - 1], i: i }); j--;
      }
    }
    return { dist: d[n][m], ops: ops };
  }

  G.TAGS = {
    vowel: { he: 'תנועות (a/e/i/o/u)', tip: 'בעברית כמעט לא כותבים תנועות — באנגלית כל תנועה נכתבת. הקשב לכל הברה.' },
    schwa: { he: 'תנועה "בלועה"', tip: 'יש הברות שנשמעות חלש (כמו אֶ קצרה) — אבל באנגלית עדיין כותבים אותן.' },
    double_missing: { he: 'אות כפולה חסרה', tip: 'במילה הזאת יש אות כפולה — בדוק איפה בדיוק.' },
    double_extra: { he: 'הכפלת אות מיותרת', tip: 'כאן אין אות כפולה — אות אחת מספיקה.' },
    silent_e: { he: 'e שקטה בסוף', tip: 'ה-e בסוף לא נשמעת אבל חייבת להיכתב — היא "מאריכה" את התנועה.' },
    silent_gh: { he: 'gh שקטות', tip: 'gh לא נשמעות בכלל במילים כמו right ו-neighbor — זוכרים אותן בעיניים.' },
    cksz: { he: 'c / k / s / z', tip: 'לאותו צליל יש כמה אותיות. במילה הזאת צריך לזכור איזו מהן.' },
    digraph: { he: 'צירוף אותיות (ou, ei, igh, ow)', tip: 'צליל אחד שנכתב בכמה אותיות ביחד — זוכרים את הצירוף כיחידה.' },
    swap: { he: 'החלפת סדר אותיות', tip: 'כל האותיות נכונות, רק הסדר התהפך. אמור את המילה לאט, אות אחרי אות.' },
    missing: { he: 'אות חסרה', tip: 'חסרה אות — חלק את המילה לחתיכות ובדוק כל חתיכה.' },
    extra: { he: 'אות מיותרת', tip: 'נכנסה אות שלא שייכת למילה.' },
    consonant: { he: 'עיצור שגוי', tip: 'אחת האותיות הוחלפה באות אחרת.' },
    homophone: { he: 'מילה אחרת שנשמעת אותו דבר', tip: 'כתבת מילה שנשמעת אותו דבר אבל נכתבת אחרת ומשמעותה אחרת.' },
    ending: { he: 'סיומת המילה', tip: 'הסוף של המילה נשמע אחרת ממה שנכתב — כדאי לזכור אותו בעל-פה.' }
  };

  var HOMO = { right: ['write', 'rite', 'wright'], prize: ['price', 'prise', 'pries'], practice: ['practise'] };
  var DIGRAPHS = ['eigh', 'igh', 'ough', 'ou', 'ow', 'ei', 'ie', 'ea', 'ee', 'oo', 'ai', 'ay', 'au', 'aw', 'ph', 'ck'];

  function digraphAt(w, i) {
    for (var k = 0; k < DIGRAPHS.length; k++) {
      var g = DIGRAPHS[k], p = w.indexOf(g);
      while (p > -1) { if (i >= p && i < p + g.length) return g; p = w.indexOf(g, p + 1); }
    }
    return null;
  }

  /* analyze(target, attempt, info) -> {ok, almost, dist, tags[], inTrap, diff[], fb} */
  G.analyze = function (target, attempt, info) {
    var t = target.toLowerCase(), a = (attempt || '').toLowerCase().trim();
    info = info || {};
    if (a === t || (info.alt || []).indexOf(a) > -1) {
      return { ok: true, almost: false, dist: 0, tags: [], inTrap: false, diff: t.split('').map(function (c) { return { c: c, s: 'ok' }; }), alt: a !== t };
    }
    var best = null;
    [false, true].forEach(function (pi) {
      var c = classify(t, a, info, align(t, a, pi));
      var sc = c.tags.filter(function (x) { return GENERIC.indexOf(x) < 0; }).length * 2 - c.tags.length;
      if (!best || sc > best.sc) { c.sc = sc; best = c; }
    });
    var r = best, tagList = best.tags, inTrap = best.inTrap;
    var main = tagList[0] ? G.TAGS[tagList[0]] : null;
    var fb = info.tip && inTrap ? info.tip : (main ? main.tip : 'כמעט! בדוק את האותיות המסומנות.');
    return { ok: false, almost: r.dist === 1 && a.length > 1, dist: r.dist, tags: tagList, inTrap: inTrap, diff: r.diff, fb: fb };
  };

  var GENERIC = ['consonant', 'missing', 'extra', 'ending'];
  function classify(t, a, info, r) {
    var tags = {}, inTrap = false;
    var trap = info.trap || '', tp = trap ? t.indexOf(trap) : -1;
    if ((HOMO[t] || []).indexOf(a) > -1) tags.homophone = 1;
    r.ops.forEach(function (o) {
      if (o.op === 'eq') return;
      if (tp > -1 && o.i >= tp && o.i < tp + trap.length) inTrap = true;
      var dg = digraphAt(t, Math.min(o.i, t.length - 1));
      if (o.op === 'swap') { tags.swap = 1; return; }
      if (o.i >= t.length - 3 && t.length > 5) tags.ending = 1;
      if (o.op === 'del') {
        if (o.t === 'e' && o.i === t.length - 1) tags.silent_e = 1;
        else if ((o.t === 'g' || o.t === 'h') && t.indexOf('gh') > -1 && Math.abs(t.indexOf('gh') - o.i) <= 1) tags.silent_gh = 1;
        else if (t[o.i - 1] === o.t || t[o.i + 1] === o.t) tags.double_missing = 1;
        else if (dg) tags.digraph = 1;
        else if (isV(o.t)) tags.schwa = 1;
        else tags.missing = 1;
      } else if (o.op === 'ins') {
        if (a.length && (t[o.i - 1] === o.a || t[o.i] === o.a)) tags.double_extra = 1;
        else if (isV(o.a)) tags.vowel = 1;
        else tags.extra = 1;
      } else if (o.op === 'sub') {
        var cks = 'cksz';
        if (cks.indexOf(o.t) > -1 && cks.indexOf(o.a) > -1) tags.cksz = 1;
        else if (dg) tags.digraph = 1;
        else if (isV(o.t) && isV(o.a)) tags.vowel = 1;
        else tags.consonant = 1;
      }
    });
    // diff for display: each target letter marked ok / bad / miss
    var diff = [];
    r.ops.forEach(function (o) {
      if (o.op === 'eq') diff.push({ c: o.t, s: 'ok' });
      else if (o.op === 'sub') diff.push({ c: o.t, s: 'bad', a: o.a });
      else if (o.op === 'del') diff.push({ c: o.t, s: 'miss' });
      else if (o.op === 'swap') { diff.push({ c: o.t[0], s: 'bad' }); diff.push({ c: o.t[1], s: 'bad' }); }
      else if (o.op === 'ins') diff.push({ c: o.a, s: 'extra' });
    });
    if (Object.keys(tags).some(function (k) { return GENERIC.indexOf(k) < 0; })) delete tags.ending;
    return { dist: r.dist, tags: Object.keys(tags), inTrap: inTrap, diff: diff };
  }
})(window.G);
