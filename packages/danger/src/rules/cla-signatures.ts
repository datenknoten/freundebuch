import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { ValidationError } from '@datenknoten/kit';
import { parseEnv, parseWith } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { parse, stringify, YAMLParseError } from 'yaml';

/** Must match the `Version` line in CLA.md. */
export const CLA_VERSION = '1.0';

/** Danger runs from the repo root. */
export const CLA_SIGNATURES_PATH = 'cla/signatures.yml';

const CLA_URL = 'https://gitlab.com/datenknoten/freundebuch/-/blob/main/CLA.md';

/**
 * Addresses that need no signature as author, co-author or committer: the licensee (two
 * addresses), the release and update bots, and Claude Code.
 */
const EXEMPT_EMAILS: ReadonlySet<string> = new Set([
  'tim@datenknoten.me',
  'tim@schumacher.im',
  'semantic-release-bot@martynus.net',
  'renovate@datenknoten.me',
  'noreply@anthropic.com',
]);

const CO_AUTHOR = /^co-authored-by:\s*(?<name>[^<\n]+?)\s*<(?<email>[^>\n]+)>\s*$/gim;

const SignatureSchema = type({
  name: 'string > 0',
  emails: 'string.email[] > 0',
  'gitlab?': 'string > 0',
  date: 'string.date.iso',
  cla_version: 'string > 0',
  'merge_request?': 'string.url',
});

const SignaturesFileSchema = type({ signatures: SignatureSchema.array().or('null') });

type Signature = typeof SignatureSchema.infer;

/** The fields of a committed entry that nobody can change; `emails` can grow. */
const FIXED_FIELDS = ['name', 'gitlab', 'date', 'cla_version', 'merge_request'] as const;

/** Set on GitLab merge request pipelines, unset under `danger local`. */
const MergeRequestEnvSchema = type({
  'CI_MERGE_REQUEST_PROJECT_URL?': 'string.url',
  'CI_MERGE_REQUEST_IID?': 'string.integer',
  'CI_MERGE_REQUEST_DIFF_BASE_SHA?': 'string > 0',
});

type RunGit = (args: readonly string[]) => string | undefined;

export interface ClaSignaturesOptions {
  signaturesPath?: string;
  /** Runs git and returns its stdout, or undefined when git exits non-zero. */
  git?: RunGit;
}

