import type { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';

export interface Session {
  transport: NodeStreamableHTTPServerTransport;
  userId: string;
  /** Epoch milliseconds of the last request on this session. */
  lastSeenAt: number;
}

/**
 * Sessions live in memory and each holds a transport and an MCP server. A
 * client that opens sessions without closing them would otherwise grow the
 * map without bound.
 */
export const MAX_SESSIONS_PER_USER = 10;
/** A session without requests for this long is closed by the sweep. */
export const SESSION_IDLE_MS = 30 * 60_000;
/** How often the idle sweep runs. */
export const SESSION_SWEEP_MS = 5 * 60_000;
