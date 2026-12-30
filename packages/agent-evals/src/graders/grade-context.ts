/** The state of a clone that a grader works on. */
export interface GradeContext {
  cloneDir: string;
  startSha: string;
  env: NodeJS.ProcessEnv;
  changes: {
    created: string[];
    modified: string[];
    deleted: string[];
  };
}
