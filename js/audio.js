/* Speech (English pronunciation) + synthesized sound effects. */
(function (G) {
  var synth = window.speechSynthesis, voice = null, claudeTts = null;

  function pickVoice() {
    if (!synth) return;
    var vs = synth.getVoices().filter(function (v) { return /^en[-_]/i.test(v.lang); });
    var pref = [/Google US English/i, /Samantha/i, /Microsoft (Aria|Jenny|Zira)/i, /en-US/i, /en-GB/i];
    for (var i = 0; i < pref.length && !voice; i++) voice = vs.filter(function (v) { return pref[i].test(v.name) || pref[i].test(v.lang); })[0] || null;
    if (!voice) voice = vs[0] || null;
  }
  if (synth) { pickVoice(); try { synth.onvoiceschanged = pickVoice; } catch (e) { } }

  G.initTts = function () {
    if (window.claude && claude.use) claude.use('tts').then(function (t) { claudeTts = t; }).catch(function () { });
  };
  G.hasVoice = function () { return !!voice || !!claudeTts; };

  // say(text, slow) -> Promise. Uses the device's English voice; Claude voice as fallback or when chosen.
  G.say = function (text, slow) {
    var base = (G.st && G.st.settings.rate) || 0.9;
    var useClaude = claudeTts && (!voice || (G.st && G.st.settings.voice === 'claude'));
    // Slow mode: clearly slower rate, and the word is said twice with a pause (works even on voices that ignore the rate).
    if (useClaude) {
      var cr = slow ? 0.7 : Math.min(1.1, Math.max(0.85, base + 0.1));
      return claudeTts.speak(slow ? [{ text: text + '.', rate: cr, language: 'en' }, { text: text + '.', rate: cr, language: 'en' }] : text, { language: 'en', rate: cr, voice: 'glassy' }).catch(function () { });
    }
    if (!synth) return Promise.resolve();
    function one(rate) {
      return new Promise(function (res) {
        try {
          var u = new SpeechSynthesisUtterance(text);
          u.lang = 'en-US'; if (voice) u.voice = voice; u.rate = rate; u.pitch = 1;
          var done = false, fin = function () { if (!done) { done = true; res(); } };
          u.onend = u.onerror = fin;
          synth.speak(u);
          setTimeout(fin, 5000 + text.length * 250);
        } catch (e) { res(); }
      });
    }
    try { synth.cancel(); } catch (e) { }
    if (!slow) return one(base);
    return one(0.4).then(function () { return new Promise(function (r) { setTimeout(r, 450); }); }).then(function () { return one(0.4); });
  };
  // Teacher-style dictation: word, sentence, word.
  G.dictate = function (w, sent, slow) {
    return G.say(w, slow).then(function () { return sent ? G.say(sent, false) : null; }).then(function () { return sent ? G.say(w, slow) : null; });
  };

  /* ---- SFX via WebAudio ---- */
  var ac = null;
  function ctx() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f, d, type, vol, when, slide) {
    var c = ctx(); if (!c || (G.st && !G.st.settings.sound)) return;
    var t = c.currentTime + (when || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.05);
  }
  G.sfx = {
    tap: function () { tone(660, 0.06, 'triangle', 0.08); },
    coin: function (i) { tone(988 + (i || 0) * 40, 0.08, 'square', 0.05); tone(1319 + (i || 0) * 40, 0.16, 'square', 0.05, 0.07); },
    good: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.18, 'triangle', 0.12, i * 0.07); }); },
    almost: function () { tone(440, 0.12, 'triangle', 0.1); tone(554, 0.2, 'triangle', 0.1, 0.1); },
    bad: function () { tone(220, 0.25, 'sine', 0.12, 0, 160); },
    boost: function () { tone(120, 0.7, 'sawtooth', 0.05, 0, 520); },
    level: function () { [392, 523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.25, 'square', 0.06, i * 0.09); }); },
    buy: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.1, i * 0.06); }); }
  };
  G.unlockAudio = function () { ctx(); };
})(window.G);