function runGit(args: readonly string[]) {
  try {
    return execFileSync('git', [...args], {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return undefined;
  }
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function parseSignatures(content: string, source: string) {
  try {
    const { signatures } = parseWith(SignaturesFileSchema, parse(content));
    return { ok: true, entries: signatures === null ? [] : signatures } as const;
  } catch (error) {
    if (error instanceof ValidationError) {
      return { ok: false, message: `${source} is not valid: ${String(error.details)}` } as const;
    }
    if (error instanceof YAMLParseError) {
      return { ok: false, message: `${source} is not valid YAML: ${error.message}` } as const;
    }
    throw error;
  }
}

/** The entries at the merge request base; none when the file does not exist there. */
function readBaseSignatures(baseSha: string, git: RunGit) {
  const content = git(['show', `${baseSha}:${CLA_SIGNATURES_PATH}`]);
  if (content === undefined) {
    return { ok: true, entries: [] } as const;
  }
  return parseSignatures(content, `\`${CLA_SIGNATURES_PATH}\` on the target branch`);
}

/** The addresses of `entry` that `baseEntry` does not list. */
function addedEmails(entry: Signature, baseEntry: Signature | undefined) {
  const known = new Set(baseEntry?.emails.map(normalizeEmail));
  return entry.emails.map(normalizeEmail).filter((email) => known.has(email) === false);
}

function keepsBaseEntry(baseEntry: Signature, entry: Signature | undefined) {
  if (entry === undefined) {
    return false;
  }
  return (
    FIXED_FIELDS.every((field) => entry[field] === baseEntry[field]) === true &&
    addedEmails(baseEntry, entry).length === 0
  );
}

/** Fails for every base entry that the merge request changed or removed; true when there is none. */
function checkOnlyAppends(base: readonly Signature[], head: readonly Signature[]) {
  const broken = base.filter(
    (baseEntry, index) => keepsBaseEntry(baseEntry, head[index]) === false,
  );
  for (const { name } of broken) {
    fail(
      `The merge request changes or removes the existing entry of ${name} in \`${CLA_SIGNATURES_PATH}\`. Entries can only be appended, and an existing entry can only get new addresses.`,
    );
  }
  return broken.length === 0;
}

/** Fails for every new or extended entry that no address of that entry committed. */
function checkOwnEntries(
  base: readonly Signature[],
  head: readonly Signature[],
  fileAuthors: ReadonlySet<string>,
) {
  for (const [index, entry] of head.entries()) {
    if (addedEmails(entry, base[index]).length === 0) {
      continue;
    }
    if (entry.emails.some((email) => fileAuthors.has(normalizeEmail(email))) === false) {
      fail(
        `The entry of ${entry.name} in \`${CLA_SIGNATURES_PATH}\` must be committed by ${entry.name}, with an address that the entry lists. Nobody can sign for another person.`,
      );
    }
  }
}

/** The normalized author addresses of the merge request commits that touch the signatures file. */
function readFileAuthors(baseSha: string, git: RunGit) {
  const output = git(['log', '--format=%ae', `${baseSha}..HEAD`, '--', CLA_SIGNATURES_PATH]) ?? '';
  return new Set(
    output
      .split('\n')
      .map(normalizeEmail)
      .filter((email) => email !== ''),
  );
}

/** Every commit author, committer and co-author, keyed by normalized address in first-seen order. */
function collectContributors() {
  const contributors = new Map<string, string>();
  for (const commit of danger.git.commits) {
    const coAuthors = [...commit.message.matchAll(CO_AUTHOR)].map((match) => ({
      name: match.groups?.name,
      email: match.groups?.email,
    }));
    for (const { name, email } of [commit.author, commit.committer, ...coAuthors]) {
      if (name === undefined || email === undefined) {
        continue;
      }
      const normalized = normalizeEmail(email);
      if (contributors.has(normalized) === false) {
        contributors.set(normalized, name.trim());
      }
    }
  }
  return contributors;
}

function mergeRequestUrl(env: typeof MergeRequestEnvSchema.infer) {
  const { CI_MERGE_REQUEST_PROJECT_URL: projectUrl, CI_MERGE_REQUEST_IID: iid } = env;
  if (projectUrl === undefined || iid === undefined) {
    return undefined;
  }
  return `${projectUrl}/-/merge_requests/${iid}`;
}

function signatureSnippet(unsigned: ReadonlyMap<string, string>, mergeRequest: string | undefined) {
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'UTC' });
  const entries = [...unsigned].map(([email, name]) => ({
    name,
    emails: [email],
    date,
    cla_version: CLA_VERSION,
    ...(mergeRequest === undefined ? {} : { merge_request: mergeRequest }),
  }));
  return stringify(entries)
    .split('\n')
    .map((line) => (line === '' ? line : `  ${line}`))
    .join('\n');
}

/** Fails for every contributor address that is neither exempt nor signed, and posts templates. */
function checkContributors(entries: readonly Signature[], mergeRequest: string | undefined) {
  const signed = new Set(entries.flatMap((entry) => entry.emails.map(normalizeEmail)));
  const unsigned = new Map(
    [...collectContributors()].filter(
      ([email]) => EXEMPT_EMAILS.has(email) === false && signed.has(email) === false,
    ),
  );
  if (unsigned.size === 0) {
    return;
  }

  for (const email of unsigned.keys()) {
    fail(
      `\`${email}\` has not signed the [Contributor License Agreement](${CLA_URL}). Commit your own entry to \`${CLA_SIGNATURES_PATH}\`.`,
    );
  }
  markdown(
    [
      '### Contributor License Agreement',
      '',
      `Every commit author, committer and co-author signs the [Contributor License Agreement](${CLA_URL}) once. Each person reads it and commits their own entry to \`${CLA_SIGNATURES_PATH}\`, with an address that the entry lists. A co-author commits their entry in this merge request too. Nobody can sign for another person. If you have a GitLab account, add \`gitlab: <your username>\` to your entry. The entries below are templates, one per person.`,
      '',
      '```yaml',
      signatureSnippet(unsigned, mergeRequest).trimEnd(),
      '```',
    ].join('\n'),
  );
}

/**
 * Fails the MR when the CLA signatures file is invalid, when an existing entry was edited, when
 * another person committed an entry, and for every commit author, committer or co-author address
 * that is neither exempt nor listed. Posts entry templates for the unsigned addresses.
 */
export function claSignatures(options: ClaSignaturesOptions = {}) {
  const { signaturesPath = CLA_SIGNATURES_PATH, git = runGit } = options;
  const head = parseSignatures(readFileSync(signaturesPath, 'utf-8'), `\`${CLA_SIGNATURES_PATH}\``);
  if (head.ok === false) {
    fail(head.message);
    return;
  }

  // biome-ignore lint/style/noProcessEnv: the GitLab CI variables name the merge request
  const env = parseEnv(MergeRequestEnvSchema, process.env);
  const baseSha = env.CI_MERGE_REQUEST_DIFF_BASE_SHA;
  // Unset under `danger local`, which then checks only the contributors.
  if (baseSha !== undefined) {
    const base = readBaseSignatures(baseSha, git);
    if (base.ok === false) {
      fail(base.message);
      return;
    }
    if (checkOnlyAppends(base.entries, head.entries) === false) {
      return;
    }
    checkOwnEntries(base.entries, head.entries, readFileAuthors(baseSha, git));
  }

  checkContributors(head.entries, mergeRequestUrl(env));
}
