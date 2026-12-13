/**
 * The signed part of the authorize query that Better Auth appends to the
 * consent page URL: `sig`, the `ba_param` list, and every parameter that the
 * list names. Undefined when the URL carries no signed query.
 *
 * Mirrors `buildSignedOAuthQuery` of `@better-auth/oauth-provider`, which the
 * package does not export.
 */
export function buildSignedOAuthQuery(search: string) {
  const params = new URLSearchParams(search);
  const signedNames = new Set(params.getAll('ba_param'));
  if (params.has('sig') === false || signedNames.size === 0) {
    return undefined;
  }
  const signed = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    if (key === 'sig' || key === 'ba_param' || signedNames.has(key) === true) {
      signed.append(key, value);
    }
  }
  return signed.toString();
}
