import { agentContextBudget } from './rules/agent-context-budget';
import { changelogOwnedByRelease } from './rules/changelog-owned-by-release';
import { claSignatures } from './rules/cla-signatures';
import { commitBodyRationale } from './rules/commit-body-rationale';
import { commitLint } from './rules/commit-lint';
import { coverage } from './rules/coverage';
import { foreignLockfiles } from './rules/foreign-lockfiles';
import { kebabCaseFiles } from './rules/kebab-case-files';
import { noFixupCommits } from './rules/no-fixup-commits';
import { pgtypedSync } from './rules/pgtyped-sync';
import { pinnedImages } from './rules/pinned-images';
import { pinnedPackages } from './rules/pinned-packages';
import { skipCiMarker } from './rules/skip-ci-marker';

type DangerRule = () => Promise<void> | void;

export const DANGER_RULES = [
  claSignatures,
  commitLint,
  noFixupCommits,
  skipCiMarker,
  commitBodyRationale,
  kebabCaseFiles,
  pinnedPackages,
  pinnedImages,
  pgtypedSync,
  foreignLockfiles,
  changelogOwnedByRelease,
  agentContextBudget,
  coverage,
] as const satisfies readonly DangerRule[];
