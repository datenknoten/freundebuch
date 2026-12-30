import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { skipCiMarker } from './skip-ci-marker';

const fail = vi.fn();

function runWith(message: string) {
  vi.stubGlobal('danger', { git: { commits: [{ message }] } });
  skipCiMarker();
}

describe('skipCiMarker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fail', fail);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['[skip ci]', '[ci skip]', '[No CI]', '[skip pipeline]', '[pipeline skip]'])(
    'fails a body that holds %s',
    (marker) => {
      runWith(`fix: Handle x\n\nThe ${marker} marker is wrong here.`);

      expect(fail).toHaveBeenCalledOnce();
    },
  );

  it('passes the release commit and a marker without brackets', () => {
    runWith('chore(release): 8.0.0 [skip ci]');
    runWith('docs: Explain the skip-ci marker');

    expect(fail).not.toHaveBeenCalled();
  });
});
