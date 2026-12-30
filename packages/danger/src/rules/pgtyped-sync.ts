import { existsSync } from 'node:fs';

const QUERY_FILE = /^apps\/backend\/src\/models\/queries\/([^/]+)\.sql$/;

function describeOutOfSync(sqlPath: string) {
  const fileName = sqlPath.slice(sqlPath.lastIndexOf('/') + 1);
  const name = fileName.slice(0, -'.sql'.length);
  return `\`${fileName}\` changed but \`${name}.queries.ts\` did not; run \`aube pgtyped\` against a migrated database and commit the output.`;
}

/**
 * The committed PgTyped output normally changes together with its SQL file. A changed file only
 * warns, because a comment or the case of a query name leaves the output as it is; the
 * `pgtyped-drift` job compares the output itself.
 */
export function pgtypedSync() {
  const changed = new Set([...danger.git.created_files, ...danger.git.modified_files]);
  for (const path of changed) {
    if (
      QUERY_FILE.test(path) === true &&
      changed.has(`${path.slice(0, -4)}.queries.ts`) === false
    ) {
      warn(`${describeOutOfSync(path)} No new output? Then ignore this.`);
    }
  }
  for (const path of danger.git.deleted_files) {
    if (QUERY_FILE.test(path) === true && existsSync(`${path.slice(0, -4)}.queries.ts`) === true) {
      fail(describeOutOfSync(path));
    }
  }
}
