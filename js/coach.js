/* AI coach. Uses Claude via the artifact "sample" capability (no API key in the page).
   The LLM never decides correctness or coins: it explains, prepares lists and summarizes. Offline -> local fallback. */
(function (G) {
  var samplePromise = null;
  function getSample() {
    if (!samplePromise) samplePromise = (window.claude && claude.use) ? claude.use('sample').catch(function () { return null; }) : Promise.resolve(null);
    return samplePromise;
  }
  G.aiAvailable = function () { return getSample().then(function (s) { return !!s; }); };

  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s; }
  function onlyLetters(s) { return String(s || '').toLowerCase().replace(/[^a-z]/g, ''); }

  function ask(prompt) {
    return getSample().then(function (s) {
      if (!s) throw { code: 'unavailable' };
      return s.json ? s.json(prompt, { modelTier: 'default' }) : s(prompt).then(function (r) { return JSON.parse(r.text.replace(/^[^{[]*/, '').replace(/[^}\]]*$/, '')); });
    });
  }

  /* 1) Weekly list preparation (the parent reviews before it is used). */
  G.aiPrepare = function (words) {
    var prompt = [
      'You prepare English spelling-dictation material for a 5th-grade child in Israel (native Hebrew speaker, age 10-11).',
      'For EACH word below return an object. Hebrew text must be short, simple and child-friendly (max 18 words each).',
      'Fields: word (exactly as given), he (Hebrew meaning, 1-3 words), trap (the exact substring of the word that Hebrew speakers most often misspell, must appear in the word), tip (Hebrew: why that part is tricky, based on sound vs. spelling), memo (Hebrew memory trick; may use English chunks of the word; no made-up facts), sent (a very simple English example sentence, max 8 words, containing the word exactly), wrong (array of 4 realistic misspellings a Hebrew-speaking child would write; never the correct spelling).',
      'Return ONLY JSON: {"items":[...]} with the words in the same order.',
      'Words: ' + JSON.stringify(words)
    ].join('\n');
    return ask(prompt).then(function (res) {
      var items = (res && res.items) || [];
      var out = {};
      items.forEach(function (it) {
        var w = onlyLetters(it.word);
        if (words.indexOf(w) < 0) return;
        var trap = onlyLetters(it.trap);
        out[w] = {
          he: clip(it.he, 40), trap: w.indexOf(trap) > -1 && trap.length < w.length ? trap : G.guessTrap(w),
          tip: clip(it.tip, 140), memo: clip(it.memo, 160),
          sent: new RegExp('\\b' + w + '\\b', 'i').test(it.sent || '') ? clip(it.sent, 80) : '',
          wrong: (Array.isArray(it.wrong) ? it.wrong : []).map(onlyLetters).filter(function (x) { return x && x !== w; }).slice(0, 4)
        };
      });
      return out;
    });
  };

  /* 2) End-of-round diagnosis. Sends only words, attempts and error tags — no names, no free text. */
  G.aiRound = function (attempts) {
    var hist = G.st.list.map(function (w) { var x = G.st.words[w]; return { target: w, rung: x.rung, right: x.right, wrong: x.wrong, error_tags: x.tags, mastered: G.isMastered(w) }; });
    var data = {
      l1: 'he', grade: 5,
      attempts: attempts.filter(function (a) { return a.mode !== 'meet'; }).map(function (a) { return { target: a.w, typed: a.typed || '', mode: a.mode, ok: a.ok, hint: !!a.hint, local_tags: a.tags || [] }; }).slice(0, 40),
      word_history: hist
    };
    var prompt = [
      'You are a warm, precise English spelling coach for a 10-year-old Israeli child (Hebrew L1) preparing for a spelling dictation. The child dislikes writing; be encouraging but honest.',
      'Below is data from one practice round (modes: choose=pick spelling, tiles=letter tiles, missing=fill the tricky letters, type=full spelling from audio) plus history. local_tags come from a deterministic analyzer and are reliable.',
      'Find the PATTERNS behind the errors (e.g. silent letters, double letters, vowels Hebrew does not write, c/k/s, endings), not just the words.',
      'Return ONLY JSON: {"summary_he": string (max 30 words, to the child, second person, encouraging + one concrete thing to improve), "patterns":[{"name_he": string (max 5 words), "words":[targets], "tip_he": string (max 20 words, actionable)}] (max 3), "per_word":[{"target": string, "feedback_he": string (max 15 words)}] (only words with errors, max 6), "focus_words":[targets] (max 4), "parent_note_he": string (max 40 words, for the parent: what to practice and how)}.',
      'Do not invent errors that are not in the data. Hebrew must be natural and simple.',
      'DATA: ' + JSON.stringify(data)
    ].join('\n');
    return ask(prompt).then(function (r) {
      if (!r || typeof r !== 'object') throw { code: 'bad' };
      var rep = {
        at: Date.now(), ai: true,
        summary: clip(r.summary_he, 220),
        patterns: (r.patterns || []).slice(0, 3).map(function (p) { return { name: clip(p.name_he, 40), words: (p.words || []).map(onlyLetters).filter(function (w) { return G.st.list.indexOf(w) > -1; }), tip: clip(p.tip_he, 140) }; }),
        perWord: (r.per_word || []).slice(0, 6).map(function (p) { return { w: onlyLetters(p.target), fb: clip(p.feedback_he, 110) }; }).filter(function (p) { return G.st.list.indexOf(p.w) > -1; }),
        focus: (r.focus_words || []).map(onlyLetters).filter(function (w) { return G.st.list.indexOf(w) > -1; }).slice(0, 4),
        parent: clip(r.parent_note_he, 280)
      };
      return rep;
    });
  };

  /* Local fallback report (always available) */
  G.localReport = function (attempts) {
    var tags = {}, wrongW = {};
    attempts.forEach(function (a) { if (!a.ok && a.mode !== 'meet') { wrongW[a.w] = (wrongW[a.w] || 0) + 1; (a.tags || []).forEach(function (t) { (tags[t] = tags[t] || []).push(a.w); }); } });
    var top = Object.keys(tags).sort(function (a, b) { return tags[b].length - tags[a].length; }).slice(0, 3);
    var n = attempts.filter(function (a) { return a.mode !== 'meet'; }).length, ok = attempts.filter(function (a) { return a.ok && a.mode !== 'meet'; }).length;
    var pct = n ? Math.round(ok / n * 100) : 0;
    return {
      at: Date.now(), ai: false,
      summary: pct >= 85 ? 'סבב חזק! ' + pct + '% הצלחה. ' + (top[0] ? 'נשאר לחזק: ' + G.TAGS[top[0]].he + '.' : 'כמעט בלי טעויות.') : pct >= 60 ? 'התקדמות יפה — ' + pct + '% הצלחה. ' + (top[0] ? 'הכי הרבה טעויות ב: ' + G.TAGS[top[0]].he + '.' : '') : 'סבב מאתגר (' + pct + '%). זה בדיוק המקום שבו לומדים — נתרגל את המילים הקשות שוב.',
      patterns: top.map(function (t) { return { name: G.TAGS[t].he, words: tags[t].filter(function (w, i, a) { return a.indexOf(w) === i; }), tip: G.TAGS[t].tip }; }),
      perWord: Object.keys(wrongW).slice(0, 6).map(function (w) { var i = G.wordInfo(w, G.st.custom); return { w: w, fb: i.tip || i.memo || '' }; }),
      focus: Object.keys(wrongW).sort(function (a, b) { return wrongW[b] - wrongW[a]; }).slice(0, 4),
      parent: ''
    };
  };
})(window.G);
