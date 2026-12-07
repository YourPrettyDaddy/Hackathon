import { db } from "@/lib/db";
import { route } from "@/lib/api";
import { gameFields, listCommunity } from "@/lib/games";

/** Student games: published ones, plus your own drafts. */
export const GET = route(({ user }) => ({ games: listCommunity(user.id) }));

/** Make a game: { title, description, hue, code, published }. */
export const POST = route(({ user, body }) => {
  const g = gameFields(body);
  const info = db
    .prepare("INSERT INTO community_games (user_id, title, description, hue, code, published) VALUES (?, ?, ?, ?, ?, ?)")
    .run(user.id, g.title, g.description, g.hue, g.code, g.published);
  return { id: Number(info.lastInsertRowid) };
});
