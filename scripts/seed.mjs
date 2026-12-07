// Demo data for the hackathon. Run while the dev server is up:  npm run seed
// It talks to the real API, so everything it creates is exactly what the UI would create.
// Chat encryption keys are created the first time each account signs in through the browser.
const BASE = process.env.SEED_URL || "http://localhost:3010";
const PASSWORD = "demo12345"; // demo accounts only

const USERS = [
  { key: "temuulen", username: "А.Тэмүүлэн", studentCode: "B26FA0001", email: "temuulen@demo.mn" },
  { key: "saraa", username: "Ц.Сараа", studentCode: "B26FA0002", email: "saraa@demo.mn" },
  { key: "bilguun", username: "Г.Билгүүн", studentCode: "B26FA0003", email: "bilguun@demo.mn" },
  { key: "nomin", username: "Э.Номин", studentCode: "B26FA0004", email: "nomin@demo.mn" },
  { key: "teacher", username: "Д.Туяа", role: "teacher", email: "bagsh@demo.mn" },
];

const jar = {};
async function call(who, path, method = "GET", body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", ...(jar[who] ? { cookie: jar[who] } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookie = res.headers.get("set-cookie");
  if (cookie) jar[who] = cookie.split(";")[0];
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${data.error ?? ""}`);
  return data;
}

for (const u of USERS) {
  try {
    await call(u.key, "/api/auth/register", "POST", { ...u, password: PASSWORD });
  } catch {
    await call(u.key, "/api/auth/login", "POST", { email: u.email, password: PASSWORD }); // already seeded
  }
}

// Friends: Тэмүүлэн ↔ everyone, plus one pending request for the demo.
for (const other of ["saraa", "bilguun"]) {
  await call("temuulen", "/api/friends", "POST", { code: USERS.find((u) => u.key === other).studentCode }).catch(() => {});
  const { incoming } = await call(other, "/api/friends");
  for (const f of incoming) await call(other, "/api/friends", "PATCH", { id: f.friendship_id });
}
await call("nomin", "/api/friends", "POST", { code: "B26FA0001" }).catch(() => {});

// Timetable for the main demo student.
const CLASSES = [
  { title: "Математик", code: "MAT115", weekday: 1, start: "08:00", end: "09:30", room: "205", teacher: "Д.Туяа", kind: "lecture" },
  { title: "Алгоритмын үндэс", code: "APL121", weekday: 2, start: "09:40", end: "11:10", room: "Лаб 3", kind: "lab" },
  { title: "Бизнесийн үндэс", code: "BUS126", weekday: 3, start: "11:20", end: "12:50", room: "312", kind: "seminar" },
  { title: "Математик", code: "MAT115", weekday: 4, start: "13:20", end: "14:50", room: "207", kind: "seminar" },
  { title: "Философи", code: "PHI101", weekday: 5, start: "09:40", end: "11:10", room: "401", kind: "lecture" },
];
if (!(await call("temuulen", "/api/calendar")).classes.length)
  for (const c of CLASSES) await call("temuulen", "/api/calendar", "POST", { class: c });

// A small school-wide exam schedule, so «Шалгалтаа олох» has something to match.
const year = new Date().getFullYear();
await call("teacher", "/api/calendar", "POST", {
  schedule: [
    { code: "MAT115", name: "Математик", date: `${year}-12-21`, time: "10:00", room: "301" },
    { code: "APL121", name: "Алгоритмын үндэс", date: `${year}-12-22`, time: "13:00", room: "Лаб 3" },
    { code: "BUS126", name: "Бизнесийн үндэс", date: `${year}-12-23`, time: "09:00", room: "Их танхим" },
    { code: "PHI101", name: "Философи", date: `${year}-12-24`, time: "11:00", room: "401" },
    { code: "ECO201", name: "Микро эдийн засаг", date: `${year}-12-21`, time: "14:00", room: "210" },
    { code: "ACC110", name: "Санхүүгийн бүртгэл", date: `${year}-12-25`, time: "10:00", room: "115" },
  ],
});

// Teacher: a class with students, an appointed exam, an announcement that mentions a student.
let { cohorts } = await call("teacher", "/api/cohorts");
if (!cohorts.length) {
  const { id } = await call("teacher", "/api/cohorts", "POST", { action: "create", name: "ISMD 1А — Математик" });
  for (const code of ["B26FA0001", "B26FA0002", "B26FA0003"]) await call("teacher", "/api/cohorts", "POST", { action: "add", cohortId: id, code });
  await call("teacher", "/api/cohorts", "POST", { action: "exam", cohortId: id, title: "MAT115 явцын шалгалт 2", date: `${year}-12-15`, start: "13:20", end: "14:50", location: "207", note: "Уламжлал, интеграл. Тооны машин авчирна." });
  const me = (await call("temuulen", "/api/keys")).id;
  await call("teacher", "/api/feed", "POST", { cohortId: id, mentions: [me], content: "Пүрэв гарагийн семинар дээр бие даалтын сэдвээ хамгаална. Тэмүүлэн эхний илтгэлийг тавина." });
}

// SkillBridge: the sample skills, projects and one join request live in lib/demo-skills.ts;
// the same reset the «Демо сэргээх» button runs loads them, once.
if (!(await call("temuulen", "/api/skills")).me.skills.length) await call("temuulen", "/api/demo/reset", "POST");

// Зөвлөгөө: the teacher and one senior student as mentors, and one request waiting for the teacher.
await call("teacher", "/api/advice", "POST", { action: "profile", subjects: "MAT115 Математик, Статистик, Бие даалтын арга зүй", hours: "Мягмар, Пүрэв 14:00–16:00", room: "305 тоот" });
await call("nomin", "/api/advice", "POST", { action: "profile", subjects: "Англи хэл, Маркетинг, Canva", hours: "Лхагва 16:00–18:00", room: "Номын сан, 3 давхар" });
const advice = await call("temuulen", "/api/advice");
if (!advice.mine.length) {
  const teacherId = advice.mentors.find((m) => m.role === "teacher")?.id;
  const soon = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  if (teacherId)
    await call("temuulen", "/api/advice", "POST", { action: "request", mentorId: teacherId, course: "MAT115 Математик", date: soon, start: "14:30", topic: "Интегралын бодлогууд ойлгомжгүй байна, явцын шалгалтын өмнө асуумаар байна." });
}

// Community: example departments (names are demo data — replace with the real ones). Posts are [author, text].
const DEPARTMENTS = [
  { name: "Мэдээллийн технологийн тэнхим", short: "МТ", hue: 222, post_mode: "open", description: "Мэдээллийн систем, програм хангамж, өгөгдлийн шинжилгээ.",
    posts: [
      ["teacher", "Энэ улирлын бие даалтын хамгаалалт 12-р сарын 20-нд 3-р байрны 305 тоот өрөөнд болно."],
      ["saraa", "Өгөгдлийн сангийн хичээлийн ER диаграмыг хэн ямар хэрэгслээр зурж байна? Би draw.io ашиглаж байна."],
      ["bilguun", "Хакатоны багт frontend хийх хүн хайж байна. React мэддэг бол бичээрэй!"],
    ] },
  { name: "Нягтлан бодох бүртгэлийн тэнхим", short: "НББ", hue: 152, post_mode: "open", description: "Санхүүгийн болон удирдлагын бүртгэл, аудит, татвар.",
    posts: [["saraa", "Татварын хичээлийн дасгалын хариуг хамтдаа шалгах хүн байна уу?"]] },
  { name: "Санхүүгийн тэнхим", short: "САН", hue: 28, post_mode: "open", description: "Корпорацийн санхүү, банк, хөрөнгө оруулалт, даатгал.", posts: [] },
  { name: "Эдийн засгийн тэнхим", short: "ЭЗ", hue: 262, post_mode: "approved", description: "Тэнхимийн албан зарлал, хуваарь, тэтгэлгийн мэдээ. Багш нар болон зөвшөөрөгдсөн хүмүүс бичнэ.",
    posts: [["teacher", "Эконометрикийн семинар энэ баасан гарагт 15:00 цагт 2-р байрны 210 тоотод болно."]] },
  { name: "Маркетинг, менежментийн тэнхим", short: "ММ", hue: 340, post_mode: "open", description: "Маркетинг, бизнесийн удирдлага, хүний нөөц.", posts: [] },
];
const existing = (await call("teacher", "/api/community")).departments;
for (const d of DEPARTMENTS) {
  const found = existing.find((e) => e.name === d.name);
  if (found?.posts) continue;
  const deptId = found?.id ?? (await call("teacher", "/api/community", "POST", d)).id;
  if (found) await call("teacher", `/api/community/departments/${deptId}`, "PATCH", { ...d, hue: found.hue });
  for (const [who, content] of d.posts) await call(who, "/api/feed", "POST", { departmentId: deptId, content });
  if (d.post_mode === "approved") await call("nomin", `/api/community/departments/${deptId}`, "POST", { action: "ask" }); // a pending request for the demo
}

// Feed.
if ((await call("temuulen", "/api/feed")).posts.length < 3) {
  await call("saraa", "/api/feed", "POST", { content: "Номын сангийн 3 давхарт MAT115-ын шалгалтын бэлтгэл хийж байна. Нэгдэх хүн байна уу?" });
  await call("bilguun", "/api/feed", "POST", { content: "Бие даалтын ЭША форматыг «Баримт бичиг» цэснээс шууд бичээд Word-оор татчихлаа. Захын зай, хуудасны дугаар өөрөө тохирчихдог юм байна." });
  await call("temuulen", "/api/feed", "POST", { content: "Хакатон эхэллээ! Манай баг UFE Hub-ийг хийж байна." });
  const { posts } = await call("temuulen", "/api/feed");
  const first = posts.find((p) => p.author.username === "Ц.Сараа");
  if (first) {
    await call("temuulen", "/api/feed/" + first.id, "POST", { reaction: "idea" });
    await call("bilguun", "/api/feed/" + first.id, "POST", { reaction: "like" });
    await call("bilguun", "/api/feed/" + first.id, "POST", { comment: "Би 15 минутын дараа очлоо." });
  }
}

console.log(`Seeded ${BASE}\n\nDemo accounts (password: ${PASSWORD}):`);
for (const u of USERS) console.log(`  ${u.role === "teacher" ? "Багш  " : "Оюутан"}  ${u.username.padEnd(12)} ${u.email.padEnd(18)} ${u.studentCode ?? ""}`);
