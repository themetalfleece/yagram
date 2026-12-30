/**
 * Joins a map's configuration with what its sources find in the code. Whatever is missing,
 * misplaced or gone is a problem, which fails the check and the page's build alike.
 */

import { z } from "zod";
import { checkFlows, ID, repeated } from "../check/flows.ts";
import { checkLengths } from "../check/lengths.ts";
import { checkSystem } from "../check/system.ts";
import { checkTold } from "../check/told.ts";
import { checkWorkspaceBoxes } from "../check/workspace-boxes.ts";
import { partAddress } from "../config/addresses.ts";
import type {
  CatalogSection,
  FlowGroup,
  FlowStep,
  MapConfig,
  Section,
  SystemMap,
} from "../config/map.types.ts";
import type {
  PageFlowGroup,
  PageMap,
  PagePart,
  PageStep,
  PageSystem,
} from "../config/page-map.types.ts";
import { folderPath } from "../sources/folder-path.ts";
import type { Repository, SourceItem } from "../sources/source.types.ts";
import { describeCatalog } from "./catalog.ts";
import {
  type Claim,
  claimsOf,
  provingFilesOf,
  type TextNow,
  textNowIn,
} from "./claims.ts";
import { describeDiagram, matchedFiles } from "./diagrams.ts";
import { excerptReader } from "./excerpts.ts";
import { whyMissing, withoutFolders } from "./repository.ts";
import { describeSystemDrawing } from "./system-drawing.ts";
import { describeTour } from "./tour.ts";
import { describeWorkspaces } from "./workspaces.ts";

/** What the page needs of a workspace, whose source may have been written without a type check. */
const workspacesSchema = z.array(
  z.looseObject({
    path: z.string(),
    manifest: z.string(),
    imports: z.array(z.string()),
    libraries: z.array(z.string()),
  })
);

/** What a source finds in the files it can read. An error of its own says which source of the map it was. */
function foundBy<Found>({
  source,
  name,
  repository,
}: {
  source: { find: (repository: Repository) => Found };
  name: string;
  repository: Repository;
}): Found {
  try {
    // A list of its own, which one that sorts it changes for no other.
    const found = source.find({
      ...repository,
      files: [...repository.files],
    });
    if (!Array.isArray(found)) {
      throw new Error("Its find must return a list, and at once.");
    }
    return found;
  } catch (error) {
    throw new Error(
      `The source of the map's ${name} failed. ${error instanceof Error ? error.message : error}`
    );
  }
}

/** The id of every table of places, which no catalog's entries are in. */
export const PLACES_ID = "places";

/** What a catalog or a told list holds, by its id. */
export type ItemsById = Map<string, SourceItem[]>;

function isCatalog(section: Section): section is CatalogSection {
  return section.kind === "catalog";
}

function sectionsOf(config: MapConfig): Section[] {
  return [
    ...(config.system?.sections ?? []),
    ...(config.codebase?.sections ?? []),
  ];
}

/** The files a map has parsed: those its diagrams are held to, and those its sentences stand on. */
export function parsedFilesOf(config: MapConfig): string[] {
  const matched = matchedFiles(
    sectionsOf(config).flatMap((section) =>
      section.kind === "diagram" ? [section.diagram] : []
    )
  );
  return [...matched, ...provingFilesOf(config)];
}

