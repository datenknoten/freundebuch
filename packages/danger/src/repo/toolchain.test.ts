/** CI runs the tool versions that developers run, and every dependency is pinned. */
import { readFileSync } from 'node:fs';
import { parseJson } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { describe, expect, it } from 'vitest';
import { PINNED_VERSION } from '../rules/pinned-packages';
import { REPO_ROOT } from './repo-root';
import { trackedFiles } from './tracked-files';

const PackageJsonSchema = type({
  'dependencies?': 'Record<string, string>',
  'devDependencies?': 'Record<string, string>',
});

/** The version that the `[tools]` table of a mise config pins. */
function toolVersion(file: string, tool: string) {
  const content = readFileSync(`${REPO_ROOT}${file}`, 'utf-8');
  const pattern = new RegExp(`^"?${tool}"?\\s*=\\s*"([^"]+)"`, 'm');
  return pattern.exec(content)?.[1];
}

function unpinnedDependencies(path: string) {
  const manifest = parseJson(PackageJsonSchema, readFileSync(`${REPO_ROOT}${path}`, 'utf-8'));
  return Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })
    .filter(([, version]) => PINNED_VERSION.test(version) === false)
    .map(([name, version]) => `${path}: ${name}@${version}`);
}

describe('the toolchain', () => {
  it.each(['node', 'github:aubepkg/aube', 'hadolint'])('pins %s alike for CI', (tool) => {
    const version = toolVersion('mise.toml', tool);

    expect(version).toBeDefined();
    expect(toolVersion('mise.ci.toml', tool)).toBe(version);
  });

  it('pins every dependency to an exact version', () => {
    const manifests = trackedFiles('package.json', '**/package.json').filter(
      (path) => path.includes('/vendor/') === false,
    );

    expect(manifests.flatMap(unpinnedDependencies)).toEqual([]);
  });
});
