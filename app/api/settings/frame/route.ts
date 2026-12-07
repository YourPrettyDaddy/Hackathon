import { db } from "@/lib/db";
import { bad, route } from "@/lib/api";
import { isFrame } from "@/lib/frames";

/** Choose the decorative frame around your avatar: { frame: "<id>" }, or "" for none. */
export const PATCH = route(({ user, body }) => {
  const frame = body.frame === "" ? "" : isFrame(body.frame) ? body.frame : bad("Ийм хүрээ алга.");
  db.prepare("UPDATE users SET avatar_frame = ? WHERE id = ?").run(frame, user.id);
  return { frame };
});
