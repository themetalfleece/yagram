/** What single files import, for a comparison of two versions of the code. */
import { isBuiltin } from "node:module";
import { basename, dirname, join } from "node:path/posix";
import { canImport } from "../code/code-files.ts";
import { aliasesOf } from "./aliases.ts";
import { isConnections, parseConnections } from "./connections.ts";
import { packagesIn, placeInPackage } from "./folders.ts";
import { goImportsOf } from "./go.ts";
import {
  configuredFile,
  importsIn,
  isRelative,
  NO_PACKAGE,
} from "./imports.ts";
import { placesOf } from "./places.ts";
import type { Repository } from "./source.types.ts";

/** The files that some files import. Where only the folder of one is known, it ends with a slash. */
export type FileImports = {
  byFile: Map<string, Set<string>>;
  /** What the imports start with that lead to no file, by an alias that no config explains. */
  unread: Set<string>;
};

/** Finds the file a path without an ending stands for, or its folder. */
function filesByPath(files: string[]): (path: string) => string | undefined {
  const all = new Set(files);
  const byStem = new Map<string, string>();
  const folders = new Set<string>();
  for (const file of files) {
    for (
      let folder = dirname(file);
      folder !== "." && !folders.has(folder);
      folder = dirname(folder)
    ) {
      folders.add(folder);
    }
  }
  for (const file of files.filter(canImport)) {
    const stem = file.replace(/\.\w+$/, "");
    byStem.set(stem, byStem.get(stem) ?? file);
  }
  return (path) => {
    const place = join(path).replace(/\/$/, "");
    if (all.has(place)) {
      return place;
    }
    const module = [
      place,
      place.replace(/\.[cm]?jsx?$/, ""),
      join(place, "index"),
      join(place, "src/index"),
    ]
      .map((stem) => byStem.get(stem))
      .find((file) => file !== undefined);
    return module ?? (folders.has(place) ? `${place}/` : undefined);
  };
}

/**
 * What each of `of` imports of the repository's own: in JavaScript, TypeScript and Go by reading them,
 * and in any other language by the file that `yagram index` writes, where there is one.
 */
export function fileImports({
  repository,
  of,
}: {
  repository: Repository;
  of: string[];
}): FileImports {
  const { files, read } = repository;
  const byFile = new Map(of.map((file) => [file, new Set<string>()]));
  const unread = new Set<string>();

  const scripts = of.filter(canImport);
  if (scripts.length > 0) {
    const places = placesOf(files);
    const aliasesIn = aliasesOf(repository);
    const packages = packagesIn(repository);
    const fileAt = filesByPath(files);
    for (const file of scripts) {
      const { aliases } = aliasesIn(dirname(file));
      for (const path of importsIn({ file, text: read(file) })) {
        const configured = configuredFile({
          path,
          from: file,
          aliases,
          places,
        });
        const place =
          configured?.isFound === true || isRelative(path)
            ? configured?.file
            : placeInPackage({ path, from: file, packages, places });
        const found = place === undefined ? undefined : fileAt(place);
        if (found !== undefined && found !== file) {
          byFile.get(file)?.add(found);
        } else if (
          place === undefined &&
          NO_PACKAGE.test(path) &&
          !isBuiltin(path)
        ) {
          unread.add(path.split("/")[0] ?? path);
        }
      }
    }
  }

  for (const [file, folders] of goImportsOf({ repository, of })) {
    for (const folder of folders) {
      byFile.get(file)?.add(`${folder}/`);
    }
  }

  const written = files.filter(
    (file) => basename(file) === "connections.txt" && isConnections(read(file))
  );
  for (const [file, uses] of written.flatMap((each) => [
    ...parseConnections(read(each)),
  ])) {
    for (const used of uses) {
      byFile.get(file)?.add(used);
    }
  }
  return { byFile, unread };
}
