/** One finding of a grader. The key holds no line number, so that it survives edits. */
export interface Violation {
  grader: string;
  key: string;
}
