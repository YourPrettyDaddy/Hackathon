/* =========================================================
   Mongolz — main application (routing, feed, chat, etc.)
   ========================================================= */
'use strict';

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pick = a => a[Math.random() * a.length | 0];
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n);
function timeAgo(t) {
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 45) return 'now';
  const m = s / 60 | 0; if (m < 60) return m + 'm';
  const h = m / 60 | 0; if (h < 24) return h + 'h';
  const d = h / 24 | 0; if (d < 7) return d + 'd';
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const richText = s => esc(s).replace(/#(\w+)/g, '<span class="tag">#$1</span>').replace(/@(\w+)/g, '<span class="tag">@$1</span>').replace(/\n/g, '<br>');
function hashPw(s) { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return 'h' + (h >>> 0).toString(16) + s.length; }
const EMOJIS = '😀 😂 🥹 😍 😎 🤩 😏 🤔 😴 😭 😡 🥳 👍 👏 🙌 🙏 💪 👋 ❤️ 🧡 💛 💚 💙 💜 🔥 ✨ 🎉 💯 ⭐ 🌈 ☀️ 🌙 🍕 🍜 ☕ 🍰 🎮 ♟️ 🎵 🎧 📸 🌍 ✈️ 🚀 💡 📚 ⚽ 🏆'.split(' ');

/* ---------- state ---------- */
let ME = null;
const state = {
  route: { view: 'home', param: null }, openComments: new Set(), composer: {}, typing: {},
  exploreTab: 'posts', exploreQ: '', notifFilter: 'all', profileTab: 'posts', gameCat: 'All', lbGame: 'all',
  dismissed: new Set(), gameCleanup: null, story: null, timers: []
};
const D = () => Store.data;
const U = id => D().users.find(u => u.id === id);
const meU = () => U(ME);
const save = () => Store.save();
const settings = () => meU().settings || (meU().settings = { toasts: true, sound: true, privateAcc: false, showOnline: true });
const followerCount = u => u.followers.length + (u.extraFollowers || 0);
const isFollowing = id => meU().following.includes(id);
const go = h => { if (location.hash === h) route(); else location.hash = h; };

function avatar(u, size = '', online = false) {
  if (!u) return '';
  return `<span class="av ${size}"><img src="${esc(u.avatar)}" alt="${esc(u.name)}" loading="lazy">${online && u.online ? '<i class="dot"></i>' : ''}</span>`;
}
const vbadge = u => u.verified ? `<span class="vbadge" title="Verified">${icon('verified', 15)}</span>` : '';

/* ---------- image fallback: draws artwork when a photo can't load (offline or blocked) ---------- */
const strHash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const svgUrl = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const AV_COLORS = [['#2563eb', '#7c3aed'], ['#f43f5e', '#f59e0b'], ['#0ea5e9', '#22c55e'], ['#8b5cf6', '#ec4899'], ['#14b8a6', '#3b82f6'], ['#f97316', '#e11d48']];
function fallbackAvatar(name, seed) {
  const [a, b] = AV_COLORS[strHash(seed) % AV_COLORS.length];
  const ini = String(name || '').split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const inner = ini ? `<text x="50" y="50" dy=".35em" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="38" fill="#fff">${esc(ini)}</text>`
    : `<circle cx="50" cy="40" r="17" fill="#fff" fill-opacity=".9"/><path d="M18 92c4-20 18-30 32-30s28 10 32 30z" fill="#fff" fill-opacity=".9"/>`;
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/>${inner}</svg>`);
}
function fallbackScene(seed, w = 800, h = 600) {
  const r = strHash(seed);
  const rnd = i => (Math.imul(r ^ Math.imul(i + 1, 2654435761), 1597334677) >>> 0) % 1000 / 1000;
  const SKIES = [['#1e3a8a', '#f472b6'], ['#0ea5e9', '#fde68a'], ['#312e81', '#0f172a'], ['#f97316', '#7c3aed'], ['#0891b2', '#a7f3d0'], ['#be123c', '#fbbf24']];
  const [s1, s2] = SKIES[r % SKIES.length];
  let layers = '';
  [[.48, .14, .35], [.62, .12, .6], [.76, .1, .92]].forEach(([base, amp, op], L) => {
    let d = `M0 ${h}`;
    for (let k = 0; k <= 6; k++) d += ` L${(w / 6 * k).toFixed(0)} ${(h * (base - amp * rnd(L * 10 + k))).toFixed(0)}`;
    layers += `<path d="${d} L${w} ${h}Z" fill="#0b1024" fill-opacity="${op}"/>`;
  });
  const night = s2 === '#0f172a';
  const stars = night ? Array.from({ length: 30 }, (_, i) => `<circle cx="${(rnd(100 + i) * w).toFixed(0)}" cy="${(rnd(200 + i) * h * .45).toFixed(0)}" r="${(1 + rnd(300 + i) * 1.6).toFixed(1)}" fill="#fff" fill-opacity=".8"/>`).join('') : '';
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s1}"/><stop offset="1" stop-color="${s2}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#s)"/>${stars}<circle cx="${(w * (.2 + .6 * rnd(90))).toFixed(0)}" cy="${(h * (.22 + .14 * rnd(91))).toFixed(0)}" r="${(h * .08).toFixed(0)}" fill="#fff7d6" fill-opacity=".92"/>${layers}</svg>`);
}
document.addEventListener('error', e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || img.dataset.fb) return;
  img.dataset.fb = '1';
  const src = img.getAttribute('src') || '';
  const m = /\/(\d+)\/(\d+)(?:$|\?)/.exec(src);
  const face = /pravatar|avatar/i.test(src) || img.closest('.av, .av-stack, .auth-faces, .liked-by');
  img.src = face ? fallbackAvatar(img.alt, src) : fallbackScene(src, m ? +m[1] : 800, m ? +m[2] : 600);
}, true);

/* ---------- theme ---------- */
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('mongolz_theme', t); } catch (e) { }
  $$('.theme-ic').forEach(el => el.innerHTML = icon(t === 'dark' ? 'sun' : 'moon'));
}
const toggleTheme = () => { applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); if (state.route.view === 'settings') route(); };

/* ---------- toast / sound / modal / popover ---------- */
function toast(msg, opts = {}) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `${opts.user ? avatar(opts.user, 'sm') : `<span class="toast-ic">${opts.icon || '✨'}</span>`}<div class="toast-body">${msg}</div>`;
  if (opts.onClick) { t.classList.add('clickable'); t.onclick = () => { opts.onClick(); t.remove(); }; }
  $('#toasts').appendChild(t);
  setTimeout(() => t.classList.add('out'), 3400);
  setTimeout(() => t.remove(), 3800);
}
window.toast = toast;
let audioCtx;
function beep() {
  if (!ME || !settings().sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1320, t + .08);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .25);
    o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + .26);
  } catch (e) { }
}
function openModal(html, cls = '') {
  closeModal(true);
  $('#modalRoot').innerHTML = `<div class="modal-backdrop"><div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
  const bd = $('#modalRoot .modal-backdrop');
  bd.addEventListener('mousedown', e => { if (e.target === bd) closeModal(); });
  document.body.classList.add('no-scroll');
  setTimeout(() => $('#modalRoot [autofocus]')?.focus(), 50);
}
function closeModal(silent) {
  if (state.story) { clearTimeout(state.story.timer); state.story = null; if (!silent && state.route.view === 'home') renderStories(); }
  $('#modalRoot').innerHTML = '';
  document.body.classList.remove('no-scroll');
}
const modalHead = title => `<div class="modal-head"><h3>${title}</h3><button class="icon-btn" data-action="close-modal" aria-label="Close">${icon('x')}</button></div>`;
function confirmModal(title, text, okLabel, fn, danger = true) {
  openModal(`${modalHead(title)}<p class="muted">${text}</p><div class="modal-foot"><button class="btn ghost" data-action="close-modal">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="confirmOk">${okLabel}</button></div>`, 'sm');
  $('#confirmOk').onclick = () => { closeModal(); fn(); };
}
function closePopovers() { $$('.popover').forEach(p => p.remove()); }
function popover(anchor, items) {
  closePopovers();
  const p = document.createElement('div');
  p.className = 'popover';
  p.innerHTML = items.map((it, i) => `<button class="pop-item ${it.danger ? 'danger' : ''}" data-i="${i}">${it.icon ? icon(it.icon, 18) : ''}<span>${it.label}</span></button>`).join('');
  document.body.appendChild(p);
  const r = anchor.getBoundingClientRect();
  const w = p.offsetWidth, h = p.offsetHeight;
  let left = Math.min(r.right - w, innerWidth - w - 8); left = Math.max(8, left);
  let top = r.bottom + 6; if (top + h > innerHeight - 8) top = r.top - h - 6;
  p.style.left = left + 'px'; p.style.top = top + 'px';
  p.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { e.stopPropagation(); closePopovers(); items[+b.dataset.i].fn(); } });
  return p;
}
function emojiPopover(anchor, onPick) {
  closePopovers();
  const p = document.createElement('div');
  p.className = 'popover emoji-pop';
  p.innerHTML = EMOJIS.map(e => `<button data-e="${e}">${e}</button>`).join('');
  document.body.appendChild(p);
  const r = anchor.getBoundingClientRect();
  p.style.left = Math.max(8, Math.min(r.left, innerWidth - p.offsetWidth - 8)) + 'px';
  let top = r.top - p.offsetHeight - 8; if (top < 8) top = r.bottom + 8;
  p.style.top = top + 'px';
  p.addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b) { e.stopPropagation(); onPick(b.dataset.e); } });
}
function insertAtCursor(input, text) {
  const s = input.selectionStart ?? input.value.length, e = input.selectionEnd ?? input.value.length;
  input.value = input.value.slice(0, s) + text + input.value.slice(e);
  input.focus(); input.selectionStart = input.selectionEnd = s + text.length;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/* ---------- files ---------- */
function pickFiles(multiple = false) {
  return new Promise(res => {
    const f = $('#filePicker'); f.value = ''; f.multiple = multiple;
    f.onchange = () => res([...f.files]); f.click();
  });
}
function readImage(file, max = 1080) {
  return new Promise((res, rej) => {
    if (!file.type.startsWith('image/')) return rej(new Error('Not an image'));
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', .8));
      };
      img.onerror = rej; img.src = r.result;
    };
    r.onerror = rej; r.readAsDataURL(file);
  });
}

/* =========================================================
   AUTH
   ========================================================= */
function authError(form, msg) { const e = $(`#${form}Form .form-error`); e.textContent = msg; e.classList.remove('hidden'); }
function createUser({ name, username, avatar: av, bio }) {
  const id = newId('u');
  const user = {
    id, name, username, avatar: av || `https://i.pravatar.cc/150?u=${id}`, bio: bio || 'Hey there! I’m new on Mongolz 👋',
    verified: false, bot: false, online: true, lastSeen: Date.now(), followers: [], following: [],
    cover: pick(COVERS), joined: Date.now(), hidden: [],
    settings: { toasts: true, sound: true, privateAcc: false, showOnline: true }
  };
  setupNewUser(D(), user);
  save();
  return id;
}
function initAuth() {
  $$('[data-auth-tab]').forEach(b => b.onclick = () => {
    $$('[data-auth-tab]').forEach(x => x.classList.toggle('active', x === b));
    $('#loginForm').classList.toggle('hidden', b.dataset.authTab !== 'login');
    $('#signupForm').classList.toggle('hidden', b.dataset.authTab !== 'signup');
    $$('.form-error').forEach(e => e.classList.add('hidden'));
  });
  $('#loginForm').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const email = String(f.get('email')).trim().toLowerCase();
    const acc = D().accounts[email];
    if (!acc || acc.pw !== hashPw(String(f.get('password')))) return authError('login', 'Incorrect email or password.');
    startSession(acc.userId);
  };
  $('#signupForm').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const name = String(f.get('name')).trim(), username = String(f.get('username')).trim().toLowerCase().replace(/^@/, '');
    const email = String(f.get('email')).trim().toLowerCase(), pw = String(f.get('password'));
    if (name.length < 2) return authError('signup', 'Please enter your full name.');
    if (!/^[a-z0-9_.]{3,20}$/.test(username)) return authError('signup', 'Username: 3–20 letters, numbers, _ or .');
    if (D().users.some(u => u.username === username)) return authError('signup', 'That username is taken.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return authError('signup', 'Please enter a valid email.');
    if (D().accounts[email]) return authError('signup', 'An account with this email already exists.');
    if (pw.length < 6) return authError('signup', 'Password must be at least 6 characters.');
    const id = createUser({ name, username });
    D().accounts[email] = { pw: hashPw(pw), userId: id }; save();
    startSession(id);
    setTimeout(() => toast(`Welcome to Mongolz, ${esc(name.split(' ')[0])}! 🎉`, { icon: '👋' }), 400);
  };
  $('#demoBtn').onclick = () => {
    const email = 'demo@mongolz.app';
    let acc = D().accounts[email];
    if (!acc || !U(acc.userId)) {
      const id = createUser({ name: 'Alex Morgan', username: 'alexmorgan' + (D().users.some(u => u.username === 'alexmorgan') ? Date.now() % 1000 : ''), avatar: 'https://i.pravatar.cc/150?img=11', bio: 'Explorer of ideas ✨ | Game night host 🎮' });
      acc = D().accounts[email] = { pw: hashPw('demo1234'), userId: id }; save();
    }
    startSession(acc.userId);
  };
}
function startSession(id) {
  ME = id; D().session = id;
  meU().online = settings().showOnline; save();
  $('#auth').classList.add('hidden'); $('#app').classList.remove('hidden');
  renderShell();
  if (!location.hash || location.hash === '#') location.hash = '#/home'; else route();
  startSimulator();
}
function logout() {
  meU().online = false; meU().lastSeen = Date.now();
  D().session = null; save(); stopSimulator(); closeModal(true);
  if (state.gameCleanup) { try { state.gameCleanup(); } catch (e) { } state.gameCleanup = null; }
  ME = null;
  $('#app').classList.add('hidden'); $('#auth').classList.remove('hidden');
  history.replaceState(null, '', location.pathname);
}

