/* @name GetOAuthClientByClientId */
SELECT
  oa.name,
  oa.icon,
  oa.redirect_urls
FROM auth.oauth_application oa
WHERE oa.client_id = :clientId;

/* @name GetOAuthConsentScopes */
SELECT oc.scopes
FROM auth.oauth_consent oc
WHERE oc.client_id = :clientId!
  AND oc.user_id = :userId!
  AND oc.consent_given = TRUE;

/* @name DeleteOAuthTokenByRefreshToken */
DELETE FROM auth.oauth_access_token WHERE refresh_token = :refreshTokenHash!;
