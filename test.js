// Ausführen mit: node test.js
const E = require('./engine.js'), assert = require('assert');
const c = (r, s = 0) => s * 13 + r - 2, { MJ, DOG, PH, DR } = E;
const t = (cs, top) => { const x = E.combo(cs, top); return x && x.type + ':' + x.rank; };
assert.equal(t([c(5), c(5, 1)]), 'pair:5');
assert.equal(t([c(5), PH]), 'pair:5');
assert.equal(t([MJ, PH]), null);
assert.equal(t([MJ, c(2), c(3, 1), c(4), c(5)]), 'street:5');
assert.equal(t([MJ, PH, c(3, 1), c(4), c(5)]), 'street:5');
assert.equal(t([c(10), c(11), c(12, 1), c(13), PH]), 'street:14');
assert.equal(t([c(11), c(12), c(13, 1), c(14), PH]), 'street:14');
assert.equal(t([c(4), c(5), c(6), c(7), c(8)]), 'flush:8');
assert.equal(t([c(9), c(9, 1), c(9, 2), c(9, 3)]), 'four:9');
assert.equal(t([c(9), c(9, 1), c(9, 2), PH]), null);
assert.equal(t([c(4), c(4, 1), c(9), c(9, 1), PH]), 'full:9');
assert.equal(t([c(4), c(4, 1), c(5), PH]), 'stairs:5');
assert.equal(t([c(4), c(4, 1), c(6), c(6, 1)]), null);
assert.equal(t([DR, PH]), null); assert.equal(t([DOG, PH]), null);
const S = r => ({ type: 'single', rank: r, len: 1 });
assert(E.beats(E.combo([PH], S(14)), S(14)));
assert(!E.beats(E.combo([PH], S(15)), S(15)));
assert(E.beats(E.combo([DR], S(14.5)), S(14.5)));
assert(!E.beats(E.combo([c(9)], S(9.5)), S(9.5)));
const four = E.combo([c(9), c(9, 1), c(9, 2), c(9, 3)]), fl = E.combo([2, 3, 4, 5, 6].map(r => c(r)));
assert(E.beats(four, S(15)) && E.beats(fl, four) && !E.beats(four, fl));
// Wunsch muss erfüllt werden
{
  const s = E.create(['', '', '', ''], [0, 0, 0, 0]); s.phase = 'play'; s.turn = 1; s.wish = 8;
  s.hands = [[c(3), c(4)], [c(8), c(12)], [c(5)], [c(6)]]; s.top = Object.assign(S(4), { by: 0 }); s.trick = [{ by: 0, cards: [c(4, 2)] }];
  assert(E.act(s, { t: 'pass', p: 1 })); assert(E.act(s, { t: 'play', p: 1, cards: [c(12)] }));
  assert.equal(E.act(s, { t: 'play', p: 1, cards: [c(8)] }), null); assert.equal(s.wish, 0);
}
// Computer gegen Computer; Team 1 wird in der Hälfte der Partien durch einen Zufallsspieler ersetzt
let rounds = 0, dbl = 0, calls = 0, ok = 0, bombs = 0, slow = 0;
function game(rand) {
  const s = E.create(['a', 'b', 'c', 'd'], [1, 1, 1, 1]);
  for (let i = 0; i < 20000 && s.phase !== 'over'; i++) {
    if (s.phase === 'score') { assert.equal(E.act(s, { t: 'next', round: s.round, p: 0 }), null); continue; }
    const t0 = Date.now(); let a = E.bot(s); slow = Math.max(slow, Date.now() - t0);
    if (rand && a.t === 'play' && a.p % 2 && a.p === s.turn && !s.wish) { const m = E.moves(s.hands[a.p], s.top); a = { ...a, cards: m[Math.floor(Math.random() * m.length)].cards }; }
    const e = E.act(s, a); assert.equal(e, null, e + JSON.stringify([a, s]));
    if (s.top && s.top.bomb) bombs++;
    if (s.phase !== 'score' && s.phase !== 'over') assert.equal(new Set([...s.hands.flat(), ...s.won.flat(), ...s.trick.flatMap(x => x.cards)]).size + (s.hands.flat().includes(DOG) ? 0 : 1), 56);
    else {
      rounds++; const r = s.res; assert.equal(r.pts[0] + r.pts[1], r.dbl ? 200 : 100); if (r.dbl) dbl++;
      s.call.forEach((x, p) => { if (x) { calls++; if (p === r.first) ok++; } });
    }
  }
  assert.equal(s.phase, 'over'); return s.scores[0] > s.scores[1];
}
let w = 0; for (let i = 0; i < 150; i++) game(false); const base = { rounds, dbl, calls, ok, bombs };
for (let i = 0; i < 100; i++) w += game(true);
console.log('ok', base, 'gegen Zufall gewonnen:', w + '/100', 'längster Zug ms:', slow);
