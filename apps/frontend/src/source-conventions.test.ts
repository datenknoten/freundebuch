/**
 * The design and copy rules of the frontend, checked against the source. Each failure message
 * names its fix; `docs/design-language.md` says why.
 */
import { parse } from 'svelte/compiler';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { SURFACE_CLASSES } from '$lib/components/ui/surface-classes.js';

interface Attribute {
  name: string;
  /** Static text of the value, with the strings of its expressions. */
  text: string;
  /** Names referenced by the value, such as `FOCUS_RING`. */
  references: string[];
  /** True when the whole value is literal text. */
  isLiteral: boolean;
}

interface Element {
  name: string;
  line: number;
  attributes: Map<string, Attribute>;
  classes: string;
  classReferences: string[];
}

interface Snippet {
  text: string;
  line: number;
}

interface Hit {
  line: number;
  detail: string;
}

type Detector = (file: SourceFile) => Hit[];

interface SourceFile {
  path: string;
  source: string;
  elements: Element[];
  /** Class attributes and string literals: everything that can carry utility classes. */
  classStrings: Snippet[];
  /** Static text nodes of the markup. */
  markupText: Snippet[];
  imports: { from: string; names: string[]; line: number }[];
}

type Node = Record<string, unknown> & { type: string; start?: number };

