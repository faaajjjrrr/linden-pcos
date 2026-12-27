/**
 * Pure, deterministic non-parametric statistics for ordinal health logs (0-3, 1-5).
 * No black-box AI and no normality assumptions.
 */

export interface GroupTestResult {
  meanA: number;
  meanB: number;
  delta: number; // meanA - meanB
  uStat: number;
  zScore: number;
  pValue: number; // two-sided normal approximation with tie & continuity correction
  rankBiserialR: number; // effect size in [-1, 1]
  nA: number;
  nB: number;
}

export interface CorrelationResult {
  rho: number; // Spearman rank correlation in [-1, 1]
  pValue: number; // two-sided t-approximation
  n: number;
}

function assignAverageRanks(values: number[]): { ranks: number[]; tieSum: number } {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let tieSum = 0;

  let start = 0;
  while (start < indexed.length) {
    let end = start + 1;
    while (end < indexed.length && indexed[end].v === indexed[start].v) {
      end += 1;
    }
    const count = end - start;
    const avgRank = (start + 1 + end) / 2;
    for (let k = start; k < end; k += 1) {
      ranks[indexed[k].i] = avgRank;
    }
    if (count > 1) {
      tieSum += count * count * count - count;
    }
    start = end;
  }

  return { ranks, tieSum };
}

// Complementary error function approximation (Abramowitz & Stegun 7.1.26, max err ~1.5e-7)
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 +
                            t *
                              (-1.13520398 +
                                t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}

export function normalTwoSidedP(z: number): number {
  return Math.min(1, Math.max(0, erfc(Math.abs(z) / Math.SQRT2)));
}

export function mean(vals: number[]): number {
  if (vals.length === 0) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

/**
 * Two-sided Mann-Whitney U test comparing groupA vs groupB.
 * Appropriate for skewed/ordinal symptom ratings (0..3, 1..5).
 */
export function mannWhitneyU(groupA: number[], groupB: number[]): GroupTestResult | null {
  const nA = groupA.length;
  const nB = groupB.length;
  if (nA < 4 || nB < 4) return null;

  const combined = [...groupA, ...groupB];
  const N = nA + nB;
  const { ranks, tieSum } = assignAverageRanks(combined);

  let rankSumA = 0;
  for (let i = 0; i < nA; i += 1) {
    rankSumA += ranks[i];
  }

  const uA = rankSumA - (nA * (nA + 1)) / 2;
  const meanU = (nA * nB) / 2;
  const tieTerm = N > 1 ? tieSum / (N * (N - 1)) : 0;
  const varianceU = ((nA * nB) / 12) * Math.max(0, N + 1 - tieTerm);

  const mA = mean(groupA);
  const mB = mean(groupB);
  const delta = mA - mB;

  if (varianceU <= 1e-12) {
    return {
      meanA: mA,
      meanB: mB,
      delta,
      uStat: uA,
      zScore: 0,
      pValue: 1,
      rankBiserialR: 0,
      nA,
      nB,
    };
  }

  // Continuity correction of 0.5 toward zero
  const rawDiff = uA - meanU;
  const corrected = Math.abs(rawDiff) > 0.5 ? rawDiff - Math.sign(rawDiff) * 0.5 : 0;
  const zScore = corrected / Math.sqrt(varianceU);
  const pValue = normalTwoSidedP(zScore);
  const rankBiserialR = (2 * uA) / (nA * nB) - 1;

  return {
    meanA: mA,
    meanB: mB,
    delta,
    uStat: uA,
    zScore,
    pValue,
    rankBiserialR,
    nA,
    nB,
  };
}

/**
 * Spearman rank correlation with average ties.
 */
export function spearmanCorrelation(x: number[], y: number[]): CorrelationResult | null {
  const n = Math.min(x.length, y.length);
  if (n < 8) return null;

  const rx = assignAverageRanks(x.slice(0, n)).ranks;
  const ry = assignAverageRanks(y.slice(0, n)).ranks;
  const mx = mean(rx);
  const my = mean(ry);

  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i += 1) {
    const a = rx[i] - mx;
    const b = ry[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }

  const denom = Math.sqrt(dx * dy);
  if (denom <= 1e-12) return { rho: 0, pValue: 1, n };

  const rho = Math.max(-1, Math.min(1, num / denom));
  if (Math.abs(rho) >= 0.9999) return { rho, pValue: 0.0001, n };

  // Large-sample normal approximation for t = rho * sqrt((n-2)/(1-rho^2))
  const t = rho * Math.sqrt((n - 2) / Math.max(1e-9, 1 - rho * rho));
  const pValue = normalTwoSidedP(t);
  return { rho, pValue, n };
}

export function formatPValue(p: number): string {
  if (p < 0.001) return 'p < 0.001';
  if (p < 0.01) return 'p < 0.01';
  if (p < 0.05) return `p = ${p.toFixed(3)}`;
  return `p = ${p.toFixed(2)}`;
}

export function formatQValue(q: number): string {
  if (q < 0.001) return 'q < 0.001';
  if (q < 0.01) return 'q < 0.01';
  if (q < 0.1) return `q = ${q.toFixed(3)}`;
  return `q = ${q.toFixed(2)}`;
}

/**
 * Benjamini-Hochberg False Discovery Rate (FDR) adjustment.
 * Returns adjusted q-values aligned to the input order of raw p-values.
 */
export function benjaminiHochberg(pValues: number[]): number[] {
  const m = pValues.length;
  if (m === 0) return [];
  const indexed = pValues
    .map((p, idx) => ({ p: Math.min(1, Math.max(0, p)), idx }))
    .sort((a, b) => a.p - b.p);

  const qSorted = new Array<number>(m);
  let minSoFar = 1;
  for (let i = m - 1; i >= 0; i -= 1) {
    const rank = i + 1;
    const rawQ = (indexed[i].p * m) / rank;
    minSoFar = Math.min(minSoFar, rawQ);
    qSorted[i] = Math.min(1, Math.max(0, minSoFar));
  }

  const out = new Array<number>(m);
  for (let i = 0; i < m; i += 1) {
    out[indexed[i].idx] = qSorted[i];
  }
  return out;
}

export interface RidgeResult {
  weights: { feature: string; beta: number }[]; // standardized beta weights
  r2: number;
  n: number;
}

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const k = A.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < k; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < k; r += 1) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-10) return null;
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const div = M[col][col];
    for (let j = col; j <= k; j += 1) M[col][j] /= div;
    for (let r = 0; r < k; r += 1) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= k; j += 1) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }
  return M.map((row) => row[k]);
}

