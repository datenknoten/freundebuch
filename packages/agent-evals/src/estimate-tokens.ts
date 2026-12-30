/** The usual rule of thumb of four characters per token. */
export function estimateTokens(text: string) {
  return Math.ceil(text.length / 4);
}
