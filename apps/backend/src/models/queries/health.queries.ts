/** Types generated for queries found in "src/models/queries/health.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

/** 'PingDatabase' parameters type */
export type IPingDatabaseParams = void;

/** 'PingDatabase' return type */
export interface IPingDatabaseResult {
  ok: number | null;
}

/** 'PingDatabase' query type */
export interface IPingDatabaseQuery {
  params: IPingDatabaseParams;
  result: IPingDatabaseResult;
}

const pingDatabaseIR: any = {"usedParamSet":{},"params":[],"statement":"SELECT 1 AS \"ok\""};

/**
 * Query generated from SQL:
 * ```
 * SELECT 1 AS "ok"
 * ```
 */
export const pingDatabase = new PreparedQuery<IPingDatabaseParams,IPingDatabaseResult>(pingDatabaseIR);


