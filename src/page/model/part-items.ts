import type { PagePart } from "#config/page-map.types.ts";

/** The things of a part that have an address of their own, by the name in it. */
export function itemsOf(
  part: PagePart
): { name: string; title: string; text: string }[] {
  switch (part.kind) {
    case "links":
      return part.entries.map(({ name, group, description }) => ({
        name,
        title: name,
        text: `${group} ${description}`,
      }));
    case "table":
      return part.rows.map(({ id, name, facts }) => ({
        name: id ?? name,
        title: name,
        text: facts.join(" "),
      }));
    case "workspaces":
      return part.workspaces.map(({ path, description, libraries }) => ({
        name: path,
        title: path,
        text: [description, ...libraries].join(" "),
      }));
    default:
      return [];
  }
}
