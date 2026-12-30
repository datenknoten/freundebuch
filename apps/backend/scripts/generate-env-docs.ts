import { readFileSync, writeFileSync } from 'node:fs';
import { ConfigSchema } from '../src/config.js';
import { ENV_DOCS } from '../src/env-docs.js';
import { renderEnvTable } from '../src/utils/render-env-table.js';
import { replaceGeneratedBlock } from '../src/utils/replace-generated-block.js';

const DOC_PATH = new URL('../../../docs/self-hosting.md', import.meta.url);

const table = renderEnvTable(ConfigSchema.props, ENV_DOCS);
writeFileSync(
  DOC_PATH,
  replaceGeneratedBlock(readFileSync(DOC_PATH, 'utf8'), 'backend-env', table),
);
