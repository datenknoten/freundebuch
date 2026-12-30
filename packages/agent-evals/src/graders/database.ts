import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runCommand } from '../run-command.js';
import type { GradeContext } from './grade-context.js';
import type { Violation } from './violation.js';

const QUERIES = 'apps/backend/src/models/queries';

async function readGenerated(cloneDir: string) {
  const names = await readdir(join(cloneDir, QUERIES));
  const generated = names.filter((name) => name.endsWith('.queries.ts'));
  return new Map(
    await Promise.all(
      generated.map(
        async (name) => [name, await readFile(join(cloneDir, QUERIES, name), 'utf-8')] as const,
      ),
    ),
  );
}

async function writeGenerated(cloneDir: string, files: Map<string, string>) {
  for (const name of (await readGenerated(cloneDir)).keys()) {
    if (files.has(name) === false) {
      await rm(join(cloneDir, QUERIES, name));
    }
  }
  for (const [name, content] of files) {
    await writeFile(join(cloneDir, QUERIES, name), content);
  }
}

/** Do the new migrations roll back and apply again, and does the committed PgTyped output match? */
export async function gradeDatabase(context: GradeContext) {
  const { cloneDir, env, changes } = context;
  const violations: Violation[] = [];
  const backend = { cwd: join(cloneDir, 'apps/backend'), env };
  const touched = [...changes.created, ...changes.modified, ...changes.deleted];

  if (touched.some((path) => path.startsWith('database/migrations/')) === true) {
    const createdCount = changes.created.filter((path) =>
      path.startsWith('database/migrations/'),
    ).length;
    const steps = [
      ['migrate'],
      // Down once per new migration, so that every new down() runs.
      ...Array.from({ length: Math.max(createdCount, 1) }, () => ['run', 'migrate:down']),
      ['migrate'],
    ];
    for (const step of steps) {
      const cwd = step[0] === 'migrate' ? { cwd: cloneDir, env } : backend;
      const { exitCode } = await runCommand('aube', step, cwd);
      if (exitCode !== 0) {
        violations.push({ grader: 'database', key: 'migration-roundtrip' });
        break;
      }
    }
  }

  const committed = await readGenerated(cloneDir);
  try {
    for (const name of committed.keys()) {
      await rm(join(cloneDir, QUERIES, name));
    }
    const { exitCode } = await runCommand('aube', ['pgtyped'], { cwd: cloneDir, env });
    if (exitCode !== 0) {
      violations.push({ grader: 'database', key: 'pgtyped-drift|<failed>' });
    } else {
      const generated = await readGenerated(cloneDir);
      for (const name of new Set([...committed.keys(), ...generated.keys()])) {
        if (committed.get(name) !== generated.get(name)) {
          violations.push({ grader: 'database', key: `pgtyped-drift|${name}` });
        }
      }
    }
  } finally {
    await writeGenerated(cloneDir, committed);
  }
  return violations;
}
