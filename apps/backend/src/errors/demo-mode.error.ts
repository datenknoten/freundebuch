import { ForbiddenError } from '@datenknoten/kit';

export class DemoModeError extends ForbiddenError {
  constructor() {
    super('This action is disabled on the demo instance', { code: 'DEMO_MODE' });
  }
}