function describeSection({
  section,
  repository,
  readable,
  items,
}: {
  section: Section;
  repository: Repository;
  /** The same without folders, as a source is given it. */
  readable: Repository;
  items: ItemsById;
}): { part: PagePart; problems: string[] } {
  if (section.kind === "catalog") {
    return describeCatalog({
      catalog: section,
      items: items.get(section.id) ?? [],
      repository,
    });
  }
  if (section.kind === "workspaces") {
    const found = foundBy({
      source: section.source,
      name: "workspaces",
      repository: readable,
    });
    if (!workspacesSchema.safeParse(found).success) {
      throw new Error(
        "The source of the map's workspaces failed. Each one it finds must have a path, a manifest, and lists of imports and libraries."
      );
    }
    const { part, problems } = describeWorkspaces({ section, found });
    return { part, problems: [...problems, ...checkWorkspaceBoxes(part)] };
  }
  const { title, text } = section;
  if (section.kind === "diagram") {
    const { id, diagram, steps } = section;
    const { diagram: drawn, problems } = describeDiagram({
      diagram,
      steps,
      place: `The diagram ${id}`,
      repository,
      items,
    });
    return {
      part: { kind: "diagram", id, title, text, diagram: drawn },
      problems: ID.test(id)
        ? problems
        : [...problems, `The id "${id}" can hold only a-z, 0-9 and hyphens.`],
    };
  }
  if (section.kind === "facts") {
    return {
      part: {
        kind: "facts",
        title,
        text,
        facts: section.facts.map(({ value, description }) => ({
          value,
          description,
        })),
      },
      problems: [],
    };
  }
  if (section.kind === "places") {
    const { files } = repository;
    return {
      part: {
        kind: "table",
        id: PLACES_ID,
        title,
        text,
        columns: section.columns ?? ["Place", "What it holds"],
        rows: section.places.map(({ path, description }) => ({
          name: path,
          facts: [description],
        })),
      },
      problems: section.places
        .filter(
          ({ path }) =>
            !files.some(
              (file) =>
                ["", "."].includes(folderPath(path)) ||
                file === folderPath(path) ||
                file.startsWith(`${folderPath(path)}/`)
            )
        )
        .map(
          ({ path }) =>
            `The map names the place ${path}, ${whyMissing({ file: folderPath(path), repository })}`
        ),
    };
  }
  const unknown: never = section;
  throw new Error(`Unknown section: ${JSON.stringify(unknown)}`);
}

