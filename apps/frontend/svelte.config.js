import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

// In development the SPA can talk to an API on another origin; photos are
// served by that API too. In production everything is same-origin.
const apiUrl = process.env.PUBLIC_API_URL;
const apiOrigins = apiUrl !== undefined && apiUrl !== '' ? [new URL(apiUrl).origin] : [];

// Own components compile in runes mode; dependencies keep their own mode.
function enableRunes({ filename }) {
  return filename.includes('node_modules') === false ? { runes: true } : undefined;
}

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  vitePlugin: { dynamicCompileOptions: enableRunes },

  kit: {
    adapter: adapter({
      pages: 'build',
      assets: 'build',
      fallback: 'index.html',
      precompress: false,
      strict: true,
    }),
    alias: {
      $lib: './src/lib',
      $shared: '../../packages/shared/dist/src/index.js',
    },
    // A script CSP needs the hash of SvelteKit's inline bootstrap script, which
    // changes per build, so SvelteKit writes the policy into a meta tag of the
    // generated pages. nginx adds the directives that a meta tag cannot carry
    // (frame-ancestors) as a header.
    csp: {
      mode: 'hash',
      directives: {
        'default-src': ['self'],
        // SvelteKit adds the hash of its inline bootstrap script.
        'script-src': ['self'],
        // Svelte transitions inject style elements at runtime.
        'style-src': ['self', 'unsafe-inline'],
        // OpenStreetMap tiles (AddressMap.svelte) and friend photos that CardDAV
        // clients sync as remote https URLs (Mapper.php keeps any http(s) PHOTO URI).
        'img-src': ['self', 'data:', 'blob:', 'https:', ...apiOrigins],
        'connect-src': ['self', ...apiOrigins],
        'font-src': ['self'],
        // The Sentry session replay runs in a blob worker.
        'worker-src': ['self', 'blob:'],
        'object-src': ['none'],
        'base-uri': ['self'],
        'form-action': ['self'],
      },
    },
  },
};

export default config;
