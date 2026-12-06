/* =========================================================
   NexaLink — Game Center
   Each game: mount(el, ctx) -> optional cleanup function
   ctx.addScore(points)  ctx.toast(msg)
   ========================================================= */
'use strict';

const Games = (() => {
  const list = [
    { id: 'memory', name: 'Memory Match', emoji: '🃏', cat: 'Cards', desc: 'Flip the cards and find every pair.', players: '1 player', playing: 8200, grad: 'linear-gradient(135deg,#f43f5e,#f59e0b)', trend: [3, 5, 4, 6, 5, 7, 8] },
    { id: 'blackjack', name: 'Blackjack 21', emoji: '♠️', cat: 'Cards', desc: 'Beat the dealer without going over 21.', players: '1 player', playing: 6100, grad: 'linear-gradient(135deg,#10b981,#065f46)', trend: [4, 4, 5, 3, 6, 5, 6] },
    { id: 'song', name: 'Guess the Song', emoji: '🎵', cat: 'Music', desc: 'Listen to the melody and name the tune.', players: '1 player', playing: 15400, grad: 'linear-gradient(135deg,#8b5cf6,#ec4899)', trend: [2, 4, 5, 7, 6, 8, 10] },
    { id: 'word', name: 'Guess the Word', emoji: '🔤', cat: 'Word', desc: 'Crack the secret 5-letter word in 6 tries.', players: '1 player', playing: 12800, grad: 'linear-gradient(135deg,#06b6d4,#3b82f6)', trend: [5, 6, 6, 7, 8, 7, 9] },
    { id: 'trivia', name: 'Trivia Quiz', emoji: '🧠', cat: 'Quiz', desc: '10 questions, 15 seconds each. How smart are you?', players: '1 player', playing: 18700, grad: 'linear-gradient(135deg,#f59e0b,#ef4444)', trend: [6, 5, 7, 8, 7, 9, 11] },
    { id: 'chess', name: 'Chess', emoji: '♟️', cat: 'Board', multi: true, desc: 'Classic chess vs the AI or a friend on the same device.', players: '1–2 players', playing: 24500, grad: 'linear-gradient(135deg,#475569,#0f172a)', trend: [7, 8, 7, 9, 10, 9, 12] },
    { id: 'checkers', name: 'Checkers', emoji: '🔴', cat: 'Board', multi: true, desc: 'Jump, capture and crown your kings.', players: '1–2 players', playing: 7300, grad: 'linear-gradient(135deg,#dc2626,#7f1d1d)', trend: [3, 4, 3, 5, 4, 6, 5] },
    { id: 'tictactoe', name: 'Tic-Tac-Toe', emoji: '❌', cat: 'Board', multi: true, desc: 'Three in a row — quick rounds vs AI or a friend.', players: '1–2 players', playing: 9600, grad: 'linear-gradient(135deg,#2563eb,#7c3aed)', trend: [4, 5, 6, 5, 7, 6, 8] }
  ];
  const byId = Object.fromEntries(list.map(g => [g.id, g]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; };

  function overlay(el, title, text, btn, onBtn) {
    el.querySelector('.g-overlay')?.remove();
    const o = document.createElement('div');
    o.className = 'g-overlay';
    o.innerHTML = `<div class="g-over-card"><h3>${title}</h3><p>${text}</p><button class="btn primary">${btn}</button></div>`;
    o.querySelector('button').addEventListener('click', ev => { ev.stopPropagation(); o.remove(); onBtn(); });
    el.appendChild(o);
  }

  /* ---------------- Memory Match ---------------- */
  function memory(el, ctx) {
    const EM = ['🐶', '🦊', '🐼', '🐸', '🦄', '🐙', '🍕', '🚀'];
    let cards, open, moves, found, start, tick, lock;
    function setup() {
      cards = shuffle([...EM, ...EM]); open = []; moves = 0; found = 0; start = Date.now(); lock = false;
      el.innerHTML = `
        <div class="g-top"><div class="g-stat">Moves <b data-moves>0</b></div><div class="g-stat">Pairs <b data-found>0/8</b></div>
        <div class="g-stat">Time <b data-time>0s</b></div><button class="btn sm ghost" data-g="restart">↻ Restart</button></div>
        <div class="mem-grid">${cards.map((e, i) => `<button class="mem-card" data-i="${i}" aria-label="card"><span class="mem-face mem-front">✦</span><span class="mem-face mem-back">${e}</span></button>`).join('')}</div>`;
      clearInterval(tick);
      tick = setInterval(() => { const t = el.querySelector('[data-time]'); if (t) t.textContent = Math.floor((Date.now() - start) / 1000) + 's'; }, 1000);
    }
    el.onclick = e => {
      if (e.target.closest('[data-g="restart"]')) return setup();
      const c = e.target.closest('.mem-card');
      if (!c || lock || c.classList.contains('flip')) return;
      c.classList.add('flip'); open.push(c);
      if (open.length < 2) return;
      moves++; el.querySelector('[data-moves]').textContent = moves;
      const [a, b] = open;
      if (cards[a.dataset.i] === cards[b.dataset.i]) {
        a.classList.add('matched'); b.classList.add('matched'); open = []; found++;
        el.querySelector('[data-found]').textContent = found + '/8';
        if (found === 8) {
          clearInterval(tick);
          const secs = Math.floor((Date.now() - start) / 1000);
          const pts = Math.max(20, 160 - moves * 4 - secs);
          ctx.addScore(pts);
          setTimeout(() => overlay(el, '🎉 All pairs found!', `${moves} moves in ${secs}s · <b>+${pts} points</b>`, 'Play again', setup), 500);
        }
      } else {
        lock = true;
        setTimeout(() => { a.classList.remove('flip'); b.classList.remove('flip'); open = []; lock = false; }, 800);
      }
    };
    setup();
    return () => clearInterval(tick);
  }

  /* ---------------- Blackjack ---------------- */
  function blackjack(el, ctx) {
    const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    let deck = [], player, dealer, over, chips = 100, msg = '', wins = 0;
    const newDeck = () => shuffle(SUITS.flatMap(s => RANKS.map(r => ({ r, s }))));
    const draw = () => { if (!deck.length) deck = newDeck(); return deck.pop(); };
    const val = h => { let t = 0, a = 0; for (const c of h) { if (c.r === 'A') { a++; t += 11; } else if (['J', 'Q', 'K'].includes(c.r)) t += 10; else t += +c.r; } while (t > 21 && a) { t -= 10; a--; } return t; };
    const card = (c, hidden) => hidden ? `<div class="pcard back"></div>` :
      `<div class="pcard ${'♥♦'.includes(c.s) ? 'red' : ''}"><span>${c.r}</span><span class="suit">${c.s}</span><span class="rb">${c.r}</span></div>`;
    function deal() {
      if (chips < 10) { chips = 100; ctx.toast('💰 Chips refilled to 100'); }
      if (deck.length < 15) deck = newDeck();
      player = [draw(), draw()]; dealer = [draw(), draw()]; over = false; msg = '';
      if (val(player) === 21) return finish(true);
      render();
    }
    function finish(natural) {
      over = true;
      const p = val(player);
      if (p <= 21 && !natural) while (val(dealer) < 17) dealer.push(draw());
      const d = val(dealer);
      let pts = 0;
      if (p > 21) { msg = '💥 Bust! Dealer wins.'; chips -= 10; }
      else if (natural && d !== 21) { msg = '🃏 Blackjack! You win big.'; chips += 15; pts = 25; }
      else if (d > 21 || p > d) { msg = '🏆 You win!'; chips += 10; pts = 15; }
      else if (p === d) { msg = '🤝 Push — it’s a tie.'; pts = 3; }
      else { msg = '😬 Dealer wins.'; chips -= 10; }
      if (pts) { ctx.addScore(pts); if (pts >= 15) wins++; }
      render();
    }
    function render() {
      el.innerHTML = `
        <div class="g-top"><div class="g-stat">Chips <b>💰 ${chips}</b></div><div class="g-stat">Wins <b>${wins}</b></div><div class="g-stat">Bet <b>10</b></div></div>
        <div class="bj-table">
          <div class="bj-row"><div class="bj-label">Dealer ${over ? `· <b>${val(dealer)}</b>` : ''}</div>
            <div class="bj-hand">${dealer.map((c, i) => card(c, i === 1 && !over)).join('')}</div></div>
          <div class="bj-msg">${msg || 'Hit or stand?'}</div>
          <div class="bj-row"><div class="bj-label">You · <b>${val(player)}</b></div>
            <div class="bj-hand">${player.map(c => card(c)).join('')}</div></div>
        </div>
        <div class="g-actions">${over
          ? `<button class="btn primary" data-g="deal">Deal again</button>`
          : `<button class="btn primary" data-g="hit">Hit</button><button class="btn ghost" data-g="stand">Stand</button>`}</div>`;
    }
    el.onclick = e => {
      const b = e.target.closest('[data-g]'); if (!b) return;
      const a = b.dataset.g;
      if (a === 'deal') deal();
      if (a === 'hit' && !over) { player.push(draw()); if (val(player) >= 21) finish(); else render(); }
      if (a === 'stand' && !over) finish();
    };
    deal();
  }

  /* ---------------- Guess the Song (public-domain melodies via Web Audio) ---------------- */
  const SONGS = [
    ['Twinkle Twinkle Little Star', 'C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2'],
    ['Mary Had a Little Lamb', 'E4:1 D4:1 C4:1 D4:1 E4:1 E4:1 E4:2 D4:1 D4:1 D4:2 E4:1 G4:1 G4:2'],
    ['Ode to Joy', 'E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:.5 D4:2'],
    ['Happy Birthday', 'G4:.75 G4:.25 A4:1 G4:1 C5:1 B4:2 G4:.75 G4:.25 A4:1 G4:1 D5:1 C5:2'],
    ['Jingle Bells', 'E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4'],
    ['Frère Jacques', 'C4:1 D4:1 E4:1 C4:1 C4:1 D4:1 E4:1 C4:1 E4:1 F4:1 G4:2 E4:1 F4:1 G4:2'],
    ['London Bridge Is Falling Down', 'G4:1.5 A4:.5 G4:1 F4:1 E4:1 F4:1 G4:2 D4:1 E4:1 F4:2 E4:1 F4:1 G4:2'],
    ['Row, Row, Row Your Boat', 'C4:1.5 C4:1.5 C4:1 D4:.5 E4:1.5 E4:1 D4:.5 E4:1 F4:.5 G4:3'],
    ['Old MacDonald Had a Farm', 'G4:1 G4:1 G4:1 D4:1 E4:1 E4:1 D4:2 B4:1 B4:1 A4:1 A4:1 G4:2'],
    ['Für Elise', 'E5:.5 D#5:.5 E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 A4:1.5'],
    ['Yankee Doodle', 'C4:1 C4:1 D4:1 E4:1 C4:1 E4:1 D4:2 C4:1 C4:1 D4:1 E4:1 C4:2 B3:2'],
    ['Amazing Grace', 'D4:1 G4:2 B4:.5 G4:.5 B4:2 A4:1 G4:2 E4:1 D4:2']
  ];
  const freq = n => {
    const m = /^([A-G])(#?)(\d)$/.exec(n);
    const base = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1]] + (m[2] ? 1 : 0) + (+m[3] - 4) * 12;
    return 440 * Math.pow(2, base / 12);
  };
  function song(el, ctx) {
    const TOTAL = 8;
    let ac = null, oscs = [], order, round, score, answered, startT, eqTimer;
    function stop() { oscs.forEach(o => { try { o.stop(); } catch (e) { } }); oscs = []; clearTimeout(eqTimer); el.querySelector('.vinyl')?.classList.remove('spin'); }
    function play(mel) {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      stop();
      let t = ac.currentTime + .05; const beat = .34;
      for (const tok of mel.split(' ')) {
        const [n, d] = tok.split(':'); const dur = +d * beat;
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'triangle'; o.frequency.value = freq(n);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.28, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + dur * .95);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur); oscs.push(o); t += dur;
      }
      const v = el.querySelector('.vinyl'); v?.classList.add('spin');
      eqTimer = setTimeout(() => v?.classList.remove('spin'), (t - ac.currentTime) * 1000);
    }
    function start() { order = shuffle(SONGS).slice(0, TOTAL); round = 0; score = 0; next(); }
    function next() {
      if (round >= TOTAL) {
        stop(); ctx.addScore(score);
        return overlay(el, '🎶 Round complete!', `You scored <b>${score} points</b>`, 'Play again', start);
      }
      answered = false; startT = Date.now();
      const cur = order[round];
      const opts = shuffle([cur[0], ...shuffle(SONGS.filter(s => s !== cur)).slice(0, 3).map(s => s[0])]);
      el.innerHTML = `
        <div class="g-top"><div class="g-stat">Round <b>${round + 1}/${TOTAL}</b></div><div class="g-stat">Score <b>${score}</b></div></div>
        <div class="song-stage">
          <div class="vinyl"><div class="vinyl-label">🎵</div></div>
          <button class="btn primary lg" data-g="play">▶ Play melody</button>
          <p class="muted small">Tip: answer fast for bonus points</p>
        </div>
        <div class="opt-grid">${opts.map(o => `<button class="opt" data-opt="${o}">${o}</button>`).join('')}</div>
        <div class="g-actions"><button class="btn ghost hidden" data-g="next">Next →</button></div>`;
      el._cur = cur;
      setTimeout(() => play(cur[1]), 250);
    }
    el.onclick = e => {
      if (e.target.closest('[data-g="play"]')) return play(el._cur[1]);
      if (e.target.closest('[data-g="next"]')) { round++; return next(); }
      const o = e.target.closest('[data-opt]'); if (!o || answered) return;
      answered = true;
      const right = o.dataset.opt === el._cur[0];
      const secs = (Date.now() - startT) / 1000;
      if (right) score += 10 + Math.max(0, Math.round(10 - secs));
      el.querySelectorAll('[data-opt]').forEach(b => { if (b.dataset.opt === el._cur[0]) b.classList.add('right'); else if (b === o) b.classList.add('wrong'); b.disabled = true; });
      el.querySelector('[data-g="next"]').classList.remove('hidden');
      el.querySelector('.g-top .g-stat:nth-child(2) b').textContent = score;
    };
    start();
    return () => { stop(); ac && ac.close(); };
  }

  /* ---------------- Guess the Word (Wordle-style) ---------------- */
  const WORDS = 'APPLE BRAVE CHAIR DANCE EAGLE FLAME GRAPE HOUSE JOKER KNIFE LEMON MUSIC NIGHT OCEAN PIANO QUEEN RIVER SMILE TIGER UNITY VOICE WATER YOUTH ZEBRA CLOUD PLANT STORM LIGHT HEART DREAM FRESH GHOST HAPPY LUCKY MAGIC PARTY ROBOT SHINE SPACE TRAIN PIXEL CANDY BEACH CHESS GAMES PHOTO STORY TOAST WORLD SUGAR BLOOM CRANE FROST GLOBE HONEY LASER MANGO NOVEL ORBIT PEACH QUILT RADIO SALAD TORCH VIVID'.split(' ');
  function word(el, ctx) {
    let target, rows, cur, over;
    const KB = ['QWERTYUIOP', 'ASDFGHJKL', '↵ZXCVBNM⌫'];
    function start() { target = WORDS[Math.random() * WORDS.length | 0]; rows = []; cur = ''; over = false; render(); }
    function score(g) {
      const res = Array(5).fill('absent'), t = target.split('');
      g.split('').forEach((ch, i) => { if (ch === t[i]) { res[i] = 'correct'; t[i] = null; } });
      g.split('').forEach((ch, i) => { if (res[i] !== 'correct') { const k = t.indexOf(ch); if (k > -1) { res[i] = 'present'; t[k] = null; } } });
      return res;
    }
    function keyState() {
      const m = {}; const rank = { absent: 1, present: 2, correct: 3 };
      rows.forEach(r => r.g.split('').forEach((ch, i) => { if (!m[ch] || rank[r.s[i]] > rank[m[ch]]) m[ch] = r.s[i]; }));
      return m;
    }
    function render() {
      const ks = keyState();
      let grid = '';
      for (let r = 0; r < 6; r++) {
        const row = rows[r], g = row ? row.g : (r === rows.length ? cur : '');
        grid += `<div class="w-row">${Array.from({ length: 5 }, (_, i) => `<div class="w-tile ${row ? row.s[i] : (g[i] ? 'filled' : '')}" style="--d:${i * 90}ms">${g[i] || ''}</div>`).join('')}</div>`;
      }
      el.innerHTML = `
        <div class="g-top"><div class="g-stat">Try <b>${Math.min(rows.length + 1, 6)}/6</b></div><button class="btn sm ghost" data-g="new">↻ New word</button></div>
        <div class="w-grid">${grid}</div>
        <div class="kb">${KB.map(r => `<div class="kb-row">${r.split('').map(k => `<button class="kb-key ${ks[k] || ''} ${'↵⌫'.includes(k) ? 'wide' : ''}" data-k="${k}">${k === '↵' ? 'ENTER' : k}</button>`).join('')}</div>`).join('')}</div>`;
    }
    function press(k) {
      if (over) return;
      if (k === '⌫') cur = cur.slice(0, -1);
      else if (k === '↵') {
        if (cur.length < 5) { ctx.toast('Not enough letters'); return; }
        rows.push({ g: cur, s: score(cur) });
        if (cur === target) {
          over = true; const pts = [120, 100, 80, 60, 40, 20][rows.length - 1]; ctx.addScore(pts);
          render(); return setTimeout(() => overlay(el, '🎉 Brilliant!', `You found <b>${target}</b> in ${rows.length} ${rows.length > 1 ? 'tries' : 'try'} · +${pts} points`, 'Next word', start), 700);
        }
        cur = '';
        if (rows.length === 6) { over = true; render(); return setTimeout(() => overlay(el, '😅 So close!', `The word was <b>${target}</b>`, 'Try another', start), 700); }
      } else if (cur.length < 5 && /^[A-Z]$/.test(k)) cur += k;
      render();
    }
    el.onclick = e => {
      if (e.target.closest('[data-g="new"]')) return start();
      const k = e.target.closest('[data-k]'); if (k) press(k.dataset.k);
    };
    const onKey = e => {
      if (e.target.matches('input,textarea') || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Enter') press('↵'); else if (e.key === 'Backspace') press('⌫'); else if (/^[a-z]$/i.test(e.key)) press(e.key.toUpperCase());
    };
    document.addEventListener('keydown', onKey);
    start();
    return () => document.removeEventListener('keydown', onKey);
  }

  /* ---------------- Trivia ---------------- */
  const QUIZ = [
    ['What is the largest planet in our solar system?', ['Jupiter', 'Saturn', 'Neptune', 'Earth']],
    ['How many continents are there?', ['7', '5', '6', '8']],
    ['What is the chemical symbol for gold?', ['Au', 'Ag', 'Gd', 'Go']],
    ['Which ocean is the largest?', ['Pacific', 'Atlantic', 'Indian', 'Arctic']],
    ['Who painted the Mona Lisa?', ['Leonardo da Vinci', 'Michelangelo', 'Raphael', 'Van Gogh']],
    ['What is the capital of Japan?', ['Tokyo', 'Kyoto', 'Osaka', 'Seoul']],
    ['How many sides does a hexagon have?', ['6', '5', '7', '8']],
    ['What gas do plants absorb from the air?', ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Helium']],
    ['Which language runs in web browsers natively?', ['JavaScript', 'Python', 'C++', 'Java']],
    ['What is the fastest land animal?', ['Cheetah', 'Lion', 'Horse', 'Gazelle']],
    ['Which planet is known as the Red Planet?', ['Mars', 'Venus', 'Mercury', 'Jupiter']],
    ['How many players are on a football (soccer) team on the field?', ['11', '10', '9', '12']],
    ['What is the boiling point of water at sea level (°C)?', ['100', '90', '120', '80']],
    ['Which is the longest river in the world?', ['Nile', 'Amazon', 'Yangtze', 'Mississippi']],
    ['What does “HTML” stand for?', ['HyperText Markup Language', 'HighText Machine Language', 'Hyperlink Text Mode Language', 'Home Tool Markup Language']],
    ['What is the smallest prime number?', ['2', '1', '3', '0']],
    ['Which country is home to the kangaroo?', ['Australia', 'New Zealand', 'South Africa', 'Brazil']],
    ['How many keys does a standard piano have?', ['88', '76', '96', '64']],
    ['What is the hardest natural substance?', ['Diamond', 'Gold', 'Iron', 'Quartz']],
    ['In chess, which piece can only move diagonally?', ['Bishop', 'Rook', 'Knight', 'King']],
    ['What is the square root of 144?', ['12', '14', '11', '13']],
    ['Which instrument has six strings in its standard form?', ['Guitar', 'Violin', 'Harp', 'Cello']]
  ];
  function trivia(el, ctx) {
    const TOTAL = 10, LIMIT = 15;
    let qs, i, score, correct, timer, left, locked;
    function start() { qs = shuffle(QUIZ).slice(0, TOTAL); i = 0; score = 0; correct = 0; ask(); }
    function ask() {
      clearInterval(timer);
      if (i >= TOTAL) { ctx.addScore(score); return overlay(el, '🧠 Quiz complete!', `${correct}/${TOTAL} correct · <b>+${score} points</b>`, 'Play again', start); }
      const [q, a] = qs[i]; locked = false; left = LIMIT;
      const opts = shuffle(a);
      el.innerHTML = `
        <div class="g-top"><div class="g-stat">Question <b>${i + 1}/${TOTAL}</b></div><div class="g-stat">Score <b>${score}</b></div><div class="g-stat">Time <b data-left>${left}s</b></div></div>
        <div class="tv-bar"><div class="tv-fill" style="animation-duration:${LIMIT}s"></div></div>
        <h3 class="tv-q">${q}</h3>
        <div class="opt-grid">${opts.map((o, k) => `<button class="opt" data-opt="${o}"><span class="opt-k">${'ABCD'[k]}</span>${o}</button>`).join('')}</div>`;
      timer = setInterval(() => {
        left--; const t = el.querySelector('[data-left]'); if (t) t.textContent = left + 's';
        if (left <= 0) { clearInterval(timer); reveal(null); }
      }, 1000);
    }
    function reveal(choice) {
      if (locked) return; locked = true; clearInterval(timer);
      const ans = qs[i][1][0];
      if (choice === ans) { correct++; score += 10 + left; }
      el.querySelectorAll('[data-opt]').forEach(b => { b.disabled = true; if (b.dataset.opt === ans) b.classList.add('right'); else if (b.dataset.opt === choice) b.classList.add('wrong'); });
      el.querySelector('.tv-fill').style.animationPlayState = 'paused';
      setTimeout(() => { i++; ask(); }, 1300);
    }
    el.onclick = e => { const o = e.target.closest('[data-opt]'); if (o) reveal(o.dataset.opt); };
    start();
    return () => clearInterval(timer);
  }

  /* ---------------- Chess ---------------- */
  function chess(el, ctx) {
    const VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
    const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
    const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
    const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], ALL = ORTH.concat(DIAG);
    const inB = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    let S, mode = 'ai', sel = null, targets = [], last = null, over = false, thinking = false, history = [], captured = { w: [], b: [] }, aiTimer;

    function init() {
      const back = 'RNBQKBNR'.split('');
      const b = Array.from({ length: 8 }, () => Array(8).fill(null));
      for (let c = 0; c < 8; c++) { b[0][c] = 'b' + back[c]; b[1][c] = 'bP'; b[6][c] = 'wP'; b[7][c] = 'w' + back[c]; }
      S = { b, turn: 'w', cr: { wK: true, wQ: true, bK: true, bQ: true } };
      sel = null; targets = []; last = null; over = false; thinking = false; history = []; captured = { w: [], b: [] };
      clearTimeout(aiTimer); render();
    }
    function attacked(b, r, c, by) {
      const pr = by === 'w' ? r + 1 : r - 1;
      for (const dc of [-1, 1]) if (inB(pr, c + dc) && b[pr][c + dc] === by + 'P') return true;
      for (const [dr, dc] of KN) if (inB(r + dr, c + dc) && b[r + dr][c + dc] === by + 'N') return true;
      for (const [dr, dc] of ALL) if (inB(r + dr, c + dc) && b[r + dr][c + dc] === by + 'K') return true;
      for (const [dr, dc] of ALL) {
        const diag = dr && dc; let rr = r + dr, cc = c + dc;
        while (inB(rr, cc)) {
          const p = b[rr][cc];
          if (p) { if (p[0] === by && (p[1] === 'Q' || (diag ? p[1] === 'B' : p[1] === 'R'))) return true; break; }
          rr += dr; cc += dc;
        }
      }
      return false;
    }
    function kingPos(b, col) { for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === col + 'K') return [r, c]; return [0, 0]; }
    const opp = col => col === 'w' ? 'b' : 'w';
    function inCheck(s, col) { const [r, c] = kingPos(s.b, col); return attacked(s.b, r, c, opp(col)); }
    function pseudo(s, col) {
      const b = s.b, ms = [], o = opp(col);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = b[r][c]; if (!p || p[0] !== col) continue;
        const t = p[1], add = (tr, tc, x) => ms.push({ fr: r, fc: c, tr, tc, ...x });
        if (t === 'P') {
          const d = col === 'w' ? -1 : 1, st = col === 'w' ? 6 : 1;
          if (inB(r + d, c) && !b[r + d][c]) { add(r + d, c); if (r === st && !b[r + 2 * d][c]) add(r + 2 * d, c); }
          for (const dc of [-1, 1]) { const tr = r + d, tc = c + dc; if (inB(tr, tc) && b[tr][tc] && b[tr][tc][0] === o) add(tr, tc); }
        } else if (t === 'N' || t === 'K') {
          for (const [dr, dc] of (t === 'N' ? KN : ALL)) { const tr = r + dr, tc = c + dc; if (inB(tr, tc) && (!b[tr][tc] || b[tr][tc][0] === o)) add(tr, tc); }
          if (t === 'K') {
            const row = col === 'w' ? 7 : 0;
            if (r === row && c === 4 && !attacked(b, row, 4, o)) {
              if (s.cr[col + 'K'] && b[row][7] === col + 'R' && !b[row][5] && !b[row][6] && !attacked(b, row, 5, o) && !attacked(b, row, 6, o)) add(row, 6, { castle: 'K' });
              if (s.cr[col + 'Q'] && b[row][0] === col + 'R' && !b[row][1] && !b[row][2] && !b[row][3] && !attacked(b, row, 3, o) && !attacked(b, row, 2, o)) add(row, 2, { castle: 'Q' });
            }
          }
        } else {
          for (const [dr, dc] of (t === 'B' ? DIAG : t === 'R' ? ORTH : ALL)) {
            let tr = r + dr, tc = c + dc;
            while (inB(tr, tc)) { if (!b[tr][tc]) add(tr, tc); else { if (b[tr][tc][0] === o) add(tr, tc); break; } tr += dr; tc += dc; }
          }
        }
      }
      return ms;
    }
    function apply(s, m) {
      const b = s.b.map(r => r.slice()); const p = b[m.fr][m.fc]; const cap = b[m.tr][m.tc];
      b[m.tr][m.tc] = p; b[m.fr][m.fc] = null;
      if (p[1] === 'P' && (m.tr === 0 || m.tr === 7)) b[m.tr][m.tc] = p[0] + 'Q';
      if (m.castle) { const row = m.tr; if (m.castle === 'K') { b[row][5] = b[row][7]; b[row][7] = null; } else { b[row][3] = b[row][0]; b[row][0] = null; } }
      const cr = { ...s.cr };
      if (p[1] === 'K') { cr[p[0] + 'K'] = false; cr[p[0] + 'Q'] = false; }
      const rk = (r, c) => { if (r === 7 && c === 0) cr.wQ = false; if (r === 7 && c === 7) cr.wK = false; if (r === 0 && c === 0) cr.bQ = false; if (r === 0 && c === 7) cr.bK = false; };
      rk(m.fr, m.fc); rk(m.tr, m.tc);
      return { b, turn: opp(s.turn), cr, cap };
    }
    const legal = (s, col) => pseudo(s, col).filter(m => !inCheck(apply(s, m), col));
    function evalB(b) { // positive = good for black (AI)
      let v = 0;
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = b[r][c]; if (!p) continue;
        let x = VAL[p[1]];
        const center = 3.5 - Math.max(Math.abs(3.5 - r), Math.abs(3.5 - c));
        if (p[1] === 'N' || p[1] === 'B') x += center * 10;
        if (p[1] === 'P') x += (p[0] === 'w' ? 6 - r : r - 1) * 8 + center * 3;
        v += p[0] === 'b' ? x : -x;
      }
      return v;
    }
    function aiPick() {
      const moves = legal(S, 'b');
      let best = null, bestV = -Infinity;
      for (const m of moves) {
        const s1 = apply(S, m);
        const replies = legal(s1, 'w');
        let v;
        if (!replies.length) v = inCheck(s1, 'w') ? 1e6 : 0;
        else {
          v = Infinity;
          for (const r of replies) { const e = evalB(apply(s1, r).b); if (e < v) v = e; if (v < bestV) break; }
        }
        v += Math.random() * 12;
        if (v > bestV) { bestV = v; best = m; }
      }
      return best;
    }
    function doMove(m) {
      history.push({ S, last, captured: { w: captured.w.slice(), b: captured.b.slice() } });
      const mover = S.turn;
      S = apply(S, m); last = m; sel = null; targets = [];
      if (S.cap) captured[mover].push(S.cap);
      const nxt = legal(S, S.turn);
      if (!nxt.length) {
        over = true; render();
        const mate = inCheck(S, S.turn);
        const winner = mover === 'w' ? 'White' : 'Black';
        let pts = 0, title, text;
        if (mate) {
          title = `♚ Checkmate — ${winner} wins!`;
          if (mode === 'ai') pts = mover === 'w' ? 100 : 5; else pts = 20;
        } else { title = '🤝 Stalemate'; pts = mode === 'ai' ? 30 : 10; }
        ctx.addScore(pts);
        text = `+${pts} points`;
        return setTimeout(() => overlay(el, title, text, 'New game', init), 400);
      }
      render();
      if (mode === 'ai' && S.turn === 'b') {
        thinking = true; render();
        aiTimer = setTimeout(() => { const mv = aiPick(); thinking = false; if (mv) doMove(mv); }, 350);
      }
    }
    function render() {
      const chk = !over && inCheck(S, S.turn) ? kingPos(S.b, S.turn) : null;
      let sq = '';
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = S.b[r][c];
        const cls = ['sq', (r + c) % 2 ? 'dark' : 'light'];
        if (sel && sel[0] === r && sel[1] === c) cls.push('sel');
        if (last && ((last.fr === r && last.fc === c) || (last.tr === r && last.tc === c))) cls.push('last');
        if (chk && chk[0] === r && chk[1] === c) cls.push('check');
        const tg = targets.find(t => t.tr === r && t.tc === c);
        if (tg) cls.push(p ? 'capture' : 'target');
        sq += `<button class="${cls.join(' ')}" data-r="${r}" data-c="${c}">${p ? `<span class="pc ${p[0]}">${GLYPH[p[1]]}</span>` : ''}${c === 0 ? `<i class="rk">${8 - r}</i>` : ''}${r === 7 ? `<i class="fl">${'abcdefgh'[c]}</i>` : ''}</button>`;
      }
      const status = over ? 'Game over' : thinking ? '🤖 AI is thinking…' : `${S.turn === 'w' ? 'White' : 'Black'} to move${inCheck(S, S.turn) ? ' — <b class="danger">Check!</b>' : ''}`;
      const capStr = col => captured[col].map(p => `<span class="pc ${p[0]}">${GLYPH[p[1]]}</span>`).join('');
      el.innerHTML = `
        <div class="g-top">
          <div class="seg"><button class="${mode === 'ai' ? 'on' : ''}" data-g="ai">🤖 vs AI</button><button class="${mode === 'pvp' ? 'on' : ''}" data-g="pvp">👥 2 Players</button></div>
          <div class="g-status">${status}</div>
          <button class="btn sm ghost" data-g="undo">↶ Undo</button><button class="btn sm ghost" data-g="new">↻ New</button>
        </div>
        <div class="captures">${capStr('b')}</div>
        <div class="board chess-board">${sq}</div>
        <div class="captures">${capStr('w')}</div>`;
    }
    el.onclick = e => {
      const g = e.target.closest('[data-g]');
      if (g) {
        const a = g.dataset.g;
        if (a === 'new') init();
        if (a === 'ai' || a === 'pvp') { mode = a; init(); }
        if (a === 'undo' && history.length && !thinking) {
          let h = history.pop();
          if (mode === 'ai' && h.S.turn === 'b' && history.length) h = history.pop();
          S = h.S; last = h.last; captured = h.captured; over = false; sel = null; targets = []; el.querySelector('.g-overlay')?.remove(); render();
        }
        return;
      }
      const q = e.target.closest('.sq'); if (!q || over || thinking) return;
      if (mode === 'ai' && S.turn === 'b') return;
      const r = +q.dataset.r, c = +q.dataset.c;
      const mv = targets.find(t => t.tr === r && t.tc === c);
      if (sel && mv) return doMove(mv);
      const p = S.b[r][c];
      if (p && p[0] === S.turn) { sel = [r, c]; targets = legal(S, S.turn).filter(m => m.fr === r && m.fc === c); }
      else { sel = null; targets = []; }
      render();
    };
    init();
    return () => clearTimeout(aiTimer);
  }

  /* ---------------- Checkers ---------------- */
  function checkers(el, ctx) {
    let B, turn, mode = 'ai', sel = null, chain = null, over = false, aiTimer, last = null;
    const inB = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    const own = (p, col) => p && p.toLowerCase() === col;
    const isKing = p => p && p === p.toUpperCase();
    const dirs = p => isKing(p) ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : p === 'r' ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
    function init() {
      B = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => (r + c) % 2 === 1 ? (r < 3 ? 'b' : r > 4 ? 'r' : null) : null));
      turn = 'r'; sel = null; chain = null; over = false; last = null; clearTimeout(aiTimer); render();
    }
    function capsFrom(b, r, c) {
      const p = b[r][c], col = p.toLowerCase(), out = [];
      for (const [dr, dc] of dirs(p)) {
        const mr = r + dr, mc = c + dc, jr = r + 2 * dr, jc = c + 2 * dc;
        if (inB(jr, jc) && b[mr][mc] && !own(b[mr][mc], col) && !b[jr][jc]) out.push({ fr: r, fc: c, tr: jr, tc: jc, cap: [mr, mc] });
      }
      return out;
    }
    function stepsFrom(b, r, c) {
      const out = [];
      for (const [dr, dc] of dirs(b[r][c])) { const tr = r + dr, tc = c + dc; if (inB(tr, tc) && !b[tr][tc]) out.push({ fr: r, fc: c, tr, tc }); }
      return out;
    }
    function allMoves(b, col) {
      let caps = [], steps = [];
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (own(b[r][c], col)) { caps.push(...capsFrom(b, r, c)); steps.push(...stepsFrom(b, r, c)); }
      return caps.length ? caps : steps;
    }
    const available = () => chain ? capsFrom(B, chain[0], chain[1]) : allMoves(B, turn);
    function applyTo(b, m) {
      const p = b[m.fr][m.fc]; b[m.tr][m.tc] = p; b[m.fr][m.fc] = null;
      if (m.cap) b[m.cap[0]][m.cap[1]] = null;
      let crowned = false;
      if (p === 'r' && m.tr === 0) { b[m.tr][m.tc] = 'R'; crowned = true; }
      if (p === 'b' && m.tr === 7) { b[m.tr][m.tc] = 'B'; crowned = true; }
      return crowned;
    }
    function doMove(m) {
      const crowned = applyTo(B, m); last = m; sel = null;
      if (m.cap && !crowned && capsFrom(B, m.tr, m.tc).length) chain = [m.tr, m.tc];
      else { chain = null; turn = turn === 'r' ? 'b' : 'r'; }
      const count = col => B.flat().filter(p => own(p, col)).length;
      if (!chain && (!count(turn) || !allMoves(B, turn).length)) {
        over = true; render();
        const winner = turn === 'r' ? 'b' : 'r';
        const pts = mode === 'ai' ? (winner === 'r' ? 80 : 5) : 15;
        ctx.addScore(pts);
        return setTimeout(() => overlay(el, `${winner === 'r' ? '🔴 Red' : '⚫ Black'} wins!`, `+${pts} points`, 'New game', init), 400);
      }
      render();
      if (mode === 'ai' && turn === 'b') aiTimer = setTimeout(aiMove, 500);
    }
    function aiMove() {
      const moves = available(); if (!moves.length) return;
      let best, bv = -Infinity;
      for (const m of moves) {
        const b = B.map(r => r.slice()); const crowned = applyTo(b, m);
        let v = (m.cap ? 10 : 0) + (crowned ? 6 : 0) + Math.random() * 2;
        const threatened = allMoves(b, 'r').some(x => x.cap && x.cap[0] === m.tr && x.cap[1] === m.tc);
        if (threatened) v -= 7;
        if (m.tc === 0 || m.tc === 7) v += 1;
        if (v > bv) { bv = v; best = m; }
      }
      doMove(best);
    }
    function render() {
      const moves = over ? [] : available();
      const myTurn = !(mode === 'ai' && turn === 'b');
      const tg = sel ? moves.filter(m => m.fr === sel[0] && m.fc === sel[1]) : [];
      const movable = new Set(myTurn ? moves.map(m => m.fr + ',' + m.fc) : []);
      let sq = '';
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = B[r][c], dark = (r + c) % 2 === 1;
        const cls = ['sq', dark ? 'dark' : 'light'];
        if (sel && sel[0] === r && sel[1] === c) cls.push('sel');
        if (tg.some(m => m.tr === r && m.tc === c)) cls.push('target');
        if (last && ((last.fr === r && last.fc === c) || (last.tr === r && last.tc === c))) cls.push('last');
        sq += `<button class="${cls.join(' ')}" data-r="${r}" data-c="${c}">${p ? `<span class="ck ${p.toLowerCase()} ${isKing(p) ? 'king' : ''} ${movable.has(r + ',' + c) ? 'can' : ''}">${isKing(p) ? '♛' : ''}</span>` : ''}</button>`;
      }
      const count = col => B.flat().filter(p => own(p, col)).length;
      el.innerHTML = `
        <div class="g-top">
          <div class="seg"><button class="${mode === 'ai' ? 'on' : ''}" data-g="ai">🤖 vs AI</button><button class="${mode === 'pvp' ? 'on' : ''}" data-g="pvp">👥 2 Players</button></div>
          <div class="g-status">${over ? 'Game over' : (turn === 'r' ? '🔴 Red' : '⚫ Black') + ' to move' + (chain ? ' — keep jumping!' : '')}</div>
          <div class="g-stat">🔴 ${count('r')} · ⚫ ${count('b')}</div>
          <button class="btn sm ghost" data-g="new">↻ New</button>
        </div>
        <div class="board checkers-board">${sq}</div>
        <p class="muted small center">Captures are mandatory. Reach the far row to crown a king.</p>`;
    }
    el.onclick = e => {
      const g = e.target.closest('[data-g]');
      if (g) { const a = g.dataset.g; if (a === 'new') init(); if (a === 'ai' || a === 'pvp') { mode = a; init(); } return; }
      const q = e.target.closest('.sq'); if (!q || over) return;
      if (mode === 'ai' && turn === 'b') return;
      const r = +q.dataset.r, c = +q.dataset.c;
      const moves = available();
      if (sel) { const m = moves.find(m => m.fr === sel[0] && m.fc === sel[1] && m.tr === r && m.tc === c); if (m) return doMove(m); }
      if (own(B[r][c], turn) && moves.some(m => m.fr === r && m.fc === c)) sel = [r, c];
      else if (own(B[r][c], turn)) { sel = null; ctx.toast(moves.some(m => m.cap) ? 'You must capture!' : 'That piece cannot move'); }
      else sel = chain ? sel : null;
      render();
    };
    init();
    return () => clearTimeout(aiTimer);
  }

  /* ---------------- Tic-Tac-Toe ---------------- */
  function tictactoe(el, ctx) {
    const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    let b, turn, mode = 'ai', over, tally = { X: 0, O: 0, D: 0 }, t;
    const winner = bd => { for (const l of LINES) if (bd[l[0]] && bd[l[0]] === bd[l[1]] && bd[l[1]] === bd[l[2]]) return { p: bd[l[0]], l }; return bd.every(Boolean) ? { p: 'D' } : null; };
    function minimax(bd, player) {
      const w = winner(bd);
      if (w) return { s: w.p === 'O' ? 10 : w.p === 'X' ? -10 : 0 };
      let best = { s: player === 'O' ? -Infinity : Infinity };
      bd.forEach((v, i) => {
        if (v) return; bd[i] = player; const r = minimax(bd, player === 'O' ? 'X' : 'O'); bd[i] = null;
        if ((player === 'O' && r.s > best.s) || (player === 'X' && r.s < best.s)) best = { s: r.s, i };
      });
      return best;
    }
    function init() { b = Array(9).fill(null); turn = 'X'; over = false; render(); }
    function place(i) {
      b[i] = turn; const w = winner(b);
      if (w) {
        over = true; tally[w.p]++; render(w.l);
        let pts = 0; if (mode === 'ai') pts = w.p === 'X' ? 25 : w.p === 'D' ? 8 : 0; else pts = w.p === 'D' ? 3 : 5;
        if (pts) ctx.addScore(pts);
        return setTimeout(() => overlay(el, w.p === 'D' ? '🤝 Draw!' : `${w.p === 'X' ? '❌' : '⭕'} ${w.p} wins!`, pts ? `+${pts} points` : 'Better luck next time', 'Play again', init), 600);
      }
      turn = turn === 'X' ? 'O' : 'X'; render();
      if (mode === 'ai' && turn === 'O') t = setTimeout(() => {
        const free = b.map((v, k) => v ? null : k).filter(v => v !== null);
        const mv = Math.random() < .25 ? free[Math.random() * free.length | 0] : minimax(b.slice(), 'O').i;
        place(mv);
      }, 450);
    }
    function render(line = []) {
      el.innerHTML = `
        <div class="g-top">
          <div class="seg"><button class="${mode === 'ai' ? 'on' : ''}" data-g="ai">🤖 vs AI</button><button class="${mode === 'pvp' ? 'on' : ''}" data-g="pvp">👥 2 Players</button></div>
          <div class="g-status">${over ? 'Round over' : `${turn === 'X' ? '❌' : '⭕'} ${turn} to move`}</div>
          <div class="g-stat">X ${tally.X} · O ${tally.O} · Draw ${tally.D}</div>
        </div>
        <div class="ttt">${b.map((v, i) => `<button class="ttt-cell ${v ? v.toLowerCase() : ''} ${line.includes(i) ? 'win' : ''}" data-i="${i}">${v === 'X' ? '✕' : v === 'O' ? '◯' : ''}</button>`).join('')}</div>`;
    }
    el.onclick = e => {
      const g = e.target.closest('[data-g]');
      if (g) { mode = g.dataset.g; tally = { X: 0, O: 0, D: 0 }; clearTimeout(t); return init(); }
      const c = e.target.closest('.ttt-cell'); if (!c || over) return;
      if (mode === 'ai' && turn === 'O') return;
      const i = +c.dataset.i; if (b[i]) return; place(i);
    };
    init();
    return () => clearTimeout(t);
  }

  const impl = { memory, blackjack, song, word, trivia, chess, checkers, tictactoe };
  return {
    list, byId,
    mount(id, el, ctx) { el.innerHTML = ''; return impl[id] ? impl[id](el, ctx) : null; }
  };
})();