/** Whether a text of the map outside of its boxes counts something: it would be shown as it is written. */
function checkCounts(part: object): string[] {
  const texts = JSON.stringify(part);
  return [...new Set(texts.match(/\{count:[^}"]*\}/g))].map(
    (count) =>
      `The map says ${count} outside of the system's boxes, which alone can count. Say it without the number.`
  );
}

/** Puts the number of a catalog's entries in place of `{count:id}`. */
function withCounts({
  system,
  items,
}: {
  system: SystemMap;
  items: ItemsById;
}): { nodes: SystemMap["nodes"]; problems: string[] } {
  const problems: string[] = [];
  const nodes = Object.fromEntries(
    Object.entries(system.nodes).map(([id, node]) => {
      function counted(line: string): string {
        return line.replace(/\{count:([^}]+)\}/g, (_, catalog: string) => {
          const found = items.get(catalog);
          if (found === undefined) {
            problems.push(
              `The box ${id} counts "${catalog}", which is no catalog of the map.`
            );
          }
          return String(found?.length ?? 0);
        });
      }

      const { summary, details, technical } = node;
      return [
        id,
        {
          ...node,
          summary: summary.map(counted),
          details: details.map(counted),
          technical: technical?.map(counted),
        },
      ];
    })
  );
  const { nodes: _boxes, sections: _sections, ...rest } = system;
  return { nodes, problems: [...problems, ...checkCounts(rest)] };
}

/** The flows with the code their steps name. */
function describeFlows({
  groups,
  repository,
}: {
  groups: FlowGroup[];
  repository: Repository;
}): { flows: PageFlowGroup[]; problems: string[] } {
  const problems: string[] = [];

  function withCode({
    place,
    steps,
  }: {
    place: string;
    steps: FlowStep[];
  }): PageStep[] {
    const excerptOf = excerptReader({ place, repository, problems });
    return steps.map(({ proof: _proof, code, ...step }) => ({
      ...step,
      code: excerptOf(code),
    }));
  }

  const flows = groups.map((group) => ({
    ...group,
    flows: group.flows.map((flow) => ({
      ...flow,
      steps: withCode({ place: `The flow ${flow.id}`, steps: flow.steps }),
      cases: flow.cases.map((flowCase) => ({
        ...flowCase,
        steps: withCode({
          place: `The flow ${flow.id}/${flowCase.id}`,
          steps: flowCase.steps,
        }),
      })),
    })),
  }));
  return { flows, problems };
}

/**
 * Joins the map with the code, and says where the two differ. The grammars of the files that
 * `parsedFilesOf` names must be loaded.
 */
export function describeMap({
  config,
  repository,
}: {
  config: MapConfig;
  repository: Repository;
}): {
  map: PageMap;
  problems: string[];
  items: ItemsById;
  claims: Claim[];
  textNow: TextNow;
} {
  // Once for all sources: it asks the disk about every file.
  const readable = withoutFolders(repository);
  const catalogs = sectionsOf(config).filter(isCatalog);
  const told = config.told ?? [];
  const problems: string[] = [];
  const items: ItemsById = new Map();
  const diagramIds = sectionsOf(config).flatMap((section) =>
    section.kind === "diagram" ? [section.id] : []
  );
  for (const { id, source } of [...catalogs, ...told]) {
    if (items.has(id)) {
      problems.push(`Two lists of the map have the id "${id}".`);
    }
    const found = foundBy({ source, name: id, repository: readable });
    // Whoever wrote the source may have done so without a type check.
    if (found.some((item) => typeof item?.name !== "string")) {
      throw new Error(
        `The source of the map's ${id} failed. Each thing it finds must be an object with a name.`
      );
    }
    if (found.some(({ uses }) => uses !== undefined && !Array.isArray(uses))) {
      throw new Error(
        `The source of the map's ${id} failed. What a thing uses must be a list of names: uses: ["one"].`
      );
    }
    if (found.length === 0) {
      problems.push(
        `The source of the map's ${id} finds nothing. Check the folder or the name it is given, or take the list out.`
      );
    }
    problems.push(
      ...repeated(found.map(({ name }) => name)).map(
        (name) =>
          `The map's ${id} have ${name} more than once. One would pass for the other: name each apart, such as with its file, or leave a copy out.`
      )
    );
    items.set(id, found);
  }
  problems.push(
    ...repeated([
      ...diagramIds,
      ...new Set(diagramIds.filter((id) => items.has(id))),
    ]).map((id) => `Two parts of the map have the id "${id}".`)
  );

  function describeSections(sections: Section[] = []): PagePart[] {
    return sections.map((section) => {
      const described = describeSection({
        section,
        repository,
        readable,
        items,
      });
      const texts =
        "source" in section ? { ...section, source: undefined } : section;
      problems.push(...described.problems, ...checkCounts(texts));
      return described.part;
    });
  }

  function describeSystem(system: SystemMap): PageSystem {
    const counted = withCounts({ system, items });
    const { drawing, problems: misplaced } = describeSystemDrawing({
      system: { ...system, nodes: counted.nodes },
      repository,
    });
    const described = describeFlows({ groups: system.flows, repository });
    // A tour made of the boxes has their counts too.
    const tour = describeTour({
      system: { ...system, nodes: counted.nodes },
      repository,
    });
    problems.push(
      ...counted.problems,
      ...misplaced,
      ...described.problems,
      ...tour.problems,
      ...checkSystem(system),
      ...checkFlows(system),
      ...checkLengths(system),
      ...checkTold({ system, catalogs, told, items })
    );
    return {
      ...drawing,
      flows: described.flows,
      tour: tour.steps,
      hasOwnTour: system.tour !== undefined,
      citations: told.flatMap(({ id, cite }) =>
        cite === undefined
          ? []
          : [{ id, before: cite.before, address: cite.address }]
      ),
      searchHint: system.searchHint,
      parts: describeSections(system.sections),
    };
  }

  const system =
    config.system === undefined ? undefined : describeSystem(config.system);
  const codebase = describeSections(config.codebase?.sections);
  problems.push(...checkCounts({ title: config.title, intro: config.intro }));
  if (system === undefined) {
    const mustBeTold = [
      ...catalogs.filter(({ isTold }) => isTold === true),
      ...told,
    ];
    problems.push(
      ...mustBeTold.map(
        ({ id }) =>
          `A flow must tell each entry of "${id}", and the map has no system with flows. Give it one, or take out isTold or told.`
      )
    );
  }
  if (system === undefined && codebase.length === 0) {
    problems.push("The map shows nothing: give it a system or a codebase.");
  }
  const { claims, problems: unproven } = claimsOf({
    config,
    items,
    repository,
  });
  const titled = [...(system?.parts ?? []), ...codebase].filter(
    ({ kind }) => kind !== "diagram"
  );
  problems.push(
    ...repeated(titled.map(partAddress)).map(
      (address) =>
        `Two sections of the map have the address ${address}, which is made from the title. Give each a title of its own.`
    )
  );

  return {
    map: {
      title: config.title,
      intro: config.intro,
      system,
      codebase,
      live: undefined,
      changes: undefined,
      opensOn: undefined,
    },
    items,
    problems: [...problems, ...unproven],
    claims,
    textNow: textNowIn(repository),
  };
}
