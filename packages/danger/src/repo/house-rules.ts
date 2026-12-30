/**
 * The house review rules of typescript-conventions that Biome does not check.
 * `house-rules.test.ts` runs them over every source file of the repository.
 */
import ts from 'typescript';

export type HouseRule = 'G13' | 'G12' | 'M5' | 'M15' | 'E5' | 'S6' | 'P2';

export interface HouseRuleViolation {
  rule: HouseRule;
  line: number;
  message: string;
}

interface Finding {
  rule: HouseRule;
  position: number;
  fix: string;
}

interface Script {
  code: string;
  /** Lines of the file before the first line of `code`. */
  lineOffset: number;
}

const SVELTE_SCRIPT = /<script(?:\s+[\w-]+(?:=(?:"[^"]*"|'[^']*'))?)*\s*>([\s\S]*?)<\/script>/g;
const WORKSPACE_BARREL = /^(apps|packages)\/[^/]+\/src\/index\.ts$/;
const BOOLEAN_NAME = /^(is|has|can|should)($|[A-Z0-9_])|^(IS|HAS|CAN|SHOULD)_/;
const LOOKUP_NAME = /^(find|get)($|[A-Z0-9_])/;
const LOG_LEVELS: Record<string, true> = {
  trace: true,
  debug: true,
  info: true,
  warn: true,
  error: true,
  fatal: true,
};
const TEST_CALLS: Record<string, true> = { describe: true, it: true, test: true };
const RUNES: Record<string, true> = { $state: true, $derived: true };
/** SvelteKit fixes the names of these page options. */
const PAGE_OPTIONS: Record<string, true> = { ssr: true, csr: true, prerender: true };
const COMPARISONS = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.InstanceOfKeyword,
  ts.SyntaxKind.InKeyword,
]);
const LOGICAL = new Set([ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken]);

function scriptsOf(path: string, source: string) {
  if (path.endsWith('.svelte') === false) {
    return [{ code: source, lineOffset: 0 }] satisfies Script[];
  }
  return [...source.matchAll(SVELTE_SCRIPT)].map(function toScript(match) {
    const code = match[1] ?? '';
    const start = match.index + match[0].length - '</script>'.length - code.length;
    return { code, lineOffset: source.slice(0, start).split('\n').length - 1 } satisfies Script;
  });
}

/** Whether the expression is visibly a boolean without a type checker. */
function isBooleanExpression(expression: ts.Expression): boolean {
  if (ts.isParenthesizedExpression(expression) === true) {
    return isBooleanExpression(expression.expression);
  }
  if (
    expression.kind === ts.SyntaxKind.TrueKeyword ||
    expression.kind === ts.SyntaxKind.FalseKeyword
  ) {
    return true;
  }
  if (ts.isPrefixUnaryExpression(expression) === true) {
    return expression.operator === ts.SyntaxKind.ExclamationToken;
  }
  if (ts.isBinaryExpression(expression) === true) {
    const operator = expression.operatorToken.kind;
    if (COMPARISONS.has(operator) === true) {
      return true;
    }
    return (
      LOGICAL.has(operator) === true &&
      isBooleanExpression(expression.left) === true &&
      isBooleanExpression(expression.right) === true
    );
  }
  if (
    ts.isCallExpression(expression) === true &&
    ts.isIdentifier(expression.expression) === true &&
    RUNES[expression.expression.text] === true
  ) {
    const [value] = expression.arguments;
    return value !== undefined && isBooleanExpression(value) === true;
  }
  return false;
}

function findUnnamedBoolean(node: ts.VariableDeclaration) {
  if (ts.isIdentifier(node.name) === false || BOOLEAN_NAME.test(node.name.text) === true) {
    return undefined;
  }
  const isTypedBoolean = node.type?.kind === ts.SyntaxKind.BooleanKeyword;
  const isBooleanValue =
    node.initializer !== undefined && isBooleanExpression(node.initializer) === true;
  if (isTypedBoolean === false && isBooleanValue === false) {
    return undefined;
  }
  return {
    rule: 'M5',
    position: node.name.getStart(),
    fix: `\`${node.name.text}\` holds a boolean; start its name with is, has, can or should.`,
  } satisfies Finding;
}

