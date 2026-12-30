/**
 * The shape of a config. A config is code, often written without a type check, so what it lacks or
 * has wrong is said here, with its place, and not by an error from deep inside or an empty page.
 */

import type { PluginOption } from "vite";
import { z } from "zod";
import type { Source, WorkspaceSource } from "../sources/source.types.ts";
import type {
  Box,
  Caption,
  CatalogField,
  CatalogGroup,
  CatalogSection,
  CodeReference,
  Connection,
  ConnectionLabel,
  DiagramArrow,
  DiagramNode,
  DiagramSection,
  FactsSection,
  Flow,
  FlowCase,
  FlowGroup,
  FlowStep,
  GraphDiagram,
  MapConfig,
  PlacesSection,
  Proof,
  SequenceDiagram,
  SequenceMessage,
  Size,
  SystemMap,
  SystemNode,
  Told,
  TourStep,
  Untold,
  WorkspaceLayout,
  WorkspacesSection,
  Zone,
} from "./map.types.ts";
import { NODE_KINDS } from "./map.types.ts";

/**
 * An object with a schema for each field of a type, so a new field is not forgotten here. Any other
 * is refused: a misspelled `matches` would hold a diagram to nothing.
 */
function shapeOf<Type>() {
  return <Shape extends Record<keyof Type, z.ZodType>>(shape: Shape) =>
    z.strictObject(shape);
}

const text = z.string();
const texts = z.array(z.string());
/** A file of the repository. Its message is the whole sentence, before its place in the config. */
const file = text.refine(
  (path) => !path.startsWith("/"),
  "A path of the map starts from the repository's root, with no `/` before it."
);
const number = z.number();
const flag = z.boolean().optional();

function hasFind(value: unknown): boolean {
  return z.looseObject({ find: z.function() }).safeParse(value).success;
}
const NO_SOURCE =
  'Expected a source: an object with a find function, such as codeFolders({ folder: "src" })';
const sourceSchema = z.custom<Source>(hasFind, NO_SOURCE);
const workspaceSourceSchema = z.custom<WorkspaceSource>(hasFind, NO_SOURCE);

const codeSchema = shapeOf<CodeReference>()({
  file,
  from: text,
  lines: number.optional(),
}).optional();

const proofSchema = z
  .array(shapeOf<Proof>()({ file, from: text.optional() }))
  .optional();

const sizeSchema = shapeOf<Size>()({ width: number, height: number });
const boxSchema = shapeOf<Box>()({
  x: number,
  y: number,
  width: number,
  height: number,
});
const zonesSchema = z
  .array(shapeOf<Zone>()({ title: text, box: boxSchema, isInner: flag }))
  .optional();

/** What a flow tells of, by the id of its list. */
const tellsSchema = z.record(text, texts).optional();

const stepsSchema = z.array(
  shapeOf<FlowStep>()({
    text,
    code: codeSchema,
    proof: proofSchema,
    signals: texts.optional(),
    boxes: texts.optional(),
  })
);

const directionSchema = z.enum(["down", "right"]).optional();

/** The object's `text` may be missing here: the check says of which entry. */
const descriptionsSchema = z.record(
  text,
  z.union([text, z.looseObject({ text: text.optional() })])
);

const catalogSchema = shapeOf<CatalogSection>()({
  kind: z.literal("catalog"),
  id: text,
  noun: text,
  title: text,
  text: text.optional(),
  source: sourceSchema,
  isTold: flag,
  descriptions: descriptionsSchema.optional(),
  groups: z
    .array(
      shapeOf<CatalogGroup>()({ title: text, descriptions: descriptionsSchema })
    )
    .optional(),
  fields: z
    .array(shapeOf<CatalogField>()({ name: text, says: text }))
    .optional(),
  show: z.discriminatedUnion("as", [
    z.strictObject({
      as: z.literal("links"),
      first: text.optional(),
      hint: text,
      words: z.strictObject({ uses: text, usedBy: text }),
    }),
    z.strictObject({ as: z.literal("table"), columns: texts }),
    z.strictObject({ as: z.literal("diagram"), direction: directionSchema }),
  ]),
});

const nodeSchema = shapeOf<DiagramNode>()({
  title: text,
  summary: texts.optional(),
  rows: texts.optional(),
  details: texts.optional(),
  shape: z
    .enum(["box", "round", "decision", "store", "start", "end"])
    .optional(),
  group: text.optional(),
  names: tellsSchema,
  code: codeSchema,
});

const graphSchema = shapeOf<GraphDiagram>()({
  kind: z.literal("graph"),
  label: text,
  direction: directionSchema,
  nodes: z.record(text, nodeSchema),
  arrows: z.array(
    shapeOf<DiagramArrow>()({
      from: text,
      to: text,
      text: text.optional(),
      signal: text.optional(),
      isLater: flag,
      code: codeSchema,
    })
  ),
  matches: z
    .union(
      [
        z.strictObject({ file, list: text.min(1) }),
        z.strictObject({ catalog: text }),
      ],
      "Expected { file, list } or { catalog }"
    )
    .optional(),
});

