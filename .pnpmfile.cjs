// Optional peers that the aube resolver must not link.
//
// aube resolves an optional peer from anywhere in the workspace graph, even
// with autoInstallPeers off. apps/frontend has SvelteKit, Svelte and Vitest,
// so better-auth in apps/backend and apps/mcp-server got them as peers too, and
// `aube install --prod` put them, with Vite, esbuild, TypeScript and jsdom, into
// the production image.
//
// Freundebuch imports only `better-auth`, `better-auth/plugins` and
// `better-auth/svelte`, and none of them loads these peers. The subpaths that
// do are `better-auth/svelte-kit` and the test utilities; a package that starts
// to use one of them must remove the peer from this list.
//
// aube runs this hook only for manifests that it fetches from the registry.
// After a change here, regenerate the lockfile with
// `aube install --lockfile-only --force`.
const UNUSED_OPTIONAL_PEERS = {
  'better-auth': ['@sveltejs/kit', 'svelte', 'vitest'],
};

function readPackage(pkg) {
  const unused = UNUSED_OPTIONAL_PEERS[pkg.name];
  if (unused === undefined) {
    return pkg;
  }
  for (const name of unused) {
    if (pkg.peerDependencies !== undefined) {
      delete pkg.peerDependencies[name];
    }
    if (pkg.peerDependenciesMeta !== undefined) {
      delete pkg.peerDependenciesMeta[name];
    }
  }
  return pkg;
}

module.exports = { hooks: { readPackage } };