/** The `return null` statements of a function body, without those of nested functions. */
function nullReturns(body: ts.Node) {
  const returns: ts.ReturnStatement[] = [];
  function visit(node: ts.Node) {
    if (ts.isFunctionLike(node) === true) {
      return;
    }
    if (
      ts.isReturnStatement(node) === true &&
      node.expression?.kind === ts.SyntaxKind.NullKeyword
    ) {
      returns.push(node);
    }
    ts.forEachChild(node, visit);
  }
  ts.forEachChild(body, visit);
  return returns;
}

function findNullLookups(node: ts.FunctionDeclaration | ts.MethodDeclaration) {
  const name = node.name?.getText();
  if (name === undefined || LOOKUP_NAME.test(name) === false || node.body === undefined) {
    return [];
  }
  return nullReturns(node.body).map(
    (statement) =>
      ({
        rule: 'M15',
        position: statement.getStart(),
        fix: `\`${name}\` returns null for an absent value; return undefined.`,
      }) satisfies Finding,
  );
}

function findUndefinedProperty(node: ts.PropertyDeclaration | ts.PropertySignature) {
  const type = node.type;
  if (
    type === undefined ||
    ts.isUnionTypeNode(type) === false ||
    type.types.some((member) => member.kind === ts.SyntaxKind.UndefinedKeyword) === false
  ) {
    return undefined;
  }
  return {
    rule: 'M15',
    position: node.getStart(),
    fix: `\`${node.name.getText()}\` is typed \`| undefined\`; make the property optional.`,
  } satisfies Finding;
}

function findInterpolatedLog(node: ts.CallExpression) {
  const callee = node.expression;
  if (
    ts.isPropertyAccessExpression(callee) === false ||
    LOG_LEVELS[callee.name.text] !== true ||
    /logger$/i.test(callee.expression.getText()) === false ||
    node.arguments.some(ts.isTemplateExpression) === false
  ) {
    return undefined;
  }
  return {
    rule: 'E5',
    position: node.getStart(),
    fix: 'Log values as fields: logger.info({ value }, "message"), never in the message.',
  } satisfies Finding;
}

/** The names that the file imports from vitest. */
function vitestImports(file: ts.SourceFile) {
  const names = new Set<string>();
  for (const statement of file.statements) {
    if (
      ts.isImportDeclaration(statement) === false ||
      ts.isStringLiteral(statement.moduleSpecifier) === false ||
      statement.moduleSpecifier.text !== 'vitest'
    ) {
      continue;
    }
    const bindings = statement.importClause?.namedBindings;
    if (bindings !== undefined && ts.isNamedImports(bindings) === true) {
      for (const element of bindings.elements) {
        names.add(element.name.text);
      }
    }
  }
  return names;
}

/** `describe` in `describe(…)`, `it` in `it.each(…)(…)`. */
function rootCallee(expression: ts.Expression): string | undefined {
  if (ts.isIdentifier(expression) === true) {
    return expression.text;
  }
  if (ts.isPropertyAccessExpression(expression) === true) {
    return rootCallee(expression.expression);
  }
  if (ts.isCallExpression(expression) === true) {
    return rootCallee(expression.expression);
  }
  return undefined;
}

function findExportedName(node: ts.Node) {
  if (
    (ts.isFunctionDeclaration(node) === false && ts.isClassDeclaration(node) === false) ||
    node.name === undefined
  ) {
    return undefined;
  }
  const isExported = node.modifiers?.some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
  );
  return isExported === true ? { name: node.name.text, position: node.getStart() } : undefined;
}

