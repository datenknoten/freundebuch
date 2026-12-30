import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pinnedImages } from './pinned-images';

vi.mock('node:fs', () => ({ readFileSync: vi.fn() }));

const warn = vi.fn();
const DIGEST = `@sha256:${'a'.repeat(64)}`;

async function runWith(path: string, addedLines: string[]) {
  const added = addedLines.map((line) => `+${line}`).join('\n');
  vi.stubGlobal('danger', {
    git: {
      created_files: [],
      modified_files: [path],
      diffForFile: vi.fn().mockResolvedValue({ added }),
    },
  });
  await pinnedImages();
}

describe('pinnedImages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('warn', warn);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['  image: postgres:18', '  - name: imresamu/postgis:latest', '  image: redis'])(
    'warns about %j',
    async (line) => {
      await runWith('docker-compose.yml', [line]);

      expect(warn).toHaveBeenCalledOnce();
    },
  );

  it('accepts digests, full versions, variables and Dockerfile stage names', async () => {
    vi.mocked(readFileSync).mockReturnValue('FROM node:24.24.0-slim AS base\nFROM base AS deps\n');

    await runWith('Dockerfile', [
      `FROM composer:2${DIGEST} AS sabredav-deps`,
      'FROM node:24.24.0-slim AS base',
      'FROM base AS deps',
    ]);
    await runWith('.gitlab/pipeline/php.yml', [
      '  image: composer:2.10.3',
      '  image: $CI_REGISTRY_IMAGE:main',
    ]);

    expect(warn).not.toHaveBeenCalled();
  });

  it('ignores files that hold no images', async () => {
    await runWith('README.md', ['image: postgres:18']);

    expect(warn).not.toHaveBeenCalled();
  });
});
