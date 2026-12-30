const Z_95 = 1.959964;

/** The Wilson 95 % interval of a pass rate. */
export function wilsonInterval(successes: number, total: number) {
  if (total === 0) {
    return { rate: Number.NaN, low: Number.NaN, high: Number.NaN };
  }
  const rate = successes / total;
  const spread = (Z_95 * Z_95) / total;
  const center = (rate + spread / 2) / (1 + spread);
  const margin =
    (Z_95 * Math.sqrt((rate * (1 - rate)) / total + spread / (4 * total))) / (1 + spread);
  return { rate, low: Math.max(0, center - margin), high: Math.min(1, center + margin) };
}