/* =========================================================
   SHELL (topbar, sidebars, bottom nav)
   ========================================================= */
const NAV = [
  ['home', 'home', 'Feed'], ['explore', 'compass', 'Explore'], ['messages', 'message', 'Messages'],
  ['games', 'gamepad', 'Games'], ['notifications', 'bell', 'Notifications'], ['profile', 'user', 'Profile'],
  ['saved', 'bookmark', 'Saved'], ['settings', 'settings', 'Settings']
];
const badgeFor = v => v === 'messages' ? '<b class="badge badge-msg hidden"></b>' : v === 'notifications' ? '<b class="badge badge-notif hidden"></b>' : '';

function renderShell() {
  const u = meU();
  $('#topbar').innerHTML = `
    <div class="brand" data-nav="#/home">
      <img class="logo" src="assets/logo.svg" alt="Mongolz logo">
      <span>MONGOLZ</span>
    </div>
    <nav class="top-nav">
      ${NAV.slice(0, 5).map(([v, ic, label]) => `<a href="#/${v}" data-nav="#/${v}" class="tn-item">${icon(ic, 19)}<span>${v === 'home' ? 'Home' : label}</span>${badgeFor(v)}</a>`).join('')}
    </nav>
    <div class="search">
      ${icon('search', 18)}
      <input id="globalSearch" type="search" placeholder="Search Mongolz" autocomplete="off" aria-label="Search">
      <kbd>/</kbd>
      <div class="search-results hidden" id="searchResults"></div>
    </div>
    <button class="icon-btn theme-ic" data-action="theme" title="Toggle theme" aria-label="Toggle theme"></button>
    <button class="icon-btn notif-mini" data-nav="#/notifications" aria-label="Notifications">${icon('bell')}<b class="badge badge-notif hidden"></b></button>
    <button class="user-chip" data-action="user-menu">${avatar(u, 'sm')}<span class="uc-name">${esc(u.name)}</span>${icon('chevron', 16)}</button>`;

  $('#sidebarLeft').innerHTML = `
    <div class="card side-menu">
      ${NAV.map(([v, ic, label]) => `<a href="#/${v}" data-nav="#/${v === 'profile' ? 'profile/' + ME : v}" data-view="${v}" class="sm-item">${icon(ic)}<span>${label}</span>${badgeFor(v)}</a>`).join('')}
      <button class="btn primary block create-btn" data-action="create-post">${icon('plus', 18)} Create Post</button>
    </div>
    <div class="card shortcuts">
      <h4>Quick games</h4>
      ${Games.list.slice(0, 5).map(g => `<a class="sc-item" href="#/games/${g.id}" data-nav="#/games/${g.id}"><span class="sc-ic" style="background:${g.grad}">${g.emoji}</span><span>${g.name}</span><i class="sc-dot"></i></a>`).join('')}
    </div>
    <div class="card upgrade">
      <h4>Upgrade to <span class="grad-text">Mongolz+</span></h4>
      <p class="muted small">Unlock exclusive games, custom themes and premium communities.</p>
      <button class="btn primary block" data-action="upgrade">${icon('crown', 16)} Upgrade now</button>
    </div>`;

  $('#bottomNav').innerHTML = `
    <a href="#/home" data-nav="#/home" data-view="home">${icon('home', 22)}</a>
    <a href="#/explore" data-nav="#/explore" data-view="explore">${icon('compass', 22)}</a>
    <button class="bn-create" data-action="create-post" aria-label="Create post">${icon('plus', 22)}</button>
    <a href="#/games" data-nav="#/games" data-view="games">${icon('gamepad', 22)}</a>
    <a href="#/messages" data-nav="#/messages" data-view="messages">${icon('message', 22)}<b class="badge badge-msg hidden"></b></a>
    <a href="#/profile/${ME}" data-nav="#/profile/${ME}" data-view="profile">${avatar(u, 'xs')}</a>`;

  applyTheme(document.documentElement.dataset.theme);
  initSearch();
}

function renderNavActive() {
  const v = state.route.view;
  $$('.tn-item').forEach(a => a.classList.toggle('active', a.dataset.nav === '#/' + v));
  $$('.sm-item[data-view], #bottomNav [data-view]').forEach(a => {
    let on = a.dataset.view === v;
    if (v === 'profile' && state.route.param && state.route.param !== ME) on = false;
    a.classList.toggle('active', on);
  });
}

function unreadNotifs() { return D().notifications.filter(n => n.to === ME && !n.read).length; }
function myChats() { return D().chats.filter(c => c.members.includes(ME)); }
function unreadMsgs() { return myChats().reduce((s, c) => s + (c.unread[ME] || 0), 0); }
function updateBadges() {
  if (!ME) return;
  const n = unreadNotifs(), m = unreadMsgs();
  $$('.badge-notif').forEach(b => { b.textContent = n > 9 ? '9+' : n; b.classList.toggle('hidden', !n); });
  $$('.badge-msg').forEach(b => { b.textContent = m > 9 ? '9+' : m; b.classList.toggle('hidden', !m); });
  document.title = (n + m ? `(${n + m}) ` : '') + 'Mongolz — Connect, Chat & Play';
}

/* ---------- search ---------- */
function initSearch() {
  const input = $('#globalSearch'), box = $('#searchResults');
  const run = () => {
    const q = input.value.trim().toLowerCase();
    if (!q) { box.classList.add('hidden'); return; }
    const users = D().users.filter(u => u.name.toLowerCase().includes(q) || u.username.includes(q)).slice(0, 5);
    const games = Games.list.filter(g => g.name.toLowerCase().includes(q)).slice(0, 3);
    const posts = D().posts.filter(p => p.text.toLowerCase().includes(q)).slice(0, 3);
    box.innerHTML = (!users.length && !games.length && !posts.length) ? `<div class="sr-empty">No results for “${esc(q)}”</div>` : `
      ${users.length ? `<div class="sr-h">People</div>` + users.map(u => `<button class="sr-item" data-nav="#/profile/${u.id}">${avatar(u, 'sm')}<span><b>${esc(u.name)}</b> ${vbadge(u)}<small>@${esc(u.username)}</small></span></button>`).join('') : ''}
      ${games.length ? `<div class="sr-h">Games</div>` + games.map(g => `<button class="sr-item" data-nav="#/games/${g.id}"><span class="sc-ic" style="background:${g.grad}">${g.emoji}</span><span><b>${g.name}</b><small>${g.cat}</small></span></button>`).join('') : ''}
      ${posts.length ? `<div class="sr-h">Posts</div>` + posts.map(p => `<button class="sr-item" data-action="open-post" data-id="${p.id}">${avatar(U(p.userId), 'sm')}<span><b>${esc(U(p.userId).name)}</b><small>${esc(p.text.slice(0, 60))}…</small></span></button>`).join('') : ''}
      <button class="sr-all" data-action="search-all">See all results for “${esc(q)}”</button>`;
    box.classList.remove('hidden');
  };
  input.addEventListener('input', run);
  input.addEventListener('focus', run);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { state.exploreQ = input.value.trim(); box.classList.add('hidden'); go('#/explore'); input.blur(); } if (e.key === 'Escape') { box.classList.add('hidden'); input.blur(); } });
  if (!initSearch.bound) { initSearch.bound = true; document.addEventListener('click', e => { if (!e.target.closest('.search')) $('#searchResults')?.classList.add('hidden'); }); }
}

/* =========================================================
   ROUTER
   ========================================================= */
