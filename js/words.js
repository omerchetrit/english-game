/* Word bank: curated data for the opening list + helpers for any word the parent adds. */
window.G = window.G || {};
(function (G) {
  // trap: the hard part of the word (shown highlighted, blanked in "missing letters" mode)
  // tip: short Hebrew explanation of WHY that part is hard
  // memo: memory hook in Hebrew
  // wrong: realistic misspellings a Hebrew-speaking child writes (used as distractors)
  G.BANK = {
    practice: {
      he: 'תרגול / להתאמן', trap: 'tice', alt: [],
      tip: 'שומעים "פְּרַקְטִיס" — אבל הסוף נכתב tice, עם c ו-e שקטה.',
      memo: 'practICE — מתאמנים על הקרח (ICE) עד שזה מחליק.',
      sent: 'I practice football every day.',
      wrong: ['practis', 'praktice', 'practise', 'practic']
    },
    problem: {
      he: 'בעיה', trap: 'lem', alt: [],
      tip: 'הסוף נשמע כמו "לֶם" חלש — כותבים lem, לא lam ולא lum.',
      memo: 'PRO + BLEM: גם למקצוען (pro) יש בעיה קטנה — blem.',
      sent: 'This math problem is easy.',
      wrong: ['problam', 'probleme', 'proublem', 'problum']
    },
    country: {
      he: 'מדינה / ארץ', trap: 'ou', alt: [],
      tip: 'שומעים "קַאנְטְרִי" — אבל הצליל "אַ" נכתב ou, ומתחילים ב-c.',
      memo: 'COUNT + RY: סופרים (count) מדינות — ou באמצע.',
      sent: 'Israel is a small country.',
      wrong: ['cantry', 'kountry', 'contry', 'countri']
    },
    prepare: {
      he: 'להכין / להתכונן', trap: 'pare', alt: [],
      tip: 'הסוף נשמע "פֵּר" — כותבים pare עם e שקטה, לא pair.',
      memo: 'PRE + PARE: שתי חתיכות, ובסוף e שקטה — לא pair.',
      sent: 'We prepare for the test.',
      wrong: ['prepair', 'prepar', 'perpare', 'preper']
    },
    interesting: {
      he: 'מעניין', trap: 'ter', alt: [],
      tip: 'אומרים "אִינְטְרֶסְטִינְג" ובולעים את ה-e — אבל כותבים IN-TER-EST-ING.',
      memo: 'INTEREST (אינטרס) + ING — קודם כל המילה interest, ואז מוסיפים ing.',
      sent: 'This book is very interesting.',
      wrong: ['intresting', 'intersting', 'interisting', 'intristing']
    },
    tomorrow: {
      he: 'מחר', trap: 'morrow', alt: [],
      tip: 'אחת m, שתיים r, ובסוף ow: to-mor-row.',
      memo: 'TOM + OR + ROW: תום, או (or), שורה (row) — m אחת, rr שתיים.',
      sent: 'See you tomorrow!',
      wrong: ['tommorow', 'tomorow', 'tommorrow', 'tomorro']
    },
    adult: {
      he: 'מבוגר', trap: 'ult', alt: [],
      tip: 'שומעים "אַדַאלְט" — אבל באמצע u, לא a.',
      memo: 'מבוגר אומר "Uh!" — ad-U-lt.',
      sent: 'An adult must come with the children.',
      wrong: ['adalt', 'adolt', 'addult', 'aduld']
    },
    right: {
      he: 'נכון / ימין', trap: 'igh', alt: [],
      tip: 'הצליל "אַיי" נכתב igh — ה-gh שקטות לגמרי.',
      memo: 'משפחת IGHT: night, light, fight, right — כולן עם gh שקטה.',
      sent: 'Your answer is right.',
      wrong: ['rite', 'rait', 'righ', 'rigt']
    },
    neighbor: {
      he: 'שכן', trap: 'eigh', alt: ['neighbour'],
      tip: 'הצליל "אֵיי" נכתב eigh (כמו eight), ובסוף or.',
      memo: 'לשכן שלי יש EIGHt (שמונה) חתולים: n-EIGH-bor.',
      sent: 'My neighbor has a big dog.',
      wrong: ['nabor', 'neibor', 'naighbor', 'neighber']
    },
    prize: {
      he: 'פרס', trap: 'ize', alt: [],
      tip: 'שומעים "פְּרַייז" — כותבים i, אחריה z ו-e שקטה בסוף.',
      memo: 'Z כמו ז׳ של זכייה — זוכים בפרס: priZe.',
      sent: 'She won first prize.',
      wrong: ['prise', 'praiz', 'priz', 'prayz']
    }
  };

  G.DEFAULT_LIST = ['practice', 'problem', 'country', 'prepare', 'interesting', 'tomorrow', 'adult', 'right', 'neighbor', 'prize'];

  var VOW = 'aeiou';

  // Guess the hard chunk of an unknown word using common English-for-Hebrew-speakers traps.
  G.guessTrap = function (w) {
    var rules = [/igh/, /eigh/, /ough/, /augh/, /ph/, /wh/, /kn/, /wr/, /mb$/, /tion$/, /sion$/, /ture$/, /ou/, /ea/, /ie|ei/, /([a-z])\1/, /[aeiou][^aeiou]e$/, /ow$/, /or$|er$|ar$/, /c[eiy]/, /y$/];
    for (var i = 0; i < rules.length; i++) { var m = w.match(rules[i]); if (m) return m[0]; }
    return w.length > 4 ? w.slice(1, 4) : w.slice(0, 2);
  };

  // Generate plausible misspellings for distractors (for words without curated data).
  G.makeWrong = function (w) {
    var out = {};
    function add(x) { if (x && x !== w && x.length > 1) out[x] = 1; }
    add(w.replace(/([a-z])\1/, '$1'));                       // undouble
    add(w.replace(/([bcdfglmnprst])([aeiou])/, '$1$1$2'));   // double a consonant
    add(w.replace(/e$/, ''));                                // drop silent e
    add(w.replace(/c([^eiyh])/, 'k$1'));                      // c -> k
    add(w.replace(/ce/, 'se'));
    add(w.replace(/ie/, 'ei')); add(w.replace(/ei/, 'ie'));
    add(w.replace(/gh/, ''));
    add(w.replace(/ou/, 'a')); add(w.replace(/ea/, 'ee'));
    add(w.replace(/or$/, 'er')); add(w.replace(/er$/, 'or'));
    add(w.replace(/ow$/, 'o'));
    add(w.replace(/ph/, 'f'));
    add(w.replace(/tion$/, 'shen'));
    add(w.replace(/y$/, 'i'));
    // vowel swap in the middle
    for (var i = 1; i < w.length - 1; i++) {
      if (VOW.indexOf(w[i]) > -1) { var r = w[i] === 'a' ? 'e' : 'a'; add(w.slice(0, i) + r + w.slice(i + 1)); break; }
    }
    // transposition
    if (w.length > 3) { var k = Math.floor(w.length / 2); add(w.slice(0, k - 1) + w[k] + w[k - 1] + w.slice(k + 1)); }
    return Object.keys(out);
  };

  // Info for any word: curated or generated. Parent/LLM enrichment stored in state.custom.
  G.wordInfo = function (w, custom) {
    var b = G.BANK[w];
    var c = custom && custom[w];
    var base = b ? Object.assign({}, b) : { he: '', trap: G.guessTrap(w), alt: [], tip: '', memo: '', sent: '', wrong: [] };
    if (c) Object.keys(c).forEach(function (k) { if (c[k]) base[k] = c[k]; });
    var pool = base.wrong.concat(G.makeWrong(w)).filter(function (x, i, a) { return x !== w && a.indexOf(x) === i && base.alt.indexOf(x) < 0; });
    base.wrong = pool;
    base.word = w;
    return base;
  };

  G.cleanList = function (text) {
    return (text || '').toLowerCase().split(/[\s,;،\n]+/).map(function (x) { return x.replace(/[^a-z'-]/g, ''); })
      .filter(function (x, i, a) { return x.length > 1 && a.indexOf(x) === i; }).slice(0, 30);
  };
})(window.G);
