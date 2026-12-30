import { basename } from 'node:path';

const FOREIGN_LOCKFILES: Record<string, true> = {
  'package-lock.json': true,
  'npm-shrinkwrap.json': true,
  'yarn.lock': true,
  'pnpm-lock.yaml': true,
  'bun.lock': true,
  'bun.lockb': true,
};

/** A second lockfile drifts from aube-lock.yaml without anybody noticing. */
export function foreignLockfiles() {
  for (const path of danger.git.created_files) {
    if (FOREIGN_LOCKFILES[basename(path)] === true) {
      fail(`\`${path}\`: this repo installs with aube only (\`aube-lock.yaml\`).`);
    }
  }
}
