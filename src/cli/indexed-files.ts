import { existsSync, readFileSync, realpathSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  type IndexedFile,
  type IsInTests,
  readIndex,
} from "../sources/scip-index.ts";

/** The files of an index of SCIP, whose paths are from what was indexed, by their paths from the root. */
export function indexedFiles({
  root,
  file,
  isInTests,
}: {
  /** The repository's, without links. */
  root: string;
  file: string;
  /** Of a path from the root. */
  isInTests: IsInTests;
}): IndexedFile[] {
  if (!existsSync(file)) {
    throw new Error(
      `There is no ${resolve(file)}. Give the index's path from the folder you are in, as in --scip ../../index.scip.`
    );
  }
  const bytes = readFileSync(file);

  /** What stands before the paths of an index, in one of the repository's. */
  function prefixOf(address: string): string {
    const indexed = realpathSync(fileURLToPath(address));
    const before = relative(root, indexed).split(sep).join("/");
    if (before.startsWith("..")) {
      throw new Error(`it is of ${indexed}, which is outside ${root}`);
    }
    return before === "" ? "" : `${before}/`;
  }

  try {
    const index = readIndex({
      bytes,
      testsOf(address) {
        const prefix = prefixOf(address);
        return ({ path, line }) =>
          isInTests({ path: `${prefix}${path}`, line });
      },
    });
    const prefix = prefixOf(index.root);
    return index.files.map(({ path, ...rest }) => ({
      ...rest,
      path: `${prefix}${path}`,
    }));
  } catch (error) {
    throw new Error(
      `${file} cannot be read as an index of SCIP: ${error instanceof Error ? error.message : error}.`
    );
  }
}
