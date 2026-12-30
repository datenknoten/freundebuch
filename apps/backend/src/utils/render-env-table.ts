export interface EnvDoc {
  requiredIn: 'production' | 'never';
  note: string;
  /** Set by the image or the test suite, not by an operator; left out of the table. */
  internal: boolean;
}

interface SchemaProp {
  key: PropertyKey;
  default?: unknown;
}

function formatDefault(value: unknown) {
  // A computed default depends on the machine, so it has no text to document.
  if (value === undefined || typeof value === 'function') {
    return '—';
  }
  return `\`${String(value)}\``;
}

/** Renders the Markdown table of the variables, in the order of `docs`. */
export function renderEnvTable(props: readonly SchemaProp[], docs: Record<string, EnvDoc>) {
  function renderRow(name: string, doc: EnvDoc) {
    const fallback = formatDefault(props.find((prop) => prop.key === name)?.default);
    const required = doc.requiredIn === 'production' ? 'yes' : 'no';
    return `| \`${name}\` | ${fallback} | ${required} | ${doc.note} |`;
  }

  const rows: string[] = [];
  for (const [name, doc] of Object.entries(docs)) {
    if (doc.internal === false) {
      rows.push(renderRow(name, doc));
    }
  }
  return ['| Variable | Default | Required | Notes |', '|---|---|---|---|', ...rows].join('\n');
}
