// Trains the model on your own BurnoutIQ logs and checks whether it predicts
// your "how drained do you feel" rating better than the hand-written score.
//
// Start the app first (npm run dev), then run: npm run research:my-logs
// To read from another address: npm run research:my-logs -- http://localhost:3000

import { calculateBurnout } from "../server/burnout.ts";
import { correlation, crossValidate, featureEffects, fitRidge, type Dataset } from "../server/model.ts";

const MINIMUM_LOGS = 30;
const baseUrl = process.argv[2] ?? "http://localhost:5000";

interface Log {
  hoursStudied: string | number;
  assignmentsDue: number;
  sleepHours: string | number;
  moodRating: number;
  extracurricularHours: string | number;
  drainedRating: number | null;
}

async function main() {
  const response = await fetch(`${baseUrl}/api/logs`);
  if (!response.ok) {
    console.error(`Couldn't read logs from ${baseUrl}. Is the app running?`);
    process.exit(1);
  }
  const logs = ((await response.json()) as Log[]).filter((l) => l.drainedRating != null);

  if (logs.length < MINIMUM_LOGS) {
    console.log(
      `You have ${logs.length} logs with a "how drained" rating. Keep logging: ` +
        `the model needs at least ${MINIMUM_LOGS} before its result means anything.`,
    );
    process.exit(0);
  }

  const inputs = logs.map((l) => ({
    hoursStudied: Number(l.hoursStudied),
    assignmentsDue: l.assignmentsDue,
    sleepHours: Number(l.sleepHours),
    moodRating: l.moodRating,
  }));

  const data: Dataset = {
    features: ["hours studied", "assignments due", "sleep hours", "mood", "extracurricular hours"],
    rows: logs.map((l, i) => [
      inputs[i].hoursStudied,
      inputs[i].assignmentsDue,
      inputs[i].sleepHours,
      inputs[i].moodRating,
      Number(l.extracurricularHours),
    ]),
    targets: logs.map((l) => l.drainedRating as number),
  };

  const result = crossValidate(data, 5);
  const formulaLink = correlation(inputs.map((d) => calculateBurnout(d).score), data.targets);

  console.log(`Logs used: ${result.rows}`);
  console.log(`Hand-written score's link to how drained you felt: ${formulaLink.toFixed(2)}`);
  console.log(`Model's link on logs it hadn't seen: ${result.correlation.toFixed(2)}`);
  console.log(`Model's average miss: ${result.modelError.toFixed(2)} (always guessing your average misses by ${result.guessAverageError.toFixed(2)})`);
  console.log(
    result.correlation > formulaLink
      ? "The model beats the hand-written score on your data."
      : "The hand-written score still does as well or better, so keep it for now.",
  );
  console.log("What moves your rating most (on a standard scale):");
  for (const { feature, weight } of featureEffects(fitRidge(data))) {
    console.log(`  ${feature}: ${weight >= 0 ? "+" : ""}${weight.toFixed(2)}`);
  }
}

main();