const sequenceSchema = shapeOf<SequenceDiagram>()({
  kind: z.literal("sequence"),
  label: text,
  actors: z.record(
    text,
    z.strictObject({ title: text, summary: texts.optional() })
  ),
  messages: z.array(
    shapeOf<SequenceMessage>()({
      from: text,
      to: text,
      text,
      isReply: flag,
      code: codeSchema,
    })
  ),
});

const sectionSchema = z.discriminatedUnion("kind", [
  catalogSchema,
  shapeOf<DiagramSection>()({
    kind: z.literal("diagram"),
    id: text,
    title: text,
    text: text.optional(),
    steps: stepsSchema.optional(),
    diagram: z.discriminatedUnion("kind", [graphSchema, sequenceSchema]),
  }),
  shapeOf<FactsSection>()({
    kind: z.literal("facts"),
    title: text,
    text: text.optional(),
    facts: z.array(
      z.strictObject({ value: text, description: text, proof: proofSchema })
    ),
  }),
  shapeOf<PlacesSection>()({
    kind: z.literal("places"),
    title: text,
    text: text.optional(),
    columns: z.tuple([text, text]).optional(),
    places: z.array(z.strictObject({ path: text, description: text })),
  }),
  shapeOf<WorkspacesSection>()({
    kind: z.literal("workspaces"),
    title: text,
    text: text.optional(),
    source: workspaceSourceSchema,
    label: text.optional(),
    first: text.optional(),
    layout: z
      .array(
        shapeOf<WorkspaceLayout>()({
          path: text,
          title: text.optional(),
          summary: texts,
          box: boxSchema,
          libraries: texts.optional(),
        })
      )
      .optional(),
    size: sizeSchema.optional(),
    zones: zonesSchema,
    captions: z
      .array(shapeOf<Caption>()({ text, x: number, y: number }))
      .optional(),
  }),
]);

const flowSchema = shapeOf<Flow>()({
  id: text,
  title: text,
  startedBy: text,
  steps: stepsSchema,
  tells: tellsSchema,
  cases: z.array(
    shapeOf<FlowCase>()({
      id: text,
      when: text,
      after: z.int(),
      steps: stepsSchema,
      tells: tellsSchema,
    })
  ),
});

const systemSchema = shapeOf<SystemMap>()({
  label: text,
  size: sizeSchema.optional(),
  direction: directionSchema,
  nodes: z.record(
    text,
    shapeOf<SystemNode>()({
      title: text,
      summary: texts,
      details: texts,
      technical: texts.optional(),
      kind: z.enum(NODE_KINDS).optional(),
      box: boxSchema.optional(),
      group: text.optional(),
      code: codeSchema,
      proof: proofSchema,
    })
  ),
  connections: z.array(
    shapeOf<Connection>()({
      signal: text,
      from: text,
      to: text,
      path: text.optional(),
      label: z
        .union([
          text,
          shapeOf<ConnectionLabel>()({
            text,
            x: number,
            y: number,
            align: z.literal("start").optional(),
            isOnTint: flag,
          }),
        ])
        .optional(),
      isLater: flag,
      code: codeSchema,
      proof: proofSchema,
    })
  ),
  zones: zonesSchema,
  flows: z.array(
    shapeOf<FlowGroup>()({ title: text, flows: z.array(flowSchema) })
  ),
  tour: z
    .array(
      shapeOf<TourStep>()({
        title: text,
        text,
        adds: texts.optional(),
        signals: texts.optional(),
        code: codeSchema,
        flow: text.optional(),
      })
    )
    .optional(),
  untold: z
    .array(
      shapeOf<Untold>()({ name: text, reason: text, list: text.optional() })
    )
    .optional(),
  outside: z.array(z.strictObject({ name: text, reason: text })).optional(),
  searchHint: text.optional(),
  sections: z.array(sectionSchema).optional(),
});

export const configSchema = shapeOf<MapConfig>()({
  title: text,
  reviewed: z.iso.date().optional(),
  intro: text.optional(),
  description: text.optional(),
  icon: text
    .regex(/\.(?:svg|png|ico)$/, "It must be an SVG, PNG or ICO file.")
    .optional(),
  language: text.optional(),
  theme: text.optional(),
  components: text.optional(),
  // What Vite takes is Vite's to check.
  plugins: z.array(z.custom<PluginOption>()).optional(),
  root: text.optional(),
  outDir: text.optional(),
  skills: z.union([text, texts]).optional(),
  told: z
    .array(
      shapeOf<Told>()({
        id: text,
        noun: text,
        source: sourceSchema,
        cite: z
          .strictObject({ before: text, address: text.optional() })
          .optional(),
      })
    )
    .optional(),
  system: systemSchema.optional(),
  codebase: z.strictObject({ sections: z.array(sectionSchema) }).optional(),
});
