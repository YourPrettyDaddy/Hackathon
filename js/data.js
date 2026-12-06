/* =========================================================
   NexaLink — data layer (localStorage "database" + seed data)
   ========================================================= */
'use strict';

const DB_KEY = 'nexalink_db_v1';
const MIN = 60e3, HOUR = 3600e3, DAY = 24 * HOUR;
const pic = (seed, w = 800, h = 600) => `https://picsum.photos/seed/${seed}/${w}/${h}`;
const avatarUrl = n => `https://i.pravatar.cc/150?img=${n}`;
const newId = (p = 'id') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const COVERS = [
  'linear-gradient(135deg,#3b82f6,#8b5cf6,#ec4899)',
  'linear-gradient(135deg,#06b6d4,#3b82f6)',
  'linear-gradient(135deg,#f59e0b,#ef4444,#ec4899)',
  'linear-gradient(135deg,#10b981,#0ea5e9)',
  'linear-gradient(135deg,#6366f1,#0f172a)',
  'linear-gradient(135deg,#f43f5e,#7c3aed)'
];

function seedData() {
  const now = Date.now();
  const bots = [
    ['u1', 'Sophia Lee', 'sophialee', 47, 'Wanderer 🌍 | Capturing light & landscapes', true, 12400],
    ['u2', 'James Carter', 'jamescarter', 12, 'Building in public 🚀 Product @ NexaLink', true, 8300],
    ['u3', 'Olivia Bennett', 'oliviabennett', 45, 'Coffee, code & cozy vibes ☕', true, 5100],
    ['u4', 'Daniel Kim', 'danielkim', 33, 'Chess nerd ♟️ | Guitarist 🎸', false, 2300],
    ['u5', 'Mia Rodriguez', 'miarodriguez', 44, 'Designer ✨ Pixels with purpose', true, 9800],
    ['u6', 'Noah Smith', 'noahsmith', 15, 'Gamer 🎮 | Trivia champion', false, 1700],
    ['u7', 'Ava Patel', 'avapatel', 32, 'Music is my love language 🎶', false, 3600],
    ['u8', 'Liam Chen', 'liamchen', 68, 'Foodie 🍜 | Weekend hiker', false, 940]
  ].map(([id, name, username, img, bio, verified, extra], i) => ({
    id, name, username, avatar: avatarUrl(img), bio, verified, bot: true,
    online: i % 3 !== 2, lastSeen: now - (i + 1) * 17 * MIN,
    followers: [], following: [], extraFollowers: extra,
    cover: COVERS[i % COVERS.length], joined: now - (200 + i * 30) * DAY
  }));

  // bots follow each other
  bots.forEach((u, i) => bots.forEach((v, j) => {
    if (i !== j && (i + j) % 3 !== 0) { u.following.push(v.id); v.followers.push(u.id); }
  }));

  const ids = bots.map(b => b.id);
  const rndLikes = n => ids.slice().sort(() => Math.random() - .5).slice(0, n);

  const postSeed = [
    ['u1', 'Just got back from an unforgettable trip 🌍 The landscapes were beyond words — here are a few shots from the adventure.', [pic('nx-trip1'), pic('nx-trip2'), pic('nx-trip3')], 2 * HOUR, 6],
    ['u2', 'Building in public is the best way to grow 🚀 This week we shipped game lobbies, faster chat sync and squashed a pile of bugs. #BuildInPublic', [pic('nx-desk', 800, 500)], 4 * HOUR, 4],
    ['u3', 'Coffee, code, and a little night vibe ☕✨ What is everyone building tonight?', [], 6 * HOUR, 5],
    ['u4', 'Finally beat my rival in a 45-move chess game ♟️ Anyone up for a rematch in the Game Center?', [], 9 * HOUR, 3],
    ['u5', 'Mood board for a new client project 🎨 Which frame is your favourite?', [pic('nx-mood1', 800, 800), pic('nx-mood2', 800, 800)], 14 * HOUR, 7],
    ['u7', 'Scored 8/8 on Guess the Song tonight 🎶 Can anyone beat that?', [pic('nx-music')], 20 * HOUR, 5],
    ['u8', 'Weekend hike done ✅ Legs are gone, soul is full. #NatureTherapy', [pic('nx-hike', 800, 1000)], 26 * HOUR, 4],
    ['u6', 'Trivia night leaderboard is heating up 🔥 Top 3 get bragging rights for a whole week. #GameNight', [], 30 * HOUR, 2],
    ['u1', 'Golden hour never gets old ⛰️', [pic('nx-golden', 800, 800)], 40 * HOUR, 8],
    ['u5', 'Sunday reset: plants, playlists and pixels 🌿', [pic('nx-sunday', 800, 800)], 52 * HOUR, 5]
  ];
  const posts = postSeed.map(([userId, text, images, ago, nl], i) => ({
    id: 'p' + (i + 1), userId, text, images, time: now - ago,
    likes: rndLikes(nl).filter(x => x !== userId), saved: [], shares: 3 + (i * 7) % 40,
    comments: []
  }));
  const addC = (pid, uid, text, ago) => posts.find(p => p.id === pid).comments.push({ id: newId('c'), userId: uid, text, time: now - ago });
  addC('p1', 'u3', 'These are stunning 😍 adding this to my bucket list!', 90 * MIN);
  addC('p1', 'u5', 'The colours in the last one 🤯', 60 * MIN);
  addC('p2', 'u6', 'The new lobbies are so smooth 🔥', 3 * HOUR);
  addC('p4', 'u6', 'Rematch tonight? I have been practicing 😏', 8 * HOUR);
  addC('p6', 'u4', 'Challenge accepted 🎵', 18 * HOUR);

  const stories = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8'].flatMap((u, i) => {
    const n = i % 3 === 0 ? 2 : 1;
    return Array.from({ length: n }, (_, k) => ({
      id: `s${i}_${k}`, userId: u, img: pic(`nx-story-${i}-${k}`, 600, 1000),
      time: now - (i * 2 + k + 1) * HOUR, seen: []
    }));
  });

  const scores = {
    u1: { trivia: 420, song: 310, memory: 180 },
    u2: { chess: 300, word: 260, blackjack: 150 },
    u3: { word: 380, trivia: 210 },
    u4: { chess: 700, checkers: 240 },
    u5: { memory: 340, song: 220 },
    u6: { trivia: 640, tictactoe: 160, blackjack: 120 },
    u7: { song: 560, word: 140 },
    u8: { checkers: 320, memory: 90 }
  };

  return {
    version: 1, users: bots, posts, stories, chats: [], notifications: [],
    scores, accounts: {}, session: null
  };
}

