import { readFileSync } from 'node:fs';
import { parseEnv, parseWith } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { parse, stringify } from 'yaml';

/** Must match the `Version` line in CLA.md. */
export const CLA_VERSION = '1.0';

/** Danger runs from the repo root. */
export const CLA_SIGNATURES_PATH = 'cla/signatures.yml';

const CLA_URL = 'https://gitlab.com/datenknoten/freundebuch/-/blob/main/CLA.md';

/** Addresses that need no signature: the licensee, the release and update bots, and Claude Code as author or co-author. */
const EXEMPT_EMAILS: ReadonlySet<string> = new Set([
  'tim@datenknoten.me',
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

/** Set on GitLab merge request pipelines, unset under `danger local`. */
const MergeRequestEnvSchema = type({
  'CI_MERGE_REQUEST_PROJECT_URL?': 'string.url',
  'CI_MERGE_REQUEST_IID?': 'string.integer',
});

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function readSignedEmails(signaturesPath: string) {
  const { signatures } = parseWith(
    SignaturesFileSchema,
    parse(readFileSync(signaturesPath, 'utf-8')),
  );
  const entries = signatures === null ? [] : signatures;
  return new Set(entries.flatMap((entry) => entry.emails.map(normalizeEmail)));
}

/** Every commit author and co-author, keyed by normalized address in first-seen order. */
function collectContributors() {
  const contributors = new Map<string, string>();
  for (const commit of danger.git.commits) {
    const coAuthors = [...commit.message.matchAll(CO_AUTHOR)].map((match) => ({
      name: match.groups?.name,
      email: match.groups?.email,
    }));
    for (const { name, email } of [commit.author, ...coAuthors]) {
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

function mergeRequestUrl() {
  const { CI_MERGE_REQUEST_PROJECT_URL: projectUrl, CI_MERGE_REQUEST_IID: iid } = parseEnv(
    MergeRequestEnvSchema,
    // biome-ignore lint/style/noProcessEnv: the GitLab CI variables name the merge request
    process.env,
  );
  if (projectUrl === undefined || iid === undefined) {
    return undefined;
  }
  return `${projectUrl}/-/merge_requests/${iid}`;
}

function signatureSnippet(unsigned: ReadonlyMap<string, string>) {
  const date = new Date().toISOString().slice(0, 10);
  const mergeRequest = mergeRequestUrl();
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

/**
 * Fails the MR for every commit author or co-author address that is neither exempt nor listed
 * in the CLA signatures file, and posts ready-to-copy entries for them.
 *
 * @throws {ValidationError} when the signatures file does not match the schema.
 */
export function claSignatures(signaturesPath: string = CLA_SIGNATURES_PATH) {
  const signed = readSignedEmails(signaturesPath);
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
      `\`${email}\` has not signed the [Contributor License Agreement](${CLA_URL}). Copy the entry below into \`${CLA_SIGNATURES_PATH}\`.`,
    );
  }
  markdown(
    [
      '### Contributor License Agreement',
      '',
      `Every commit author and co-author signs the [Contributor License Agreement](${CLA_URL}) once. Read it, then append the entries below to \`${CLA_SIGNATURES_PATH}\` in this merge request. The commit that adds your entry is your signature. If you have a GitLab account, add \`gitlab: <your username>\` to your entry.`,
      '',
      '```yaml',
      signatureSnippet(unsigned).trimEnd(),
      '```',
    ].join('\n'),
  );
}
