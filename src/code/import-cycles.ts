/** Any thing that imports others, by path. */
type Importer = { path: string; imports: string[] };

/** What each path imports, directly or through others. */
export function reachByImports(
  importers: Importer[]
): Map<string, Set<string>> {
  const importsByPath = new Map(
    importers.map(({ path, imports }) => [path, imports])
  );
  return new Map(
    importers.map(({ path }) => {
      const reached = new Set<string>();
      const waiting = [path];
      for (const current of waiting) {
        for (const imported of importsByPath.get(current) ?? []) {
          if (!reached.has(imported)) {
            reached.add(imported);
            waiting.push(imported);
          }
        }
      }
      return [path, reached];
    })
  );
}

/** Whether two paths import each other, however far around, so neither can be above the other. */
export function areInOneCycle({
  reach,
  paths: [first, second],
}: {
  reach: Map<string, Set<string>>;
  paths: [string, string];
}): boolean {
  return (
    reach.get(first)?.has(second) === true &&
    reach.get(second)?.has(first) === true
  );
}
