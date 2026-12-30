/** Variables of the caller that would point a run at its profile or at its database. */
const REMOVED = ['OMP_PROFILE', 'PI_PROFILE', 'DATABASE_URL', 'TEST_DATABASE_URL'];

/** The environment of every program that works in a clone. */
export function buildChildEnv(cloneDir: string, extra: Record<string, string> = {}) {
  // biome-ignore lint/style/noProcessEnv: child processes inherit the environment of the harness
  const inherited = Object.entries(process.env).filter(
    ([name]) => REMOVED.includes(name) === false,
  );
  return {
    ...Object.fromEntries(inherited),
    // mise refuses the tools of a mise.toml in a folder that nobody has trusted.
    MISE_TRUSTED_CONFIG_PATHS: cloneDir,
    LANG: 'en_US.UTF-8',
    ...extra,
  };
}
