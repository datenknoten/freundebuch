import { ConfigurationError } from '@datenknoten/kit';

/** Replaces the text between the `generated:<name>` markers of a Markdown file. */
export function replaceGeneratedBlock(markdown: string, name: string, content: string) {
  const start = `<!-- generated:${name}:start -->`;
  const end = `<!-- generated:${name}:end -->`;
  const startIndex = markdown.indexOf(start);
  const endIndex = markdown.indexOf(end);
  if (startIndex === -1 || endIndex < startIndex) {
    throw new ConfigurationError(`Markers ${start} and ${end} are missing`);
  }
  return `${markdown.slice(0, startIndex + start.length)}\n${content}\n${markdown.slice(endIndex)}`;
}
