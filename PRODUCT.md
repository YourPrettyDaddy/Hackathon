# Product

<!-- impeccable:product-schema 1 -->

## Platform

ios

(The mobile app in `mobile/` is Flutter, demoed on iOS; an Android target exists but is untested. The web app in the repo root is a separate `web` surface.)

## Users
UFE (Санхүү, эдийн засгийн их сургууль) students, mostly 1st–4th year, opening the app on their phone between classes. Their jobs: check today's timetable and upcoming exams, read campus posts and official school news, message friends and class groups, ask the AI assistant about schedule, regulations and document formats, and download a finished document. Teachers appear mainly as authors of class announcements.

## Product Purpose
UFE Hub puts campus life in one place: a social feed, the student's real timetable and exam schedule (imported from infosys / the official exam Excel on the web), end-to-end encrypted chat, and an AI assistant that knows the student's schedule and the university's regulations. Success: a student opens it daily instead of juggling infosys, Facebook groups and Messenger.

## Positioning
Built on the student's own data: the timetable and exam schedule come from UFE's official sources, the AI answers from UFE's regulations and the student's calendar, and chats are end-to-end encrypted (keys never leave the device unwrapped).

## Operating Context
- Phone, one-handed, short sessions between classes; also shown live on stage at the 2026-12-07 hackathon.
- Heavy work (document editor, Excel/infosys import, teacher tools) stays on the web; the app lists documents and downloads the .docx.
- Talks to the same Next.js API as the web (Bearer token).

## Capabilities and Constraints
- Live features: feed (posts, photos, reactions, comments), school news, calendar (classes + events/exams, read-only), E2E DM and group chat, friend requests by student code, AI assistant (streaming), notifications, documents list + .docx download/share, profile.
- Not in the app: editing documents, adding classes, importing schedules, editing profile/password (web only).

## Brand Commitments
- All UI copy stays in Mongolian.
- Colour base is the team's UniHub prototype (~/Downloads/app.html): navy #2236A6, periwinkle #A9B6F7, chartreuse #D9F26B, bubblegum #F3A6E6, mint #BDEFDF.
- The user asked for a modern look with gradient (linear) backgrounds.

## Evidence on Hand
- Seeded demo accounts and posts in the local SQLite DB; real infosys news and the real 2026-27 autumn final-exam schedule.
- No real user metrics, testimonials or usage numbers — none may be invented.

## Product Principles
1. The student's day first: today's classes and next exam are never more than one tap away.
2. Real data, never mock: every screen shows what the API returns.
3. Light on the phone, heavy on the web.
4. Private by default: chat encryption is visible and trustworthy, not decorative.