function parseHash() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  return { view: parts[0] || 'home', param: parts[1] ? decodeURIComponent(parts[1]) : null };
}
const VIEWS = {};
const AFTER = {};
function route() {
  if (!ME) return;
  if (state.gameCleanup) { try { state.gameCleanup(); } catch (e) { } state.gameCleanup = null; }
  closePopovers();
  let r = parseHash();
  if (!VIEWS[r.view]) r = { view: 'home', param: null };
  state.route = r;
  document.body.dataset.view = r.view;
  document.body.dataset.sub = r.param ? 'yes' : '';
  const v = $('#view');
  v.innerHTML = VIEWS[r.view](r.param);
  v.classList.remove('fade-in'); void v.offsetWidth; v.classList.add('fade-in');
  AFTER[r.view]?.(r.param);
  renderNavActive(); renderRight(); updateBadges();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

/* =========================================================
   RIGHT SIDEBAR
   ========================================================= */
function sparkline(vals, color) {
  const w = 84, h = 28, max = Math.max(...vals), min = Math.min(...vals);
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * w).toFixed(1)},${(h - 3 - (v - min) / (max - min || 1) * (h - 6)).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function renderRight() {
  const el = $('#sidebarRight'); if (!el) return;
  const me = meU();
  const sugg = D().users.filter(u => u.id !== ME && !me.following.includes(u.id) && !state.dismissed.has(u.id)).slice(0, 4);
  const online = D().users.filter(u => u.id !== ME && u.online && (me.following.includes(u.id) || me.followers.includes(u.id)));
  const colors = ['#3b82f6', '#22c55e', '#a855f7', '#f59e0b', '#ec4899'];
  const trending = Games.list.slice().sort((a, b) => b.playing - a.playing).slice(0, 5);
  el.innerHTML = `
    <div class="card">
      <div class="card-head"><h3>Trending games</h3><a data-nav="#/games" href="#/games">View all</a></div>
      ${trending.map((g, i) => `<button class="trend" data-nav="#/games/${g.id}"><span class="tr-rank">${i + 1}</span><span class="tr-info"><b>${g.emoji} ${g.name}</b><small>${fmt(g.playing)} playing</small></span>${sparkline(g.trend, colors[i])}</button>`).join('')}
    </div>
    <div class="card">
      <div class="card-head"><h3>Online friends</h3><span class="pill green">${online.length} online</span></div>
      ${online.length ? `<div class="online-grid">${online.map(u => `<button class="of" data-action="chat-with" data-id="${u.id}" title="Message ${esc(u.name)}">${avatar(u, 'md', true)}<small>${esc(u.name.split(' ')[0])}</small></button>`).join('')}</div>` : '<p class="muted small">No friends online right now.</p>'}
    </div>
    <div class="card">
      <div class="card-head"><h3>Suggested for you</h3><a data-nav="#/explore" href="#/explore" data-action="explore-people">See all</a></div>
      ${sugg.length ? sugg.map(u => `
        <div class="person">
          <button class="person-main" data-action="profile" data-id="${u.id}">${avatar(u, 'sm', true)}<span><b>${esc(u.name)} ${vbadge(u)}</b><small>@${esc(u.username)}</small></span></button>
          <button class="btn xs primary" data-action="follow" data-id="${u.id}">Follow</button>
          <button class="icon-btn xs" data-action="dismiss-sugg" data-id="${u.id}" aria-label="Dismiss">${icon('x', 14)}</button>
        </div>`).join('') : '<p class="muted small">You’re following everyone. Nice! 🎉</p>'}
    </div>
    <p class="foot-links muted small">About · Help · Privacy · Terms<br>© ${new Date().getFullYear()} Mongolz</p>`;
}

/* =========================================================
   POSTS
   ========================================================= */
const P = id => D().posts.find(p => p.id === id);
function postCard(p) {
  const u = U(p.userId); if (!u) return '';
  const liked = p.likes.includes(ME), saved = p.saved.includes(ME), open = state.openComments.has(p.id);
  const imgs = p.images || [];
  return `
  <article class="card post" data-post="${p.id}">
    <header class="post-head">
      <button class="ph-user" data-action="profile" data-id="${u.id}">${avatar(u, '', true)}
        <span><b>${esc(u.name)}</b> ${vbadge(u)} <small class="muted">@${esc(u.username)} · ${timeAgo(p.time)}</small></span>
      </button>
      <button class="icon-btn" data-action="post-menu" data-id="${p.id}" aria-label="More">${icon('more')}</button>
    </header>
    ${p.text ? `<p class="post-text">${richText(p.text)}</p>` : ''}
    ${p.game ? `<div class="post-game" style="background:${Games.byId[p.game].grad}"><span class="pg-emoji">${Games.byId[p.game].emoji}</span><div><b>${Games.byId[p.game].name}</b><small>Join me for a round!</small></div><button class="btn sm light" data-action="play" data-id="${p.game}">${icon('play', 14)} Play</button></div>` : ''}
    ${imgs.length ? `<div class="post-images n${Math.min(imgs.length, 4)}" data-action="dbl-like" data-id="${p.id}">${imgs.slice(0, 4).map(src => `<img src="${esc(src)}" alt="" loading="lazy">`).join('')}<span class="heart-burst">${icon('heart', 90)}</span></div>` : ''}
    <footer class="post-actions">
      <button class="act like ${liked ? 'on' : ''}" data-action="like" data-id="${p.id}" aria-label="Like">${icon('heart')}<span>${fmt(p.likes.length)}</span></button>
      <button class="act" data-action="toggle-comments" data-id="${p.id}" aria-label="Comments">${icon('comment')}<span>${p.comments.length}</span></button>
      <button class="act" data-action="share" data-id="${p.id}" aria-label="Share">${icon('send')}<span>${p.shares || 0}</span></button>
      <span class="spacer"></span>
      ${p.likes.length ? `<span class="liked-by muted small">${p.likes.slice(-3).map(id => U(id)).filter(Boolean).map(x => `<img src="${esc(x.avatar)}" alt="">`).join('')}</span>` : ''}
      <button class="act save ${saved ? 'on' : ''}" data-action="save" data-id="${p.id}" aria-label="Save">${icon('bookmark')}</button>
    </footer>
    ${open ? `
    <div class="comments">
      ${p.comments.map(c => { const cu = U(c.userId); return cu ? `<div class="comment">${avatar(cu, 'xs')}<div class="c-bubble"><b data-action="profile" data-id="${cu.id}">${esc(cu.name)}</b> ${richText(c.text)}<small class="muted">${timeAgo(c.time)}${c.userId === ME || p.userId === ME ? ` · <a data-action="del-comment" data-id="${p.id}" data-cid="${c.id}">Delete</a>` : ''}</small></div></div>` : ''; }).join('') || '<p class="muted small">No comments yet — start the conversation!</p>'}
      <form class="comment-form" data-submit="comment" data-id="${p.id}">${avatar(meU(), 'xs')}<input name="text" placeholder="Write a comment…" autocomplete="off" maxlength="500"><button type="button" class="icon-btn sm" data-action="emoji-into" aria-label="Emoji">${icon('smile', 18)}</button><button class="btn xs primary">Post</button></form>
    </div>` : ''}
  </article>`;
}
function refreshPost(id) {
  const p = P(id);
  $$(`[data-post="${id}"]`).forEach(el => { if (p) el.outerHTML = postCard(p); else el.remove(); });
}
function toggleLike(id, forceOn = false) {
  const p = P(id); if (!p) return;
  const i = p.likes.indexOf(ME);
  if (i > -1 && !forceOn) p.likes.splice(i, 1);
  else if (i === -1) {
    p.likes.push(ME);
    if (p.userId !== ME && Math.random() < .3) botLater(() => sendBotMessageTo(p.userId, pick(['Thanks for the like! ❤️', 'Glad you liked it 😊', 'Appreciate it 🙌'])), 4000);
  }
  save(); refreshPost(id);
  if (p.likes.includes(ME)) $$(`[data-post="${id}"] .act.like`).forEach(b => b.classList.add('pop'));
}
function addComment(id, text) {
  const p = P(id); if (!p || !text.trim()) return;
  p.comments.push({ id: newId('c'), userId: ME, text: text.trim(), time: Date.now() });
  save(); state.openComments.add(id); refreshPost(id);
  $(`[data-post="${id}"] .comment-form input`)?.focus();
  const owner = U(p.userId);
  if (owner && owner.bot) botLater(() => {
    p.comments.push({ id: newId('c'), userId: owner.id, text: `@${meU().username} ${pick(['Thank you! 🙏', 'Haha totally 😂', 'Means a lot ❤️', 'Right?! 🔥', 'Appreciate you 🙌'])}`, time: Date.now() });
    save(); refreshPost(id);
    notify('comment', owner.id, 'replied to your comment.', { postId: id });
  }, 3500 + Math.random() * 3000);
}
function createPost({ text, images, game }) {
  const post = { id: newId('p'), userId: ME, text: text.trim(), images: images || [], game: game || null, time: Date.now(), likes: [], saved: [], shares: 0, comments: [] };
  D().posts.unshift(post); save();
  // simulated engagement
  const bots = D().users.filter(u => u.bot).sort(() => Math.random() - .5).slice(0, 3);
  bots.forEach((b, i) => botLater(() => {
    if (!P(post.id)) return;
    if (!post.likes.includes(b.id)) post.likes.push(b.id);
    save(); refreshPost(post.id);
    notify('like', b.id, 'liked your post.', { postId: post.id });
  }, 5000 + i * 6000 + Math.random() * 3000));
  botLater(() => {
    if (!P(post.id)) return;
    const b = bots[0];
    post.comments.push({ id: newId('c'), userId: b.id, text: pick(['Love this! 😍', 'So good 🔥', 'This made my day ✨', 'Wow!! 🤩', 'Facts 💯']), time: Date.now() });
    save(); refreshPost(post.id);
    notify('comment', b.id, 'commented on your post.', { postId: post.id });
  }, 11000);
  return post;
}
function postMenu(btn, id) {
  const p = P(id); const mine = p.userId === ME; const u = U(p.userId);
  const items = mine ? [
    { icon: 'edit', label: 'Edit post', fn: () => editPost(id) },
    { icon: 'link', label: 'Copy link', fn: () => copyLink(id) },
    { icon: 'trash', label: 'Delete post', danger: true, fn: () => confirmModal('Delete post?', 'This post will be removed permanently.', 'Delete', () => { D().posts = D().posts.filter(x => x.id !== id); save(); refreshPost(id); closeModal(); toast('Post deleted', { icon: '🗑️' }); }) }
  ] : [
    { icon: isFollowing(u.id) ? 'x' : 'userPlus', label: (isFollowing(u.id) ? 'Unfollow ' : 'Follow ') + esc(u.name.split(' ')[0]), fn: () => toggleFollow(u.id) },
    { icon: 'message', label: 'Message ' + esc(u.name.split(' ')[0]), fn: () => openDM(u.id) },
    { icon: 'link', label: 'Copy link', fn: () => copyLink(id) },
    { icon: 'eyeOff', label: 'Hide this post', fn: () => { meU().hidden = meU().hidden || []; meU().hidden.push(id); save(); $$(`[data-post="${id}"]`).forEach(e => e.remove()); toast('Post hidden from your feed', { icon: '🙈' }); } }
  ];
  popover(btn, items);
}
function copyLink(id) {
  const url = location.href.split('#')[0] + '#/post/' + id;
  (navigator.clipboard?.writeText(url) || Promise.reject()).then(() => toast('Link copied to clipboard', { icon: '🔗' })).catch(() => toast('Link: ' + esc(url), { icon: '🔗' }));
}
function editPost(id) {
  const p = P(id);
  openModal(`${modalHead('Edit post')}<textarea id="editText" class="input" rows="5" autofocus>${esc(p.text)}</textarea><div class="modal-foot"><button class="btn ghost" data-action="close-modal">Cancel</button><button class="btn primary" id="editSave">Save</button></div>`);
  $('#editSave').onclick = () => { p.text = $('#editText').value; save(); closeModal(); refreshPost(id); toast('Post updated', { icon: '✏️' }); };
}
function openPostModal(id) {
  const p = P(id); if (!p) return toast('Post not found', { icon: '🤷' });
  state.openComments.add(id);
  openModal(`<div class="modal-head"><h3>Post</h3><button class="icon-btn" data-action="close-modal">${icon('x')}</button></div>${postCard(p)}`, 'post-modal');
}
function openShare(id) {
  const chats = myChats().sort((a, b) => lastTime(b) - lastTime(a));
  openModal(`${modalHead('Share post')}
    <button class="share-row" id="shareCopy">${icon('link')} <span>Copy link</span></button>
    <button class="share-row" id="shareRepost">${icon('repeat')} <span>Repost to your feed</span></button>
    <div class="sr-h">Send to a chat</div>
    <div class="share-list">${chats.map(c => `<button class="share-row" data-chat="${c.id}">${chatAvatar(c, 'sm')}<span>${esc(chatName(c))}</span><span class="btn xs primary">Send</span></button>`).join('')}</div>`);
  const bump = () => { P(id).shares = (P(id).shares || 0) + 1; save(); refreshPost(id); };
  $('#shareCopy').onclick = () => { copyLink(id); bump(); closeModal(); };
  $('#shareRepost').onclick = () => { const o = P(id); createPost({ text: `🔁 Reposted from @${U(o.userId).username}: ${o.text}`, images: o.images }); bump(); closeModal(); toast('Reposted to your feed', { icon: '🔁' }); if (state.route.view === 'home') route(); };
  $$('[data-chat]', $('#modalRoot')).forEach(b => b.onclick = () => {
    sendMessage(b.dataset.chat, { kind: 'post', postId: id, text: '' }); bump();
    b.querySelector('.btn').textContent = 'Sent ✓'; b.disabled = true;
  });
}

/* ---------- composer ---------- */
function composerHTML(cid, autofocus = false) {
  const st = state.composer[cid] || (state.composer[cid] = { images: [], game: null });
  return `
  <div class="composer" data-cid="${cid}">
    <div class="cp-top">${avatar(meU())}<textarea name="text" rows="${autofocus ? 4 : 1}" placeholder="What’s on your mind, ${esc(meU().name.split(' ')[0])}?" maxlength="2000" ${autofocus ? 'autofocus' : ''}></textarea></div>
    <div class="cp-preview">${st.images.map((src, i) => `<div class="cp-img"><img src="${src}" alt=""><button data-action="cp-remove" data-i="${i}" aria-label="Remove">${icon('x', 14)}</button></div>`).join('')}
      ${st.game ? `<div class="cp-game" style="background:${Games.byId[st.game].grad}">${Games.byId[st.game].emoji} ${Games.byId[st.game].name}<button data-action="cp-remove-game">${icon('x', 14)}</button></div>` : ''}</div>
    <div class="cp-actions">
      <button class="cp-btn" data-action="cp-photo">${icon('image', 18)}<span>Photo</span></button>
      <button class="cp-btn" data-action="cp-emoji">${icon('smile', 18)}<span>Emoji</span></button>
      <button class="cp-btn" data-action="cp-game">${icon('gamepad', 18)}<span>Game</span></button>
      <button class="cp-btn" data-action="add-story">${icon('camera', 18)}<span>Story</span></button>
      <span class="spacer"></span>
      <button class="btn primary" data-action="cp-post">Post</button>
    </div>
  </div>`;
}
function rerenderComposer(cid) {
  const el = $(`.composer[data-cid="${cid}"]`); if (!el) return;
  const text = el.querySelector('textarea').value;
  el.outerHTML = composerHTML(cid, cid === 'modal');
  $(`.composer[data-cid="${cid}"] textarea`).value = text;
}
function openCreatePost() {
  openModal(`${modalHead('Create post')}${composerHTML('modal', true)}`, 'composer-modal');
}

/* ---------- stories ---------- */
function storyGroups() {
  const cutoff = Date.now() - 2 * DAY;
  const map = new Map();
  D().stories.filter(s => s.time > cutoff).sort((a, b) => a.time - b.time).forEach(s => { if (!map.has(s.userId)) map.set(s.userId, []); map.get(s.userId).push(s); });
  const ids = [...map.keys()].sort((a, b) => (a === ME ? -1 : b === ME ? 1 : 0) || (allSeen(map.get(a)) - allSeen(map.get(b))));
  return ids.map(id => ({ user: U(id), items: map.get(id) })).filter(g => g.user);
}
const allSeen = items => items.every(s => s.seen.includes(ME)) ? 1 : 0;
function storiesHTML() {
  const groups = storyGroups();
  return `
    <button class="story add" data-action="add-story"><span class="st-ring"><span class="st-add">${icon('plus', 26)}</span></span><small>Add story</small></button>
    ${groups.map(g => `<button class="story ${allSeen(g.items) ? 'seen' : ''}" data-action="story" data-id="${g.user.id}"><span class="st-ring">${avatar(g.user, 'lg', g.user.id !== ME)}</span><small>${g.user.id === ME ? 'Your story' : esc(g.user.name.split(' ')[0])}</small></button>`).join('')}`;
}
function renderStories() { const el = $('#storiesRow'); if (el) el.innerHTML = storiesHTML(); }
async function addStory() {
  const [file] = await pickFiles(false); if (!file) return;
  try {
    const img = await readImage(file, 900);
    D().stories.push({ id: newId('s'), userId: ME, img, time: Date.now(), seen: [ME] });
    save(); renderStories(); toast('Your story is live for 48 hours ✨', { icon: '📸' });
  } catch (e) { toast('Could not read that image', { icon: '⚠️' }); }
}
function openStory(userId) {
  const groups = storyGroups();
  const gi = groups.findIndex(g => g.user.id === userId); if (gi < 0) return;
  const si = Math.max(0, groups[gi].items.findIndex(s => !s.seen.includes(ME)));
  state.story = { groups, gi, si, timer: null };
  openModal('<div class="story-viewer" id="storyViewer"></div>', 'story-modal');
  state.story = { groups, gi, si, timer: null }; // openModal->closeModal resets it
  renderStoryFrame();
}
function renderStoryFrame() {
  const st = state.story; if (!st) return;
  const g = st.groups[st.gi], s = g.items[st.si];
  if (!s.seen.includes(ME)) { s.seen.push(ME); save(); }
  $('#storyViewer').innerHTML = `
    <div class="sv-progress">${g.items.map((x, i) => `<span class="${i < st.si ? 'done' : i === st.si ? 'run' : ''}"><i></i></span>`).join('')}</div>
    <div class="sv-head">${avatar(g.user, 'sm')}<b>${esc(g.user.name)}</b><small>${timeAgo(s.time)}</small><span class="spacer"></span><button class="icon-btn light" data-action="close-modal">${icon('x')}</button></div>
    <img class="sv-img" src="${esc(s.img)}" alt="">
    <button class="sv-nav prev" data-action="story-prev" aria-label="Previous"></button>
    <button class="sv-nav next" data-action="story-next" aria-label="Next"></button>
    ${g.user.id !== ME ? `<form class="sv-reply" data-submit="story-reply" data-id="${g.user.id}"><input name="text" placeholder="Reply to ${esc(g.user.name.split(' ')[0])}…" autocomplete="off"><button class="icon-btn light" aria-label="Send">${icon('send')}</button></form>` : `<div class="sv-reply muted small">👁 Seen by ${s.seen.length - 1} people</div>`}`;
  clearTimeout(st.timer);
  st.timer = setTimeout(storyNext, 5000);
  const inp = $('#storyViewer .sv-reply input');
  if (inp) inp.addEventListener('focus', () => { clearTimeout(st.timer); $('#storyViewer .sv-progress .run')?.classList.add('paused'); });
}
function storyNext() {
  const st = state.story; if (!st) return;
  if (st.si < st.groups[st.gi].items.length - 1) st.si++;
  else if (st.gi < st.groups.length - 1) { st.gi++; st.si = 0; }
  else return closeModal();
  renderStoryFrame();
}
function storyPrev() {
  const st = state.story; if (!st) return;
  if (st.si > 0) st.si--; else if (st.gi > 0) { st.gi--; st.si = st.groups[st.gi].items.length - 1; }
  renderStoryFrame();
}

/* =========================================================
   VIEWS
   ========================================================= */
function feedPosts() {
  const hidden = meU().hidden || [];
  return D().posts.filter(p => !hidden.includes(p.id)).sort((a, b) => b.time - a.time);
}
VIEWS.home = () => `
  <section class="card stories-card">
    <div class="card-head"><h3>Stories</h3><a data-action="add-story">+ Add yours</a></div>
    <div class="stories" id="storiesRow">${storiesHTML()}</div>
  </section>
  <section class="card">${composerHTML('feed')}</section>
  <div id="feed">${feedPosts().map(postCard).join('')}</div>
  <p class="end-feed muted small">✨ You’re all caught up</p>`;

VIEWS.explore = () => {
  const q = state.exploreQ.toLowerCase();
  const posts = D().posts.filter(p => !q || p.text.toLowerCase().includes(q) || U(p.userId).name.toLowerCase().includes(q)).sort((a, b) => b.likes.length + b.comments.length - (a.likes.length + a.comments.length));
  const people = D().users.filter(u => u.id !== ME && (!q || u.name.toLowerCase().includes(q) || u.username.includes(q)));
  const tags = ['#BuildInPublic', '#GameNight', '#NatureTherapy', '#Chess', '#Music', '#Travel'];
  const tab = state.exploreTab;
  return `
  <section class="card explore-head">
    <h2>Explore</h2>
    <div class="search big">${icon('search', 18)}<input id="exploreSearch" type="search" placeholder="Search people and posts" value="${esc(state.exploreQ)}" autocomplete="off"></div>
    <div class="chips">${tags.map(t => `<button class="chip" data-action="explore-tag" data-tag="${t.slice(1)}">${t}</button>`).join('')}</div>
    <div class="tabs">
      <button class="${tab === 'posts' ? 'on' : ''}" data-action="explore-tab" data-tab="posts">${icon('grid', 16)} Posts</button>
      <button class="${tab === 'people' ? 'on' : ''}" data-action="explore-tab" data-tab="people">${icon('users', 16)} People</button>
    </div>
  </section>
  ${tab === 'posts' ? (posts.length ? `<div class="grid-posts">${posts.map(gridTile).join('')}</div>` : emptyState('🔍', 'No posts found', 'Try a different search.'))
    : (people.length ? `<div class="people-grid">${people.map(personCard).join('')}</div>` : emptyState('🔍', 'No people found', 'Try a different name.'))}`;
};
AFTER.explore = () => {
  const i = $('#exploreSearch');
  let t; i.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { state.exploreQ = i.value; const pos = i.selectionStart; route(); const n = $('#exploreSearch'); n.focus(); n.selectionStart = n.selectionEnd = pos; }, 300); });
};
function gridTile(p) {
  const u = U(p.userId);
  const img = p.images?.[0];
  return `<button class="tile ${img ? '' : 'text-tile'}" data-action="open-post" data-id="${p.id}" ${img ? '' : `style="background:${u.cover}"`}>
    ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="tt-text">${esc(p.text.slice(0, 110))}</span>`}
    ${p.images?.length > 1 ? `<span class="tile-multi">${icon('grid', 14)}</span>` : ''}
    <span class="tile-over">${icon('heart', 18)} ${fmt(p.likes.length)} &nbsp; ${icon('comment', 18)} ${p.comments.length}</span></button>`;
}
function followBtn(u, cls = 'sm') {
  if (u.id === ME) return '';
  const f = isFollowing(u.id);
  return `<button class="btn ${cls} ${f ? 'ghost following' : 'primary'}" data-action="follow" data-id="${u.id}">${f ? 'Following' : (u.following.includes(ME) ? 'Follow back' : 'Follow')}</button>`;
}
function personCard(u) {
  return `<div class="card person-card">
    <div class="pc-cover" style="background:${u.cover}"></div>
    <button data-action="profile" data-id="${u.id}" class="pc-av">${avatar(u, 'lg', true)}</button>
    <b>${esc(u.name)} ${vbadge(u)}</b><small class="muted">@${esc(u.username)}</small>
    <p class="small muted pc-bio">${esc(u.bio)}</p>
    <small class="muted">${fmt(followerCount(u))} followers</small>
    <div class="pc-actions">${followBtn(u)}<button class="btn sm ghost" data-action="chat-with" data-id="${u.id}">Message</button></div>
  </div>`;
}
const emptyState = (emoji, title, text, btn = '') => `<div class="card empty"><div class="empty-emoji">${emoji}</div><h3>${title}</h3><p class="muted">${text}</p>${btn}</div>`;

/* ---------- profile ---------- */
VIEWS.profile = id => {
  id = id || ME;
  const u = U(id); if (!u) return emptyState('🤷', 'User not found', 'This profile doesn’t exist.');
  const mine = id === ME;
  const posts = D().posts.filter(p => p.userId === id).sort((a, b) => b.time - a.time);
  const pts = Object.values(D().scores[id] || {}).reduce((a, b) => a + b, 0);
  const tab = state.profileTab === 'saved' && !mine ? 'posts' : state.profileTab;
  let content = '';
  if (tab === 'posts') content = posts.length ? `<div class="grid-posts">${posts.map(gridTile).join('')}</div>` : emptyState('📷', mine ? 'Share your first post' : 'No posts yet', mine ? 'Photos and thoughts you share will appear here.' : `${esc(u.name)} hasn’t posted yet.`, mine ? `<button class="btn primary" data-action="create-post">Create post</button>` : '');
  if (tab === 'saved') { const sv = D().posts.filter(p => p.saved.includes(ME)); content = sv.length ? `<div class="grid-posts">${sv.map(gridTile).join('')}</div>` : emptyState('🔖', 'Nothing saved yet', 'Tap the bookmark on any post to save it.'); }
  if (tab === 'games') {
    const sc = D().scores[id] || {};
    content = `<div class="card"><div class="score-list">${Games.list.map(g => `<div class="score-row"><span class="sc-ic" style="background:${g.grad}">${g.emoji}</span><b>${g.name}</b><span class="spacer"></span><span class="pill">${sc[g.id] || 0} pts</span><button class="btn xs ghost" data-nav="#/games/${g.id}">Play</button></div>`).join('')}</div></div>`;
  }
  return `
  <section class="card profile">
    <div class="cover" style="background:${u.cover}"></div>
    <div class="p-main">
      <div class="p-av">${avatar(u, 'xl', true)}</div>
      <div class="p-info">
        <h1>${esc(u.name)} ${vbadge(u)}</h1>
        <div class="muted">@${esc(u.username)} · ${u.online ? '<span class="green-text">● Online</span>' : 'Offline'}</div>
        <p class="bio">${richText(u.bio)}</p>
        <div class="p-stats">
          <div><b>${posts.length}</b><span>Posts</span></div>
          <button data-action="show-follows" data-id="${u.id}" data-kind="followers"><b>${fmt(followerCount(u))}</b><span>Followers</span></button>
          <button data-action="show-follows" data-id="${u.id}" data-kind="following"><b>${u.following.length}</b><span>Following</span></button>
          <div><b>${fmt(pts)}</b><span>Game pts</span></div>
        </div>
      </div>
      <div class="p-actions">
        ${mine ? `<button class="btn primary" data-action="edit-profile">${icon('edit', 16)} Edit profile</button><button class="btn ghost" data-nav="#/settings">${icon('settings', 16)}</button>`
      : `${followBtn(u, '')}<button class="btn ghost" data-action="chat-with" data-id="${u.id}">${icon('message', 16)} Message</button><button class="btn ghost" data-action="invite-user" data-id="${u.id}" title="Invite to a game">${icon('gamepad', 16)}</button>`}
      </div>
    </div>
    <div class="tabs">
      <button class="${tab === 'posts' ? 'on' : ''}" data-action="profile-tab" data-tab="posts">${icon('grid', 16)} Posts</button>
      ${mine ? `<button class="${tab === 'saved' ? 'on' : ''}" data-action="profile-tab" data-tab="saved">${icon('bookmark', 16)} Saved</button>` : ''}
      <button class="${tab === 'games' ? 'on' : ''}" data-action="profile-tab" data-tab="games">${icon('trophy', 16)} Games</button>
    </div>
  </section>
  ${content}`;
};
VIEWS.saved = () => {
  const sv = D().posts.filter(p => p.saved.includes(ME));
  return `<section class="card page-head"><h2>${icon('bookmark')} Saved posts</h2><p class="muted">Only you can see what you’ve saved.</p></section>
  ${sv.length ? sv.map(postCard).join('') : emptyState('🔖', 'Nothing saved yet', 'Tap the bookmark icon on any post to keep it here.', `<button class="btn primary" data-nav="#/home">Browse feed</button>`)}`;
};
function openEditProfile() {
  const u = meU();
  let newAvatar = u.avatar, cover = u.cover;
  openModal(`${modalHead('Edit profile')}
    <div class="ep-cover" id="epCover" style="background:${cover}"></div>
    <div class="ep-av">${avatar(u, 'xl')}<button class="btn xs" id="epPhoto">${icon('camera', 14)} Change photo</button></div>
    <label class="field"><span>Cover</span><div class="swatches">${COVERS.map(c => `<button class="swatch ${c === cover ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('')}</div></label>
    <label class="field"><span>Name</span><input class="input" id="epName" value="${esc(u.name)}" maxlength="40"></label>
    <label class="field"><span>Username</span><input class="input" id="epUser" value="${esc(u.username)}" maxlength="20"></label>
    <label class="field"><span>Bio</span><textarea class="input" id="epBio" rows="3" maxlength="160">${esc(u.bio)}</textarea></label>
    <p class="form-error hidden" id="epErr"></p>
    <div class="modal-foot"><button class="btn ghost" data-action="close-modal">Cancel</button><button class="btn primary" id="epSave">Save changes</button></div>`);
  $('#epPhoto').onclick = async () => {
    const [f] = await pickFiles(); if (!f) return;
    try { newAvatar = await readImage(f, 400); $('.ep-av img').src = newAvatar; } catch (e) { toast('Could not read that image', { icon: '⚠️' }); }
  };
  $$('.swatch').forEach(s => s.onclick = () => { cover = s.dataset.c; $$('.swatch').forEach(x => x.classList.toggle('on', x === s)); $('#epCover').style.background = cover; });
  $('#epSave').onclick = () => {
    const name = $('#epName').value.trim(), un = $('#epUser').value.trim().toLowerCase();
    const err = m => { $('#epErr').textContent = m; $('#epErr').classList.remove('hidden'); };
    if (name.length < 2) return err('Name is too short.');
    if (!/^[a-z0-9_.]{3,20}$/.test(un)) return err('Username: 3–20 letters, numbers, _ or .');
    if (D().users.some(x => x.username === un && x.id !== ME)) return err('That username is taken.');
    Object.assign(u, { name, username: un, bio: $('#epBio').value.trim(), avatar: newAvatar, cover });
    save(); closeModal(); renderShell(); route(); toast('Profile updated', { icon: '✅' });
  };
}
function showFollows(id, kind) {
  const u = U(id);
  const list = (kind === 'followers' ? u.followers : u.following).map(U).filter(Boolean);
  openModal(`${modalHead(kind === 'followers' ? 'Followers' : 'Following')}
    ${list.length ? `<div class="follow-list">${list.map(x => `<div class="person"><button class="person-main" data-action="profile" data-id="${x.id}">${avatar(x, 'sm', true)}<span><b>${esc(x.name)} ${vbadge(x)}</b><small>@${esc(x.username)}</small></span></button>${followBtn(x, 'xs')}</div>`).join('')}</div>` : '<p class="muted">No one here yet.</p>'}
    ${u.extraFollowers && kind === 'followers' ? `<p class="muted small">+ ${fmt(u.extraFollowers)} more followers</p>` : ''}`);
}
function toggleFollow(id) {
  const me = meU(), u = U(id); if (!u || id === ME) return;
  const i = me.following.indexOf(id);
  if (i > -1) { me.following.splice(i, 1); u.followers = u.followers.filter(x => x !== ME); toast(`Unfollowed ${esc(u.name)}`, { user: u }); }
  else {
    me.following.push(id); if (!u.followers.includes(ME)) u.followers.push(ME);
    toast(`You’re now following ${esc(u.name)}`, { user: u });
    if (u.bot && !u.following.includes(ME)) botLater(() => {
      if (!u.following.includes(ME)) { u.following.push(ME); me.followers.push(u.id); save(); }
      notify('follow', u.id, 'followed you back.', {});
    }, 5000 + Math.random() * 4000);
  }
  save();
  $$(`[data-action="follow"][data-id="${id}"]`).forEach(b => { const f = isFollowing(id); b.textContent = f ? 'Following' : 'Follow'; b.classList.toggle('primary', !f); b.classList.toggle('ghost', f); b.classList.toggle('following', f); });
  if (state.route.view === 'profile') { const y = scrollY; route(); scrollTo(0, y); } else renderRight();
}

