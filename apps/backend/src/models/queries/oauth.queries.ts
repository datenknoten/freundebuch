/** Types generated for queries found in "src/models/queries/oauth.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

/** 'GetOAuthClientByClientId' parameters type */
export interface IGetOAuthClientByClientIdParams {
  clientId?: string | null | void;
}

/** 'GetOAuthClientByClientId' return type */
export interface IGetOAuthClientByClientIdResult {
  icon: string | null;
  name: string;
  redirect_urls: string;
}

/** 'GetOAuthClientByClientId' query type */
export interface IGetOAuthClientByClientIdQuery {
  params: IGetOAuthClientByClientIdParams;
  result: IGetOAuthClientByClientIdResult;
}

const getOAuthClientByClientIdIR: any = {"usedParamSet":{"clientId":true},"params":[{"name":"clientId","required":false,"transform":{"type":"scalar"},"locs":[{"a":100,"b":108}]}],"statement":"SELECT\n  oa.name,\n  oa.icon,\n  oa.redirect_urls\nFROM auth.oauth_application oa\nWHERE oa.client_id = :clientId"};

/**
 * Query generated from SQL:
 * ```
 * SELECT
 *   oa.name,
 *   oa.icon,
 *   oa.redirect_urls
 * FROM auth.oauth_application oa
 * WHERE oa.client_id = :clientId
 * ```
 */
export const getOAuthClientByClientId = new PreparedQuery<IGetOAuthClientByClientIdParams,IGetOAuthClientByClientIdResult>(getOAuthClientByClientIdIR);


/** 'GetOAuthConsentScopes' parameters type */
export interface IGetOAuthConsentScopesParams {
  clientId: string;
  userId: string;
}

/** 'GetOAuthConsentScopes' return type */
export interface IGetOAuthConsentScopesResult {
  scopes: string | null;
}

/** 'GetOAuthConsentScopes' query type */
export interface IGetOAuthConsentScopesQuery {
  params: IGetOAuthConsentScopesParams;
  result: IGetOAuthConsentScopesResult;
}

const getOAuthConsentScopesIR: any = {"usedParamSet":{"clientId":true,"userId":true},"params":[{"name":"clientId","required":true,"transform":{"type":"scalar"},"locs":[{"a":65,"b":74}]},{"name":"userId","required":true,"transform":{"type":"scalar"},"locs":[{"a":95,"b":102}]}],"statement":"SELECT oc.scopes\nFROM auth.oauth_consent oc\nWHERE oc.client_id = :clientId!\n  AND oc.user_id = :userId!\n  AND oc.consent_given = TRUE"};

/**
 * Query generated from SQL:
 * ```
 * SELECT oc.scopes
 * FROM auth.oauth_consent oc
 * WHERE oc.client_id = :clientId!
 *   AND oc.user_id = :userId!
 *   AND oc.consent_given = TRUE
 * ```
 */
export const getOAuthConsentScopes = new PreparedQuery<IGetOAuthConsentScopesParams,IGetOAuthConsentScopesResult>(getOAuthConsentScopesIR);


/** 'DeleteOAuthTokenByRefreshToken' parameters type */
export interface IDeleteOAuthTokenByRefreshTokenParams {
  refreshTokenHash: string;
}

/** 'DeleteOAuthTokenByRefreshToken' return type */
export type IDeleteOAuthTokenByRefreshTokenResult = void;

/** 'DeleteOAuthTokenByRefreshToken' query type */
export interface IDeleteOAuthTokenByRefreshTokenQuery {
  params: IDeleteOAuthTokenByRefreshTokenParams;
  result: IDeleteOAuthTokenByRefreshTokenResult;
}

const deleteOAuthTokenByRefreshTokenIR: any = {"usedParamSet":{"refreshTokenHash":true},"params":[{"name":"refreshTokenHash","required":true,"transform":{"type":"scalar"},"locs":[{"a":58,"b":75}]}],"statement":"DELETE FROM auth.oauth_access_token WHERE refresh_token = :refreshTokenHash!"};

/**
 * Query generated from SQL:
 * ```
 * DELETE FROM auth.oauth_access_token WHERE refresh_token = :refreshTokenHash!
 * ```
 */
export const deleteOAuthTokenByRefreshToken = new PreparedQuery<IDeleteOAuthTokenByRefreshTokenParams,IDeleteOAuthTokenByRefreshTokenResult>(deleteOAuthTokenByRefreshTokenIR);


