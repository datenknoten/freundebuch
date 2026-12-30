import { mean } from './mean.js';
import type { RunRecord } from './run-record.js';

/** The thresholds by which removing text has to hurt for the text to stay. */
export const EARNS_PLACE = {
  violationRise: 0.5,
  passRateDrop: 0.33,
  verificationRateDrop: 0.33,
};

function rates(records: readonly RunRecord[]) {
  return {
    violations: mean(records.map((record) => record.newViolationCount)),
    pass: mean(records.map((record) => Number(record.acceptancePass))),
    verification: mean(records.map((record) => Number(record.ranVerification))),
  };
}

/**
 * Does leaving the text out (`without`) hurt compared with keeping it (`withText`)? The
 * verification rate counts only when `shouldCountVerification` is set.
 */
export function earnsPlace(
  withText: readonly RunRecord[],
  without: readonly RunRecord[],
  shouldCountVerification: boolean,
) {
  const kept = rates(withText);
  const dropped = rates(without);
  return (
    dropped.violations - kept.violations >= EARNS_PLACE.violationRise ||
    kept.pass - dropped.pass >= EARNS_PLACE.passRateDrop ||
    (shouldCountVerification === true &&
      kept.verification - dropped.verification >= EARNS_PLACE.verificationRateDrop)
  );
}
