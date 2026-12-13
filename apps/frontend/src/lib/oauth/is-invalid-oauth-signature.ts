/**
 * Better Auth answers `{ error: 'invalid_signature' }` when the signed OAuth
 * query of the login page is expired or altered; it rejects the sign-in
 * before it checks the credentials.
 */
export function isInvalidOAuthSignature(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'error' in error &&
    error.error === 'invalid_signature'
  );
}
