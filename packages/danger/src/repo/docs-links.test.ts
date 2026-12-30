/** Every relative link in the documentation points to a file and a heading that exist. */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { documentationFiles } from './documentation-files';
import { REPO_ROOT } from './repo-root';

const LINK = /\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|^\[[^\]]+\]:\s+(\S+)/gm;
const EXTERNAL = /^[a-z][a-z0-9+.-]*:/i;

function withoutCode(markdown: string) {
  return markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, 'code');
}

/** The anchors that GitLab gives to the headings of a document. */
function anchorsOf(markdown: string) {
  const counts = new Map<string, number>();
  const anchors = new Set<string>();
  const headings = markdown.replace(/```[\s\S]*?```/g, '').matchAll(/^#{1,6}\s+(.*)$/gm);
  for (const [, heading = ''] of headings) {
    const slug = heading
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_ -]/gu, '')
      .trim()
      .replace(/ /g, '-');
    const count = counts.get(slug) ?? 0;
    counts.set(slug, count + 1);
    anchors.add(count === 0 ? slug : `${slug}-${count}`);
  }
  return anchors;
}

function findBrokenLink(source: string, target: string) {
  const [path = '', anchor] = target.split('#');
  const resolved = path === '' ? source : join(dirname(source), decodeURI(path));
  const absolute = `${REPO_ROOT}${resolved}`;
  if (existsSync(absolute) === false) {
    return `${source}: ${target} does not exist`;
  }
  if (
    anchor === undefined ||
    resolved.endsWith('.md') === false ||
    statSync(absolute).isFile() === false
  ) {
    return undefined;
  }
  return anchorsOf(readFileSync(absolute, 'utf-8')).has(anchor) === true
    ? undefined
    : `${source}: ${target} names no heading`;
}

function brokenLinksOf(source: string) {
  const markdown = withoutCode(readFileSync(`${REPO_ROOT}${source}`, 'utf-8'));
  return [...markdown.matchAll(LINK)]
    .map((match) => match[1] ?? match[2] ?? '')
    .filter((target) => EXTERNAL.test(target) === false)
    .map((target) => findBrokenLink(source, target))
    .filter((problem) => problem !== undefined);
}

describe('anchorsOf', () => {
  it('keeps underscores, drops punctuation and numbers repeated headings', () => {
    const anchors = anchorsOf('# Rotating `BETTER_AUTH_SECRET`\n## Why?\n## Why?\n');

    expect([...anchors]).toEqual(['rotating-better_auth_secret', 'why', 'why-1']);
  });
});

describe('the documentation', () => {
  it('has no broken relative link', () => {
    expect(documentationFiles().flatMap(brokenLinksOf)).toEqual([]);
  });
});
