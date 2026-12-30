/**
 * What the known agents print while they work, a line of JSON for each thing that happens. Any other
 * agent prints its reply alone.
 */
import { isAbsolute, relative } from "node:path";
import { z } from "zod";

/** Whose lines they are. */
export type EventKind = "claude" | "codex";

/** What a line says: what the agent does now, its reply so far, or why it has none. */
export type AgentEvent = {
  activity?: string | undefined;
  reply?: string | undefined;
  failure?: string | undefined;
};

/** The most letters of a command or of what is looked for that a reader is shown. */
const MOST_SHOWN = 80;

const claudeSchema = z.union([
  z.object({
    type: z.literal("assistant"),
    message: z.object({
      content: z.array(
        z.looseObject({
          type: z.string(),
          name: z.string().optional(),
          input: z
            .looseObject({
              file_path: z.string().optional().catch(undefined),
              pattern: z.string().optional().catch(undefined),
            })
            .optional()
            .catch(undefined),
        })
      ),
    }),
  }),
  z.object({
    type: z.literal("result"),
    is_error: z.boolean().default(false),
    result: z.string().optional(),
    errors: z.array(z.string()).optional().catch(undefined),
    subtype: z.string().optional(),
  }),
]);

const codexSchema = z.union([
  z.object({
    type: z.literal("item.started"),
    item: z.object({
      type: z.literal("command_execution"),
      command: z.string(),
    }),
  }),
  z.object({
    type: z.literal("item.completed"),
    item: z.object({ type: z.literal("agent_message"), text: z.string() }),
  }),
  z.object({ type: z.literal("error"), message: z.string() }),
  z.object({
    type: z.literal("turn.failed"),
    error: z.object({ message: z.string() }),
  }),
]);

/** One line of words, cut where it is long. */
function shown(text: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > MOST_SHOWN ? `${line.slice(0, MOST_SHOWN - 1)}…` : line;
}

/** A file as the repository names it. */
function pathFrom({ folder, file }: { folder: string; file: string }): string {
  const path = isAbsolute(file) ? relative(folder, file) : file;
  // Outside of the repository its name alone would mislead.
  return shown(path === "" ? "the repository" : path);
}

function claudeEvent({
  line,
  folder,
}: {
  line: unknown;
  folder: string;
}): AgentEvent {
  const event = claudeSchema.safeParse(line).data;
  if (event === undefined) {
    return {};
  }
  if (event.type === "result") {
    const said = event.result ?? event.errors?.join("\n") ?? event.subtype;
    return event.is_error
      ? { failure: said || "It gave no reason." }
      : { reply: said };
  }
  const { name, input } =
    event.message.content.findLast(({ type }) => type === "tool_use") ?? {};
  if (input?.file_path !== undefined) {
    return {
      activity: `reading ${pathFrom({ folder, file: input.file_path })}`,
    };
  }
  if (input?.pattern === undefined) {
    return {};
  }
  const what = name === "Glob" ? "files named" : "the text";
  return { activity: `looking for ${what} ${shown(input.pattern)}` };
}

function codexEvent(line: unknown): AgentEvent {
  const event = codexSchema.safeParse(line).data;
  switch (event?.type) {
    case "item.started": {
      // It starts each through a shell: `/bin/bash -lc 'cat a.ts'`.
      const command = event.item.command.replace(
        /^\S*sh -l?c (["']?)([\s\S]*)\1$/,
        "$2"
      );
      return { activity: `running ${shown(command)}` };
    }
    case "item.completed":
      return { reply: event.item.text };
    case "error":
      return { failure: event.message };
    case "turn.failed":
      return { failure: event.error.message };
    default:
      return {};
  }
}

/** What a line says, or nothing when it is no line of an agent's events but a part of its own words. */
export function readEvent({
  kind,
  line,
  folder,
}: {
  kind: EventKind;
  line: string;
  /** Where the agent works, which its files are named from. */
  folder: string;
}): AgentEvent | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!z.object({ type: z.string() }).safeParse(value).success) {
    return undefined;
  }
  return kind === "claude"
    ? claudeEvent({ line: value, folder })
    : codexEvent(value);
}
