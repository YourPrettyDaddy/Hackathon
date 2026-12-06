# NexaLink — Connect, Chat & Play

A social networking website built with **HTML5, CSS3 and vanilla JavaScript** (no frameworks).

## Run it
Open `index.html` in a browser, or serve the folder (recommended):

```
python -m http.server 5173
```
then visit http://localhost:5173 and click **"Try the demo account"** (or sign up).

## Project structure
```
index.html        App shell + login / sign-up screen
css/style.css     Layout, components, dark & light themes, responsive rules
css/games.css     Game Center styles (boards, cards, quizzes)
js/icons.js       Inline SVG icon set
js/data.js        localStorage "database" + seed users, posts, stories
js/games.js       8 games: Memory Match, Blackjack, Guess the Song, Guess the Word,
                  Trivia, Chess, Checkers, Tic-Tac-Toe
js/app.js         Router, feed, stories, messenger, notifications, profile, settings
```

## Features
- **Accounts:** sign up, log in, log out, edit profile (photo, name, username, bio, cover)
- **Feed:** create posts with photos, emoji or a game invite; like (double-tap a photo too), comment, share, save, edit/delete, hide
- **Stories:** add a photo story, story viewer with progress bars and replies
- **Explore:** search people and posts, hashtag chips, follow/unfollow
- **Messenger:** private and group chats, emoji picker, photos, game invites, typing indicator, online/offline status, unread badges, reactions (double-click a message)
- **Notifications:** likes, comments, follows, messages and game invites, with filters
- **Game Center:** 8 games, vs-AI or 2-player on one device, points and leaderboards
- **Design:** dark/light mode, gradients, animations, responsive for desktop, tablet and mobile

## Notes
- Everything is stored in the browser's `localStorage`; there is no server. Other users are simulated
  "friends" who reply to messages, like your posts and send invites so the app feels alive.
- Real-time online multiplayer and real accounts need a backend (for example Node.js + WebSockets + a database).
- Guess the Song plays public-domain melodies with the Web Audio API.
