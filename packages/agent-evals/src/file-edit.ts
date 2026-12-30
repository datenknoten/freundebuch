/** A change of a clone before the run: new content, or removal when `content` is absent. */
export interface FileEdit {
  path: string;
  content?: string;
}
