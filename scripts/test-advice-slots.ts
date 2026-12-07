// Run: node scripts/test-advice-slots.ts
import assert from "node:assert/strict";
import { dayLabel, makeSlots } from "../lib/advice-slots.ts";

const today = "2026-12-07";
const s = makeSlots({ date: "2026-12-08", from: "14:00", to: "16:00", length: 30, weeks: 1 }, today);
assert.ok(Array.isArray(s));
assert.deepEqual(s.map((x) => `${x.start}-${x.end}`), ["14:00-14:30", "14:30-15:00", "15:00-15:30", "15:30-16:00"]);

const w = makeSlots({ date: "2026-12-08", from: "14:00", to: "15:00", length: 45, weeks: 3 }, today);
assert.ok(Array.isArray(w));
assert.deepEqual(w.map((x) => `${x.date} ${x.start}`), ["2026-12-08 14:00", "2026-12-15 14:00", "2026-12-22 14:00"], "45 min fits once per hour, weekly ×3");

assert.match(String(makeSlots({ date: "2026-12-01", from: "14:00", to: "15:00", length: 30, weeks: 1 }, today)), /Өнөөдрөөс/);
assert.match(String(makeSlots({ date: "2026-12-08", from: "15:00", to: "14:00", length: 30, weeks: 1 }, today)), /Дуусах/);
assert.match(String(makeSlots({ date: "2026-12-08", from: "14:00", to: "14:15", length: 30, weeks: 1 }, today)), /багтахгүй/);
assert.match(String(makeSlots({ date: "2026-12-08", from: "14:00", to: "15:00", length: 25, weeks: 1 }, today)), /хугацааг/);
assert.match(String(makeSlots({ date: "2026-12-08", from: "08:00", to: "20:00", length: 20, weeks: 8 }, today)), /олон/, "cap on slots per call");
assert.equal(dayLabel("2026-12-08"), "12/08 Мягмар");
console.log("advice-slots: all assertions passed");
