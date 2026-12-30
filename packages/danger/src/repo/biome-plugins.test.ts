/**
 * Every repository plugin reports its bad fixture and accepts its good one, and the repository
 * `plugins` list keeps the inherited house plugins.
 *
 * Each fixture is linted as a real file in a copy of the Biome setup, because `biome lint` on
 * stdin prints no diagnostics.
 */
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { REPO_ROOT } from './repo-root';

const FIXTURES = `${REPO_ROOT}packages/danger/src/repo/fixtures/biome-plugins`;

/** A folder inside the scope of each plugin, the file suffix it needs, and its message. */
const PLUGINS: Record<string, { path: string; message: string; suffix?: string }> = {
  'no-raw-error': {
    path: 'apps/backend/src/services',
    message: 'Throw a typed error that extends the @datenknoten/kit hierarchy',
  },
  'error-class-location': {
    path: 'apps/backend/src/services',
    message: 'Error classes live in apps/backend/src/errors/',
  },
  'route-no-swallowing-catch': {
    path: 'apps/backend/src/routes',
    message: 'Let the error reach app.onError',
  },
  'route-no-hand-built-body': {
    path: 'apps/backend/src/routes',
    message: 'answer acknowledgements with { success: true }',
  },
  'route-no-raw-body': {
    path: 'apps/backend/src/routes',
    message: 'Parse the body with parseBody(c, Schema).',
  },
  'no-raw-query': {
    path: 'apps/backend/src/services',
    message: 'call the generated PgTyped query',
  },
  'no-iso-date-slice': {
    path: 'apps/frontend/src/lib',
    message: 'use formatDateOnly',
  },
  'no-fetch-stub': {
    path: 'apps/frontend/src/lib/api',
    suffix: '.test.ts',
    message: 'Use stubFetch/jsonResponse from $lib/test/fetch-mock.js.',
  },
  'explicit-conditions': {
    path: 'apps/backend/src/services',
    message: 'M10: compare explicitly',
  },
};

const REPO_PLUGINS = readdirSync(`${REPO_ROOT}biome-plugins`).map((file) =>
  file.replace(/\.grit$/, ''),
);

let mirror = '';

function lintFixture(plugin: string, kind: 'bad' | 'good', folder: string, suffix = '.ts') {
  const path = join(folder, `${plugin}-${kind}${suffix}`);
  mkdirSync(join(mirror, dirname(path)), { recursive: true });
  cpSync(`${FIXTURES}/${plugin}.${kind}.ts.txt`, join(mirror, path));
  const result = spawnSync('npx', ['biome', 'lint', '--vcs-enabled=false', path], {
    cwd: mirror,
    encoding: 'utf-8',
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe('the Biome plugins', () => {
  beforeAll(() => {
    mirror = mkdtempSync(join(tmpdir(), 'biome-plugins-'));
    cpSync(`${REPO_ROOT}biome.json`, join(mirror, 'biome.json'));
    cpSync(`${REPO_ROOT}biome-plugins`, join(mirror, 'biome-plugins'), { recursive: true });
    symlinkSync(`${REPO_ROOT}node_modules`, join(mirror, 'node_modules'));
  });

  afterAll(() => {
    rmSync(mirror, { recursive: true, force: true });
  });

  it.each(REPO_PLUGINS)('%s has a bad and a good fixture and a test case', (plugin) => {
    expect(PLUGINS[plugin]).toBeDefined();
    expect(existsSync(`${FIXTURES}/${plugin}.bad.ts.txt`)).toBe(true);
    expect(existsSync(`${FIXTURES}/${plugin}.good.ts.txt`)).toBe(true);
  });

  describe.each(Object.entries(PLUGINS))('%s', (plugin, { path, message, suffix }) => {
    it('reports the bad fixture', () => {
      const result = lintFixture(plugin, 'bad', path, suffix);

      expect(result.output).toContain(message);
      expect(result.status).not.toBe(0);
    });

    it('accepts the good fixture', () => {
      const result = lintFixture(plugin, 'good', path, suffix);

      expect(result.output).not.toContain(message);
      expect(result.status, result.output).toBe(0);
    });
  });
});
