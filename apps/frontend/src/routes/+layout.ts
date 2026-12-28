import { loadClientConfig } from '$lib/config.js';

export function load() {
  return { config: loadClientConfig() };
}
