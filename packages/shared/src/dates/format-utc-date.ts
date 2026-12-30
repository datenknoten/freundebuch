/** The UTC calendar day of an instant as YYYY-MM-DD. */
export function formatUtcDate(instant: Date) {
  const month = String(instant.getUTCMonth() + 1).padStart(2, '0');
  const day = String(instant.getUTCDate()).padStart(2, '0');
  return `${instant.getUTCFullYear()}-${month}-${day}`;
}
