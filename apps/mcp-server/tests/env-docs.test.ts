import { readFileSync } from 'node:fs';
import { ENV_DOCS as BACKEND_ENV_DOCS } from '@freundebuch/backend/env-docs.js';
import { renderEnvTable } from '@freundebuch/backend/utils/render-env-table.js';
import { replaceGeneratedBlock } from '@freundebuch/backend/utils/replace-generated-block.js';
import { describe, expect, it } from 'vitest';
import { ConfigSchema } from '../src/config.js';
import { ENV_DOCS } from '../src/env-docs.js';

/** Read by Node, compose, the postgres container or the frontend build, not by a server config. */
const NON_APP_ENV = [
  'NODE_ENV',
  'PUBLIC_HOST',
  'POSTGRES_USER',
  'POSTGRES_PASSWORD',
  'POSTGRES_DB',
  'SENTRY_AUTH_TOKEN',
];
/** Read by the frontend's own config; the development compose file sets them. */
const FRONTEND_ENV = ['PUBLIC_API_URL', 'INTERNAL_API_URL'];
/** Consumed by the nginx template and the compose port mapping. */
const PROXY_PREFIX = /^(NGINX|HTTP)_/;

function readRepoFile(path: string) {
  return readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
}

function findExampleKeys(source: string) {
  return [...source.matchAll(/^(?:# )?([A-Z][A-Z0-9_]*)=/gm)].flatMap((match) => match[1] ?? []);
}

function findComposeKeys(source: string) {
  const keys: string[] = [];
  let blockIndent: number | undefined;
  for (const line of source.split('\n')) {
    const content = line.trim();
    if (content === '' || content.startsWith('#') === true) {
      continue;
    }
    const indent = line.length - line.trimStart().length;
    if (content === 'environment:') {
      blockIndent = indent;
      continue;
    }
    if (blockIndent === undefined || indent <= blockIndent) {
      blockIndent = undefined;
      continue;
    }
    const key = /^(?:- )?([A-Z][A-Z0-9_]*)[:=]/.exec(content)?.[1];
    if (key !== undefined) {
      keys.push(key);
    }
  }
  return keys;
}

describe('environment variable docs', () => {
  const doc = readRepoFile('docs/self-hosting.md');

  it('match the table in docs/self-hosting.md (run `aube --filter @freundebuch/mcp-server run docs:env`)', () => {
    const table = renderEnvTable(ConfigSchema.props, ENV_DOCS);

    expect(replaceGeneratedBlock(doc, 'mcp-env', table)).toBe(doc);
  });

  // Here and not in the backend: the compose files configure both servers, and
  // only this workspace can see both schemas.
  it.each([
    ['.env.example', findExampleKeys],
    ['.env.production.example', findExampleKeys],
    ['docker-compose.yml', findComposeKeys],
    ['docker-compose.prod.yml', findComposeKeys],
    ['docker-compose.traefik.yml', findComposeKeys],
  ])('%s names only variables that something reads', (path, findKeys) => {
    const known = new Set([
      ...Object.keys(BACKEND_ENV_DOCS),
      ...Object.keys(ENV_DOCS),
      ...NON_APP_ENV,
      ...FRONTEND_ENV,
    ]);
    const keys = findKeys(readRepoFile(path));

    expect(keys).not.toEqual([]);
    expect(
      keys.filter((key) => known.has(key) === false && PROXY_PREFIX.test(key) === false),
    ).toEqual([]);
  });
});
