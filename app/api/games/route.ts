import { bad, route } from "@/lib/api";
import { communityGameFromKey, COMMUNITY_MAX_SCORE, isGame, MAX_SCORE, saveScore, scoreboard, topFor } from "@/lib/games";

/** Best scores and the leaderboards. */
export const GET = route(({ user }) => scoreboard(user.id));

/** Record a finished game: { game, score }. `game` is a built-in id or "u:<id>" for a student game. */
export const POST = route(({ user, body }) => {
  const game = body.game;
  if (communityGameFromKey(game)) {
    const score = Math.round(Number(body.score));
    if (!Number.isFinite(score) || score < 0 || score > COMMUNITY_MAX_SCORE) bad("Оноо буруу байна.");
    const before = topFor(game, user.id).best ?? 0;
    saveScore(user.id, game, score);
    return { ...topFor(game, user.id), record: score > before };
  }
  if (!isGame(game)) bad("Тоглоом олдсонгүй.");
  const score = Number(body.score);
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) bad("Оноо буруу байна.");
  const before = scoreboard(user.id).best[game] ?? 0;
  saveScore(user.id, game, score);
  return { ...scoreboard(user.id), record: score > before };
});