function findTodoComments(file: ts.SourceFile) {
  const seen = new Set<number>();
  const findings: Finding[] = [];
  const text = file.text;
  function collect(ranges: readonly ts.CommentRange[] | undefined) {
    for (const range of ranges ?? []) {
      if (seen.has(range.pos) === true) {
        continue;
      }
      seen.add(range.pos);
      if (/\b(TODO|FIXME)\b/.test(text.slice(range.pos, range.end)) === true) {
        findings.push({
          rule: 'S6',
          position: range.pos,
          fix: 'Open an issue and delete the TODO comment.',
        });
      }
    }
  }
  function visit(node: ts.Node) {
    collect(ts.getLeadingCommentRanges(text, node.getFullStart()));
    collect(ts.getTrailingCommentRanges(text, node.getEnd()));
    for (const child of node.getChildren(file)) {
      visit(child);
    }
  }
  visit(file);
  return findings;
}

function findInScript(path: string, code: string) {
  const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const isTest = path.endsWith('.test.ts');
  const isRouteFile = /\/\+[^/]*$/.test(path);
  const isHelper =
    isRouteFile === true ||
    path.includes('/src/lib/test/') === true ||
    /^(apps|packages)\/[^/]+\/tests\//.test(path) === true;
  const hasUnitRule = isTest === false && isHelper === false && path.endsWith('.svelte') === false;
  const imported = vitestImports(file);
  const exportedNames = new Set<string>();
  const findings: Finding[] = findTodoComments(file);

  function add(finding: Finding | undefined) {
    if (finding !== undefined) {
      findings.push(finding);
    }
  }

  function visit(node: ts.Node) {
    if (isTest === false) {
      if (ts.isVariableDeclaration(node) === true) {
        const isPageOption =
          isRouteFile === true &&
          ts.isIdentifier(node.name) === true &&
          PAGE_OPTIONS[node.name.text] === true;
        if (isPageOption === false) {
          add(findUnnamedBoolean(node));
        }
      }
      if (ts.isFunctionDeclaration(node) === true || ts.isMethodDeclaration(node) === true) {
        findings.push(...findNullLookups(node));
      }
      if (ts.isPropertyDeclaration(node) === true || ts.isPropertySignature(node) === true) {
        add(findUndefinedProperty(node));
      }
    }
    if (ts.isCallExpression(node) === true) {
      add(findInterpolatedLog(node));
      const callee = rootCallee(node.expression);
      if (
        isTest === true &&
        callee !== undefined &&
        TEST_CALLS[callee] === true &&
        imported.has(callee) === false
      ) {
        add({
          rule: 'P2',
          position: node.getStart(),
          fix: `Import \`${callee}\` from 'vitest'.`,
        });
        imported.add(callee);
      }
    }
    ts.forEachChild(node, visit);
  }
  ts.forEachChild(file, visit);

  if (hasUnitRule === true) {
    for (const statement of file.statements) {
      const unit = findExportedName(statement);
      if (unit === undefined || exportedNames.has(unit.name) === true) {
        continue;
      }
      exportedNames.add(unit.name);
      if (exportedNames.size > 1) {
        add({
          rule: 'G13',
          position: unit.position,
          fix: `One exported unit per file: move \`${unit.name}\` to its own kebab-case module.`,
        });
      }
    }
  }

  return { file, findings };
}

/**
 * Check one source file against the house review rules. `path` is relative to
 * the repository root; it decides which rules apply.
 */
export function findHouseRuleViolations(path: string, source: string) {
  const violations: HouseRuleViolation[] = [];
  if (path.endsWith('/index.ts') === true && WORKSPACE_BARREL.test(path) === false) {
    violations.push({
      rule: 'G12',
      line: 1,
      message: `${path}:1 Only a workspace root has a barrel; import the module directly and delete this index.ts.`,
    });
  }
  for (const script of scriptsOf(path, source)) {
    const { file, findings } = findInScript(path, script.code);
    for (const finding of findings) {
      const line =
        file.getLineAndCharacterOfPosition(finding.position).line + 1 + script.lineOffset;
      violations.push({
        rule: finding.rule,
        line,
        message: `${path}:${line} ${finding.fix}`,
      });
    }
  }
  return violations;
}
