import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLA_SIGNATURES_PATH,
  CLA_VERSION,
  type ClaSignaturesOptions,
  claSignatures,
} from './cla-signatures';

const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

const fail = vi.fn();
const markdown = vi.fn();

let workDir = '';

interface CommitStub {
  author: { name: string; email: string };
  committer: { name: string; email: string };
  message: string;
}

function commit(
  name: string,
  email: string,
  message = 'fix(backend): Keep the session',
  committerEmail = email,
) {
  return { author: { name, email }, committer: { name, email: committerEmail }, message };
}

function entry(name: string, emails: string[], date = '2026-11-22') {
  return [
    `  - name: ${name}`,
    `    emails: [${emails.join(', ')}]`,
    `    date: "${date}"`,
    '    cla_version: "1.0"',
    '',
  ].join('\n');
}

const JANE = entry('Jane Doe', ['jane@example.org']);
const MAX = entry('Max Muster', ['max@example.org']);

/** Names a merge request base with `baseFile` and returns the git stub that answers for it. */
function stubBase(baseFile: string, fileAuthors: string[]) {
  vi.stubEnv('CI_MERGE_REQUEST_DIFF_BASE_SHA', 'base');
  return vi.fn((args: readonly string[]) =>
    args[0] === 'show' ? baseFile : `${fileAuthors.join('\n')}\n`,
  );
}

function failMessages() {
  return fail.mock.calls.map(([message]) => String(message));
}

function writeSignatures(content: string) {
  const filePath = join(workDir, 'signatures.yml');
  writeFileSync(filePath, content);
  return filePath;
}

function runWith(commits: CommitStub[], signaturesPath: string, git?: ClaSignaturesOptions['git']) {
  vi.stubGlobal('danger', { git: { commits } });
  claSignatures({ signaturesPath, git });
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
    // The CI job that runs these tests sets it to the base of the real merge request.
    vi.stubEnv('CI_MERGE_REQUEST_DIFF_BASE_SHA', undefined);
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
        commit('Claude', 'noreply@anthropic.com', undefined, 'tim@datenknoten.me'),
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
    const git = stubBase('signatures:\n', ['jane@example.org', 'max@example.org']);
    runWith(UNSIGNED_COMMITS, signaturesPath, git);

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

  it('fails an outside committer behind a Claude author', () => {
    const git = stubBase('signatures:\n', []);
    runWith(
      [commit('Claude', 'noreply@anthropic.com', 'fix(backend): Keep it', 'jane@example.org')],
      writeSignatures('signatures:\n'),
      git,
    );

    expect(failMessages()).toEqual([expect.stringContaining('`jane@example.org`')]);
  });

  it.each([
    ['an unquoted CLA version', `signatures:\n${JANE.replace('"1.0"', '1.0')}`],
    ['only comments', '# nothing\n'],
    ['broken YAML', 'signatures: [\n'],
  ])('fails a file with %s instead of throwing', (_, content) => {
    const git = stubBase('signatures:\n', []);
    runWith([commit('Jane Doe', 'jane@example.org')], writeSignatures(content), git);

    expect(failMessages()).toEqual([expect.stringContaining('is not valid')]);
  });

  it('fails an entry that another person committed', () => {
    const git = stubBase('signatures:\n', ['jane@example.org']);
    runWith(UNSIGNED_COMMITS, writeSignatures(`signatures:\n${JANE}${MAX}`), git);

    expect(failMessages()).toEqual([expect.stringContaining('The entry of Max Muster')]);
  });

  it.each([
    ['edited', `signatures:\n${entry('Jane Doe', ['jane@example.org'], '2026-11-23')}`],
    ['removed', 'signatures:\n'],
    ['stripped of an address', `signatures:\n${entry('Jane Doe', ['jane@other.example'])}`],
  ])('fails when an existing entry is %s', (_, content) => {
    const git = stubBase(`signatures:\n${JANE}`, ['jane@example.org']);
    runWith([commit('Jane Doe', 'jane@example.org')], writeSignatures(content), git);

    expect(failMessages()).toEqual([
      expect.stringContaining('changes or removes the existing entry of Jane Doe'),
    ]);
  });

  it('passes an address that its owner adds to an existing entry', () => {
    const git = stubBase(`signatures:\n${JANE}`, ['jane@work.example']);
    runWith(
      [commit('Jane Doe', 'jane@work.example')],
      writeSignatures(
        `signatures:\n${entry('Jane Doe', ['jane@example.org', 'jane@work.example'])}`,
      ),
      git,
    );

    expect(fail).not.toHaveBeenCalled();
  });

  it('checks only the contributors without a merge request base', () => {
    const git = vi.fn();
    runWith(UNSIGNED_COMMITS, writeSignatures(`signatures:\n${JANE}`), git);

    expect(git).not.toHaveBeenCalled();
    expect(failMessages()).toEqual([expect.stringContaining('`max@example.org`')]);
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

    runWith([commit('Jane Doe', 'jane@example.org')], signaturesPath);

    expect(fail).toHaveBeenCalledOnce();
    expect(fail.mock.calls[0]?.[0]).toContain('cla/signatures.yml');
    expect(fail.mock.calls[0]?.[0]).toContain('is not valid');
  });

  it('carries the CLA version of the rule in CLA.md', () => {
    expect(readFileSync(join(REPO_ROOT, 'CLA.md'), 'utf-8')).toContain(
      `\nVersion ${CLA_VERSION}, `,
    );
  });
});
