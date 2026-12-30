import { AppError } from '@datenknoten/kit';

/** A program that the harness needs ended with a failure. */
export class CommandError extends AppError {
  constructor(command: string, exitCode: number, output: string) {
    super(`\`${command}\` ended with exit code ${exitCode}:\n${output.slice(-4000)}`, {
      code: 'COMMAND_FAILED',
    });
  }
}
