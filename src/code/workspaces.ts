import { repeated } from "../check/flows.ts";
import type { WorkspacesSection } from "../config/map.types.ts";
import type { Workspace, WorkspacesPart } from "../config/page-map.types.ts";
import type { FoundWorkspace } from "../sources/source.types.ts";
import { arrangeWorkspaces, titleOf } from "./workspace-layout.ts";

const DEFAULT_SIZE = { width: 1320, height: 700 };

/** Gives each workspace the place its layout names, and says which have none or are gone. */
function placeWorkspaces({
  found,
  layout,
}: {
  found: FoundWorkspace[];
  layout: NonNullable<WorkspacesSection["layout"]>;
}): { placed: Workspace[]; problems: string[] } {
  const placed: Workspace[] = [];
  const paths = layout.map(({ path }) => path);
  const problems = found
    .filter(({ path }) => !paths.includes(path))
    .map(({ path }) => `The map's layout has no place for ${path}.`);

  for (const { path, title, summary, box, libraries = [] } of layout) {
    const actual = found.find((workspace) => workspace.path === path);
    if (actual === undefined) {
      problems.push(`The map's layout has a place for ${path}, which is gone.`);
      continue;
    }
    problems.push(
      ...libraries
        .filter((library) => !actual.libraries.includes(library))
        .map(
          (library) =>
            `The map's layout: ${path} does not depend on the library ${library}.`
        )
    );
    placed.push({
      path,
      title: title ?? titleOf(actual),
      summary,
      box,
      description: actual.description ?? "",
      imports: actual.imports.toSorted(),
      libraries,
    });
  }
  return { placed, problems };
}

/** The workspaces as the page draws them, and what they lack. */
export function describeWorkspaces({
  section,
  found,
}: {
  section: WorkspacesSection;
  found: FoundWorkspace[];
}): { part: WorkspacesPart; problems: string[] } {
  const problems = found
    .filter(({ description = "" }) => description === "")
    .map(({ manifest }) => `${manifest}: add a description of what it is for.`);
  const paths = found.map(({ path }) => path);
  problems.push(
    ...repeated(paths).map(
      (path) => `The source of the map's workspaces finds ${path} twice.`
    ),
    ...found.flatMap(({ path, imports }) =>
      imports
        .filter((imported) => !paths.includes(imported))
        .map(
          (imported) =>
            `The source of the map's workspaces says that ${path} imports ${imported}, which is the path of none. Have it give the path of one, or leave it out.`
        )
    )
  );

  let workspaces: Workspace[];
  let size = section.size ?? DEFAULT_SIZE;
  if (section.layout === undefined) {
    const { arranged, size: arrangedSize } = arrangeWorkspaces(found);
    workspaces = arranged;
    size = arrangedSize;
  } else {
    const placement = placeWorkspaces({ found, layout: section.layout });
    workspaces = placement.placed;
    problems.push(...placement.problems);
  }

  const [firstPath = ""] = workspaces.map(({ path }) => path);
  const first = section.first ?? firstPath;
  if (!workspaces.some(({ path }) => path === first)) {
    problems.push(
      first === ""
        ? "The map draws workspaces, and the repository has none."
        : `The map's workspaces open on ${first}, which is gone.`
    );
  }

  return {
    problems,
    part: {
      kind: "workspaces",
      title: section.title,
      text: section.text,
      label: section.label ?? "Workspaces and what each imports",
      size,
      zones: section.zones ?? [],
      captions: section.captions ?? [],
      first,
      workspaces,
    },
  };
}
