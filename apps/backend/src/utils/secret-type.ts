import { type } from 'arktype';

// The dev compose default and .env.example placeholders are rejected on
// purpose, so a copied dev secret cannot reach production. narrow() rather
// than and(/regex/) because the arktype summary for a negative lookahead is
// `must be matched by /^(?!...)/`, which tells the operator nothing.
const PLACEHOLDER_SECRET = /change-this|your-secret|REPLACE/;

/** A generated secret: at least 32 characters, never a documented placeholder. */
export const SecretType = type('string >= 32').narrow((value, ctx) =>
  PLACEHOLDER_SECRET.test(value) === true
    ? ctx.mustBe('a generated secret (e.g. `openssl rand -hex 32`), not the placeholder')
    : true,
);
