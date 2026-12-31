/** What an agent's answer may hold. The types say what each field means. */
import { z } from "zod";
import type { Diagram, FlowStep } from "../config/map.types.ts";
import type { AnswerDraft } from "../config/page-map.types.ts";

const text = z.string().min(1);
/** What stands in a cell reads the same with and without its quotes, and nothing leaves it empty. */
const cell = z
  .union([z.string(), z.number(), z.boolean(), z.null()])
  .transform((value) => String(value ?? ""));

const codeSchema = z.strictObject({
  file: text,
  from: text,
  lines: z.int().min(1).optional(),
});

export const stepSchema = z.strictObject({
  text,
  signals: z.array(text).optional(),
  boxes: z.array(text).optional(),
  code: codeSchema.optional(),
}) satisfies z.ZodType<FlowStep>;

const nodeSchema = z.strictObject({
  title: text,
  summary: z.array(text).optional(),
  rows: z.array(text).optional(),
  details: z.array(text).optional(),
  shape: z
    .enum(["box", "round", "decision", "store", "start", "end"])
    .optional(),
  group: text.optional(),
  names: z.record(text, z.array(text)).optional(),
  code: codeSchema.optional(),
});

const graphSchema = z.strictObject({
  kind: z.literal("graph"),
  label: text,
  direction: z.enum(["down", "right"]).optional(),
  nodes: z.record(text, nodeSchema),
  arrows: z.array(
    z.strictObject({
      from: text,
      to: text,
      text: text.optional(),
      signal: text.optional(),
      isLater: z.boolean().optional(),
      code: codeSchema.optional(),
    })
  ),
  matches: z
    .union([
      z.strictObject({ file: text, list: text }),
      z.strictObject({ catalog: text }),
    ])
    .optional(),
});

const sequenceSchema = z.strictObject({
  kind: z.literal("sequence"),
  label: text,
  actors: z.record(
    text,
    z.strictObject({ title: text, summary: z.array(text).optional() })
  ),
  messages: z.array(
    z.strictObject({
      from: text,
      to: text,
      text,
      isReply: z.boolean().optional(),
      code: codeSchema.optional(),
    })
  ),
});

export const diagramSchema = z.discriminatedUnion("kind", [
  graphSchema,
  sequenceSchema,
]) satisfies z.ZodType<Diagram>;

export const draftSchema = z.strictObject({
  question: text,
  at: text.optional(),
  isChange: z.boolean().optional(),
  conclusion: text,
  panels: z.array(
    z.strictObject({
      title: text,
      text: text.optional(),
      steps: z.array(stepSchema).optional(),
      diagram: diagramSchema.optional(),
      table: z
        .strictObject({
          columns: z.array(z.string()),
          rows: z.array(z.array(cell)),
        })
        .optional(),
      code: z.array(codeSchema).optional(),
    })
  ),
  flows: z.array(text).optional(),
  unconfirmed: z.array(text).optional(),
  corrections: z.array(text).optional(),
}) satisfies z.ZodType<AnswerDraft>;

/** What a correction may hold: the fields that change, and of the panels only those that do. */
export const correctionSchema = draftSchema
  .omit({ at: true, isChange: true })
  .partial();
