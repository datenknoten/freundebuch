import type { Context } from 'hono';
import type { AppContext } from '../types/context.js';

export function getAuthUser(c: Context<AppContext>) {
  return c.get('user');
}
