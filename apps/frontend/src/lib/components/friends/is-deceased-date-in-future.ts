/** True when a wire value from toDeceasedInput lies after `today` (YYYY-MM-DD). */
export function isDeceasedDateInFuture(input: { date: string | null }, today: string) {
  return input.date !== null && input.date > today;
}
