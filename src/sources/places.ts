import { posix } from "node:path";
import { isCodeFile } from "../code/code-files.ts";

/** Whether an import that leads to a path finds something there. */
export type IsThere = (path: string) => boolean;

/** What a repository has at a path, which can leave out the ending of its file. */
export type Places = {
  /** A file or any folder. */
  isThere: IsThere;
  /** A module of code, or another file by its whole name. */
  isModule: IsThere;
  /** The folder of the nearest `package.json` over a file. */
  homeOf: (file: string) => string;
};

/** A path without the ending of its file, which imports leave out or write as another. */
function withoutEnding(path: string): string {
  return path.replace(/(?<=[^/.])(?:\.d)?\.\w+$/, "");
}

/** Knows every file of a repository, with its ending or without, and every folder. */
export function placesOf(files: string[]): Places {
  const places = new Set(["."]);
  const modules = new Set(files);
  const homes = new Set(
    files
      .filter((file) => posix.basename(file) === "package.json")
      .map((file) => posix.dirname(file))
  );
  for (const file of files) {
    const path = withoutEnding(file);
    places.add(file).add(path);
    if (isCodeFile(file) || /\.d\.[cm]?ts$/.test(file)) {
      // React Native has a file for each platform, and all are imported as `Map`.
      const shared = path.replace(/\.(?:ios|android|native|web)$/, "");
      places.add(shared);
      modules.add(path).add(shared);
    }
    for (
      let folder = posix.dirname(file);
      !places.has(folder);
      folder = posix.dirname(folder)
    ) {
      places.add(folder);
    }
  }
  return {
    isThere(path) {
      const place = posix.join(path).replace(/(?<=.)\/$/, "");
      return places.has(place) || places.has(withoutEnding(place));
    },
    isModule: (path) =>
      modules.has(path) ||
      (/\.[cm]?[jt]sx?$/.test(path) && modules.has(withoutEnding(path))),
    homeOf(file) {
      let folder = posix.dirname(file);
      while (folder !== "." && !homes.has(folder)) {
        folder = posix.dirname(folder);
      }
      return folder;
    },
  };
}
