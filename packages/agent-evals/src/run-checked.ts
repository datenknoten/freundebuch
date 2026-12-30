import { CommandError } from './errors/command.error.js';
import { type RunCommandOptions, runCommand } from './run-command.js';

/**
 * Runs a program that has to succeed and returns its standard output.
 *
 * @throws {CommandError} when it ends with another exit code than 0.
 */
export async function runChecked(
  command: string,
  args: readonly string[],
  options: RunCommandOptions,
) {
  const { exitCode, stdout, stderr } = await runCommand(command, args, options);
  if (exitCode !== 0) {
    throw new CommandError([command, ...args].join(' '), exitCode, `${stdout}${stderr}`);
  }
  return stdout;
}
