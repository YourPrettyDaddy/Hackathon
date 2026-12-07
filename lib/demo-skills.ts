import "server-only";
import { db } from "./db";

/**
 * Sample SkillBridge data for the demo accounts (see scripts/seed.mjs), keyed by login email.
 * `resetSkillDemo()` puts the «Ур чадвар» page back to exactly this state.
 */
const SAMPLE: Record<string, {
  headline: string;
  skills: [string, 1 | 2 | 3][];
  projects: { title: string; description: string; link?: string; tags: string[]; roles: string[] }[];
}> = {
  "temuulen@demo.mn": {
    headline: "Вэб хөгжүүлэгч болох зорилготой",
    skills: [["JavaScript", 2], ["Python", 2], ["UI дизайн", 1], ["Илтгэх ур чадвар", 3]],
    projects: [{ title: "UFE Hub", description: "СЭЗИС-ийн оюутнуудын нэгдсэн платформ — хакатоны төсөл.", tags: ["nextjs", "хакатон"], roles: ["UI дизайнер", "Тестер"] }],
  },
  "saraa@demo.mn": {
    headline: "Өгөгдлийн шинжилгээ, санхүүгийн загварчлал сонирхдог",
    skills: [["Excel", 3], ["Python", 2], ["SQL", 2], ["Power BI", 1]],
    projects: [
      { title: "Улаанбаатарын түрээсийн үнийн шинжилгээ", description: "Зарын сайтын 2,000 гаруй өгөгдөл дээр үнэ таамаглах загвар.", tags: ["python", "судалгаа"], roles: ["Python хөгжүүлэгч", "Илтгэгч"] },
      { title: "Оюутны төсвийн загвар", description: "Сарын зарлагаа хянах Excel загвар.", tags: ["excel", "санхүү"], roles: [] },
    ],
  },
  "bilguun@demo.mn": {
    headline: "UI/UX дизайнер",
    skills: [["Figma", 3], ["UI дизайн", 3], ["JavaScript", 1], ["Англи хэл", 2]],
    projects: [{ title: "Номын сангийн апп — дизайн", description: "Ном захиалах гар утасны аппын прототип.", link: "https://www.figma.com/", tags: ["figma", "дизайн"], roles: ["Frontend хөгжүүлэгч"] }],
  },
  "nomin@demo.mn": {
    headline: "Маркетинг, контент бүтээгч",
    skills: [["Маркетинг", 2], ["Canva", 3], ["Англи хэл", 3], ["Илтгэх ур чадвар", 2]],
    projects: [],
  },
};

/** The reset is for demos: off in production unless DEMO_RESET=1 is set. */
export const demoResetAllowed = () => process.env.NODE_ENV !== "production" || process.env.DEMO_RESET === "1";

/**
 * Wipe the DEMO accounts' skills, projects, join requests and headlines (real students' data is left alone),
 * then load the sample data for the demo accounts that exist, plus one pending join request so the flow shows up.
 */
export function resetSkillDemo() {
  const ids = new Map<string, number>();
  for (const email of Object.keys(SAMPLE)) {
    const u = db.prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: number } | undefined;
    if (u) ids.set(email, u.id);
  }
  const projectIds = new Map<string, number>();
  db.transaction(() => {
    for (const uid of ids.values()) {
      db.prepare("DELETE FROM project_requests WHERE user_id = ? OR project_id IN (SELECT id FROM projects WHERE user_id = ?)").run(uid, uid);
      for (const t of ["projects", "skills", "skill_profiles"]) db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).run(uid);
    }
    for (const [email, s] of Object.entries(SAMPLE)) {
      const uid = ids.get(email);
      if (!uid) continue;
      db.prepare("INSERT INTO skill_profiles (user_id, headline) VALUES (?, ?)").run(uid, s.headline);
      for (const [name, level] of s.skills) db.prepare("INSERT INTO skills (user_id, name, level) VALUES (?, ?, ?)").run(uid, name, level);
      for (const p of s.projects) {
        const info = db
          .prepare("INSERT INTO projects (user_id, title, description, link, tags, roles) VALUES (?, ?, ?, ?, ?, ?)")
          .run(uid, p.title, p.description, p.link ?? "", JSON.stringify(p.tags), JSON.stringify(p.roles));
        projectIds.set(p.title, Number(info.lastInsertRowid));
      }
    }
    // Номин has asked to join Тэмүүлэн's project, so his card shows a request to answer.
    const nomin = ids.get("nomin@demo.mn");
    const hub = projectIds.get("UFE Hub");
    if (nomin && hub) db.prepare("INSERT INTO project_requests (project_id, user_id, role) VALUES (?, ?, ?)").run(hub, nomin, "UI дизайнер");
  })();
  return { users: ids.size, projects: projectIds.size };
}
