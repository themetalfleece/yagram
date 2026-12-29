/** Where each workspace is, by the name others import it by. */
export function pathsByName(
  named: { path: string; name: string | undefined }[]
): Map<string, string> {
  const paths = new Map<string, string>();
  for (const { path, name = path } of named) {
    const other = paths.get(name);
    if (other !== undefined) {
      throw new Error(
        `${other} and ${path} are both called ${name}. Rename one, or leave the one that is no part of the system out with isShown.`
      );
    }
    paths.set(name, path);
  }
  return paths;
}
