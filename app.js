/* Oberfläche, Spiel an einem Gerät und Online-Tisch. Regeln stehen in engine.js. */
{
  const E = Engine, app = document.getElementById('app'), toastEl = document.getElementById('toast');
  const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const store = { get(k) { try { return JSON.parse(localStorage.getItem('ds.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('ds.' + k, JSON.stringify(v)); } catch { /* ohne Speicher spielen */ } } };
  const SUIT = ['Jade', 'Schwert', 'Pagode', 'Stern'], COL = ['#0b8059', '#26262f', '#1f5bb8', '#c82a22'];
  const SPEC = { 52: 'Eins', 53: 'Hund', 54: 'Phönix', 55: 'Drache' };
  const KIND = { single: 'Einzelkarte', pair: 'Paar', triple: 'Drilling', full: 'Full House', street: 'Straße', stairs: 'Treppe', four: 'Vierer-Bombe', flush: 'Straßen-Bombe', dog: 'Hund' };
  const BOTS = ['Du', 'Mei', 'Bo', 'Lin'];

  let mode = 'home', G = null, net = null, view = 0, sel = [], overlay = null, busy = false, timer = 0, tt = 0;
  let shown = '', shownAt = 0, flown = null, flyEnd = 0, drawn = [], drawnAt = 0, hold = 0, holdFor = '';
  let setup = store.get('setup') || { names: BOTS.slice(), human: [true, false, false, false] };
  let nick = store.get('nick') || '';

  const toast = m => { toastEl.textContent = m; clearTimeout(tt); tt = setTimeout(() => toastEl.textContent = '', 2600); };
  const cardName = c => SPEC[c] || SUIT[E.suit(c)] + ' ' + E.label(E.rank(c));
  const face = c => c > 51 ? `<svg viewBox="0 0 60 60"><use href="#x${c}"/></svg><i>${SPEC[c]}</i>` : `<b>${E.label(E.rank(c))}</b><svg viewBox="0 0 24 24"><use href="#s${E.suit(c)}"/></svg>`;
  const card = (c, x = {}) => `<${x.act ? 'button' : 'span'} class="card${c > 51 ? ' sp' : ''}${x.cls || ''}${x.late >= 0 ? ' draw' : ''}" style="--c:${COL[E.suit(c)] || ''}${x.late >= 0 ? `;animation-delay:${x.late * 90 - (Date.now() - drawnAt)}ms` : ''}"${x.act ? ` data-a="${x.act}" data-v="${c}" aria-pressed="${!!x.on}" aria-label="${cardName(c)}"` : ''}>${face(c)}</${x.act ? 'button' : 'span'}>`;
  const btn = (a, t, o = {}) => `<button data-a="${a}"${o.v !== undefined ? ` data-v="${o.v}"` : ''}${o.cls ? ` class="${o.cls}"` : ''}${o.say ? ` aria-label="${o.say}"` : ''}${o.off ? ' disabled' : ''}>${t}</button>`;

  /* ---------- Wer sieht und spielt hier? ---------- */
  const humans = () => [0, 1, 2, 3].filter(p => !G.bots[p]);
  const needs = p => G.phase === 'grand' ? G.grand[p] === null : G.phase === 'pass' ? !G.gave[p] : (G.phase === 'play' || G.phase === 'dragon') && G.turn === p;
  const shared = () => !net && humans().length > 1;
  const needed = () => humans().find(needs);
  const covered = () => shared() && needed() !== view && !['score', 'over'].includes(G.phase);
  const comboText = c => c.type === 'single' ? 'Einzelkarte' + (c.rank % 1 ? ' ' + E.label(Math.floor(c.rank)) + ' ½' : '') : KIND[c.type] + (c.len > 4 && c.type !== 'full' ? ' mit ' + c.len + ' Karten' : '');

  /* ---------- Bilder ---------- */
  function home() {
    const old = store.get('game');
    return `<section class="page"><div class="fan" aria-hidden="true">${[52, 55, 54, 53].map(c => card(c)).join('')}</div>
      <h1>Drachenstich</h1><p>Kartenspiel nach Tichu-Regeln. Zwei gegen zwei, das erste Team mit 1000 Punkten gewinnt.</p>
      <div class="menu">${old && old.phase !== 'over' ? btn('resume', `Weiterspielen (${old.scores[0]} : ${old.scores[1]})`, { cls: 'go' }) : ''}
      ${btn('solo', 'Gegen den Computer', { cls: old && old.phase !== 'over' ? '' : 'go' })}${btn('setup', 'Zusammen an einem iPhone')}${btn('online', 'Online mit Freunden')}${btn('rules', 'Spielregeln', { cls: 'quiet' })}</div></section>`;
  }
  function setupPage() {
    const n = setup.human.filter(Boolean).length;
    return `<section class="page"><h2>Wer spielt mit?</h2><p>Platz 1 und 3 sind ein Team, Platz 2 und 4 das andere. Freie Plätze spielt der Computer.</p><div class="seats">${[0, 1, 2, 3].map(i => `<div class="${i % 2 ? '' : 'a'}"><label>Platz ${i + 1}<input id="n${i}" data-n="${i}" maxlength="12" value="${esc(setup.names[i])}" autocomplete="off"></label>${btn('seat', setup.human[i] ? 'Mensch' : 'Computer', { v: i })}</div>`).join('')}</div>
      <div class="menu">${btn('startlocal', n > 1 ? `Mit ${n} Personen starten` : 'Partie starten', { cls: 'go', off: !n })}${btn('home', 'Zurück', { cls: 'quiet' })}</div></section>`;
  }
  function onlinePage() {
    if (net.state === 'load') return `<section class="page"><h2>Online spielen</h2><p>Verbindung wird aufgebaut …</p><div class="menu">${btn('leavenet', 'Zurück', { cls: 'quiet' })}</div></section>`;
    if (net.state === 'off') return `<section class="page"><h2>Online spielen</h2><p>${esc(net.why)}</p><div class="menu">${btn('leavenet', 'Zurück', { cls: 'go' })}</div></section>`;
    if (net.state === 'join') return `<section class="page"><h2>Online spielen</h2><label>Dein Name<input id="nick" maxlength="12" value="${esc(nick)}" autocomplete="nickname"></label>
      ${btn('newtable', 'Neuen Tisch öffnen', { cls: 'go', off: busy })}<label>Oder Tisch-Code eingeben<input id="code" maxlength="4" value="${esc(net.want || '')}" autocapitalize="characters" autocomplete="off" autocorrect="off" placeholder="z. B. KMTR"></label>${btn('join', 'An den Tisch setzen', { off: busy })}
      <p>Mitspieler brauchen ein Claude-Konto und das Recht, dieses Spiel zu bearbeiten. Lade sie über „Teilen“ dazu ein.</p><div class="menu">${btn('leavenet', 'Zurück', { cls: 'quiet' })}</div></section>`;
    const d = net.data, me = mySeat();
    return `<section class="page"><h2>Euer Tisch</h2><div><p>Diesen Code geben die anderen ein:</p><p class="code">${esc(net.code)}</p></div><div class="seats">${d.seats.map((s, i) => `<div class="${i % 2 ? '' : 'a'}"><span>Team ${i % 2 ? 'B' : 'A'}<br><strong>${s ? esc(s.name) + (i === me ? ' (du)' : '') : 'Computer'}</strong></span>${s ? '' : btn('take', 'Hier sitzen', { v: i, off: busy })}</div>`).join('')}</div>
      <div class="menu">${d.game ? '<p>Die Partie läuft schon. Du kannst einen Computerplatz übernehmen.</p>' : btn('startnet', 'Partie starten', { cls: 'go', off: me < 0 || busy })}${btn('leavenet', 'Tisch verlassen', { cls: 'quiet' })}</div></section>`;
  }
  // Kartenrückseiten, eine je Handkarte; die Zahl steht auf der vordersten
  const backs = n => `<span class="backs" role="img" aria-label="${n} ${n === 1 ? 'Karte' : 'Karten'}">${Array.from({ length: n }, (_, i) => `<i>${i === n - 1 ? n : ''}</i>`).join('')}</span>`;
  function seatBox(p, cls) {
    const n = E.seen(G, p).length, o = G.out.indexOf(p), on = (G.phase === 'play' || G.phase === 'dragon') && G.turn === p;
    return `<div data-seat="${p}" class="seat ${cls}${on ? ' on' : ''}"><strong>${esc(G.names[p])}</strong><span>${o >= 0 ? o + 1 + '. fertig' : backs(n)}</span>${G.call[p] ? `<span class="tag">${G.call[p] === 200 ? 'Großes Tichu' : 'Tichu'}</span>` : ''}${G.say[p] && !G.say[p].includes('Tichu') ? `<em>${G.say[p]}</em>` : ''}</div>`;
  }
  /* Stapel in der Mitte: jeder Zug liegt leicht verdreht auf den vorherigen, versetzt zu dem, der ihn gespielt hat */
  const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]], TILT = [-4, 3, -2, 5, -6, 2, 4, -3];
  const playsOf = l => l.plays || [{ by: l.by, cards: l.cards }];
  function pile(plays, fresh) {
    const w = 50, room = Math.min(innerWidth, 620) * .56 - 36, from = Math.max(0, plays.length - 7);
    return plays.slice(from).map((t, j) => {
      const i = from + j, n = t.cards.length, ov = n > 1 ? Math.min(4, (room - w) / (n - 1) - w) : 0, [x, y] = DIR[(t.by - view + 4) % 4];
      const age = Date.now() - shownAt, move = fresh && i === plays.length - 1 && age < 300;
      return `<div class="row${move ? ' in' : ''}" style="--w:${w}px;--ov:${ov}px;--x:${x * 9}px;--y:${y * 9}px;--r:${TILT[i % 8]}deg;--fx:${x * 130}px;--fy:${y * 150}px;animation-delay:-${age}ms">${E.sort(t.cards).map(c => card(c)).join('')}</div>`;
    }).join('');
  }
  /* Der fertige Stich gleitet zum Gewinner. Liegt außerhalb von #app, damit Neuzeichnen ihn nicht abbricht. */
  const flyEl = document.getElementById('fly');
  function fly(l) {
    const spot = app.querySelector('.pile'), goal = l.to === view ? app.querySelector('.me .line') : app.querySelector(`[data-seat="${l.to}"]`);
    if (!spot || !goal) return;
    const a = spot.getBoundingClientRect(), b = goal.getBoundingClientRect(), wait = 750, run = 650;
    flyEl.innerHTML = `<div class="pile" style="position:absolute;left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px">${pile(playsOf(l))}</div>`;
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    const to = `translate(${b.left + b.width / 2 - a.left - a.width / 2}px,${b.top + b.height / 2 - a.top - a.height / 2}px) scale(.3)`;
    const el = flyEl.firstChild, an = el.animate(calm ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .7 }, { transform: to, opacity: 0 }], { delay: wait, duration: calm ? 200 : run, easing: 'ease-in', fill: 'forwards' });
    an.onfinish = () => el.remove();
    flyEnd = Date.now() + wait + run;
  }
  // Neu gelegte Karten und fertige Stiche erkennen; first = Partie gerade geöffnet, dann nichts abspielen
  function motion(first) {
    const top = G.top ? G.round + ':' + G.trick[G.trick.length - 1].cards : '';
    if (top !== shown) { shown = top; shownAt = first ? 0 : Date.now(); if (top && !first) flyEl.replaceChildren(); }
    const l = G.last ? G.round + ':' + playsOf(G.last).map(t => t.cards) : '', go = l && l !== flown && !first;
    flown = l;
    const end = G.phase === 'score' || G.phase === 'over' ? G.v + G.phase : '';
    if (end !== holdFor) { holdFor = end; hold = end && !first ? Date.now() + (go ? 1700 : 1300) : 0; if (hold) setTimeout(() => { if (holdFor === end) { hold = 0; if (mode === 'game') render(); } }, go ? 1700 : 1300); }
    return go;
  }
  function trickBox() {
    if (G.phase === 'pass' && !covered() && !G.gave[view]) return `<div class="trick"><p>Schiebe jedem eine Karte. Tippe unten drei Karten an.</p><div class="give">${[[2, 'links', 3], [1, 'Partner', 2], [0, 'rechts', 1]].map(([i, t, d]) => { const c = give()[i]; return `<button data-a="ungive" data-v="${i}">${c === undefined ? '<span class="slot"></span>' : card(c)}<span>${esc(G.names[(view + d) % 4])}</span></button>`; }).join('')}</div></div>`;
    if (G.phase === 'grand' || G.phase === 'pass') return `<div class="trick"><p>${G.phase === 'grand' ? 'Erst acht Karten ansehen: Großes Tichu wagen?' : 'Karten werden geschoben …'}</p></div>`;
    const old = !G.top && G.last, cs = G.top || old;
    const wish = G.wish ? `<span class="tag">Wunsch: ${E.label(G.wish)}</span>` : '';
    if (!cs) return `<div class="trick">${wish}<p>${G.phase !== 'play' ? '' : G.turn === view ? 'Du spielst aus.' : esc(G.names[G.turn]) + ' spielt aus.'}</p></div>`;
    const text = G.top ? `${comboText(G.top)} von ${esc(G.names[G.top.by])}, Stich: ${E.sum(G.trick.flatMap(t => t.cards))}` : G.last.dog ? `Der Hund gibt an ${esc(G.names[G.last.to])} ab` : `${esc(G.names[G.last.by])} gewinnt${G.last.to !== G.last.by ? ', Stich geht an ' + esc(G.names[G.last.to]) : ''} (${G.last.pts})`;
    return `<div class="trick">${wish}<div class="pile">${G.top ? pile(G.trick, true) : ''}</div><p>${text}</p></div>`;
  }
  const give = () => sel; // Reihenfolge: rechts, Partner, links
  const comboSel = () => sel.length ? E.combo(sel, G.top) : null;
  function controls() {
    if (covered()) { const n = needed(); return n === undefined ? '<div class="line"><span>Der Computer spielt …</span></div>' : `<div class="line"><span>Gib das iPhone an ${esc(G.names[n])}.</span></div><div class="bar">${btn('uncover', 'Ich bin ' + esc(G.names[n]), { cls: 'go' })}</div>`; }
    const h = E.seen(G, view), mine = needs(view), c = comboSel(), call = E.canCall(G, view);
    const line = t => `<div class="line"><span>${t}</span><span>${G.call[view] ? `<span class="tag">${G.call[view] === 200 ? 'Großes Tichu' : 'Tichu'}</span>` : ''} ${h.length ? h.length + (h.length === 1 ? ' Karte' : ' Karten') : ''}</span></div>`;
    if (G.phase === 'grand') return mine ? line('Großes Tichu: ±200 Punkte') + `<div class="bar">${btn('grand', 'Großes Tichu!', { v: 1, off: busy })}${btn('grand', 'Karten aufnehmen', { v: 0, cls: 'go', off: busy })}</div>` : line('Warte auf die anderen …');
    if (G.phase === 'pass') return mine ? line(`${sel.length} von 3 gewählt`) + `<div class="bar">${btn('tip', '?', { cls: 'q', say: 'Tipp' })}${call ? btn('tichu', 'Tichu!', { cls: 'sm', off: busy }) : ''}${btn('give3', 'Schieben', { cls: 'go big', off: sel.length < 3 || busy })}</div>` : line('Warte auf die anderen …');
    if (G.phase === 'score' || G.phase === 'over') return line('Runde beendet');
    if (!h.length) return line(G.out[0] === view ? 'Du bist zuerst fertig!' : 'Du bist fertig.');
    const bomb = !mine && c && c.bomb && G.top && E.beats(c, G.top);
    const ok = bomb || (mine && G.phase === 'play' && c && E.beats(c, G.top) && c.rank + (c.type === 'dog') > 0);
    const must = mine && E.mustWish(G, view);
    return line(sel.length ? (c ? comboText(c) : 'Keine gültige Kombination') : must ? `Erfülle den Wunsch: ${E.label(G.wish)}` : mine ? 'Du bist dran' : G.names[G.turn] && esc(G.names[G.turn]) + ' ist dran') +
      `<div class="bar">${btn('tip', '?', { cls: 'q', say: 'Tipp', off: !mine })}${call ? btn('tichu', 'Tichu!', { cls: 'sm', off: busy }) : ''}${btn('pass', 'Passen', { off: !mine || !G.top || must || busy })}${btn('play', bomb ? 'Bombe!' : 'Spielen', { cls: 'go big', off: !ok || busy })}</div>`;
  }
  function handBox() {
    if (covered()) return `<div class="hand" aria-hidden="true">${E.seen(G, view).map(() => '<span class="card back"></span>').join('')}</div>`;
    const fresh = G.phase === 'play' && G.got[view] && G.hands[view].length === 14 ? G.got[view] : [];
    return `<div class="hand">${E.sort(E.seen(G, view)).map(c => card(c, { act: 'card', on: sel.includes(c), late: Date.now() - drawnAt < 900 ? drawn.indexOf(c) : -1, cls: (sel.includes(c) ? ' sel' : '') + (fresh.includes(c) ? ' new' : '') })).join('')}</div>`;
  }
  const team = t => esc(G.names[t]) + ' & ' + esc(G.names[t + 2]);
  function gamePage() {
    const a = view % 2, s = G.scores;
    return `<section class="game"><header class="top">${btn('menu', 'Menü')}<div class="sc"><span>Wir <strong>${s[a]}</strong></span><span>Die anderen <strong>${s[1 - a]}</strong></span></div><span>Runde ${G.round}</span></header>
      <div class="felt">${seatBox((view + 2) % 4, 'p2')}${seatBox((view + 3) % 4, '')}${trickBox()}${seatBox((view + 1) % 4, '')}</div><div class="me">${controls()}${handBox()}</div></section>`;
  }
  function overBox() {
    if (overlay === 'rules') return `<h2>Spielregeln</h2>${RULES}${btn('close', 'Verstanden', { cls: 'go' })}`;
    if (overlay === 'wish') return `<h2>Wunsch</h2><p>Wer diesen Wert hat und regelgerecht spielen kann, muss ihn spielen.</p><div class="grid">${Array.from({ length: 13 }, (_, i) => btn('wish', E.label(i + 2), { v: i + 2 })).join('')}</div>${btn('wish', 'Ohne Wunsch spielen', { v: 0, cls: 'go' })}${btn('close', 'Abbrechen', { cls: 'quiet' })}`;
    if (overlay === 'menu') return `<h2>Menü</h2>${net ? `<p>Tisch-Code: <strong>${esc(net.code)}</strong></p>` + G.names.map((n, i) => net.data.seats[i] && i !== view ? btn('kick', `${esc(n)} durch Computer ersetzen`, { v: i }) : '').join('') : ''}${btn('rules', 'Spielregeln')}${btn(net ? 'leavenet' : 'home', net ? 'Tisch verlassen' : 'Zum Startbild')}${btn('close', 'Weiterspielen', { cls: 'go' })}`;
    if (!G || mode !== 'game') return '';
    if (G.phase === 'dragon' && G.turn === view && !covered()) return `<h2>Drachenstich!</h2><p>Der Drache gewinnt, aber der Stich mit ${E.sum(G.trick.flatMap(t => t.cards))} Punkten geht an einen Gegner. An wen?</p>${[1, 3].map(d => (view + d) % 4).map(p => btn('dragon', `${esc(G.names[p])} (${G.hands[p].length} Karten)`, { v: p, off: busy })).join('')}`;
    if (G.phase === 'score' || G.phase === 'over') {
      if (Date.now() < hold) return ''; // erst den letzten Stich zeigen
      const r = G.res, a = view % 2, o = [a, 1 - a], pm = x => x > 0 ? '+' + x : x, won = G.scores[a] > G.scores[1 - a];
      return `<h2>${G.phase === 'over' ? (won ? 'Ihr gewinnt!' : 'Die anderen gewinnen') : r.dbl ? 'Doppelsieg' : 'Runde ' + G.round}</h2><p>${esc(G.names[r.first])} war zuerst fertig.</p><table><tr><th>Team</th>${o.map(t => `<th>${team(t)}</th>`).join('')}</tr><tr><td>${r.dbl ? 'Doppelsieg' : 'Kartenpunkte'}</td>${o.map(t => `<td>${r.pts[t]}</td>`).join('')}</tr><tr><td>Ansagen</td>${o.map(t => `<td>${pm(r.calls[t])}</td>`).join('')}</tr><tr class="tot"><td>Gesamt</td>${o.map(t => `<td>${G.scores[t]}</td>`).join('')}</tr></table>${G.phase === 'over' ? btn('again', 'Neue Partie', { cls: 'go', off: busy }) + btn(net ? 'leavenet' : 'home', 'Zum Startbild', { cls: 'quiet' }) : btn('next', 'Nächste Runde', { cls: 'go', off: busy })}`;
    }
    return '';
  }
  const RULES = `<h3>Ziel</h3><p>Werdet eure Karten los und sammelt Punkte. Du spielst mit der Person gegenüber.</p>
    <h3>Vor dem Spiel</h3><ul><li>Nach acht Karten darfst du Großes Tichu ansagen (±200).</li><li>Jeder schiebt jedem Mitspieler eine Karte.</li><li>Tichu (±100) geht bis zu deiner ersten gespielten Karte. Beides zählt nur, wenn du selbst als Erster fertig bist.</li></ul>
    <p>Mit „?“ bekommst du einen Tipp.</p><h3>Kombinationen</h3><ul><li>Einzelkarte, Paar, Drilling, Full House</li><li>Straße: mindestens fünf Werte in Folge</li><li>Treppe: mindestens zwei Paare in Folge</li><li>Nur die gleiche Art mit gleich vielen Karten und höherem Wert schlägt.</li></ul>
    <h3>Bomben</h3><p>Vier Gleiche oder eine Straße in einer Farbe schlagen alles, auch wenn du nicht dran bist. Wähle dazu die Karten und tippe auf „Bombe!“. Die längere Straßen-Bombe ist stärker. Spielt ihr zu mehreren an einem iPhone, bombst du nur im eigenen Zug.</p>
    <h3>Sonderkarten</h3><ul><li>Eins (Mah Jong): beginnt und darf einen Wert wünschen.</li><li>Hund: gibt das Ausspiel an den Partner.</li><li>Phönix: Joker, aber nicht in Bomben. Einzeln einen halben Wert höher als die letzte Karte. Zählt −25.</li><li>Drache: höchste Einzelkarte, zählt 25. Den gewonnenen Stich bekommt ein Gegner.</li></ul>
    <h3>Abrechnung</h3><ul><li>Fünfer 5, Zehner und Könige 10 Punkte.</li><li>Der Letzte gibt seine Handkarten den Gegnern und seine Stiche dem Ersten.</li><li>Werden beide Partner Erster und Zweiter, gibt es 200 Punkte und die Karten zählen nicht.</li></ul>`;

  function render() {
    if (G && mode === 'game') { const h = E.seen(G, view); sel = sel.filter(c => h.includes(c)); }
    const body = mode === 'home' ? home() : mode === 'setup' ? setupPage() : mode === 'net' ? onlinePage() : gamePage(), o = overBox();
    const f = document.activeElement, keep = f && f.dataset && f.dataset.a ? `[data-a="${f.dataset.a}"]${f.dataset.v !== undefined ? `[data-v="${f.dataset.v}"]` : ''}` : '';
    const scroll = document.querySelector('.over')?.scrollTop || 0;
    app.innerHTML = body + (o ? `<div class="over" role="dialog" aria-modal="true"><div class="box">${o}</div></div>` : '');
    if (o) document.querySelector('.over').scrollTop = scroll;
    if (keep) app.querySelector(keep)?.focus({ preventScroll: true });
  }

  /* ---------- Spielablauf ---------- */
  let playing = null; // Partie, deren Bewegungen gerade verfolgt werden
  function follow() { // nach jeder Änderung: Ansicht, Speichern, Computerzug
    clearTimeout(timer);
    if (!G || mode !== 'game') { playing = null; flyEl.replaceChildren(); return render(); }
    if (!net) { store.set('game', G); if (!shared()) view = humans()[0] ?? 0; }
    const id = net ? net.code : 'lokal', go = motion(playing !== id); playing = id;
    render();
    if (go) fly(G.last);
    const a = E.bot(G); if (!a) return;
    const quick = G.phase === 'grand' || G.phase === 'pass';
    const mayBomb = !shared() && G.phase === 'play' && G.top && G.turn !== view && G.top.by % 2 !== view % 2 && E.moves(G.hands[view], G.top).some(m => m.c.bomb);
    let wait = quick ? 120 : mayBomb ? 2600 : 1000;
    if (net) { const first = net.data.seats.findIndex(Boolean); if (first !== view) wait += 4000 + view * 700; }
    if (!G.top) wait = Math.max(wait, flyEnd - Date.now() + 250);
    const v = G.v;
    timer = setTimeout(() => { if (G && G.v === v) run(a, v); }, wait);
  }
  async function run(a, v) {
    if (!net) {
      const e = E.act(G, a);
      if (e) { if (!G.bots[a.p]) toast(e); render(); return false; }
      if (!G.bots[a.p]) sel = [];
      follow(); return true;
    }
    const own = v === undefined; if (own) { busy = true; render(); }
    const e = await tx(d => {
      if (!d.game) return 'Die Partie ist beendet.';
      const g = JSON.parse(d.game);
      g.bots = d.seats.map(s => !s);
      if (!own && g.v !== v) return 'überholt';
      const err = E.act(g, a); if (err) return err;
      d.game = JSON.stringify(g); return null;
    });
    if (own) { busy = false; if (e) toast(e); else sel = []; }
    follow(); return !e;
  }

  /* ---------- Online-Tisch: ein Dokument je Tisch, Schreiben nur mit kurzer Sperre ---------- */
  const tab = Math.random().toString(36).slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
  const mySeat = () => net && net.data ? net.data.seats.findIndex(s => s && s.id === net.uid) : -1;
  let queue = Promise.resolve();
  function tx(fn) {
    const n = net, job = async () => {
      try {
        const ref = n.db.doc('tables/' + n.code), end = Date.now() + 15000;
        while (Date.now() < end && net === n) {
          const l = await ref.acquire({ holder: tab, ttlMs: 2000 });
          if (!l.acquired) { await sleep(250 + Math.random() * 400); continue; }
          const s = await ref.get();
          if (!s.exists || !s.data().seats) return 'Diesen Tisch gibt es nicht mehr.';
          const d = JSON.parse(JSON.stringify(s.data()));
          if (s.metadata.fromCache || d.rev < n.rev) { await sleep(300); continue; }
          const e = fn(d); if (e) return e;
          d.rev++; await ref.set(d); take(n, d); return null;
        }
        return 'Der Tisch antwortet nicht. Versuch es noch einmal.';
      } catch (e) { return e && e.code === 'invalid_argument' ? 'Du darfst an diesem Tisch noch nicht mitspielen. Bitte um Bearbeitungsrecht.' : 'Verbindung gestört. Versuch es noch einmal.'; }
    };
    return queue = queue.then(job, job);
  }
  function take(n, d) {
    if (net !== n || d.rev < n.rev) return;
    const changed = d.rev !== n.rev; n.rev = d.rev; n.data = d;
    if (!changed) return;
    const me = mySeat();
    if (d.game && me >= 0) { G = JSON.parse(d.game); G.bots = d.seats.map(s => !s); view = me; mode = 'game'; }
    else { mode = 'net'; G = null; }
    follow();
  }
  async function openNet(want) {
    const n = net = { state: 'load', rev: 0, want }; mode = 'net'; G = null; overlay = null; render();
    const off = why => { if (net === n) { n.state = 'off'; n.why = why; render(); } };
    if (!window.claude?.use) return off('Online-Tische gibt es nur, wenn du das Spiel bei Claude öffnest.');
    const late = setTimeout(() => off('Der Online-Dienst antwortet nicht. Versuch es später noch einmal.'), 20000);
    try {
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      const uid = await user?.id(), may = await user?.can('data.write');
      clearTimeout(late); if (net !== n || n.state !== 'load') return;
      if (!db || !uid) return off('Melde dich bei Claude an, um online zu spielen.');
      if (may === false) return off('Du darfst hier nur zusehen. Bitte die Person, die dir das Spiel geschickt hat, um Bearbeitungsrecht.');
      Object.assign(n, { db, uid, state: 'join' }); render();
    } catch { clearTimeout(late); off('Der Online-Dienst ist gerade nicht erreichbar.'); }
  }
  function listen(n) {
    n.stop = n.db.doc('tables/' + n.code).onSnapshot(s => {
      if (net !== n || s.metadata.fromCache) return;
      if (!s.exists) { if (n.rev) { toast('Der Tisch wurde geschlossen.'); leave(); } return; }
      const d = s.data(); if (Array.isArray(d.seats)) take(n, JSON.parse(JSON.stringify(d)));
    }, () => { if (net === n) toast('Verbindung verloren. Öffne den Tisch neu.'); });
    try { history.replaceState(null, '', '#tisch-' + n.code.toLowerCase()); } catch { /* nur Komfort */ }
  }
  function leave() { playing = null; flyEl.replaceChildren(); net?.stop?.(); net = null; G = null; mode = 'home'; overlay = null; sel = []; busy = false; clearTimeout(timer); try { history.replaceState(null, '', '#start'); } catch { /* nur Komfort */ } render(); }
  const readNick = () => { nick = (document.getElementById('nick')?.value || nick).trim().slice(0, 12); if (!nick) { toast('Gib zuerst deinen Namen ein.'); return false; } store.set('nick', nick); return true; };
  const newGame = d => { const used = new Set(d.seats.filter(Boolean).map(s => s.name)), free = ['Mei', 'Bo', 'Lin', 'Hana', 'Tao'].filter(x => !used.has(x)); d.game = JSON.stringify(E.create(d.seats.map(s => s ? s.name : free.shift()), d.seats.map(s => !s))); };

  /* ---------- Eingaben ---------- */
  const startLocal = s => { net = null; G = E.create(s.names.map((n, i) => n.trim() || 'Platz ' + (i + 1)), s.human.map(x => !x)); view = Math.max(0, s.human.indexOf(true)); mode = 'game'; overlay = null; sel = []; follow(); };
  const on = {
    home() { clearTimeout(timer); playing = null; flyEl.replaceChildren(); G = null; mode = 'home'; overlay = null; render(); },
    solo() { startLocal({ names: BOTS, human: [true, false, false, false] }); },
    resume() { G = store.get('game'); if (!G) return render(); view = humans()[0] ?? 0; mode = 'game'; overlay = null; sel = []; follow(); },
    setup() { mode = 'setup'; render(); },
    seat(v) { setup.human[v] = !setup.human[v]; store.set('setup', setup); render(); },
    startlocal() { store.set('setup', setup); startLocal(setup); },
    rules() { overlay = 'rules'; render(); }, menu() { overlay = 'menu'; render(); }, close() { overlay = null; render(); },
    uncover() { view = needed(); sel = []; render(); },
    card(v) {
      if (sel.includes(v)) sel = sel.filter(c => c !== v);
      else if (G.phase === 'pass') { if (G.gave[view]) return; if (sel.length > 2) return toast('Tippe eine gewählte Karte an, um sie zurückzunehmen.'); sel.push(v); }
      else if (G.phase === 'play') sel.push(v);
      render();
    },
    ungive(v) { if (sel[v] !== undefined) sel.splice(v, 1); render(); },
    grand(v) { drawn = G.hands[view].slice(8); drawnAt = Date.now(); run({ t: 'grand', p: view, yes: !!v }); },
    tichu() { const keep = sel; run({ t: 'tichu', p: view }).then(() => { sel = keep; render(); }); },
    give3() { run({ t: 'give3', p: view, cards: sel.slice() }); },
    tip() {
      if (G.phase === 'pass') sel = E.botGive(G, view).slice();
      else if (needs(view)) { const a = E.choose(G, view); if (a.t === 'pass') { sel = []; toast('Tipp: lieber passen.'); } else sel = a.cards.slice(); }
      render();
    },
    pass() { run({ t: 'pass', p: view }); },
    play() { if (sel.includes(E.MJ)) { overlay = 'wish'; return render(); } run({ t: 'play', p: view, cards: sel.slice() }); },
    wish(v) { overlay = null; run({ t: 'play', p: view, cards: sel.slice(), wish: v }); },
    dragon(v) { run({ t: 'dragon', p: view, to: v }); },
    next() { run({ t: 'next', p: view, round: G.round }); },
    again() { if (!net) return startLocal({ names: G.names, human: G.bots.map(b => !b) }); busy = true; render(); tx(d => { if (d.game && JSON.parse(d.game).phase !== 'over') return 'Die neue Partie läuft schon.'; newGame(d); }).then(e => { busy = false; if (e) toast(e); render(); }); },
    online() { openNet(''); },
    async newtable() {
      if (!readNick()) return; const n = net; busy = true; render();
      const L = 'ABCDEFGHJKLMNPRSTUVWXYZ', code = Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join('');
      const d = { rev: 1, seats: [{ id: n.uid, name: nick }, null, null, null], game: '' };
      try {
        const old = store.get('table'); if (old) n.db.doc('tables/' + old).delete().catch(() => {}); // eigenen alten Tisch aufräumen
        await n.db.doc('tables/' + code).set(d); if (net !== n) return;
        n.code = code; n.state = 'table'; busy = false; store.set('table', code); take(n, d); listen(n);
      } catch { busy = false; toast('Der Tisch konnte nicht geöffnet werden. Dir fehlt vielleicht das Bearbeitungsrecht.'); render(); }
    },
    async join() {
      const code = (document.getElementById('code').value || '').trim().toUpperCase();
      if (!readNick()) return; const n = net; n.want = code;
      if (!/^[A-Z]{4}$/.test(code)) return toast('Der Code hat vier Buchstaben.');
      n.code = code; busy = true; render();
      const e = await tx(d => {
        if (d.seats.some(s => s && s.id === n.uid)) return null;
        const i = [2, 1, 3, 0].find(k => !d.seats[k]); if (i === undefined) return 'Der Tisch ist voll.';
        d.seats[i] = { id: n.uid, name: nick };
        if (d.game) { const g = JSON.parse(d.game); g.names[i] = nick; d.game = JSON.stringify(g); }
      });
      if (net !== n) return; busy = false;
      if (e) { toast(e); return render(); }
      n.state = 'table'; listen(n); render();
    },
    async take(v) { busy = true; render(); const e = await tx(d => { if (d.seats[v]) return 'Der Platz ist schon besetzt.'; const o = d.seats.findIndex(s => s && s.id === net.uid); if (o >= 0) d.seats[o] = null; d.seats[v] = { id: net.uid, name: nick }; if (d.game) { const g = JSON.parse(d.game); g.names[v] = nick; d.game = JSON.stringify(g); } }); busy = false; if (e) toast(e); render(); },
    async startnet() { busy = true; render(); const e = await tx(d => { if (d.game) return 'Die Partie läuft schon.'; newGame(d); }); busy = false; if (e) toast(e); render(); },
    async kick(v) { overlay = null; render(); const e = await tx(d => { d.seats[v] = null; }); if (e) toast(e); },
    async leavenet() { const n = net; if (n.state === 'table' && mySeat() >= 0) { overlay = null; busy = true; render(); await tx(d => { const i = d.seats.findIndex(s => s && s.id === n.uid); if (i >= 0) d.seats[i] = null; }); } leave(); }
  };
  app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) on[b.dataset.a](b.dataset.v === undefined ? undefined : +b.dataset.v); });
  app.addEventListener('input', e => { if (e.target.dataset.n) { setup.names[+e.target.dataset.n] = e.target.value; store.set('setup', setup); } if (e.target.id === 'nick') nick = e.target.value; if (e.target.id === 'code') net.want = e.target.value; });
  addEventListener('keydown', e => { if (e.key === 'Escape' && overlay) on.close(); });

  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ mode, view, sel, G: net ? null : G, setup, want: net ? net.code || net.want || '' : null }));
  const boot = d => {
    const m = /^#tisch-([a-z]{4})$/.exec(location.hash);
    if (d && d.setup) setup = d.setup;
    if (d && d.G && d.mode === 'game') { G = d.G; view = d.view; sel = d.sel || []; mode = 'game'; follow(); }
    else if ((d && d.want) || m) openNet(((d && d.want) || m[1]).toUpperCase());
    else { if (d && d.mode === 'setup') mode = 'setup'; render(); }
  };
  if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}
