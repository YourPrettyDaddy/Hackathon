import { db } from "@/lib/db";
import { bad, id, route } from "@/lib/api";
import { communityKey, gameFields, getCommunity, topFor } from "@/lib/games";

/** One game with its code and leaderboard. `?play=1` also counts a play. */
export const GET = route<{ id: string }>(({ user, params, req }) => {
  const game = getCommunity(id(params.id), user.id);
  if (!game) bad("Тоглоом олдсонгүй.", 404);
  if (new URL(req.url).searchParams.get("play") && game.published && game.user_id !== user.id) {
    db.prepare("UPDATE community_games SET plays = plays + 1 WHERE id = ?").run(game.id);
    game.plays += 1;
  }
  return { game, ...topFor(communityKey(game.id), user.id) };
});

/** Edit your own game. */
export const PATCH = route<{ id: string }>(({ user, params, body }) => {
  const g = gameFields(body);
  const info = db
    .prepare("UPDATE community_games SET title = ?, description = ?, hue = ?, code = ?, published = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
    .run(g.title, g.description, g.hue, g.code, g.published, id(params.id), user.id);
  if (!info.changes) bad("Зөвхөн өөрийн тоглоомыг засна.", 403);
});

/** Delete your own game; a teacher may take down any game. */
export const DELETE = route<{ id: string }>(({ user, params }) => {
  const gameId = id(params.id);
  const info =
    user.role === "teacher"
      ? db.prepare("DELETE FROM community_games WHERE id = ?").run(gameId)
      : db.prepare("DELETE FROM community_games WHERE id = ? AND user_id = ?").run(gameId, user.id);
  if (!info.changes) bad("Зөвхөн өөрийн тоглоомыг устгана.", 403);
  db.prepare("DELETE FROM game_scores WHERE game = ?").run(communityKey(gameId));
});
