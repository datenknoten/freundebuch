/** Every workspace compiles with the strict options of @datenknoten/tsconfig. */
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from './repo-root';
import { trackedFiles } from './tracked-files';

const HOUSE_CONFIG = '@datenknoten/tsconfig/';

interface Tsconfig {
  extends?: string | string[];
  compilerOptions?: { strict?: boolean };
}

/** Whether the config reaches the house config through `extends` without turning strict off. */
function isStrictHouseConfig(path: string): boolean {
  const { config } = ts.readConfigFile(path, ts.sys.readFile);
  const tsconfig: Tsconfig = config;
  if (tsconfig.compilerOptions?.strict === false) {
    return false;
  }
  const parents = [tsconfig.extends ?? []].flat();
  if (parents.some((parent) => parent.startsWith(HOUSE_CONFIG)) === true) {
    return true;
  }
  return parents
    .filter((parent) => parent.startsWith('.') === true)
    .some((parent) => isStrictHouseConfig(join(dirname(path), parent)));
}

describe('workspace TypeScript configs', () => {
  const workspaces = trackedFiles('apps/*/package.json', 'packages/*/package.json').map(dirname);

  it.each(workspaces)('%s extends the strict house config', (workspace) => {
    expect(isStrictHouseConfig(`${REPO_ROOT}${workspace}/tsconfig.json`)).toBe(true);
  });
});
