// Node resolve hook for running app modules in local scripts:
// - Next's virtual "server-only" package → empty module
// - extension-less relative imports ("./db") → "./db.ts"
import { register } from "node:module";
register(
  "data:text/javascript," +
    encodeURIComponent(`
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
export async function resolve(s, c, n) {
  if (s === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
  if ((s.startsWith("./") || s.startsWith("../")) && !/\\.[a-z]+$/.test(s) && c.parentURL) {
    const u = new URL(s + ".ts", c.parentURL);
    if (existsSync(fileURLToPath(u))) return { url: u.href, shortCircuit: true };
  }
  return n(s, c);
}`)
);
