import { mean } from './mean.js';
import { mulberry32 } from './mulberry32.js';

const RESAMPLES = 10_000;

/**
 * The difference `mean(first) - mean(second)` with a percentile bootstrap 95 % interval, each
 * group resampled on its own. An empty group gives NaN.
 */
export function bootstrapInterval(
  first: readonly number[],
  second: readonly number[],
  seed: number,
) {
  if (first.length === 0 || second.length === 0) {
    return { difference: Number.NaN, low: Number.NaN, high: Number.NaN };
  }
  const random = mulberry32(seed);
  function resample(values: readonly number[]) {
    let sum = 0;
    for (let index = 0; index < values.length; index += 1) {
      sum += values[Math.floor(random() * values.length)] ?? 0;
    }
    return sum / values.length;
  }
  const differences = Array.from(
    { length: RESAMPLES },
    () => resample(first) - resample(second),
  ).sort((left, right) => left - right);
  return {
    difference: mean(first) - mean(second),
    low: differences[Math.floor(RESAMPLES * 0.025)] ?? Number.NaN,
    high: differences[Math.ceil(RESAMPLES * 0.975) - 1] ?? Number.NaN,
  };
}
