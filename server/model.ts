// A small linear regression model, written by hand so the project needs no
// machine learning packages. It is used to test whether the daily inputs can
// predict how drained a student feels (see research/).
//
// "Ridge" regression: ordinary least squares plus a small penalty on large
// weights, which keeps the model steady when there are only a few rows.

export interface Dataset {
  features: string[];
  rows: number[][]; // one row per log, one column per feature
  targets: number[];
}

export interface LinearModel {
  features: string[];
  means: number[];
  scales: number[];
  weights: number[]; // one per feature, on the standardized scale
  intercept: number;
}

function mean(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function standardDeviation(values: number[]): number {
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, v) => sum + (v - m) ** 2, 0) / values.length);
}

/** Solves the square system a · x = b by Gaussian elimination. */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r++) {
      if (r === col || m[col][col] === 0) continue;
      const factor = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= factor * m[col][c];
    }
  }
  return m.map((row, i) => (row[i] === 0 ? 0 : row[n] / row[i]));
}

export function fitRidge(data: Dataset, penalty = 1): LinearModel {
  const k = data.features.length;
  const columns = data.features.map((_, j) => data.rows.map((r) => r[j]));
  const means = columns.map(mean);
  const scales = columns.map((c) => standardDeviation(c) || 1);
  const z = data.rows.map((r) => r.map((v, j) => (v - means[j]) / scales[j]));
  const intercept = mean(data.targets);
  const centred = data.targets.map((t) => t - intercept);

  // (Zᵀ Z + penalty · I) w = Zᵀ y
  const zz = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) =>
      z.reduce((sum, row) => sum + row[i] * row[j], 0) + (i === j ? penalty : 0),
    ),
  );
  const zy = Array.from({ length: k }, (_, i) => z.reduce((sum, row, n) => sum + row[i] * centred[n], 0));

  return { features: data.features, means, scales, weights: solve(zz, zy), intercept };
}

export function predict(model: LinearModel, row: number[]): number {
  return row.reduce(
    (sum, v, j) => sum + ((v - model.means[j]) / model.scales[j]) * model.weights[j],
    model.intercept,
  );
}

export function correlation(a: number[], b: number[]): number {
  const ma = mean(a);
  const mb = mean(b);
  const sa = standardDeviation(a);
  const sb = standardDeviation(b);
  if (sa === 0 || sb === 0) return 0;
  return a.reduce((sum, v, i) => sum + (v - ma) * (b[i] - mb), 0) / a.length / sa / sb;
}

export function meanAbsoluteError(predicted: number[], actual: number[]): number {
  return mean(predicted.map((p, i) => Math.abs(p - actual[i])));
}

export interface Evaluation {
  rows: number;
  /** Correlation between held-out predictions and the real answers (0 means no link). */
  correlation: number;
  /** Average size of the model's miss on held-out rows. */
  modelError: number;
  /** Average miss if you always guess the average answer. */
  guessAverageError: number;
}

/**
 * K-fold cross-validation: train on most rows, predict the rows left out,
 * repeat until every row has been predicted once. This shows how well the
 * model does on data it hasn't seen.
 */
export function crossValidate(data: Dataset, folds = 5, penalty = 1): Evaluation {
  const n = data.rows.length;
  const predictions = new Array<number>(n);
  const guesses = new Array<number>(n);
  for (let f = 0; f < folds; f++) {
    const test = new Set<number>();
    for (let i = f; i < n; i += folds) test.add(i);
    const train: Dataset = {
      features: data.features,
      rows: data.rows.filter((_, i) => !test.has(i)),
      targets: data.targets.filter((_, i) => !test.has(i)),
    };
    const model = fitRidge(train, penalty);
    const average = mean(train.targets);
    for (const i of Array.from(test)) {
      predictions[i] = predict(model, data.rows[i]);
      guesses[i] = average;
    }
  }
  return {
    rows: n,
    correlation: correlation(predictions, data.targets),
    modelError: meanAbsoluteError(predictions, data.targets),
    guessAverageError: meanAbsoluteError(guesses, data.targets),
  };
}

/** How much each feature moves the prediction, largest first. */
export function featureEffects(model: LinearModel) {
  return model.features
    .map((feature, j) => ({ feature, weight: model.weights[j] }))
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
}
