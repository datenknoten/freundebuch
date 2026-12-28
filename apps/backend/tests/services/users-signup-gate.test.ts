import type pg from 'pg';
import pino from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { SignupDisabledError } from '../../src/errors/signup-disabled.error.js';
import type { FriendsService } from '../../src/services/friends/friends.service.js';
import { UsersService } from '../../src/services/users.service.js';

/** A service over a fake pool whose HasAnyUser query answers `hasAnyUser`. */
function serviceWith(options: { hasAnyUser: boolean; allowSignup: boolean }) {
  const query = vi.fn().mockResolvedValue({ rows: [{ has_any_user: options.hasAnyUser }] });
  const service = new UsersService({
    db: { query } as unknown as pg.Pool,
    logger: pino({ level: 'silent' }),
    // The sign-up gate never touches friends.
    friendsService: {} as FriendsService,
    allowSignup: options.allowSignup,
  });
  return { service, query };
}

describe('UsersService.assertSignupAllowed', () => {
  it('lets the first account register', async () => {
    const { service } = serviceWith({ hasAnyUser: false, allowSignup: false });

    await expect(service.assertSignupAllowed()).resolves.toBeUndefined();
  });

  it('refuses every later account', async () => {
    const { service } = serviceWith({ hasAnyUser: true, allowSignup: false });

    await expect(service.assertSignupAllowed()).rejects.toThrow(SignupDisabledError);
  });

  it('stays open without a query when sign-up is allowed', async () => {
    const { service, query } = serviceWith({ hasAnyUser: true, allowSignup: true });

    await expect(service.assertSignupAllowed()).resolves.toBeUndefined();
    expect(query).not.toHaveBeenCalled();
  });
});
