import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { buildChildEnv } from './build-child-env.js';
import { DatabaseStartError } from './errors/database-start.error.js';
import { runChecked } from './run-checked.js';
import { runCommand } from './run-command.js';

const IMAGE = 'imresamu/postgis:18-3.6.1-trixie';
const READY_SECONDS = 60;

/**
 * Starts a migrated Postgres for one run and points the clone's `.env` at it.
 *
 * @throws {DatabaseStartError} when the server does not accept connections in time.
 */
export async function startDatabase(cloneDir: string) {
  const env = buildChildEnv(cloneDir);
  function docker(...args: string[]) {
    return runChecked('docker', args, { cwd: cloneDir, env });
  }
  const output = await docker(
    'run',
    '-d',
    '--rm',
    '-e',
    'POSTGRES_USER=freundebuch',
    '-e',
    'POSTGRES_PASSWORD=freundebuch',
    '-e',
    'POSTGRES_DB=freundebuch_dev',
    '-p',
    '127.0.0.1::5432',
    IMAGE,
  );
  const containerId = output.trim();
  async function stop() {
    await runCommand('docker', ['stop', containerId], { cwd: cloneDir, env });
  }

  try {
    await waitUntilReady();
    const address = (await docker('port', containerId, '5432/tcp')).split('\n')[0]?.trim();
    const databaseUrl = `postgresql://freundebuch:freundebuch@${address}/freundebuch_dev`;
    await writeFile(join(cloneDir, '.env'), `DATABASE_URL=${databaseUrl}\n`);
    await runChecked('aube', ['migrate'], {
      cwd: cloneDir,
      env: buildChildEnv(cloneDir, { DATABASE_URL: databaseUrl }),
    });
    return { databaseUrl, stop };
  } catch (error) {
    await stop();
    throw error;
  }

  async function waitUntilReady() {
    for (let second = 0; second < READY_SECONDS; second += 1) {
      // Over TCP: during the first start the image runs a temporary server on the socket only.
      const probe = await runCommand(
        'docker',
        ['exec', containerId, 'pg_isready', '-h', '127.0.0.1', '-U', 'freundebuch'],
        { cwd: cloneDir, env },
      );
      if (probe.exitCode === 0) {
        return;
      }
      await sleep(1000);
    }
    throw new DatabaseStartError(containerId, READY_SECONDS);
  }
}
