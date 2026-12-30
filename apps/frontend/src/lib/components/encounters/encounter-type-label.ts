import type { Translate } from '$lib/components/subresources/types.js';
import type { EncounterType } from '$shared';

export function encounterTypeLabel(t: Translate, type: EncounterType) {
  return t(`encounters.types.${type}`);
}