const Store = {
  data: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem(DB_KEY)); } catch (e) { this.data = null; }
    if (!this.data || this.data.version !== 1) { this.data = seedData(); this.save(); }
  },
  save() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(this.data)); }
    catch (e) { console.warn('Storage full', e); if (window.toast) toast('⚠️ Storage is full — try smaller images.'); }
  },
  reset() { localStorage.removeItem(DB_KEY); this.data = seedData(); this.save(); }
};

/* Give a brand-new account friends, chats and a few notifications so the app feels alive. */
function setupNewUser(data, user) {
  const now = Date.now();
  data.users.push(user);
  const follow = (a, b) => {
    const A = data.users.find(u => u.id === a), B = data.users.find(u => u.id === b);
    if (!A.following.includes(b)) A.following.push(b);
    if (!B.followers.includes(a)) B.followers.push(a);
  };
  ['u1', 'u2', 'u3', 'u4', 'u7'].forEach(b => follow(user.id, b));
  ['u1', 'u3', 'u4', 'u6', 'u7'].forEach(b => follow(b, user.id));

  const msg = (from, text, ago, extra = {}) => ({ id: newId('m'), from, text, time: now - ago, kind: 'text', ...extra });
  const chat = (type, members, messages, name, unread = 0) => ({
    id: newId('c'), type, name: name || '', members, messages,
    unread: { [user.id]: unread }, createdBy: user.id
  });
  data.chats.push(
    chat('dm', [user.id, 'u1'], [
      msg('u1', 'Welcome to NexaLink! 👋', 50 * MIN),
      msg('u1', 'Did you see my new travel photos? 🌍', 48 * MIN)
    ], '', 2),
    chat('dm', [user.id, 'u4'], [
      msg('u4', 'Hey! Up for a game of chess later? ♟️', 3 * HOUR),
      msg('u4', '', 3 * HOUR - MIN, { kind: 'invite', game: 'chess' })
    ], '', 2),
    chat('group', [user.id, 'u4', 'u6', 'u7'], [
      msg('system', 'Noah created the group “Game Night 🎮”', 1 * DAY),
      msg('u6', 'Trivia at 8pm, who is in? 🧠', 5 * HOUR),
      msg('u7', 'Me!! Then Guess the Song after 🎶', 5 * HOUR - 4 * MIN),
      msg('u4', 'Count me in 🙌', 4 * HOUR)
    ], 'Game Night 🎮', 3),
    chat('dm', [user.id, 'u7'], [
      msg(user.id, 'That playlist was 🔥', 1 * DAY),
      msg('u7', 'Right?! I will send you more 🎧', 1 * DAY - 5 * MIN)
    ]),
    chat('dm', [user.id, 'u3'], [
      msg('u3', 'Coffee this week? ☕', 2 * DAY)
    ])
  );

  const n = (type, from, text, ago, extra = {}) => data.notifications.push({
    id: newId('n'), to: user.id, type, from, text, time: now - ago, read: false, data: extra
  });
  n('follow', 'u6', 'started following you.', 20 * MIN);
  n('game', 'u4', 'invited you to play Chess ♟️', 3 * HOUR, { game: 'chess' });
  n('message', 'u1', 'sent you a message.', 48 * MIN, { chatId: data.chats[data.chats.length - 5].id });
  n('follow', 'u3', 'started following you.', 5 * HOUR);
  n('game', 'u7', 'challenged you to Guess the Song 🎵', 7 * HOUR, { game: 'song' });

  data.scores[user.id] = {};
}
