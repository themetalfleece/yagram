import type { Listed } from "./listed.ts";
import type { SyntaxNode } from "./syntax.ts";

/** Parts of a syntax tree by their types, with the fields of each. An unnamed field is `""`. */
export type Fields = Record<string, string[]>;

/** What differs between languages in where names are declared, and in how a list is written. */
export type Dialect = {
  /** What holds a variable, a field or a constant, and may give it its list. */
  variables: Fields;
  /**
   * What else gives a name: parameters, loops, imports. Such a name is no list of the file, and hides
   * one from what stands in its scope.
   */
  others: Fields;
  /** What names its members by itself, such as an enum, and how it is read. */
  enumerations: Record<string, (node: SyntaxNode) => Listed>;
  /** What has names of its own that nothing outside can use. */
  functions: string[];
  /** The same of a block, a loop or a condition, where the language gives those names of their own. */
  blocks: string[];
  /** A class, a module or the like, which `Order.Status` names, by the field its own name is in. */
  containers: Record<string, string>;
  /** Those of them whose names can be used in their functions without saying whose they are. */
  openContainers: string[];
  /** Whether a plain `LIST = [...]` makes a variable, rather than change one. */
  isAssignedAnew: boolean;
  /** The parts of what is a list in brackets, or nothing for what is none. */
  elementsOf: (node: SyntaxNode) => SyntaxNode[] | undefined;
  /** Other ways to spell names out, such as an object that nothing can change. */
  readOther?: ((node: SyntaxNode) => Listed | undefined) | undefined;
  /** A call that is given each name, as `List.of("a", "b")` is. */
  listCalls?: RegExp | undefined;
  /** The calls that leave a list in brackets as it is, such as `.freeze`. */
  keeping?: RegExp | undefined;
  /** More calls that change a list, in this language alone. */
  changing?: RegExp | undefined;
  /** Names that no single part lists, such as the constants of a type of Go. */
  constantsOf?:
    | ((options: { root: SyntaxNode; name: string }) => Listed)
    | undefined;
};
