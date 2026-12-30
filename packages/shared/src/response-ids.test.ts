import { describe, expect, it } from 'vitest';
import * as shared from './index.js';

interface IdProperty {
  path: string;
  value: unknown;
}

const ID_KEY = /^id$|Id$/;

function isRecord(node: unknown): node is Record<string, unknown> {
  return typeof node === 'object' && node !== null;
}

function isNullish(node: unknown) {
  return isRecord(node) === true && node.unit === null;
}

/** Whether a node of ArkType's JSON form accepts strings only (besides `null`/`undefined`). */
function isStringNode(node: unknown): boolean {
  if (node === 'string') {
    return true;
  }
  if (Array.isArray(node) === true) {
    const branches = node.filter((branch) => isNullish(branch) === false);
    return branches.length > 0 && branches.every(isStringNode) === true;
  }
  if (isRecord(node) === false) {
    return false;
  }
  return node.domain === 'string' || typeof node.unit === 'string';
}

function collectIdProperties(node: unknown, path: string): IdProperty[] {
  if (Array.isArray(node) === true) {
    return node.flatMap((child) => collectIdProperties(child, path));
  }
  if (isRecord(node) === false) {
    return [];
  }
  if (typeof node.key === 'string' && node.value !== undefined) {
    const propertyPath = `${path}.${node.key}`;
    const nested = collectIdProperties(node.value, propertyPath);
    if (ID_KEY.test(node.key) === true) {
      return [{ path: propertyPath, value: node.value }, ...nested];
    }
    return nested;
  }
  return Object.values(node).flatMap((child) => collectIdProperties(child, path));
}

function collectResponseIds() {
  return Object.entries(shared)
    .filter(([name]) => name.endsWith('ResponseSchema'))
    .flatMap(([name, schema]) => collectIdProperties((schema as { json: unknown }).json, name));
}

describe('response identifiers', () => {
  it('are strings, never database serial ids', () => {
    const ids = collectResponseIds();
    const numeric = ids.filter((id) => isStringNode(id.value) === false).map((id) => id.path);

    expect(ids.length).toBeGreaterThan(0);
    expect(numeric, 'expose the external_id (a string), not the serial id').toEqual([]);
  });
});
