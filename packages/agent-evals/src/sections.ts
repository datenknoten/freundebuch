/** The ablatable parts: four of the root AGENTS.md and the two workspace files. */
export const SECTIONS = [
  'identity',
  'verify',
  'where-to-read',
  'judgment-rules',
  'backend-file',
  'frontend-file',
] as const;

export type SectionId = (typeof SECTIONS)[number];

/** Splits Markdown at the `## ` headings; the preamble has the heading `''`. */
export function splitRootSections(markdown: string) {
  return markdown
    .split(/^(?=## )/m)
    .filter((text) => text !== '')
    .map((text) => ({ heading: /^## (.*)/.exec(text)?.[1]?.trim() ?? '', text }));
}
