// Burnout scoring, suggestions and statistics.
//
// Everything in this file is a plain function with no database or network
// access, so it can be tested on its own (see burnout.test.ts).
//
// The weights below were chosen by hand when the project was built. They have
// not been checked against real student data yet, so the score is a rough
// guide, not a measured prediction.

export interface DailyInputs {
  hoursStudied: number;
  assignmentsDue: number;
  sleepHours: number;
  moodRating: number; // 1 (very low) to 10 (very good)
}

export type RiskLevel = "Low" | "Moderate" | "High";

export interface BurnoutResult {
  score: number; // 0 to 100
  risk: RiskLevel;
}

export interface Intervention {
  id: string;
  title: string;
  description: string;
  type: "sleep" | "workload" | "mood" | "general";
}

export const WEIGHTS = {
  workload: 0.35,
  sleep: 0.25,
  deadlines: 0.2,
  mood: 0.2,
} as const;

export const RISK_THRESHOLDS = {
  moderate: 30, // a score above this is Moderate
  high: 60, // a score above this is High
} as const;

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

export function riskLevelFor(score: number): RiskLevel {
  if (score > RISK_THRESHOLDS.high) return "High";
  if (score > RISK_THRESHOLDS.moderate) return "Moderate";
  return "Low";
}

/** Each part of the score on a 0 to 100 scale, before weighting. */
export function scoreParts(data: DailyInputs) {
  return {
    // 12 study hours or 10 assignments each fill half of the workload part.
    workload: clamp((data.hoursStudied / 12) * 50 + (data.assignmentsDue / 10) * 50),
    // 8 hours of sleep adds nothing; 4 hours or less fills this part.
    sleep: clamp((8 - data.sleepHours) * 25),
    // 5 or more assignments due fills this part.
    deadlines: clamp((data.assignmentsDue / 5) * 100),
    // A mood of 10 adds nothing; each point lower adds 11.
    mood: clamp((10 - data.moodRating) * 11),
  };
}

export function calculateBurnout(data: DailyInputs): BurnoutResult {
  const parts = scoreParts(data);
  const score = Math.round(
    clamp(
      parts.workload * WEIGHTS.workload +
        parts.sleep * WEIGHTS.sleep +
        parts.deadlines * WEIGHTS.deadlines +
        parts.mood * WEIGHTS.mood,
    ),
  );
  return { score, risk: riskLevelFor(score) };
}

export interface ScoreFactor {
  factor: "workload" | "sleep" | "deadlines" | "mood";
  label: string;
  points: number; // how many of the score's points this part adds
}

const FACTOR_LABELS: Record<ScoreFactor["factor"], string> = {
  workload: "Study hours and assignments",
  sleep: "Lack of sleep",
  deadlines: "Assignments due",
  mood: "Low mood",
};

/**
 * Splits a score into what each input added, largest first, so the app can
 * show what pushed the score up. The points add up to the score, give or take
 * rounding.
 */
export function scoreBreakdown(data: DailyInputs): ScoreFactor[] {
  const parts = scoreParts(data);
  return (Object.keys(WEIGHTS) as Array<ScoreFactor["factor"]>)
    .map((factor) => ({
      factor,
      label: FACTOR_LABELS[factor],
      points: Math.round(parts[factor] * WEIGHTS[factor] * 10) / 10,
    }))
    .sort((a, b) => b.points - a.points);
}

/**
 * Suggestions for the latest log. They are general study and sleep habits,
 * so they make no claim about how much they lower the score.
 */
export function generateInterventions(
  score: number,
  data: Pick<DailyInputs, "sleepHours" | "hoursStudied">,
): Intervention[] {
  const interventions: Intervention[] = [];

  if (data.sleepHours < 6) {
    interventions.push({
      id: "sleep-1",
      title: "Protect your sleep",
      description:
        "You slept less than 6 hours. Try going to bed 45 minutes earlier tonight.",
      type: "sleep",
    });
  }

  if (data.hoursStudied > 8) {
    interventions.push({
      id: "work-1",
      title: "Take planned breaks",
      description:
        "You studied more than 8 hours. Try short breaks, such as 25 minutes of work and then 5 minutes off.",
      type: "workload",
    });
  }

  if (score > RISK_THRESHOLDS.high) {
    interventions.push({
      id: "urgent-1",
      title: "High burnout risk",
      description:
        "Your score is in the high range. Consider dropping one non-essential activity this week.",
      type: "general",
    });
  }

  return interventions;
}

/** Turns a date or a "YYYY-MM-DD" string into a "YYYY-MM-DD" day key. */
export function toDayKey(value: string | Date): string {
  if (typeof value === "string") return value.slice(0, 10);
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function previousDay(dayKey: string): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/**
 * Number of calendar days in a row with at least one log, counting back from
 * today. A streak still counts if the last log was yesterday, so it doesn't
 * reset before the student has had a chance to log today.
 */
export function calculateStreak(dates: Array<string | Date>, today: Date = new Date()): number {
  const days = new Set(dates.map(toDayKey));
  let day = toDayKey(today);
  if (!days.has(day)) day = previousDay(day);

  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day = previousDay(day);
  }
  return streak;
}

export interface LogForStats {
  date: string | Date;
  burnoutScore: number;
  sleepHours: number | string;
  riskLevel: string;
}

export interface Stats {
  currentStreak: number;
  averageBurnoutScore: number;
  averageSleep: number;
  totalLogs: number;
  riskDistribution: { low: number; moderate: number; high: number };
}

export function summarizeLogs(logs: LogForStats[], today: Date = new Date()): Stats {
  if (logs.length === 0) {
    return {
      currentStreak: 0,
      averageBurnoutScore: 0,
      averageSleep: 0,
      totalLogs: 0,
      riskDistribution: { low: 0, moderate: 0, high: 0 },
    };
  }

  const total = logs.length;
  const averageBurnoutScore = logs.reduce((sum, l) => sum + l.burnoutScore, 0) / total;
  const averageSleep = logs.reduce((sum, l) => sum + Number(l.sleepHours), 0) / total;

  return {
    currentStreak: calculateStreak(logs.map((l) => l.date), today),
    averageBurnoutScore: Math.round(averageBurnoutScore),
    averageSleep: Number(averageSleep.toFixed(1)),
    totalLogs: total,
    riskDistribution: {
      low: logs.filter((l) => l.riskLevel === "Low").length,
      moderate: logs.filter((l) => l.riskLevel === "Moderate").length,
      high: logs.filter((l) => l.riskLevel === "High").length,
    },
  };
}
