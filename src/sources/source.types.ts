/** A repository as a source reads it. */
export type Repository = {
  root: string;
  /** Every file git tracks or would track, from the root, with forward slashes. */
  files: string[];
  /** The text of a file. */
  read: (file: string) => string;
};

/** A thing in the code. */
export type SourceItem = {
  /** What the code calls it, which also identifies it. */
  name: string;
  /** What a table or a diagram calls it, when that is not its name. Links show the name. */
  label?: string | undefined;
  /** The names of the others of its kind that it uses. */
  uses?: string[] | undefined;
  /** What it is made of, a line each, such as a table's columns. A `diagram` lists them. */
  rows?: string[] | undefined;
  /**
   * What the code or the document says there. A comparison of two versions uses it to name the
   * flows whose code changed and whose words did not.
   */
  text?: string | undefined;
  /** What it is for, from a source that reads it in the code. Then the map's files need not say. */
  description?: string | undefined;
  /** The values of the catalog's `fields`, by name, where `description` is given. */
  fields?: Record<string, string> | undefined;
};

/** Finds the things of one kind in a repository. */
export type Source = {
  find: (repository: Repository) => SourceItem[];
};

export type FoundWorkspace = {
  /** Its folder from the repository's root. */
  path: string;
  /** What the page calls it, when that is not the name of its folder. */
  title?: string | undefined;
  description: string | undefined;
  /** The paths of the workspaces it depends on. */
  imports: string[];
  /** The outside packages it depends on. */
  libraries: string[];
  /** Where its description is written, for a problem to name. */
  manifest: string;
};

/** Finds a repository's workspaces: packages, crates, modules, services. */
export type WorkspaceSource = {
  find: (repository: Repository) => FoundWorkspace[];
};
