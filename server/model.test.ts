import { test } from "node:test";
import assert from "node:assert/strict";
import { correlation, crossValidate, fitRidge, predict, type Dataset } from "./model.ts";

function makeData(noise: (i: number) => number): Dataset {
  const rows: number[][] = [];
  const targets: number[] = [];
  for (let i = 0; i < 120; i++) {
    const sleep = 4 + (i % 6);
    const study = (i * 7) % 11;
    rows.push([sleep, study]);
    targets.push(10 - sleep + 0.5 * study + noise(i));
  }
  return { features: ["sleep", "study"], rows, targets };
}

test("the model recovers a simple rule", () => {
  const model = fitRidge(makeData(() => 0), 0);
  assert.ok(Math.abs(predict(model, [6, 4]) - 6) < 1e-6);
});

test("cross-validation finds a real link", () => {
  const result = crossValidate(makeData((i) => ((i * 13) % 5) / 10));
  assert.ok(result.correlation > 0.9, `correlation ${result.correlation}`);
  assert.ok(result.modelError < result.guessAverageError);
});

test("cross-validation finds no link in noise", () => {
  const rows: number[][] = [];
  const targets: number[] = [];
  for (let i = 0; i < 200; i++) {
    rows.push([(i * 37) % 17, (i * 11) % 13]);
    targets.push((i * 29) % 7); // unrelated to the inputs
  }
  const result = crossValidate({ features: ["a", "b"], rows, targets });
  assert.ok(Math.abs(result.correlation) < 0.3, `correlation ${result.correlation}`);
});

test("correlation of a list with itself is 1", () => {
  assert.ok(Math.abs(correlation([1, 2, 3, 4], [1, 2, 3, 4]) - 1) < 1e-9);
});