/**
 * Standardized multivariable Ridge regression: solves (X^T X + lambda * I) beta = X^T y.
 * Adjusts simultaneously for overlapping habits (sleep, stress, movement, meals, etc.).
 */
export function fitRidgeRegression(
  featureNames: string[],
  X: number[][],
  y: number[],
  lambda: number = 4.0,
): RidgeResult | null {
  const n = X.length;
  const k = featureNames.length;
  if (n < Math.max(18, k * 4) || k === 0 || y.length !== n) return null;

  const yMean = mean(y);
  const ySd = Math.sqrt(mean(y.map((v) => (v - yMean) ** 2)));
  if (ySd < 1e-8) return null;
  const yStd = y.map((v) => (v - yMean) / ySd);

  const XStd: number[][] = Array.from({ length: n }, () => new Array<number>(k).fill(0));
  const activeCols: number[] = [];

  for (let j = 0; j < k; j += 1) {
    const col = X.map((row) => row[j]);
    const mu = mean(col);
    const sd = Math.sqrt(mean(col.map((v) => (v - mu) ** 2)));
    if (sd < 1e-8) continue;
    activeCols.push(j);
    for (let i = 0; i < n; i += 1) {
      XStd[i][j] = (col[i] - mu) / sd;
    }
  }

  const m = activeCols.length;
  if (m === 0) return null;

  const XtX: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));
  const Xty: number[] = new Array<number>(m).fill(0);

  for (let a = 0; a < m; a += 1) {
    const ja = activeCols[a];
    for (let i = 0; i < n; i += 1) {
      Xty[a] += XStd[i][ja] * yStd[i];
    }
    for (let b = 0; b < m; b += 1) {
      const jb = activeCols[b];
      let sum = 0;
      for (let i = 0; i < n; i += 1) {
        sum += XStd[i][ja] * XStd[i][jb];
      }
      XtX[a][b] = sum + (a === b ? lambda : 0);
    }
  }

  const betas = solveLinearSystem(XtX, Xty);
  if (!betas) return null;

  let ssRes = 0;
  for (let i = 0; i < n; i += 1) {
    let pred = 0;
    for (let a = 0; a < m; a += 1) {
      pred += XStd[i][activeCols[a]] * betas[a];
    }
    ssRes += (yStd[i] - pred) ** 2;
  }
  const r2 = Math.max(0, Math.min(1, 1 - ssRes / n));

  const weights = activeCols
    .map((colIdx, a) => ({
      feature: featureNames[colIdx],
      beta: Number(betas[a].toFixed(2)),
    }))
    .sort((a, b) => Math.abs(b.beta) - Math.abs(a.beta));

  return { weights, r2: Number(r2.toFixed(2)), n };
}

