/* Spielregeln und Computergegner. Reine Logik ohne Oberfläche.
   Karten: 0–51 = Farbe*13 + (Wert-2), 52 Mah Jong, 53 Hund, 54 Phönix, 55 Drache.
   Plätze 0–3, 0+2 gegen 1+3, gespielt wird nach rechts (Platz + 1). */
(function (root) {
  const MJ = 52, DOG = 53, PH = 54, DR = 55;
  const rank = c => c < 52 ? c % 13 + 2 : c === MJ ? 1 : c === DR ? 15 : 0;
  const suit = c => c < 52 ? Math.floor(c / 13) : -1;
  const points = c => c === DR ? 25 : c === PH ? -25 : c > 51 ? 0 : rank(c) === 5 ? 5 : rank(c) === 10 || rank(c) === 13 ? 10 : 0;
  const sum = cs => cs.reduce((a, c) => a + points(c), 0);
  const label = r => ({ 11: 'B', 12: 'D', 13: 'K', 14: 'A' })[r] || String(r);
  const order = c => c === DOG ? 0 : c === MJ ? 1 : c === PH ? 14.5 : rank(c);
  const sort = cs => cs.slice().sort((a, b) => order(a) - order(b) || a - b);
  const without = (h, cs) => h.filter(c => !cs.includes(c));

  /* ---------- Kombinationen ---------- */
  function shape(rs) { // rs: aufsteigende Werte, Phönix schon ersetzt
    const n = rs.length, same = (a, b) => rs[a] === rs[b];
    if (n === 2 && same(0, 1)) return { type: 'pair', rank: rs[0] };
    if (n === 3 && same(0, 2)) return { type: 'triple', rank: rs[0] };
    if (n === 5 && same(0, 1) && same(3, 4) && rs[0] !== rs[4] && (same(1, 2) || same(2, 3))) return { type: 'full', rank: rs[2] };
    if (n >= 5 && rs.every((r, i) => !i || r === rs[i - 1] + 1)) return { type: 'street', rank: rs[n - 1] };
    if (n >= 4 && n % 2 === 0 && rs.every((r, i) => i % 2 ? r === rs[i - 1] : !i || r === rs[i - 1] + 1)) return { type: 'stairs', rank: rs[n - 1] };
    return null;
  }
  function combo(cards, top) {
    const n = cards.length;
    if (!n || new Set(cards).size !== n) return null;
    const mk = o => o && Object.assign(o, { len: n });
    if (n === 1) {
      const c = cards[0];
      if (c === DOG) return mk({ type: 'dog', rank: 0 });
      if (c === PH) return mk({ type: 'single', rank: !top ? 1.5 : top.type !== 'single' || top.rank === 15 ? 0 : Math.floor(top.rank) + .5 });
      return mk({ type: 'single', rank: rank(c) });
    }
    if (cards.includes(DOG) || cards.includes(DR)) return null;
    const rs = cards.filter(c => c !== PH).map(rank).sort((a, b) => a - b);
    if (rs.length === n) {
      if (n === 4 && rs[0] === rs[3]) return mk({ type: 'four', rank: rs[0], bomb: true });
      const s = shape(rs);
      if (s && (s.type === 'pair' || s.type === 'triple') && s.rank === 1) return null;
      if (s && s.type === 'street' && cards.every(c => c < 52 && suit(c) === suit(cards[0]))) return mk({ type: 'flush', rank: s.rank, bomb: true });
      return mk(s);
    }
    for (let r = 14; r > 1; r--) {
      const s = shape(rs.concat(r).sort((a, b) => a - b));
      if (s) return mk(s);
    }
    return null;
  }
  function beats(c, top) {
    if (!c) return false;
    if (!top) return true;
    if (c.type === 'dog') return false;
    if (c.bomb) {
      if (!top.bomb) return true;
      if (c.type !== top.type) return c.type === 'flush';
      return c.len !== top.len ? c.len > top.len : c.rank > top.rank;
    }
    return !top.bomb && c.type === top.type && c.len === top.len && c.rank > top.rank;
  }

  /* Alle sinnvollen Züge einer Hand (eine Vertreterin je Wertmuster) */
  function moves(hand, top) {
    const by = Array.from({ length: 15 }, () => []);
    hand.forEach(c => { if (c <= MJ) by[rank(c)].push(c); });
    const ph = hand.includes(PH), out = [];
    const add = cs => { const c = combo(cs, top); if (beats(c, top) && !(c.type === 'single' && !c.rank)) out.push({ cards: cs, c }); };
    for (let r = 1; r < 15; r++) if (by[r].length) add([by[r][0]]);
    [DOG, PH, DR].forEach(c => { if (hand.includes(c)) add([c]); });
    const group = (r, k) => by[r].length >= k ? by[r].slice(0, k) : ph && by[r].length === k - 1 && k > 1 ? by[r].concat(PH) : null;
    for (let r = 2; r < 15; r++) {
      const p = group(r, 2), t = group(r, 3);
      if (p) add(p);
      if (t) {
        add(t);
        for (let q = 2; q < 15; q++) if (q !== r) { const x = group(q, 2); if (x && !(x.includes(PH) && t.includes(PH))) add(t.concat(x)); }
      }
      if (by[r].length === 4) add(by[r].slice());
      let run = [], used = false;
      for (let q = r; q < 15; q++) {
        let g = by[q].length >= 2 ? by[q].slice(0, 2) : null;
        if (!g && ph && !used && by[q].length === 1) { g = [by[q][0], PH]; used = true; }
        if (!g) break;
        run = run.concat(g);
        if (run.length >= 4) add(run);
      }
    }
    for (let a = 1; a < 11; a++) {
      const run = []; let used = false;
      for (let q = a; q < 15; q++) {
        if (by[q].length) run.push(by[q][0]);
        else if (ph && !used && q > 1) { run.push(PH); used = true; }
        else break;
        if (run.length >= 5) add(run.slice());
      }
    }
    for (let s = 0; s < 4; s++) for (let a = 2; a < 11; a++) {
      const run = [];
      for (let q = a; q < 15; q++) {
        const c = s * 13 + q - 2;
        if (!hand.includes(c)) break;
        run.push(c);
        if (run.length >= 5) add(run.slice());
      }
    }
    return out;
  }
  const hasWish = (cs, w) => cs.some(c => c < 52 && rank(c) === w);
  const mustWish = (s, p) => !!s.wish && hasWish(s.hands[p], s.wish) && moves(s.hands[p], s.top).some(m => hasWish(m.cards, s.wish));

  /* ---------- Ablauf ---------- */
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function deal(s) {
    const d = shuffle(Array.from({ length: 56 }, (_, i) => i));
    Object.assign(s, {
      phase: 'grand', hands: [0, 1, 2, 3].map(i => d.slice(i * 14, i * 14 + 14)), grand: [null, null, null, null], call: [0, 0, 0, 0],
      gave: [null, null, null, null], got: [null, null, null, null], turn: 0, top: null, trick: [], wish: 0, won: [[], [], [], []], out: [],
      say: ['', '', '', ''], last: null, res: null
    });
  }
  function create(names, bots, target) {
    const s = { v: 1, names, bots, target: target || 1000, scores: [0, 0], round: 1, hist: [] };
    deal(s);
    return s;
  }
  // In der Grand-Phase sind nur acht Karten sichtbar
  const seen = (s, p) => s.phase === 'grand' && s.grand[p] === null ? s.hands[p].slice(0, 8) : s.hands[p];
  const nextActive = (s, p) => { for (let i = 1; i < 5; i++) { const q = (p + i) % 4; if (s.hands[q].length) return q; } return p; };

  function endTrick(s, to) {
    const by = s.top.by, cards = s.trick.flatMap(t => t.cards);
    s.won[to].push(...cards);
    s.last = { by, to, cards: s.trick[s.trick.length - 1].cards, plays: s.trick, pts: sum(cards) };
    s.top = null; s.trick = []; s.say = ['', '', '', ''];
    if (s.out.length === 3) return finish(s);
    s.phase = 'play';
    s.turn = s.hands[by].length ? by : nextActive(s, by);
  }
  function closeTrick(s) {
    if (s.top.type === 'single' && s.top.rank === 15) { s.phase = 'dragon'; s.turn = s.top.by; }
    else endTrick(s, s.top.by);
  }
  function advance(s, from) {
    for (let i = 1; i < 5; i++) {
      const q = (from + i) % 4;
      if (s.top && q === s.top.by) return closeTrick(s);
      if (s.hands[q].length) { s.turn = q; return; }
    }
  }
  function finish(s) {
    const o = s.out, dbl = o.length === 2, pts = [0, 0], calls = [0, 0];
    if (dbl) pts[o[0] % 2] = 200;
    else {
      const l = [0, 1, 2, 3].find(p => !o.includes(p));
      pts[(l + 1) % 2] += sum(s.hands[l]);
      s.won.forEach((w, p) => { pts[(p === l ? o[0] : p) % 2] += sum(w); });
    }
    s.call.forEach((c, p) => { if (c) calls[p % 2] += o[0] === p ? c : -c; });
    s.scores = s.scores.map((x, i) => x + pts[i] + calls[i]);
    s.res = { pts, calls, dbl, first: o[0] };
    s.hist.push([pts[0] + calls[0], pts[1] + calls[1]]);
    s.phase = Math.max(...s.scores) >= s.target && s.scores[0] !== s.scores[1] ? 'over' : 'score';
  }

  /* Aktion ausführen. Gibt null zurück oder einen Grund, warum es nicht geht. */
  function act(s, a) {
    const p = a.p, h = s.hands[p];
    if (a.t === 'grand') {
      if (s.phase !== 'grand' || s.grand[p] !== null) return 'Das geht gerade nicht.';
      s.grand[p] = !!a.yes;
      if (a.yes) { s.call[p] = 200; s.say[p] = 'Großes Tichu!'; }
      if (s.grand.every(x => x !== null)) s.phase = 'pass';
    } else if (a.t === 'tichu') {
      if (!canCall(s, p)) return 'Tichu geht nur vor deiner ersten Karte.';
      s.call[p] = 100; s.say[p] = 'Tichu!';
    } else if (a.t === 'give3') {
      if (s.phase !== 'pass' || s.gave[p] || !a.cards || a.cards.length !== 3 || new Set(a.cards).size !== 3 || !a.cards.every(c => h.includes(c))) return 'Wähle drei Karten.';
      s.gave[p] = a.cards.slice();
      if (s.gave.every(Boolean)) {
        for (let i = 0; i < 4; i++) s.hands[i] = without(s.hands[i], s.gave[i]);
        for (let i = 0; i < 4; i++) {
          s.got[i] = [1, 2, 3].map(d => { const from = (i + d) % 4; return s.gave[from][3 - d]; }); // von rechts, Partner, links
          s.hands[i].push(...s.got[i]);
        }
        s.phase = 'play'; s.turn = s.hands.findIndex(x => x.includes(MJ));
        s.say = s.call.map(c => c === 200 ? 'Großes Tichu!' : c ? 'Tichu!' : '');
      }
    } else if (a.t === 'play') {
      if (s.phase !== 'play' || !a.cards.every(c => h.includes(c))) return 'Das geht gerade nicht.';
      const c = combo(a.cards, s.top);
      if (!c) return 'Das ist keine gültige Kombination.';
      if (p !== s.turn && !(c.bomb && s.top)) return 'Du bist nicht dran.';
      if (!beats(c, s.top) || (s.top && !c.rank)) return s.top ? 'Das schlägt den Stich nicht.' : 'Das geht nicht.';
      if (p === s.turn && mustWish(s, p) && !hasWish(a.cards, s.wish)) return 'Du musst den Wunsch erfüllen: ' + label(s.wish) + '.';
      s.hands[p] = without(h, a.cards); s.last = null; s.say[p] = '';
      if (s.wish && hasWish(a.cards, s.wish)) s.wish = 0;
      if (a.cards.includes(MJ) && a.wish >= 2 && a.wish <= 14) s.wish = Math.floor(a.wish);
      if (!s.hands[p].length) s.out.push(p);
      if (s.out.length === 2 && s.out[0] % 2 === s.out[1] % 2) {
        if (c.type !== 'dog') { s.top = Object.assign(c, { by: p }); s.trick.push({ by: p, cards: a.cards.slice() }); } // letzte Karte bleibt sichtbar
        finish(s);
      }
      else if (c.type === 'dog') {
        const m = (p + 2) % 4;
        s.last = { by: p, to: m, cards: a.cards, dog: true };
        s.say = ['', '', '', ''];
        if (s.out.length === 3) finish(s);
        else s.turn = s.hands[m].length ? m : nextActive(s, m);
      } else {
        s.top = Object.assign(c, { by: p });
        s.trick.push({ by: p, cards: a.cards.slice() });
        if (c.bomb) { s.say = ['', '', '', '']; s.say[p] = 'Bombe!'; }
        if (s.out.length === 3) closeTrick(s); else advance(s, p);
      }
    } else if (a.t === 'pass') {
      if (s.phase !== 'play' || p !== s.turn || !s.top) return 'Du kannst gerade nicht passen.';
      if (mustWish(s, p)) return 'Du musst den Wunsch erfüllen: ' + label(s.wish) + '.';
      s.say[p] = 'passt'; advance(s, p);
    } else if (a.t === 'dragon') {
      if (s.phase !== 'dragon' || p !== s.turn || a.to % 2 === p % 2 || !(a.to >= 0 && a.to < 4)) return 'Wähle einen Gegner.';
      endTrick(s, a.to);
    } else if (a.t === 'next') {
      if (s.phase !== 'score' || a.round !== s.round) return 'Schon weiter.';
      s.round++; deal(s);
    } else return 'Unbekannte Aktion.';
    s.v++;
    return null;
  }
  const canCall = (s, p) => !s.call[p] && s.hands[p].length === 14 && (s.phase === 'play' || (s.phase === 'pass' && !s.gave[p]));

  /* ---------- Computergegner: sieht nur die eigene Hand ---------- */
  function cost(hand) { // geschätzte Zahl der Ausspiele, bis die Hand leer ist
    const n = new Array(15).fill(0); let c = 0;
    for (const x of hand) {
      if (x === DOG) c += .9; else if (x === PH) c -= .7; else if (x === DR) c += .1; else n[rank(x)]++;
    }
    const w = (r, b) => r === 14 ? b * .3 : r === 13 ? b * .75 : b + (11 - r) * .025;
    const base = m => {
      let v = 0, tr = 0, pr = 0, run = 0;
      for (let r = 1; r < 15; r++) {
        const k = m[r];
        if (k === 1) v += w(r, 1);
        if (k === 2) { run++; if (run === 1) v += w(r, 1); else v += run === 2 ? .15 : .05; if (r < 13) pr++; } else run = 0;
        if (k === 3) { v += w(r, .9); tr++; }
      }
      return v - Math.min(tr, pr) * .8;
    };
    let best = base(n);
    for (let a = 1; a < 11; a++) {
      const m = n.slice(); let b = a;
      while (b < 15 && n[b]) { m[b]--; b++; if (b - a >= 5) best = Math.min(best, base(m) + .9); }
    }
    return c + best;
  }
  const bombs = h => moves(h, null).filter(m => m.c.bomb);
  const strength = h => (h.includes(DR) ? 1.2 : 0) + (h.includes(PH) ? 1.2 : 0) + h.filter(c => c < 52 && rank(c) === 14).length * .7 + (bombs(h).length ? 1.3 : 0);

  function botGive(s, p) {
    const h = sort(s.hands[p]), n = {}; h.forEach(c => n[rank(c)] = (n[rank(c)] || 0) + 1);
    const lock = new Set(bombs(h).flatMap(m => m.cards)), strong = s.call[p] || strength(h) > 2.6;
    const keep = c => c > 53 || lock.has(c);
    const low = h.filter(c => !keep(c) && c !== MJ && c !== DOG).sort((a, b) => rank(a) + (n[rank(a)] > 1 ? 4 : 0) - rank(b) - (n[rank(b)] > 1 ? 4 : 0));
    const pool = low.concat(h.filter(c => !low.includes(c)));
    const give = strong && h.includes(DOG) ? [DOG, pool[0]] : [pool[0], pool[1]];
    const rest = low.filter(c => !give.includes(c));
    const pc = s.call[(p + 2) % 4], hi = rest.filter(c => pc || !strong ? true : rank(c) < 13).sort((a, b) => rank(b) - rank(a) - (n[rank(b)] > 1 && !pc ? 5 : 0) + (n[rank(a)] > 1 && !pc ? 5 : 0));
    const mate = hi[0] !== undefined ? hi[0] : h.find(c => !give.includes(c));
    return [give[0], mate, give[1]];
  }
  function choose(s, p) {
    const h = s.hands[p], top = s.top, mate = (p + 2) % 4, need = mustWish(s, p);
    let ms = moves(h, top);
    if (need) ms = ms.filter(m => hasWish(m.cards, s.wish));
    const foes = [(p + 1) % 4, (p + 3) % 4].filter(q => s.hands[q].length), few = Math.min(15, ...foes.map(q => s.hands[q].length));
    const mateCall = s.call[mate] && !s.out.length, foeCall = foes.some(q => s.call[q]) && !s.out.length;
    const play = m => {
      const a = { t: 'play', p, cards: m.cards };
      if (m.cards.includes(MJ)) { const g = s.gave[p] && s.gave[p][0]; a.wish = g < 52 && rank(g) > 2 ? rank(g) : 14; }
      return a;
    };
    const fin = ms.find(m => m.cards.length === h.length);
    if (fin && (need || !mateCall || !top || top.by !== mate)) return play(fin);
    const now = cost(h);
    const rate = m => {
      const rem = without(h, m.cards);
      return cost(rem) + (m.c.bomb ? 2 : 0) + (m.cards.includes(PH) ? .35 : 0) + (m.c.rank === 14.5 ? .5 : 0);
    };
    if (!top) {
      let best = null, bv = 1e9;
      for (const m of ms) {
        let v = rate(m) + m.c.rank * .035 - m.c.len * .06;
        if (m.c.type === 'dog') v = s.hands[mate].length ? cost(without(h, [DOG])) + (mateCall ? -3 : h.length > 9 ? .3 : -.1) : v + .5;
        if (m.cards[0] === DR && m.c.type === 'single') v += h.length > 2 ? 1.4 : 0;
        if (m.c.type === 'single' && few === 1 && m.c.rank < 14) v += 1.5;
        if (m.c.type === 'pair' && few === 2 && m.c.rank < 13) v += .8;
        if (v < bv) { bv = v; best = m; }
      }
      return play(best);
    }
    const pts = sum(s.trick.flatMap(t => t.cards)), urgent = few <= 3 || foeCall, friend = top.by === mate;
    let best = null, bv = 1e9;
    for (const m of ms) {
      if (m.c.bomb && !need && (friend || !bombNow(s, p))) continue;
      const v = rate(m) + (m.cards[0] === DR && pts < 10 && !urgent && h.length > 4 ? .5 : 0) + m.c.rank * .01;
      if (v < bv) { bv = v; best = m; }
    }
    if (best && need) return play(best);
    if (!best) return { t: 'pass', p };
    if (friend) {
      if (mateCall || top.len > 2 || top.rank > 10 || best.c.rank > 13 || now - bv < .8) return { t: 'pass', p };
      return play(best);
    }
    return now - bv > (best.c.bomb ? -9 : urgent ? -.8 : pts >= 10 ? -.35 : -.02) ? play(best) : { t: 'pass', p };
  }
  function bombNow(s, p) {
    const by = s.top.by;
    if (by % 2 === p % 2) return false;
    return sum(s.trick.flatMap(t => t.cards)) >= 25 || s.hands[by].length <= 2 || (s.call[by] && !s.out.length && s.hands[by].length <= 7);
  }
  /* Nächste Aktion eines Computerspielers oder null, wenn ein Mensch dran ist */
  function bot(s) {
    const B = [0, 1, 2, 3].filter(p => s.bots[p]);
    if (s.phase === 'grand') { const p = B.find(q => s.grand[q] === null); if (p !== undefined) return { t: 'grand', p, yes: !s.call[(p + 2) % 4] && strength(s.hands[p].slice(0, 8)) >= 3 }; }
    else if (s.phase === 'pass') { const p = B.find(q => !s.gave[q]); if (p !== undefined) return { t: 'give3', p, cards: botGive(s, p) }; }
    else if (s.phase === 'dragon') { const p = s.turn; if (s.bots[p]) { const [a, b] = [(p + 1) % 4, (p + 3) % 4]; return { t: 'dragon', p, to: s.hands[a].length >= s.hands[b].length ? a : b }; } }
    else if (s.phase === 'play') {
      if (s.top) for (const p of B) if (p !== s.turn && s.hands[p].length && p !== s.top.by && bombNow(s, p)) {
        const m = moves(s.hands[p], s.top).find(x => x.c.bomb);
        if (m) return { t: 'play', p, cards: m.cards };
      }
      const p = s.turn;
      if (s.bots[p]) {
        if (canCall(s, p) && !s.call[(p + 2) % 4] && !s.out.length && strength(s.hands[p]) - .5 * (cost(s.hands[p]) - 3) >= 1.9) return { t: 'tichu', p };
        return choose(s, p);
      }
    }
    return null;
  }

  const api = { MJ, DOG, PH, DR, rank, suit, points, sum, label, sort, combo, beats, moves, mustWish, hasWish, create, seen, act, canCall, choose, bot, botGive };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
