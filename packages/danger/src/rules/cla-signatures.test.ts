import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ValidationError } from '@datenknoten/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLA_SIGNATURES_PATH, CLA_VERSION, claSignatures } from './cla-signatures';

const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

const fail = vi.fn();
const markdown = vi.fn();

let workDir = '';

interface CommitStub {
  author: { name: string; email: string };
  message: string;
}

function commit(name: string, email: string, message = 'fix(backend): Keep the session') {
  return { author: { name, email }, message };
}

function writeSignatures(content: string) {
  const filePath = join(workDir, 'signatures.yml');
  writeFileSync(filePath, content);
  return filePath;
}

function runWith(commits: CommitStub[], signaturesPath: string) {
  vi.stubGlobal('danger', { git: { commits } });
  claSignatures(signaturesPath);
}

const UNSIGNED_COMMITS = [
  commit('Jane Doe', 'Jane@Example.org'),
  commit(
    'Jane Doe',
    'Jane@Example.org',
    'feat(frontend): Add a birthday filter\n\nCo-authored-by: Max Muster <max@example.org>',
  ),
];

describe('claSignatures', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fail', fail);
    vi.stubGlobal('markdown', markdown);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-22T10:00:00Z'));
    vi.stubEnv('CI_MERGE_REQUEST_PROJECT_URL', 'https://gitlab.com/datenknoten/freundebuch');
    vi.stubEnv('CI_MERGE_REQUEST_IID', '42');
    workDir = mkdtempSync(join(tmpdir(), 'cla-signatures-'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
    rmSync(workDir, { recursive: true, force: true });
  });

  it('passes the exempt authors and co-authors with the committed signatures file', () => {
    runWith(
      [
        commit(
          'Tim Schumacher',
          'tim@datenknoten.me',
          'fix(backend): Keep the session\n\nCo-authored-by: Claude Opus 4.8 <noreply@anthropic.com>',
        ),
        commit('Renovate Bot', 'renovate@datenknoten.me'),
        commit('semantic-release-bot', 'semantic-release-bot@martynus.net'),
        commit('Claude', 'noreply@anthropic.com'),
      ],
      join(REPO_ROOT, CLA_SIGNATURES_PATH),
    );

    expect(fail).not.toHaveBeenCalled();
    expect(markdown).not.toHaveBeenCalled();
  });

  it('fails an unknown author and an unknown co-author once each and posts their entries', () => {
    runWith(UNSIGNED_COMMITS, writeSignatures('signatures:\n'));

    expect(fail).toHaveBeenCalledTimes(2);
    expect(fail.mock.calls[0]?.[0]).toContain('`jane@example.org`');
    expect(fail.mock.calls[0]?.[0]).toContain('CLA.md');
    expect(fail.mock.calls[1]?.[0]).toContain('`max@example.org`');
    expect(markdown).toHaveBeenCalledOnce();
    expect(markdown.mock.calls[0]?.[0]).toContain(
      'merge_request: https://gitlab.com/datenknoten/freundebuch/-/merge_requests/42',
    );
    expect(markdown.mock.calls[0]?.[0]).toContain('2026-11-22');
  });

  it('passes the same commits once the posted entries are in the signatures file', () => {
    const signaturesPath = writeSignatures('signatures:\n');
    runWith(UNSIGNED_COMMITS, signaturesPath);
    const snippet = /```yaml\n(?<entries>[\s\S]*?)\n```/.exec(String(markdown.mock.calls[0]?.[0]))
      ?.groups?.entries;
    expect(snippet).toBeDefined();

    writeSignatures(`signatures:\n${snippet}\n`);
    vi.clearAllMocks();
    runWith(UNSIGNED_COMMITS, signaturesPath);

    expect(fail).not.toHaveBeenCalled();
  });

  it('matches addresses regardless of case', () => {
    const signaturesPath = writeSignatures(
      [
        'signatures:',
        '  - name: Jane Doe',
        '    emails: [jane@example.org]',
        '    date: "2026-11-22"',
        '    cla_version: "1.0"',
        '',
      ].join('\n'),
    );

    runWith([commit('Jane Doe', 'Jane@Example.ORG')], signaturesPath);

    expect(fail).not.toHaveBeenCalled();
  });

  it('rejects an entry without a CLA version', () => {
    const signaturesPath = writeSignatures(
      [
        'signatures:',
        '  - name: Jane Doe',
        '    emails: [jane@example.org]',
        '    date: "2026-11-22"',
        '',
      ].join('\n'),
    );

    expect(() => runWith([commit('Jane Doe', 'jane@example.org')], signaturesPath)).toThrow(
      ValidationError,
    );
  });

  it('carries the CLA version of the rule in CLA.md', () => {
    expect(readFileSync(join(REPO_ROOT, 'CLA.md'), 'utf-8')).toContain(
      `\nVersion ${CLA_VERSION}, `,
    );
  });
});
