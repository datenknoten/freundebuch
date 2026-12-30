import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const QUERY_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/models/queries',
);

const files = readdirSync(QUERY_DIR);
const sqlFiles = files.filter((file) => file.endsWith('.sql'));

interface Block {
  name: string;
  location: string;
  sql: string;
}

/** The SQL text of every `/* @name X *\/` block, without line comments. */
function readBlocks(file: string) {
  const source = readFileSync(path.join(QUERY_DIR, file), 'utf8');
  const parts = source.split(/\/\*\s*@name\s+(\w+)\s*\*\//);
  const blocks: Block[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const name = parts[i] ?? '';
    const sql = (parts[i + 1] ?? '').replaceAll(/--[^\n]*/g, '');
    blocks.push({ name, location: `${file}: ${name}`, sql });
  }
  return blocks;
}

const blocks = sqlFiles.flatMap(readBlocks);

function locationOf(block: Block) {
  return block.location;
}

describe('PgTyped query files', () => {
  it('pairs every .sql file with its generated .queries.ts', () => {
    const generated = files.filter((file) => file.endsWith('.queries.ts'));

    expect(generated.map((file) => file.replace(/\.queries\.ts$/, '.sql')).sort()).toEqual(
      [...sqlFiles].sort(),
    );
  });

  it('names every query in PascalCase', () => {
    const offenders = blocks.filter((block) => /^[A-Z][A-Za-z0-9]*$/.test(block.name) === false);

    expect(offenders.map(locationOf)).toEqual([]);
  });

  it('lists every column instead of SELECT * or alias.*', () => {
    const offenders = blocks.filter((block) => /\bSELECT\s+\*|\b\w+\.\*/i.test(block.sql));

    expect(offenders.map(locationOf)).toEqual([]);
  });
});
