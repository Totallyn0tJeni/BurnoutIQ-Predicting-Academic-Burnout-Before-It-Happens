import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateBurnout,
  calculateStreak,
  generateInterventions,
  riskLevelFor,
  scoreBreakdown,
  scoreParts,
  summarizeLogs,
  WEIGHTS,
} from "./burnout.ts";

const restfulDay = { hoursStudied: 0, assignmentsDue: 0, sleepHours: 8, moodRating: 10 };
const worstDay = { hoursStudied: 12, assignmentsDue: 10, sleepHours: 4, moodRating: 1 };

test("the weights add up to 1", () => {
  const total = Object.values(WEIGHTS).reduce((sum, w) => sum + w, 0);
  assert.equal(Math.round(total * 1000) / 1000, 1);
});

test("a restful day scores 0 and is Low risk", () => {
  assert.deepEqual(calculateBurnout(restfulDay), { score: 0, risk: "Low" });
});

test("the heaviest day scores close to 100 and is High risk", () => {
  const result = calculateBurnout(worstDay);
  assert.ok(result.score >= 99, `expected at least 99, got ${result.score}`);
  assert.equal(result.risk, "High");
});

test("the score never goes outside 0 to 100", () => {
  const extreme = calculateBurnout({ hoursStudied: 24, assignmentsDue: 50, sleepHours: 0, moodRating: 1 });
  assert.ok(extreme.score <= 100);
  const oversleep = calculateBurnout({ hoursStudied: 0, assignmentsDue: 0, sleepHours: 14, moodRating: 10 });
  assert.equal(oversleep.score, 0);
});

test("each part of the score stays between 0 and 100", () => {
  for (const part of Object.values(scoreParts({ hoursStudied: 30, assignmentsDue: 40, sleepHours: 0, moodRating: 1 }))) {
    assert.ok(part >= 0 && part <= 100);
  }
});

test("less sleep never lowers the score", () => {
  const base = { hoursStudied: 5, assignmentsDue: 3, moodRating: 6 };
  let previous = -1;
  for (const sleepHours of [9, 8, 7, 6, 5, 4, 3]) {
    const { score } = calculateBurnout({ ...base, sleepHours });
    assert.ok(score >= previous, `sleep ${sleepHours} gave ${score}, lower than ${previous}`);
    previous = score;
  }
});

test("a typical busy day matches the formula", () => {
  // workload = (6/12)*50 + (4/10)*50 = 45, sleep = (8-6.5)*25 = 37.5,
  // deadlines = (4/5)*100 = 80, mood = (10-6)*11 = 44
  // 45*0.35 + 37.5*0.25 + 80*0.2 + 44*0.2 = 49.9, which rounds to 50
  assert.deepEqual(
    calculateBurnout({ hoursStudied: 6, assignmentsDue: 4, sleepHours: 6.5, moodRating: 6 }),
    { score: 50, risk: "Moderate" },
  );
});

test("risk levels change above 30 and above 60", () => {
  assert.equal(riskLevelFor(30), "Low");
  assert.equal(riskLevelFor(31), "Moderate");
  assert.equal(riskLevelFor(60), "Moderate");
  assert.equal(riskLevelFor(61), "High");
});

test("suggestions appear only when they apply", () => {
  assert.deepEqual(generateInterventions(10, { sleepHours: 8, hoursStudied: 4 }), []);

  const ids = generateInterventions(75, { sleepHours: 5, hoursStudied: 10 }).map((i) => i.id);
  assert.deepEqual(ids, ["sleep-1", "work-1", "urgent-1"]);
});

test("suggestions make no claims about how much they help", () => {
  const all = generateInterventions(100, { sleepHours: 3, hoursStudied: 12 });
  for (const item of all) {
    assert.equal("impact" in item, false);
    assert.doesNotMatch(item.description, /%|percent/i);
  }
});

test("a streak counts calendar days in a row", () => {
  const today = new Date(2026, 11, 25);
  assert.equal(calculateStreak(["2026-12-25", "2026-12-24", "2026-12-23"], today), 3);
});

test("a streak still counts if the last log was yesterday", () => {
  const today = new Date(2026, 11, 25);
  assert.equal(calculateStreak(["2026-12-24", "2026-12-23"], today), 2);
});

test("a gap of a day ends the streak", () => {
  const today = new Date(2026, 11, 25);
  assert.equal(calculateStreak(["2026-12-25", "2026-12-23", "2026-12-22"], today), 1);
  assert.equal(calculateStreak(["2026-12-20"], today), 0);
});

test("two logs on the same day count once", () => {
  const today = new Date(2026, 11, 25);
  assert.equal(calculateStreak(["2026-12-25", "2026-12-25", "2026-12-24"], today), 2);
});

test("a streak crosses month and year boundaries", () => {
  const today = new Date(2027, 0, 1);
  assert.equal(calculateStreak(["2027-01-01", "2026-12-31", "2026-12-30"], today), 3);
});

test("stats use the names the dashboard reads", () => {
  const today = new Date(2026, 11, 25);
  const stats = summarizeLogs(
    [
      { date: "2026-12-25", burnoutScore: 70, sleepHours: "5", riskLevel: "High" },
      { date: "2026-12-24", burnoutScore: 40, sleepHours: "7", riskLevel: "Moderate" },
      { date: "2026-12-23", burnoutScore: 10, sleepHours: "8.5", riskLevel: "Low" },
    ],
    today,
  );
  assert.deepEqual(stats, {
    currentStreak: 3,
    averageBurnoutScore: 40,
    averageSleep: 6.8,
    totalLogs: 3,
    riskDistribution: { low: 1, moderate: 1, high: 1 },
  });
});

test("stats for no logs are all zero", () => {
  assert.deepEqual(summarizeLogs([]), {
    currentStreak: 0,
    averageBurnoutScore: 0,
    averageSleep: 0,
    totalLogs: 0,
    riskDistribution: { low: 0, moderate: 0, high: 0 },
  });
});

test("the breakdown adds up to the score", () => {
  const day = { hoursStudied: 6, assignmentsDue: 4, sleepHours: 6.5, moodRating: 6 };
  const total = scoreBreakdown(day).reduce((sum, f) => sum + f.points, 0);
  assert.ok(Math.abs(total - calculateBurnout(day).score) <= 0.5, `breakdown ${total} vs score`);
});

test("the breakdown lists the biggest cause first", () => {
  const shortSleep = scoreBreakdown({ hoursStudied: 1, assignmentsDue: 0, sleepHours: 3, moodRating: 9 });
  assert.equal(shortSleep[0].factor, "sleep");
  assert.equal(shortSleep.length, 4);
});

test("a restful day has no points from any part", () => {
  for (const f of scoreBreakdown(restfulDay)) assert.equal(f.points, 0);
});
