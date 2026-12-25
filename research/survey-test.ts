// Tests whether sleep, study hours, workload and mood predict how stressed
// students say they are, using a public survey of 300 university students.
//
// Run it with: npm run research:survey

import fs from "node:fs";
import path from "node:path";
import { crossValidate, featureEffects, fitRidge, type Dataset } from "../server/model.ts";

const file = path.join(import.meta.dirname, "data", "academic-stress-sleep-survey.csv");
const [header, ...lines] = fs.readFileSync(file, "utf-8").replace(/^\uFEFF/, "").trim().split(/\r?\n/);
const columns = header.split(",");
const records = lines.map((line) => {
  const values = line.split(",");
  return Object.fromEntries(columns.map((c, i) => [c, values[i].trim()]));
});

// The survey gives ranges, so each range becomes its middle value.
const sleepHours: Record<string, number> = { "<5 hrs": 4.5, "5-6 hrs": 5.5, "7-8 hrs": 7.5, ">8 hrs": 8.5 };
const studyHours: Record<string, number> = { "<1 hrs": 0.5, "1-2 hrs": 1.5, "2-3 hrs": 2.5, "3-4 hrs": 3.5, ">4 hrs": 4.5 };
const howOften: Record<string, number> = { Never: 1, Rarely: 2, Sometimes: 3, Often: 4, Always: 5 };

function lookup(table: Record<string, number>, value: string, column: string): number {
  if (!(value in table)) throw new Error(`Unexpected ${column} value: ${value}`);
  return table[value];
}

const data: Dataset = {
  // Closest matches to BurnoutIQ's inputs. The survey has no mood question,
  // so its depression rating (1 to 5) stands in for low mood.
  features: ["sleep hours", "study hours", "overwhelmed by workload", "depression rating"],
  rows: records.map((r) => [
    lookup(sleepHours, r.Average_sleep_duration_per_night, "sleep"),
    lookup(studyHours, r.Hours_spent_daily_on_academic_activities, "study"),
    lookup(howOften, r.Overwhelmed_by_academic_workload, "workload"),
    Number(r.Depression_level),
  ]),
  targets: records.map((r) => Number(r.Current_stress_level)), // 1 to 5
};

const result = crossValidate(data, 5);
const model = fitRidge(data);

console.log(`Students: ${result.rows}`);
console.log(`Correlation between predicted and real stress (0 means no link, 1 means perfect): ${result.correlation.toFixed(2)}`);
console.log(`Average miss of the model, on a 1 to 5 scale: ${result.modelError.toFixed(2)}`);
console.log(`Average miss if you always guess the average: ${result.guessAverageError.toFixed(2)}`);
console.log("Effect of each input (on a standard scale):");
for (const { feature, weight } of featureEffects(model)) {
  console.log(`  ${feature}: ${weight >= 0 ? "+" : ""}${weight.toFixed(2)}`);
}
