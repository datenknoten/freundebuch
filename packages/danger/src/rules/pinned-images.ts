import { readFileSync } from 'node:fs';

const IMAGE_FILE =
  /^(\.gitlab-ci\.yml|\.gitlab\/pipeline\/[^/]+\.yml|docker-compose[^/]*\.yml|(docker\/)?Dockerfile[^/]*)$/;
const IMAGE_LINE = /^\s*(?:image:|- name:|name:|FROM\s)\s*(.*)$/;
const DIGEST = /@sha256:[0-9a-f]{64}$/;
const FULL_VERSION = /\d+\.\d+\.\d+/;
const STAGE_NAME = /^FROM\s.*\sAS\s+(\S+)\s*$/gim;

/** `FROM --platform=x ref AS name` and `image: "ref" # why` both name `ref`. */
function referenceOf(value: string) {
  const first = value
    .split(' #')[0]
    ?.split(/\s+/)
    .find((token) => token !== '' && token.startsWith('--') === false);
  return first?.replace(/^["']|["']$/g, '') ?? '';
}

function isPinned(reference: string) {
  if (DIGEST.test(reference) === true) {
    return true;
  }
  const name = reference.slice(reference.lastIndexOf('/') + 1);
  const tag = name.includes(':') === true ? name.slice(name.indexOf(':') + 1) : '';
  return FULL_VERSION.test(tag) === true;
}

/** The names that `FROM … AS name` gives to stages; `FROM name` then reuses a stage, no image. */
function stagesOf(path: string) {
  if (path.includes('Dockerfile') === false) {
    return new Set<string>();
  }
  return new Set([...readFileSync(path, 'utf-8').matchAll(STAGE_NAME)].map((match) => match[1]));
}

async function checkFile(path: string) {
  const diff = await danger.git.diffForFile(path);
  const stages = stagesOf(path);
  for (const line of diff?.added.split('\n') ?? []) {
    const value = IMAGE_LINE.exec(line.replace(/^\+/, ''))?.[1];
    if (value === undefined) {
      continue;
    }
    const reference = referenceOf(value);
    if (
      reference === '' ||
      reference.includes('$') === true ||
      stages.has(reference) === true ||
      isPinned(reference) === true
    ) {
      continue;
    }
    warn(`\`${path}\`: image \`${reference}\` is not pinned to an exact version or digest.`);
  }
}

/**
 * Warns about images with a floating tag in changed CI, compose and Docker files. A warning,
 * because a comment in the file may justify the tag.
 */
export async function pinnedImages() {
  const changed = [...danger.git.created_files, ...danger.git.modified_files];
  await Promise.all(changed.filter((path) => IMAGE_FILE.test(path) === true).map(checkFile));
}