/* =========================================================
   MESSENGER
   ========================================================= */
const C = id => D().chats.find(c => c.id === id);
const lastMsg = c => c.messages[c.messages.length - 1];
const lastTime = c => lastMsg(c)?.time || 0;
const otherOf = c => U(c.members.find(m => m !== ME));
const chatName = c => c.type === 'group' ? c.name : (otherOf(c)?.name || 'Chat');
function chatAvatar(c, size = '') {
  if (c.type === 'dm') return avatar(otherOf(c), size, true);
  const ms = c.members.filter(m => m !== ME).slice(0, 2).map(U);
  return `<span class="av-stack ${size}">${ms.map(u => `<img src="${esc(u.avatar)}" alt="">`).join('')}</span>`;
}
function previewText(c) {
  if (state.typing[c.id]) return `<i class="typing-text">${esc(U(state.typing[c.id]).name.split(' ')[0])} is typing…</i>`;
  const m = lastMsg(c); if (!m) return 'Say hi 👋';
  const who = m.from === ME ? 'You: ' : (c.type === 'group' && m.from !== 'system' ? esc(U(m.from)?.name.split(' ')[0]) + ': ' : '');
  const body = m.kind === 'invite' ? `🎮 ${Games.byId[m.game].name} invite` : m.kind === 'image' ? '📷 Photo' : m.kind === 'post' ? '📝 Shared a post' : esc(m.text);
  return who + body;
}
function chatItem(c) {
  const unread = c.unread[ME] || 0;
  return `<button class="chat-item ${state.route.param === c.id ? 'active' : ''} ${unread ? 'unread' : ''}" data-nav="#/messages/${c.id}" data-chat-item="${c.id}">
    ${chatAvatar(c)}
    <span class="ci-body"><b>${esc(chatName(c))}</b><small>${previewText(c)}</small></span>
    <span class="ci-meta"><small>${lastMsg(c) ? timeAgo(lastTime(c)) : ''}</small>${unread ? `<b class="badge">${unread}</b>` : ''}</span>
  </button>`;
}
function renderChatList() {
  const el = $('#chatItems'); if (!el) return;
  const q = ($('#chatSearch')?.value || '').toLowerCase();
  const chats = myChats().filter(c => chatName(c).toLowerCase().includes(q)).sort((a, b) => lastTime(b) - lastTime(a));
  el.innerHTML = chats.map(chatItem).join('') || '<p class="muted small pad">No chats found.</p>';
}
function msgHTML(m, c, prev) {
  if (m.from === 'system') return `<div class="msg-system">${esc(m.text)}</div>`;
  const mine = m.from === ME, u = U(m.from);
  const grouped = prev && prev.from === m.from && m.time - prev.time < 5 * MIN;
  let body;
  if (m.kind === 'invite') { const g = Games.byId[m.game]; body = `<div class="invite-card" style="--g:${g.grad}"><span class="ic-emoji">${g.emoji}</span><div><b>${g.name}</b><small>${mine ? 'You sent a game invite' : 'invited you to play'}</small></div><button class="btn xs light" data-action="play" data-id="${g.id}">${icon('play', 12)} Play</button></div>`; }
  else if (m.kind === 'image') body = `<img class="msg-img" src="${esc(m.img)}" alt="" data-action="view-img">`;
  else if (m.kind === 'post') { const p = P(m.postId); body = p ? `<button class="msg-post" data-action="open-post" data-id="${p.id}">${p.images[0] ? `<img src="${esc(p.images[0])}" alt="">` : ''}<span><b>${esc(U(p.userId).name)}</b><small>${esc(p.text.slice(0, 80))}</small></span></button>` : '<i class="muted">Post unavailable</i>'; }
  else body = `<div class="bubble">${richText(m.text)}</div>`;
  return `<div class="msg ${mine ? 'mine' : ''} ${grouped ? 'grouped' : ''}" data-mid="${m.id}">
    ${!mine ? `<span class="msg-av">${grouped ? '' : avatar(u, 'xs')}</span>` : ''}
    <div class="msg-col">${!mine && !grouped && c.type === 'group' ? `<small class="msg-name">${esc(u?.name || '')}</small>` : ''}${body}
    ${m.react ? `<span class="react">${m.react}</span>` : ''}<small class="msg-time">${clock(m.time)}${mine ? ' · ' + (m.seen ? 'Seen' : 'Sent') : ''}</small></div>
  </div>`;
}
function messagesHTML(c) {
  let out = '', lastDay = '';
  c.messages.forEach((m, i) => {
    const day = new Date(m.time).toDateString();
    if (day !== lastDay) { lastDay = day; const today = day === new Date().toDateString(); out += `<div class="day-sep"><span>${today ? 'Today' : new Date(m.time).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span></div>`; }
    out += msgHTML(m, c, i ? c.messages[i - 1] : null);
  });
  return out;
}
function statusLine(c) {
  if (c.type === 'group') { const on = c.members.filter(id => id !== ME && U(id)?.online).length; return `${c.members.length} members · ${on} online`; }
  const u = otherOf(c); return u.online ? '<span class="green-text">● Active now</span>' : `Active ${timeAgo(u.lastSeen || Date.now() - HOUR)} ago`;
}
VIEWS.messages = id => {
  const c = id && C(id);
  const onlineFriends = D().users.filter(u => u.id !== ME && u.online && (isFollowing(u.id) || meU().followers.includes(u.id)));
  return `
  <div class="messenger ${c ? 'has-active' : ''}">
    <aside class="card chat-list">
      <div class="cl-head"><h2>Messages</h2>
        <button class="icon-btn" data-action="new-group" title="New group">${icon('users', 19)}</button>
        <button class="icon-btn" data-action="new-chat" title="New message">${icon('edit', 19)}</button></div>
      <div class="search sm">${icon('search', 16)}<input id="chatSearch" type="search" placeholder="Search chats" autocomplete="off"></div>
      <div class="online-strip">${onlineFriends.map(u => `<button data-action="chat-with" data-id="${u.id}" title="${esc(u.name)}">${avatar(u, 'md', true)}<small>${esc(u.name.split(' ')[0])}</small></button>`).join('')}</div>
      <div class="cl-items" id="chatItems"></div>
    </aside>
    <section class="card chat-window">
      ${c ? `
      <header class="cw-head">
        <button class="icon-btn cw-back" data-nav="#/messages" aria-label="Back">${icon('back')}</button>
        <button class="cw-who" ${c.type === 'dm' ? `data-action="profile" data-id="${otherOf(c).id}"` : 'data-action="chat-info"'}>${chatAvatar(c)}<span><b>${esc(chatName(c))}</b><small id="cwStatus">${statusLine(c)}</small></span></button>
        <span class="spacer"></span>
        <button class="icon-btn" data-action="call" data-kind="voice" title="Voice call">${icon('phone', 19)}</button>
        <button class="icon-btn" data-action="call" data-kind="video" title="Video call">${icon('video', 19)}</button>
        <button class="icon-btn" data-action="chat-invite" title="Invite to a game">${icon('gamepad', 19)}</button>
        <button class="icon-btn" data-action="chat-info" title="Details">${icon('info', 19)}</button>
      </header>
      <div class="cw-body" id="cwBody">${messagesHTML(c)}</div>
      <div class="typing-row hidden" id="typingRow"></div>
      <form class="cw-input" data-submit="msg" data-id="${c.id}">
        <button type="button" class="icon-btn" data-action="chat-photo" title="Send photo">${icon('image', 20)}</button>
        <button type="button" class="icon-btn" data-action="emoji-into" title="Emoji">${icon('smile', 20)}</button>
        <input name="text" placeholder="Message ${esc(chatName(c))}…" autocomplete="off" maxlength="1000">
        <button type="button" class="icon-btn quick-heart" data-action="quick-react" title="Send a heart">❤️</button>
        <button class="send-btn" aria-label="Send">${icon('send', 18)}</button>
      </form>` : `
      <div class="cw-empty">
        <div class="cw-empty-ic">${icon('message', 46)}</div>
        <h3>Your messages</h3><p class="muted">Send private messages, photos and game invites to friends and groups.</p>
        <button class="btn primary" data-action="new-chat">Send message</button>
      </div>`}
    </section>
  </div>`;
};
AFTER.messages = id => {
  renderChatList();
  $('#chatSearch').addEventListener('input', renderChatList);
  const c = id && C(id);
  if (c) {
    if (c.unread[ME]) { c.unread[ME] = 0; save(); renderChatList(); }
    D().notifications.forEach(n => { if (n.to === ME && n.type === 'message' && n.data.chatId === c.id) n.read = true; });
    c.messages.forEach(m => { if (m.from === ME) m.seen = true; }); save();
    scrollChat(); showTyping(c.id);
    if (matchMedia('(min-width: 861px)').matches) $('.cw-input input')?.focus();
  }
};
function scrollChat() { const b = $('#cwBody'); if (b) b.scrollTop = b.scrollHeight; }
function openDM(userId) {
  let c = D().chats.find(c => c.type === 'dm' && c.members.includes(ME) && c.members.includes(userId));
  if (!c) { c = { id: newId('c'), type: 'dm', name: '', members: [ME, userId], messages: [], unread: { [ME]: 0 } }; D().chats.push(c); save(); }
  closeModal(true); go('#/messages/' + c.id);
  return c;
}
function appendMessageToView(c, m) {
  if (state.route.view === 'messages' && state.route.param === c.id) {
    const body = $('#cwBody'); if (!body) return;
    const idx = c.messages.indexOf(m);
    body.insertAdjacentHTML('beforeend', msgHTML(m, c, c.messages[idx - 1]));
    scrollChat();
  }
}
function sendMessage(chatId, msg) {
  const c = C(chatId); if (!c) return;
  const m = { id: newId('m'), from: ME, time: Date.now(), kind: 'text', ...msg };
  c.messages.push(m); save();
  appendMessageToView(c, m); renderChatList();
  scheduleBotReply(c, m);
}
const REPLIES = [
  [/\b(hi|hey|hello|yo|sup|hola)\b/i, ['Hey! 👋 How are you?', 'Heyyy 😄', 'Hi! What’s up?', 'Hello hello ✨']],
  [/\b(game|play|chess|trivia|checkers|match|song|word)\b/i, ['I’m down for a game 🎮', 'Let’s go! Send me an invite 😎', 'You’re going down this time ♟️', 'Only if you’re ready to lose 😏']],
  [/(haha|lol|lmao|😂|🤣)/i, ['😂😂', 'LOL stop', 'haha that’s so true', '🤣🤣🤣']],
  [/(love|❤️|miss|thank)/i, ['Aww ❤️', 'Anytime! 🥹', 'Love that 💜']],
  [/(how are you|how r u|how’s it going|how's it going)/i, ['Doing great, thanks! You? 😊', 'Pretty good! Just chilling 🎧', 'Busy but good 🙌']],
  [/\?$/, ['Hmm good question 🤔', 'Honestly, yes!', 'Not sure — what do you think?', 'Definitely 💯']]
];
const DEFAULT_REPLIES = ['That’s awesome!', 'No way 😮', 'Totally agree 💯', 'Tell me more!', 'Sounds great 🙌', 'Haha nice one', 'For real? 👀', 'Love it ✨'];
function replyFor(m) {
  if (m.kind === 'invite') return pick(['I’m in! 🎮 Let’s play', 'Accepted! Prepare to lose 😏', 'Yesss starting now 🔥']);
  if (m.kind === 'image') return pick(['Wow, great shot! 📸', 'Love this 😍', 'Where is this?! 🤩']);
  if (m.kind === 'post') return pick(['Haha I saw that 😂', 'Ooh nice post!', 'Thanks for sharing 🙌']);
  for (const [re, opts] of REPLIES) if (re.test(m.text)) return pick(opts);
  return pick(DEFAULT_REPLIES);
}
function botLater(fn, ms) { const t = setTimeout(() => { if (ME) fn(); }, ms); state.timers.push(t); }
function scheduleBotReply(c, m) {
  const others = c.members.filter(id => id !== ME && U(id)?.bot);
  if (!others.length) return;
  const responders = c.type === 'group' ? others.sort(() => Math.random() - .5).slice(0, Math.random() < .5 ? 2 : 1) : others;
  responders.forEach((rid, k) => {
    const delay = 900 + k * 2600 + Math.random() * 1200;
    botLater(() => {
      c.messages.forEach(x => { if (x.from === ME) x.seen = true; });
      $$('.msg.mine .msg-time').forEach(t => t.textContent = t.textContent.replace('Sent', 'Seen'));
      setTyping(c.id, rid);
      botLater(() => {
        setTyping(c.id, null);
        receiveMessage(c.id, rid, replyFor(m));
        if (m.kind === 'invite') botLater(() => notify('game', rid, `accepted your ${Games.byId[m.game].name} invite! 🎮`, { game: m.game }), 800);
      }, 1200 + Math.random() * 1500);
    }, delay);
  });
}
function setTyping(chatId, uid) {
  if (uid) state.typing[chatId] = uid; else delete state.typing[chatId];
  renderChatList(); showTyping(chatId);
}
function showTyping(chatId) {
  const row = $('#typingRow'); if (!row || state.route.param !== chatId) return;
  const uid = state.typing[chatId];
  row.classList.toggle('hidden', !uid);
  if (uid) { row.innerHTML = `${avatar(U(uid), 'xs')}<span class="typing-dots"><i></i><i></i><i></i></span>`; scrollChat(); }
}
function receiveMessage(chatId, from, text, extra = {}) {
  const c = C(chatId); if (!c) return;
  const m = { id: newId('m'), from, text, time: Date.now(), kind: 'text', ...extra };
  c.messages.push(m);
  const viewing = state.route.view === 'messages' && state.route.param === chatId && !document.hidden;
  if (viewing) appendMessageToView(c, m);
  else {
    c.unread[ME] = (c.unread[ME] || 0) + 1;
    const u = U(from);
    D().notifications.unshift({ id: newId('n'), to: ME, type: 'message', from, text: c.type === 'group' ? `sent a message in ${c.name}.` : 'sent you a message.', time: Date.now(), read: false, data: { chatId } });
    if (settings().toasts) toast(`<b>${esc(u.name)}</b>${c.type === 'group' ? ' in ' + esc(c.name) : ''}<br><span class="muted">${esc(text).slice(0, 70)}</span>`, { user: u, onClick: () => go('#/messages/' + chatId) });
    beep();
    if (state.route.view === 'notifications') route();
  }
  save(); renderChatList(); updateBadges();
}
function sendBotMessageTo(botId, text) {
  let c = D().chats.find(c => c.type === 'dm' && c.members.includes(ME) && c.members.includes(botId));
  if (!c) { c = { id: newId('c'), type: 'dm', name: '', members: [ME, botId], messages: [], unread: { [ME]: 0 } }; D().chats.push(c); }
  receiveMessage(c.id, botId, text);
}
function newChatModal() {
  const people = D().users.filter(u => u.id !== ME);
  openModal(`${modalHead('New message')}
    <div class="search sm">${icon('search', 16)}<input id="ncSearch" placeholder="Search people" autofocus autocomplete="off"></div>
    <div class="follow-list" id="ncList">${people.map(u => `<button class="person-main row" data-action="chat-with" data-id="${u.id}" data-name="${esc(u.name.toLowerCase())}">${avatar(u, 'sm', true)}<span><b>${esc(u.name)}</b><small>@${esc(u.username)}</small></span></button>`).join('')}</div>`);
  $('#ncSearch').oninput = e => $$('#ncList [data-name]').forEach(b => b.style.display = b.dataset.name.includes(e.target.value.toLowerCase()) ? '' : 'none');
}
function newGroupModal() {
  const people = D().users.filter(u => u.id !== ME);
  openModal(`${modalHead('Create group chat')}
    <label class="field"><span>Group name</span><input class="input" id="ngName" placeholder="e.g. Weekend Squad 🌴" maxlength="40" autofocus></label>
    <div class="sr-h">Add members</div>
    <div class="follow-list">${people.map(u => `<label class="check-row">${avatar(u, 'sm', true)}<span><b>${esc(u.name)}</b><small>@${esc(u.username)}</small></span><input type="checkbox" value="${u.id}"></label>`).join('')}</div>
    <p class="form-error hidden" id="ngErr"></p>
    <div class="modal-foot"><button class="btn ghost" data-action="close-modal">Cancel</button><button class="btn primary" id="ngCreate">Create group</button></div>`);
  $('#ngCreate').onclick = () => {
    const name = $('#ngName').value.trim();
    const members = $$('.check-row input:checked').map(i => i.value);
    const err = m => { $('#ngErr').textContent = m; $('#ngErr').classList.remove('hidden'); };
    if (!name) return err('Give your group a name.');
    if (members.length < 2) return err('Pick at least 2 friends.');
    const c = { id: newId('c'), type: 'group', name, members: [ME, ...members], messages: [{ id: newId('m'), from: 'system', text: `${meU().name} created the group “${name}”`, time: Date.now(), kind: 'text' }], unread: { [ME]: 0 }, createdBy: ME };
    D().chats.push(c); save(); closeModal();
    go('#/messages/' + c.id);
    botLater(() => receiveMessage(c.id, members[0], pick(['Yay, new group! 🎉', 'Hey everyone 👋', 'Love the name 😂'])), 2500);
  };
}
function chatInfo() {
  const c = C(state.route.param); if (!c) return;
  const imgs = c.messages.filter(m => m.kind === 'image');
  openModal(`${modalHead(c.type === 'group' ? esc(c.name) : 'Chat details')}
    <div class="ci-top">${chatAvatar(c, 'xl')}<h3>${esc(chatName(c))}</h3><small class="muted">${statusLine(c)}</small></div>
    <div class="sr-h">${c.type === 'group' ? 'Members' : 'Person'}</div>
    <div class="follow-list">${c.members.map(U).filter(Boolean).map(u => `<div class="person"><button class="person-main" data-action="profile" data-id="${u.id}">${avatar(u, 'sm', true)}<span><b>${esc(u.name)}${u.id === ME ? ' (you)' : ''}</b><small>${u.online ? 'Online' : 'Offline'}</small></span></button></div>`).join('')}</div>
    ${imgs.length ? `<div class="sr-h">Shared photos</div><div class="ci-photos">${imgs.map(m => `<img src="${esc(m.img)}" alt="">`).join('')}</div>` : ''}
    <div class="modal-foot">${c.type === 'group' ? `<button class="btn ghost" id="ciRename">${icon('edit', 16)} Rename</button>` : ''}<button class="btn danger" id="ciClear">${icon('trash', 16)} ${c.type === 'group' ? 'Leave group' : 'Delete chat'}</button></div>`);
  $('#ciRename') && ($('#ciRename').onclick = () => {
    openModal(`${modalHead('Rename group')}<label class="field"><span>Group name</span><input class="input" id="rnName" value="${esc(c.name)}" maxlength="40" autofocus></label><div class="modal-foot"><button class="btn ghost" data-action="close-modal">Cancel</button><button class="btn primary" id="rnSave">Save</button></div>`, 'sm');
    $('#rnSave').onclick = () => {
      const n = $('#rnName').value.trim(); if (!n) return;
      c.name = n; c.messages.push({ id: newId('m'), from: 'system', text: `${meU().name} renamed the group to “${c.name}”`, time: Date.now(), kind: 'text' });
      save(); closeModal(); route();
    };
  });
  $('#ciClear').onclick = () => confirmModal(c.type === 'group' ? 'Leave group?' : 'Delete chat?', 'This conversation will be removed from your inbox.', c.type === 'group' ? 'Leave' : 'Delete', () => {
    D().chats = D().chats.filter(x => x.id !== c.id); save(); go('#/messages'); toast(c.type === 'group' ? 'You left the group' : 'Chat deleted', { icon: '🗑️' });
  });
}
function gamePickerModal(title, onPick) {
  openModal(`${modalHead(title)}<div class="gp-grid">${Games.list.map(g => `<button class="gp-item" data-g="${g.id}" style="background:${g.grad}"><span>${g.emoji}</span><b>${g.name}</b></button>`).join('')}</div>`);
  $$('.gp-item').forEach(b => b.onclick = () => { closeModal(); onPick(b.dataset.g); });
}
function inviteFriendModal(gameId) {
  const g = Games.byId[gameId];
  const friends = D().users.filter(u => u.id !== ME && (isFollowing(u.id) || meU().followers.includes(u.id)));
  openModal(`${modalHead(`Invite to ${g.emoji} ${g.name}`)}
    <div class="follow-list">${friends.map(u => `<div class="person"><span class="person-main">${avatar(u, 'sm', true)}<span><b>${esc(u.name)}</b><small>${u.online ? '🟢 Online' : 'Offline'}</small></span></span><button class="btn xs primary" data-inv="${u.id}">Invite</button></div>`).join('') || '<p class="muted">Follow some people first to invite them.</p>'}</div>`);
  $$('[data-inv]').forEach(b => b.onclick = () => {
    const uid = b.dataset.inv;
    let c = D().chats.find(c => c.type === 'dm' && c.members.includes(ME) && c.members.includes(uid));
    if (!c) { c = { id: newId('c'), type: 'dm', name: '', members: [ME, uid], messages: [], unread: { [ME]: 0 } }; D().chats.push(c); }
    sendMessage(c.id, { kind: 'invite', game: gameId, text: '' });
    b.textContent = 'Invited ✓'; b.disabled = true; b.classList.replace('primary', 'ghost');
  });
}

/* =========================================================
   NOTIFICATIONS
   ========================================================= */
function notify(type, from, text, data = {}) {
  if (!ME) return;
  const n = { id: newId('n'), to: ME, type, from, text, time: Date.now(), read: false, data };
  D().notifications.unshift(n); save(); updateBadges();
  const u = U(from);
  if (settings().toasts) toast(`<b>${esc(u?.name || 'Mongolz')}</b> ${esc(text)}`, { user: u, onClick: () => openNotif(n.id) });
  beep();
  if (state.route.view === 'notifications') route();
}
const N_ICON = { like: ['heart', 'red'], comment: ['comment', 'blue'], follow: ['userPlus', 'purple'], message: ['message', 'green'], game: ['gamepad', 'orange'] };
VIEWS.notifications = () => {
  const f = state.notifFilter;
  const all = D().notifications.filter(n => n.to === ME);
  const list = all.filter(n => f === 'all' || n.type === f);
  const tabs = [['all', 'All'], ['like', 'Likes'], ['comment', 'Comments'], ['follow', 'Follows'], ['message', 'Messages'], ['game', 'Games']];
  const now = Date.now();
  const sections = [['Today', list.filter(n => now - n.time < DAY)], ['Earlier', list.filter(n => now - n.time >= DAY)]];
  return `
  <section class="card page-head">
    <div class="ph-row"><h2>${icon('bell')} Notifications</h2><span class="spacer"></span>
      <button class="btn sm ghost" data-action="notif-read-all">${icon('check', 16)} Mark all read</button>
      <button class="btn sm ghost" data-action="notif-clear">${icon('trash', 16)} Clear</button></div>
    <div class="chips">${tabs.map(([k, l]) => `<button class="chip ${f === k ? 'on' : ''}" data-action="notif-filter" data-f="${k}">${l}${k !== 'all' ? ` <small>${all.filter(n => n.type === k && !n.read).length || ''}</small>` : ''}</button>`).join('')}</div>
  </section>
  ${list.length ? sections.filter(s => s[1].length).map(([h, items]) => `<section class="card notif-list"><h4 class="nl-h">${h}</h4>${items.map(notifItem).join('')}</section>`).join('')
      : emptyState('🔔', 'You’re all caught up', 'Likes, comments, follows, messages and game invites will show up here.')}`;
};
function notifItem(n) {
  const u = U(n.from); if (!u) return '';
  const [ic, col] = N_ICON[n.type] || ['bell', 'blue'];
  let extra = '';
  if (n.type === 'follow') extra = followBtn(u, 'xs');
  else if ((n.type === 'like' || n.type === 'comment') && n.data.postId) { const p = P(n.data.postId); if (p?.images?.[0]) extra = `<img class="n-thumb" src="${esc(p.images[0])}" alt="">`; }
  else if (n.type === 'game') extra = `<button class="btn xs primary" data-action="play" data-id="${n.data.game}">${icon('play', 12)} Play</button>`;
  else if (n.type === 'message') extra = `<button class="btn xs ghost" data-action="notif" data-id="${n.id}">Reply</button>`;
  return `<div class="notif ${n.read ? '' : 'unread'}" data-action="notif" data-id="${n.id}">
    <span class="n-av">${avatar(u)}<span class="n-type ${col}">${icon(ic, 12)}</span></span>
    <span class="n-body"><b>${esc(u.name)}</b> ${esc(n.text)}<small class="muted">${timeAgo(n.time)}</small></span>
    <span class="n-extra">${extra}</span>${n.read ? '' : '<i class="n-dot"></i>'}
  </div>`;
}
function openNotif(id) {
  const n = D().notifications.find(x => x.id === id); if (!n) return;
  n.read = true; save(); updateBadges();
  if (n.type === 'message' && n.data.chatId && C(n.data.chatId)) return go('#/messages/' + n.data.chatId);
  if ((n.type === 'like' || n.type === 'comment') && n.data.postId) { if (state.route.view === 'notifications') route(); return openPostModal(n.data.postId); }
  if (n.type === 'game') return go('#/games/' + n.data.game);
  if (n.type === 'follow') return go('#/profile/' + n.from);
  route();
}

/* =========================================================
   GAMES
   ========================================================= */
function totalPoints(uid) { return Object.values(D().scores[uid] || {}).reduce((a, b) => a + b, 0); }
function leaderboard(game) {
  return D().users.map(u => ({ u, pts: game === 'all' ? totalPoints(u.id) : (D().scores[u.id]?.[game] || 0) }))
    .filter(x => x.pts > 0 || x.u.id === ME).sort((a, b) => b.pts - a.pts);
}
function lbHTML(game, limit = 8) {
  const lb = leaderboard(game);
  const medal = i => ['🥇', '🥈', '🥉'][i] || `<span class="lb-n">${i + 1}</span>`;
  let rows = lb.slice(0, limit);
  const myIdx = lb.findIndex(x => x.u.id === ME);
  const html = rows.map((x, i) => `<button class="lb-row ${x.u.id === ME ? 'me' : ''}" data-action="profile" data-id="${x.u.id}"><span class="lb-rank">${medal(i)}</span>${avatar(x.u, 'sm')}<span class="lb-name">${esc(x.u.name)}${x.u.id === ME ? ' (you)' : ''}</span><b>${fmt(x.pts)}</b></button>`).join('');
  return html + (myIdx >= limit ? `<div class="lb-sep">···</div><button class="lb-row me" data-action="profile" data-id="${ME}"><span class="lb-rank"><span class="lb-n">${myIdx + 1}</span></span>${avatar(meU(), 'sm')}<span class="lb-name">You</span><b>${fmt(lb[myIdx].pts)}</b></button>` : '');
}
VIEWS.games = id => {
  if (id && Games.byId[id]) {
    const g = Games.byId[id];
    return `
    <div class="game-page">
      <section class="card gp-head" style="--g:${g.grad}">
        <button class="icon-btn" data-nav="#/games" aria-label="Back">${icon('back')}</button>
        <span class="gp-emoji">${g.emoji}</span>
        <div><h2>${g.name}</h2><small class="muted">${g.desc}</small></div>
        <span class="spacer"></span>
        <span class="pill">${g.players}</span>
        <button class="btn sm ghost" data-action="invite" data-id="${g.id}">${icon('userPlus', 16)} Invite friend</button>
      </section>
      <div class="gp-layout">
        <section class="card game-stage" id="gameMount"></section>
        <aside class="card gp-lb"><div class="card-head"><h3>${icon('trophy', 18)} Top players</h3></div><div id="gameLb">${lbHTML(id, 6)}</div>
          <div class="my-score">Your points <b id="myGamePts">${D().scores[ME]?.[id] || 0}</b></div></aside>
      </div>
    </div>`;
  }
  const cats = ['All', 'Cards', 'Music', 'Word', 'Quiz', 'Board', 'Multiplayer'];
  const games = Games.list.filter(g => state.gameCat === 'All' || g.cat === state.gameCat || (state.gameCat === 'Multiplayer' && g.multi));
  const lb = leaderboard('all'); const rank = lb.findIndex(x => x.u.id === ME) + 1;
  const featured = Games.byId.song;
  return `
  <section class="games-hero">
    <div class="gh-text">
      <span class="pill light">${icon('sparkles', 14)} Game Center</span>
      <h1>Play together.<br>Win together.</h1>
      <p>Card games, music quizzes, word puzzles, chess and more — solo or with friends.</p>
      <div class="gh-actions"><button class="btn light" data-action="quick-play">${icon('play', 16)} Quick play</button><button class="btn glass" data-action="invite" data-id="${featured.id}">${icon('userPlus', 16)} Invite friends</button></div>
    </div>
    <div class="gh-stats">
      <div><b>${fmt(totalPoints(ME))}</b><small>Your points</small></div>
      <div><b>#${rank || '-'}</b><small>Global rank</small></div>
      <div><b>${Object.keys(D().scores[ME] || {}).length}/${Games.list.length}</b><small>Games played</small></div>
    </div>
    <div class="gh-art">🎮🃏🎵♟️</div>
  </section>
  <div class="chips">${cats.map(c => `<button class="chip ${state.gameCat === c ? 'on' : ''}" data-action="game-cat" data-cat="${c}">${c}</button>`).join('')}</div>
  <div class="games-grid">${games.map(g => `
    <button class="game-card" data-nav="#/games/${g.id}">
      <span class="gc-art" style="background:${g.grad}"><span class="gc-emoji">${g.emoji}</span><span class="pill glass">${g.cat}</span>${g.multi ? `<span class="pill glass gc-multi">👥 Multiplayer</span>` : ''}</span>
      <span class="gc-body"><b>${g.name}</b><small>${g.desc}</small>
      <span class="gc-foot"><span>👤 ${g.players}</span><span>🔥 ${fmt(g.playing)} playing</span></span></span>
    </button>`).join('')}</div>
  <section class="card">
    <div class="card-head"><h3>${icon('trophy', 18)} Leaderboard</h3>
      <select class="input sm" id="lbSelect"><option value="all">All games</option>${Games.list.map(g => `<option value="${g.id}" ${state.lbGame === g.id ? 'selected' : ''}>${g.name}</option>`).join('')}</select></div>
    <div id="lbList" class="lb-list">${lbHTML(state.lbGame, 10)}</div>
  </section>`;
};
AFTER.games = id => {
  if (id && Games.byId[id]) {
    state.gameCleanup = Games.mount(id, $('#gameMount'), {
      toast: m => toast(m, { icon: '🎮' }),
      addScore(pts) {
        if (!pts) return;
        const s = D().scores[ME] = D().scores[ME] || {};
        s[id] = (s[id] || 0) + pts; save();
        toast(`+${pts} points in ${Games.byId[id].name}!`, { icon: '🏆' });
        $('#gameLb') && ($('#gameLb').innerHTML = lbHTML(id, 6));
        $('#myGamePts') && ($('#myGamePts').textContent = s[id]);
      }
    });
  } else {
    $('#lbSelect')?.addEventListener('change', e => { state.lbGame = e.target.value; $('#lbList').innerHTML = lbHTML(state.lbGame, 10); });
  }
};

/* =========================================================
   SETTINGS
   ========================================================= */
VIEWS.settings = () => {
  const s = settings(), dark = document.documentElement.dataset.theme === 'dark';
  const tg = (key, on, title, desc, ic) => `<div class="set-row">${icon(ic)}<span><b>${title}</b><small class="muted">${desc}</small></span><button class="toggle ${on ? 'on' : ''}" data-action="toggle-setting" data-key="${key}" role="switch" aria-checked="${on}"><i></i></button></div>`;
  return `
  <section class="card page-head"><h2>${icon('settings')} Settings</h2><p class="muted">Manage your account, appearance and notifications.</p></section>
  <section class="card set-card"><h4>Appearance</h4>
    <div class="theme-pick">
      <button class="tp ${dark ? 'on' : ''}" data-action="set-theme" data-t="dark"><span class="tp-prev dark"></span>${icon('moon', 16)} Dark</button>
      <button class="tp ${!dark ? 'on' : ''}" data-action="set-theme" data-t="light"><span class="tp-prev light"></span>${icon('sun', 16)} Light</button>
    </div></section>
  <section class="card set-card"><h4>Notifications</h4>
    ${tg('toasts', s.toasts, 'Pop-up alerts', 'Show a toast when you get a like, comment, follow or message.', 'bell')}
    ${tg('sound', s.sound, 'Sounds', 'Play a soft chime for new notifications.', 'volume')}</section>
  <section class="card set-card"><h4>Privacy</h4>
    ${tg('showOnline', s.showOnline, 'Show online status', 'Let friends see when you’re active.', 'users')}
    ${tg('privateAcc', s.privateAcc, 'Private account', 'Only approved followers can see your posts.', 'lock')}</section>
  <section class="card set-card"><h4>Account</h4>
    <div class="set-row">${icon('user')}<span><b>${esc(meU().name)}</b><small class="muted">@${esc(meU().username)}</small></span><button class="btn sm ghost" data-action="edit-profile">Edit profile</button></div>
    <div class="set-row">${icon('refresh')}<span><b>Reset demo data</b><small class="muted">Erase all accounts, posts and chats stored in this browser.</small></span><button class="btn sm danger" data-action="reset-data">Reset</button></div>
    <div class="set-row">${icon('logout')}<span><b>Log out</b><small class="muted">You can log back in any time.</small></span><button class="btn sm ghost" data-action="logout">Log out</button></div>
  </section>`;
};

/* =========================================================
   ACTIONS (event delegation)
   ========================================================= */
const Actions = {
  theme: toggleTheme,
  'set-theme': el => { applyTheme(el.dataset.t); route(); },
  'user-menu': el => popover(el, [
    { icon: 'user', label: 'My profile', fn: () => go('#/profile/' + ME) },
    { icon: 'edit', label: 'Edit profile', fn: openEditProfile },
    { icon: 'bookmark', label: 'Saved', fn: () => go('#/saved') },
    { icon: 'settings', label: 'Settings', fn: () => go('#/settings') },
    { icon: document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', label: 'Switch theme', fn: toggleTheme },
    { icon: 'logout', label: 'Log out', danger: true, fn: logout }
  ]),
  logout,
  profile: el => { closeModal(true); go('#/profile/' + el.dataset.id); },
  like: el => toggleLike(el.dataset.id),
  'dbl-like': () => { },
  save: el => { const p = P(el.dataset.id), i = p.saved.indexOf(ME); if (i > -1) p.saved.splice(i, 1); else { p.saved.push(ME); toast('Saved to your collection', { icon: '🔖' }); } save(); refreshPost(p.id); },
  'toggle-comments': el => { const id = el.dataset.id; state.openComments.has(id) ? state.openComments.delete(id) : state.openComments.add(id); refreshPost(id); if (state.openComments.has(id)) $(`[data-post="${id}"] .comment-form input`)?.focus(); },
  'del-comment': el => { const p = P(el.dataset.id); p.comments = p.comments.filter(c => c.id !== el.dataset.cid); save(); refreshPost(p.id); },
  share: el => openShare(el.dataset.id),
  'post-menu': el => postMenu(el, el.dataset.id),
  'open-post': el => { $('#searchResults')?.classList.add('hidden'); openPostModal(el.dataset.id); },
  follow: el => toggleFollow(el.dataset.id),
  'dismiss-sugg': el => { state.dismissed.add(el.dataset.id); renderRight(); },
  story: el => openStory(el.dataset.id),
  'story-next': storyNext, 'story-prev': storyPrev,
  'add-story': () => addStory(),
  'create-post': openCreatePost,
  'cp-photo': async el => {
    const cid = el.closest('.composer').dataset.cid;
    const files = await pickFiles(true);
    for (const f of files.slice(0, 4)) { try { state.composer[cid].images.push(await readImage(f)); } catch (e) { toast('Skipped a file that isn’t an image', { icon: '⚠️' }); } }
    state.composer[cid].images = state.composer[cid].images.slice(0, 4);
    rerenderComposer(cid);
  },
  'cp-remove': el => { const cid = el.closest('.composer').dataset.cid; state.composer[cid].images.splice(+el.dataset.i, 1); rerenderComposer(cid); },
  'cp-remove-game': el => { const cid = el.closest('.composer').dataset.cid; state.composer[cid].game = null; rerenderComposer(cid); },
  'cp-emoji': el => { const ta = el.closest('.composer').querySelector('textarea'); emojiPopover(el, e => insertAtCursor(ta, e)); },
  'cp-game': el => {
    const cid = el.closest('.composer').dataset.cid;
    const text = el.closest('.composer').querySelector('textarea').value;
    popover(el, Games.list.map(g => ({ label: `${g.emoji} ${g.name}`, fn: () => { state.composer[cid].game = g.id; rerenderComposer(cid); $(`.composer[data-cid="${cid}"] textarea`).value = text; } })));
  },
  'cp-post': el => {
    const comp = el.closest('.composer'), cid = comp.dataset.cid, st = state.composer[cid];
    const text = comp.querySelector('textarea').value;
    if (!text.trim() && !st.images.length && !st.game) { toast('Write something or add a photo first', { icon: '✍️' }); comp.querySelector('textarea').focus(); return; }
    const post = createPost({ text, images: st.images, game: st.game });
    state.composer[cid] = { images: [], game: null };
    if (cid === 'modal') closeModal();
    rerenderComposer(cid);
    const tA = $(`.composer[data-cid="${cid}"] textarea`); if (tA) tA.value = '';
    if (state.route.view === 'home') { $('#feed').insertAdjacentHTML('afterbegin', postCard(post)); $('#feed .post').classList.add('new'); }
    else go('#/home');
    toast('Your post is live! 🎉', { icon: '✅' });
  },
  'emoji-into': el => { const input = el.closest('form').querySelector('input'); emojiPopover(el, e => insertAtCursor(input, e)); },
  'chat-with': el => openDM(el.dataset.id),
  'new-chat': newChatModal,
  'new-group': newGroupModal,
  'chat-info': chatInfo,
  'chat-photo': async () => {
    const id = state.route.param; const [f] = await pickFiles(); if (!f) return;
    try { sendMessage(id, { kind: 'image', img: await readImage(f, 800), text: '' }); } catch (e) { toast('Could not read that image', { icon: '⚠️' }); }
  },
  'chat-invite': () => { const id = state.route.param; gamePickerModal('Invite to a game', g => sendMessage(id, { kind: 'invite', game: g, text: '' })); },
  'quick-react': () => sendMessage(state.route.param, { text: '❤️' }),
  call: el => {
    const c = C(state.route.param); const kind = el.dataset.kind;
    openModal(`<div class="call-screen">${chatAvatar(c, 'xl')}<h3>${esc(chatName(c))}</h3><p class="muted" id="callStatus">${kind === 'video' ? '📹 Video' : '📞 Voice'} calling…</p><div class="call-actions"><button class="call-btn" data-action="close-modal">${icon('x', 26)}</button></div></div>`, 'sm call-modal');
    botLater(() => { const s = $('#callStatus'); if (s) s.textContent = 'No answer — they’ll see a missed call 📵'; }, 4000);
  },
  'view-img': el => openModal(`<img class="img-full" src="${el.src}" alt=""><button class="icon-btn close-float" data-action="close-modal">${icon('x')}</button>`, 'img-modal'),
  'notif': (el, e) => { if (e.target.closest('[data-action="follow"],[data-action="play"]') && e.target.closest('[data-action]') !== el) return; openNotif(el.dataset.id); },
  'notif-read-all': () => { D().notifications.forEach(n => { if (n.to === ME) n.read = true; }); save(); route(); toast('All notifications marked as read', { icon: '✅' }); },
  'notif-clear': () => confirmModal('Clear notifications?', 'This removes all your notifications.', 'Clear', () => { D().notifications = D().notifications.filter(n => n.to !== ME); save(); route(); }),
  'notif-filter': el => { state.notifFilter = el.dataset.f; route(); },
  'explore-tab': el => { state.exploreTab = el.dataset.tab; route(); },
  'explore-tag': el => { state.exploreQ = el.dataset.tag; state.exploreTab = 'posts'; route(); },
  'explore-people': () => { state.exploreTab = 'people'; state.exploreQ = ''; },
  'search-all': () => { state.exploreQ = $('#globalSearch').value.trim(); $('#searchResults').classList.add('hidden'); go('#/explore'); },
  'profile-tab': el => { state.profileTab = el.dataset.tab; route(); },
  'edit-profile': openEditProfile,
  'show-follows': el => showFollows(el.dataset.id, el.dataset.kind),
  play: el => { closeModal(true); go('#/games/' + el.dataset.id); },
  'game-cat': el => { state.gameCat = el.dataset.cat; route(); },
  'quick-play': () => go('#/games/' + pick(Games.list).id),
  invite: el => inviteFriendModal(el.dataset.id),
  'invite-user': el => gamePickerModal('Pick a game', g => { const c = openDM(el.dataset.id); sendMessage(c.id, { kind: 'invite', game: g, text: '' }); }),
  'close-modal': () => closeModal(),
  upgrade: () => openModal(`${modalHead('Mongolz+')}
    <div class="upg"><div class="upg-badge">${icon('crown', 34)}</div>
    <ul><li>✨ Exclusive games & tournaments</li><li>🎨 Custom profile themes</li><li>🚀 Priority in Explore</li><li>🔒 Premium communities</li></ul>
    <p class="muted small">This is a demo app — no payment is taken.</p></div>
    <div class="modal-foot"><button class="btn ghost" data-action="close-modal">Maybe later</button><button class="btn primary" id="upgOk">Start free trial</button></div>`, 'sm'),
  'toggle-setting': el => {
    const k = el.dataset.key, s = settings(); s[k] = !s[k];
    if (k === 'showOnline') meU().online = s[k];
    save(); el.classList.toggle('on', s[k]); el.setAttribute('aria-checked', s[k]);
    toast(`${el.closest('.set-row').querySelector('b').textContent}: ${s[k] ? 'On' : 'Off'}`, { icon: '⚙️' });
  },
  'reset-data': () => confirmModal('Reset all demo data?', 'All accounts, posts, chats and scores saved in this browser will be erased.', 'Reset everything', () => { stopSimulator(); Store.reset(); ME = null; location.hash = ''; location.reload(); })
};

const Submits = {
  comment: f => { const i = f.querySelector('input'); addComment(f.dataset.id, i.value); },
  msg: f => {
    const i = f.querySelector('input'); const text = i.value.trim(); if (!text) return;
    i.value = ''; sendMessage(f.dataset.id, { text });
  },
  'story-reply': f => {
    const text = f.querySelector('input').value.trim(); if (!text) return;
    const uid = f.dataset.id;
    let c = D().chats.find(c => c.type === 'dm' && c.members.includes(ME) && c.members.includes(uid));
    if (!c) { c = { id: newId('c'), type: 'dm', name: '', members: [ME, uid], messages: [], unread: { [ME]: 0 } }; D().chats.push(c); }
    sendMessage(c.id, { text: `↩️ Replied to your story: ${text}` });
    f.querySelector('input').value = ''; toast('Reply sent', { icon: '💬' });
  }
};

document.addEventListener('click', e => {
  if (!e.target.closest('.popover')) closePopovers();
  const el = e.target.closest('[data-nav],[data-action]');
  if (!el || !ME) return;
  if (el.dataset.action) {
    const fn = Actions[el.dataset.action];
    if (fn) { if (el.tagName === 'A') e.preventDefault(); e.stopPropagation(); fn(el, e); }
    if (el.dataset.action === 'explore-people') go('#/explore');
    return;
  }
  e.preventDefault();
  $('#searchResults')?.classList.add('hidden');
  if ($('#modalRoot').innerHTML) closeModal(true);
  go(el.dataset.nav);
});
document.addEventListener('dblclick', e => {
  const imgs = e.target.closest('[data-action="dbl-like"]');
  if (imgs) {
    toggleLike(imgs.dataset.id, true);
    const fresh = $(`[data-post="${imgs.dataset.id}"] .post-images`);
    fresh?.classList.add('burst'); setTimeout(() => fresh?.classList.remove('burst'), 900);
  }
  const bubble = e.target.closest('.msg .bubble');
  if (bubble && state.route.view === 'messages') {
    const c = C(state.route.param), m = c?.messages.find(x => x.id === bubble.closest('.msg').dataset.mid);
    if (m) { m.react = m.react ? '' : '❤️'; save(); const msgEl = bubble.closest('.msg'); const idx = c.messages.indexOf(m); msgEl.outerHTML = msgHTML(m, c, c.messages[idx - 1]); }
  }
});
document.addEventListener('submit', e => {
  const f = e.target, fn = Submits[f.dataset.submit];
  if (fn) { e.preventDefault(); fn(f); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closePopovers(); if ($('#modalRoot').innerHTML) closeModal(); }
  if (state.story && e.key === 'ArrowRight') storyNext();
  if (state.story && e.key === 'ArrowLeft') storyPrev();
  if (e.key === '/' && ME && !e.target.matches('input,textarea,select')) { e.preventDefault(); $('#globalSearch')?.focus(); }
  // Enter submits a feed composer, Shift+Enter makes a new line
  if (e.key === 'Enter' && !e.shiftKey && e.target.matches('.composer textarea') && e.target.closest('.composer').dataset.cid === 'feed') {
    e.preventDefault(); e.target.closest('.composer').querySelector('[data-action="cp-post"]').click();
  }
});
document.addEventListener('input', e => { if (e.target.matches('.composer[data-cid="feed"] textarea')) { e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 200) + 'px'; } });

/* =========================================================
   SIMULATED ACTIVITY (bots like, follow, message, invite)
   ========================================================= */
const OPENERS = ['Hey! Are you free for a quick game later? 🎮', 'Did you try the new trivia pack? 🤓', 'Haha just saw your post 😂', 'Good morning ☀️', 'What are you up to this weekend?', 'Rematch? ♟️', 'Send me your fave song rn 🎧', 'Lunch soon? 🍜'];
function simTick() {
  if (!ME || document.hidden) return;
  const me = meU();
  const bots = D().users.filter(u => u.bot);
  const b = pick(bots);
  const mine = D().posts.filter(p => p.userId === ME);
  const r = Math.random();
  if (r < .25 && mine.length) {
    const p = pick(mine); if (p.likes.includes(b.id)) return;
    p.likes.push(b.id); save(); refreshPost(p.id); notify('like', b.id, 'liked your post.', { postId: p.id });
  } else if (r < .4 && !me.followers.includes(b.id)) {
    me.followers.push(b.id); b.following.push(ME); save(); notify('follow', b.id, 'started following you.', {});
    renderRight();
  } else if (r < .72) {
    sendBotMessageTo(b.id, pick(OPENERS));
  } else {
    const g = pick(Games.list);
    notify('game', b.id, `invited you to play ${g.name} ${g.emoji}`, { game: g.id });
  }
}
function toggleOnline() {
  if (!ME) return;
  const b = pick(D().users.filter(u => u.bot));
  b.online = !b.online; if (!b.online) b.lastSeen = Date.now();
  save(); renderRight();
  if (state.route.view === 'messages' && state.route.param) { const s = $('#cwStatus'); const c = C(state.route.param); if (s && c) s.innerHTML = statusLine(c); }
}
function startSimulator() {
  stopSimulator();
  state.sim = [setInterval(simTick, 35000), setInterval(toggleOnline, 45000)];
}
function stopSimulator() {
  (state.sim || []).forEach(clearInterval); state.sim = [];
  state.timers.forEach(clearTimeout); state.timers = [];
}

/* =========================================================
   BOOT
   ========================================================= */
(function boot() {
  let savedTheme = null; try { savedTheme = localStorage.getItem('mongolz_theme'); } catch (e) { }
  applyTheme(savedTheme || 'dark');
  Store.load();
  initAuth();
  const sid = D().session;
  if (sid && U(sid)) startSession(sid);
  else { $('#auth').classList.remove('hidden'); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.route.view === 'messages' && state.route.param) AFTER.messages(state.route.param); });
})();