const SVELTE = import.meta.glob('/src/**/*.svelte', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const TYPESCRIPT = import.meta.glob(['/src/**/*.ts', '!/src/**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const EVERY_FILE = import.meta.glob('/src/**/*.{svelte,ts,css,html,json}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const ELEMENT_TYPES = new Set([
  'RegularElement',
  'Component',
  'SvelteElement',
  'SvelteComponent',
  'TitleElement',
]);

function lineAt(source: string, offset: number) {
  return source.slice(0, offset).split('\n').length;
}

function isNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && 'type' in value;
}

function collectNodes(value: unknown, found: Node[] = []) {
  if (Array.isArray(value) === true) {
    for (const item of value) {
      collectNodes(item, found);
    }
    return found;
  }
  if (typeof value !== 'object' || value === null) {
    return found;
  }
  if (isNode(value) === true) {
    found.push(value);
  }
  for (const [key, child] of Object.entries(value)) {
    if (key !== 'metadata' && key !== 'parent') {
      collectNodes(child, found);
    }
  }
  return found;
}

/** The literal string a node carries, if any. */
function stringOf(node: Node) {
  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }
  if (node.type === 'TemplateElement') {
    return (node.value as { raw: string }).raw;
  }
  return undefined;
}

function toAttribute(node: Node) {
  const parts = collectNodes(node.value);
  const texts: string[] = [];
  const references: string[] = [];
  for (const part of parts) {
    const literal = part.type === 'Text' ? String(part.data) : stringOf(part);
    if (literal !== undefined) {
      texts.push(literal);
    }
    if (part.type === 'Identifier') {
      references.push(String(part.name));
    }
  }
  return {
    name: String(node.name),
    text: texts.join(' '),
    references,
    isLiteral: parts.every((part) => part.type === 'Text'),
  };
}

function toElement(node: Node, source: string) {
  const attributes = new Map<string, Attribute>();
  const classes: string[] = [];
  const classReferences: string[] = [];
  for (const child of node.attributes as Node[]) {
    if (child.type === 'ClassDirective') {
      classes.push(String(child.name));
    }
    if (child.type !== 'Attribute') {
      continue;
    }
    const attribute = toAttribute(child);
    attributes.set(attribute.name, attribute);
    if (attribute.name === 'class') {
      classes.push(attribute.text);
      classReferences.push(...attribute.references);
    }
  }
  return {
    name: String(node.name),
    line: lineAt(source, node.start ?? 0),
    attributes,
    classes: classes.join(' '),
    classReferences,
  };
}

function toImport(node: Node, source: string) {
  const specifiers = node.specifiers as { local: { name: string } }[];
  return {
    from: String((node.source as { value: string }).value),
    names: specifiers.map((specifier) => specifier.local.name),
    line: lineAt(source, node.start ?? 0),
  };
}

/** Commands and config samples are code, not copy. */
const CODE_ELEMENTS = ['code', 'pre', 'kbd'];

function isCodeElement(node: Node) {
  return node.type === 'RegularElement' && CODE_ELEMENTS.includes(String(node.name)) === true;
}

function isInside(offset: number, ranges: Node[]) {
  return ranges.some((node) => offset > (node.start ?? 0) && offset < Number(node.end));
}

function readSvelte(path: string, source: string) {
  const root = parse(source, { modern: true });
  const file: SourceFile = {
    path,
    source,
    elements: [],
    classStrings: [],
    markupText: [],
    imports: [],
  };
  const nodes = collectNodes([root.module, root.instance, root.fragment]);
  const samples = nodes.filter(isCodeElement);
  for (const node of nodes) {
    const literal = stringOf(node);
    if (literal !== undefined) {
      file.classStrings.push({ text: literal, line: lineAt(source, node.start ?? 0) });
    }
    if (node.type === 'ImportDeclaration') {
      file.imports.push(toImport(node, source));
    }
    if (ELEMENT_TYPES.has(node.type) === true) {
      const element = toElement(node, source);
      file.elements.push(element);
      file.classStrings.push({ text: element.classes, line: element.line });
    }
    if (node.type === 'Fragment') {
      for (const child of node.nodes as Node[]) {
        if (child.type === 'Text' && isInside(child.start ?? 0, samples) === false) {
          file.markupText.push({
            text: String(child.data),
            line: lineAt(source, child.start ?? 0),
          });
        }
      }
    }
  }
  return file;
}

function readTypeScript(path: string, source: string) {
  const file: SourceFile = {
    path,
    source,
    elements: [],
    classStrings: [],
    markupText: [],
    imports: [],
  };
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  function visit(node: ts.Node) {
    if (ts.isStringLiteralLike(node) === true || ts.isTemplateLiteralToken(node) === true) {
      const { text } = node as ts.LiteralLikeNode;
      file.classStrings.push({ text, line: lineAt(source, node.getStart(tree)) });
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return file;
}

function isScanned([path]: [string, string]) {
  return (
    path.startsWith('/src/lib/editor/inline-preview/') === false && path.endsWith('.d.ts') === false
  );
}

function toSvelteFile([path, source]: [string, string]) {
  return readSvelte(path.slice(1), source);
}

function toTypeScriptFile([path, source]: [string, string]) {
  return readTypeScript(path.slice(1), source);
}

const FILES = [
  ...Object.entries(SVELTE).filter(isScanned).map(toSvelteFile),
  ...Object.entries(TYPESCRIPT).filter(isScanned).map(toTypeScriptFile),
];

interface Violation {
  file: string;
  line: number;
  detail: string;
}

interface Exemption {
  rule: string;
  file: RegExp;
  detail: RegExp;
  reason: string;
}

const EXEMPTIONS: Exemption[] = [
  {
    rule: 'heading sizes',
    file: /^src\/routes\/\+page\.svelte$/,
    detail: /text-6xl/,
    reason: 'the landing hero is larger than every page heading (design-language.md)',
  },
  {
    rule: 'sage',
    file: /Avatar[^/]*\.svelte$/,
    detail: /-sage/,
    reason: 'sage is the colour of avatar fallbacks',
  },
  {
    rule: 'brand hex',
    file: /^src\/lib\/.*relationship-categories\.ts$/,
    detail: /#/,
    reason: 'the data palette of the relationship categories',
  },
  {
    rule: 'page shell',
    file: /^src\/routes\/\+page\.svelte$/,
    detail: /max-w-/,
    reason: 'the landing page is no app page',
  },
  {
    rule: 'min-h-screen',
    file: /^src\/routes\/\+layout\.svelte$/,
    detail: /min-h-screen/,
    reason: 'the layout owns the viewport height',
  },
  {
    rule: 'locale dates',
    file: /^src\/lib\/i18n\/format-date\.ts$/,
    detail: /toLocaleDateString/,
    reason: 'the one formatter bound to the app language',
  },
  {
    rule: 'untranslated markup',
    file: /^src\/routes\/(privacy|terms)\/\+page\.svelte$/,
    detail: /./,
    reason: 'the legal texts are English on purpose (legal.englishOnly)',
  },
];

/** Brand and protocol names that read the same in every language. */
const UNTRANSLATED_TERMS = ['Freundebuch', 'CardDAV', 'Matrix', 'Telegram', 'Discord'];

function isExempt(rule: string, violation: Violation) {
  return EXEMPTIONS.some((exemption) => matches(exemption, rule, violation));
}

function matches(exemption: Exemption, rule: string, violation: Violation) {
  return (
    exemption.rule === rule &&
    exemption.file.test(violation.file) === true &&
    exemption.detail.test(violation.detail) === true
  );
}

/** Every finding of every rule before exemptions, for the stale-exemption check. */
const findings = new Map<string, Violation[]>();

/** `file:line detail` for each violation that no exemption covers. */
function report(rule: string, detect: Detector) {
  const found: Violation[] = [];
  for (const file of FILES) {
    for (const hit of detect(file)) {
      found.push({ file: file.path, ...hit });
    }
  }
  findings.set(rule, found);
  const lines = found
    .filter((violation) => isExempt(rule, violation) === false)
    .map((violation) => `${violation.file}:${violation.line} ${violation.detail}`);
  return [...new Set(lines)];
}

function tokensOf(text: string, pattern: RegExp, line: number) {
  return text
    .split(/\s+/)
    .filter((token) => pattern.test(token) === true)
    .map((detail) => ({ line, detail }));
}

function classTokens(pattern: RegExp) {
  function detect(file: SourceFile) {
    const hits: Hit[] = [];
    for (const { text, line } of file.classStrings) {
      hits.push(...tokensOf(text, pattern, line));
    }
    return hits;
  }
  return detect;
}

function inFolder(folder: string, detect: Detector) {
  function detectInFolder(file: SourceFile) {
    return file.path.startsWith(folder) === true ? detect(file) : [];
  }
  return detectInFolder;
}

function outsideUi(detect: Detector) {
  function detectOutsideUi(file: SourceFile) {
    return file.path.startsWith('src/lib/components/ui/') === true ? [] : detect(file);
  }
  return detectOutsideUi;
}

function elementsWhere(predicate: (element: Element, file: SourceFile) => boolean) {
  function detect(file: SourceFile) {
    const hits: Hit[] = [];
    for (const element of file.elements) {
      if (predicate(element, file) === true) {
        hits.push({ line: element.line, detail: `<${element.name} ${element.classes}>` });
      }
    }
    return hits;
  }
  return detect;
}

function classStringsWhere(predicate: (tokens: string[], text: string) => boolean) {
  function detect(file: SourceFile) {
    const hits: Hit[] = [];
    for (const { text, line } of file.classStrings) {
      if (predicate(text.split(/\s+/), text) === true) {
        hits.push({ line, detail: text });
      }
    }
    return hits;
  }
  return detect;
}

function isHeading(element: Element) {
  return /^h[1-6]$/.test(element.name);
}

function hasClass(element: Element, pattern: RegExp) {
  return element.classes.split(/\s+/).some((token) => pattern.test(token) === true);
}

function isUnfocusableButton(element: Element) {
  return (
    element.name === 'button' &&
    element.classReferences.includes('FOCUS_RING') === false &&
    element.classes.includes('focus-visible:') === false
  );
}

function iconNames(file: SourceFile) {
  return new Set(
    file.imports
      .filter((entry) => entry.from.startsWith('svelte-heros-v2/') === true)
      .flatMap((entry) => entry.names),
  );
}

function isOutlineIconWithoutStroke(element: Element, file: SourceFile) {
  return (
    iconNames(file).has(element.name) === true &&
    element.attributes.get('variation')?.text !== 'solid' &&
    element.attributes.get('strokeWidth')?.text !== '2'
  );
}

function isOffScaleIcon(element: Element, file: SourceFile) {
  return (
    iconNames(file).has(element.name) === true &&
    hasClass(element, /^(\S+:)?[wh]-(?!(4|5|6|12)$)[\d.]+$/) === true
  );
}

function isFakeControl(element: Element) {
  const role = element.attributes.get('role')?.text;
  const tabindex = element.attributes.get('tabindex')?.text;
  const isRoleButton =
    ['span', 'div'].includes(element.name) === true && /^(button|link)$/.test(role ?? '') === true;
  const isFocusable = ['span', 'div', 'li'].includes(element.name) === true && tabindex === '0';
  return isRoleButton === true || isFocusable === true;
}

function hasWords(text: string) {
  let rest = text;
  for (const term of UNTRANSLATED_TERMS) {
    rest = rest.replaceAll(term, '');
  }
  return /[A-Za-z]{2,}/.test(rest);
}

const COPY_ATTRIBUTES = ['aria-label', 'title', 'placeholder', 'alt'];

function copyOf(element: Element) {
  const copy: Snippet[] = [];
  for (const name of COPY_ATTRIBUTES) {
    const attribute = element.attributes.get(name);
    if (attribute?.isLiteral === true) {
      copy.push({ line: element.line, text: attribute.text });
    }
  }
  return copy;
}

function untranslated(file: SourceFile) {
  return copyAndText(file)
    .filter(({ text }) => hasWords(text) === true)
    .map(({ text, line }) => ({ line, detail: text.trim() }));
}

function copyAndText(file: SourceFile) {
  return [...file.markupText, ...file.elements.flatMap(copyOf)];
}

function isAbsentFromCopy(term: string) {
  return FILES.flatMap(copyAndText).every(({ text }) => text.includes(term) === false);
}

function sourceMatches(pattern: RegExp) {
  function detect(file: SourceFile) {
    const hits: Hit[] = [];
    for (const match of file.source.matchAll(pattern)) {
      hits.push({ line: lineAt(file.source, match.index), detail: match[0] });
    }
    return hits;
  }
  return detect;
}

function toastUses(file: SourceFile) {
  const named: Hit[] = file.elements.map((element) => ({
    line: element.line,
    detail: element.name,
  }));
  for (const { line, from, names } of file.imports) {
    for (const detail of [from, ...names]) {
      named.push({ line, detail });
    }
  }
  return named.filter(({ detail }) => /toast/i.test(detail) === true);
}

const BRAND_HEX = /#(8b9d83|d4a574|2d5016|3a6b1e|1f3810)/gi;

const sectionHeading = SURFACE_CLASSES.sectionHeading;

function hasToken(tokens: string[], pattern: RegExp) {
  return tokens.some((token) => pattern.test(token) === true);
}

function isSurface(tokens: string[]) {
  return (
    hasToken(tokens, /^bg-white$/) === true &&
    hasToken(tokens, /^rounded-(lg|xl|2xl)$/) === true &&
    hasToken(tokens, /^shadow(-|$)/) === true
  );
}

function isChip(tokens: string[]) {
  return (
    hasToken(tokens, /^rounded-full$/) === true &&
    hasToken(tokens, /^text-xs$/) === true &&
    hasToken(tokens, /^px-/) === true
  );
}

function isUnused(exemption: Exemption) {
  const found = findings.get(exemption.rule) ?? [];
  return found.every((violation) => matches(exemption, exemption.rule, violation) === false);
}

describe('frontend source conventions', () => {
  it('draws icons with svelte-heros-v2, not inline SVG', () => {
    expect(
      report(
        'inline svg',
        elementsWhere((element) => /^(svg|path)$/.test(element.name)),
      ),
    ).toEqual([]);
  });

  it('styles focus with focus-visible: or FOCUS_RING, never focus:', () => {
    expect(report('focus', classTokens(/(^|:)(group-|peer-)?focus:/))).toEqual([]);
  });

  it('stacks with the z-(--z-…) tokens', () => {
    expect(report('z-index', classTokens(/(^|:)-?z-(\d+|\[.*\])$/))).toEqual([]);
  });

  it('names what transitions instead of transition-all', () => {
    expect(report('transition-all', classTokens(/(^|:)transition-all$/))).toEqual([]);
  });

  it('ships the light theme only (no dark: classes)', () => {
    expect(report('dark', classTokens(/(^|:)dark:/))).toEqual([]);
  });

  it('sets headings in the heading font, regular weight (HEADING_CLASSES)', () => {
    const detect = elementsWhere(
      (element) =>
        isHeading(element) === true && hasClass(element, /^font-(body|semibold|bold)$/) === true,
    );
    expect(report('heading font', detect)).toEqual([]);
  });

  it('sizes headings with HEADING_CLASSES', () => {
    const detect = elementsWhere(
      (element) =>
        isHeading(element) === true &&
        hasClass(element, /(^|:)text-(xs|sm|base|lg|\d?xl)$/) === true,
    );
    expect(report('heading sizes', detect)).toEqual([]);
  });

  it('gives raw buttons a focus ring ({FOCUS_RING} or ui/Button)', () => {
    expect(report('button focus', outsideUi(elementsWhere(isUnfocusableButton)))).toEqual([]);
  });

  it('fills buttons through a ui/Button variant', () => {
    const detect = elementsWhere(
      (element) =>
        element.name === 'button' &&
        hasClass(element, /^(bg-forest|bg-red-600|bg-amber-600)$/) === true,
    );
    expect(report('filled button', outsideUi(detect))).toEqual([]);
  });

  it('keeps sage for avatars', () => {
    expect(
      report('sage', classTokens(/(^|:)(bg|text|border|ring|fill|stroke)-sage($|\/)/)),
    ).toEqual([]);
  });

  it('keeps the brand hex values in app.css and the data palette', () => {
    expect(report('brand hex', sourceMatches(BRAND_HEX))).toEqual([]);
  });

  it('draws outline icons with strokeWidth="2"', () => {
    expect(report('icon stroke', elementsWhere(isOutlineIconWithoutStroke))).toEqual([]);
  });

  it('sizes icons on the 4, 5, 6, 12 scale', () => {
    expect(report('icon size', elementsWhere(isOffScaleIcon))).toEqual([]);
  });

  it('uses rounded-lg, not rounded-md', () => {
    expect(report('rounded-md', classTokens(/(^|:)rounded(-[trblse]{1,2})?-md$/))).toEqual([]);
  });

  it('builds surfaces from SURFACE_CLASSES', () => {
    const detect = classStringsWhere(isSurface);
    expect(report('surfaces', outsideUi(detect))).toEqual([]);
  });

  it('uses SURFACE_CLASSES.sectionHeading for tinted section headers', () => {
    const detect = classStringsWhere((_tokens, text) => text.trim() === sectionHeading);
    expect(report('section headers', outsideUi(detect))).toEqual([]);
  });

  it('builds chips from CHIP_CLASSES', () => {
    const detect = classStringsWhere(isChip);
    expect(report('chips', outsideUi(detect))).toEqual([]);
  });

  it('makes interactive things real <button> or <a> elements', () => {
    expect(report('semantics', elementsWhere(isFakeControl))).toEqual([]);
  });

  it('bounds page width with PageShell', () => {
    // Container widths only: `max-w-xs` on a control is no page layout.
    const detect = inFolder('src/routes/', classTokens(/(^|:)max-w-(\d?xl|prose|screen-\w+)$/));
    function pagesOnly(file: SourceFile) {
      return file.path.endsWith('/+page.svelte') === true ? detect(file) : [];
    }
    expect(report('page shell', pagesOnly)).toEqual([]);
  });

  it('reports with AlertBanner, not toasts', () => {
    expect(report('toast', toastUses)).toEqual([]);
  });

  it('formats dates with formatLocalDate, so they follow the app language', () => {
    const pattern = /toLocale(Date|Time)?String\(|new Intl\.DateTimeFormat\(/g;
    expect(report('locale dates', sourceMatches(pattern))).toEqual([]);
  });

  it('leaves the viewport height to the layout', () => {
    const detect = inFolder('src/routes/', classTokens(/(^|:)min-h-screen$/));
    expect(report('min-h-screen', detect)).toEqual([]);
  });

  it('lets people zoom', () => {
    expect(EVERY_FILE['/src/app.html']).not.toMatch(/maximum-scale|user-scalable=no/);
  });

  it('loads no Google Fonts', () => {
    const offenders = Object.entries(EVERY_FILE)
      .filter(([path]) => path !== '/src/source-conventions.test.ts')
      .filter(([, source]) => source.includes('fonts.googleapis') === true)
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it('translates every text of the markup (add the key to en.json and de.json)', () => {
    expect(report('untranslated markup', untranslated)).toEqual([]);
  });
});

describe('frontend source exemptions', () => {
  // Runs after the rules above, which fill `findings`.
  it('have no stale entry', () => {
    const stale = EXEMPTIONS.filter(isUnused).map(
      (exemption) => `${exemption.rule} ${exemption.file}`,
    );
    expect(stale).toEqual([]);
  });

  it('list no untranslated term that the markup no longer shows', () => {
    const unused = UNTRANSLATED_TERMS.filter(isAbsentFromCopy);
    expect(unused).toEqual([]);
  });
});
