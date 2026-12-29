import { realpathSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import { loadGrammars } from "../code/lists/grammars.ts";
import { findRoot, openRepository } from "../code/repository.ts";
import { loadConfig } from "../config/load-map.ts";
import {
  CONNECTIONS,
  connectionsIn,
  writeConnections,
} from "../sources/connections.ts";
import { pathIn } from "../sources/folder-path.ts";
import { rustTestsIn } from "../sources/rust-tests.ts";
import { indexedFiles } from "./indexed-files.ts";

/** A path as seen from a folder, with the slashes that git writes. */
function pathFrom({ folder, path }: { folder: string; path: string }): string {
  return relative(folder, path).split(sep).join("/");
}

/**
 * Writes the map's connections from the indexes, of the files the map is of that the repository has,
 * and returns what to tell of it.
 */
export async function writeIndex({
  folder,
  scip,
}: {
  folder: string;
  scip: string[];
}): Promise<string> {
  if (scip.length === 0) {
    throw new Error(
      "Name what an indexer wrote: yagram index --scip index.scip. https://scip-code.org has one for most languages."
    );
  }
  const { config } = await loadConfig(folder);
  const mapFolder = realpathSync(folder);
  const top = realpathSync(findRoot(folder));
  const root =
    config.root === undefined
      ? top
      : realpathSync(resolve(mapFolder, config.root));
  const repository = openRepository(top);
  await loadGrammars(["main.rs"]);
  const isInTests = rustTestsIn(repository);
  const known = new Set(repository.files);
  const described = pathFrom({ folder: top, path: root });
  // An index also has what a build made, which git ignores, and can have more than the map is of.
  const connections = connectionsIn(
    scip.map((file) =>
      indexedFiles({ root: top, file, isInTests }).flatMap((indexed) => {
        const path = pathIn({ folder: described, path: indexed.path });
        return path !== undefined && known.has(indexed.path)
          ? [{ ...indexed, path }]
          : [];
      })
    )
  );
  if (connections.size === 0) {
    throw new Error(
      `${scip.join(" and ")} ${scip.length === 1 ? "has" : "have"} no file of ${described === "" ? "this repository" : `${described}, which the map is of`}.`
    );
  }
  // A source reads what is under the map's root, and the map can stand beside that.
  const isUnder = !pathFrom({ folder: root, path: mapFolder }).startsWith("..");
  const file = join(isUnder ? mapFolder : root, basename(CONNECTIONS));
  writeFileSync(file, writeConnections(connections));
  const named = pathFrom({ folder: root, path: file });
  return `Wrote ${relative(realpathSync(process.cwd()), file)}, of ${connections.size} files. Commit it with the map.${named === CONNECTIONS ? "" : ` Name it in the config, as in indexedFolders({ folder: "...", connections: "${named}" }).`}`;
}
