/** A folder as the files of a repository name it: `./src/app/` is `src/app`, and the root is empty. */
export function folderPath(folder: string): string {
  return folder.replace(/^(?:\.\/)+|\/+$/g, "").replace(/^\.$/, "");
}

/** What a path is called in a folder, as `folderPath` names it, or nothing for one outside of it. */
export function pathIn({
  folder,
  path,
}: {
  folder: string;
  path: string;
}): string | undefined {
  if (folder === "") {
    return path.startsWith("../") ? undefined : path;
  }
  return path.startsWith(`${folder}/`)
    ? path.slice(folder.length + 1)
    : undefined;
}
