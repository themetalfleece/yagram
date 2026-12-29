import { z } from "zod";

/** The JSON of a file in the shape `schema` says, or an error that names the file. */
export function parseJson<Shape extends z.ZodType>({
  file,
  text,
  schema,
  hint = "",
}: {
  file: string;
  text: string;
  schema: Shape;
  /** What else to do than mend it. */
  hint?: string;
}): z.infer<Shape> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(
      `${file} is no JSON: ${error instanceof Error ? error.message : error} ${hint}`.trim()
    );
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new Error(
      `${file} is not as expected: ${z.prettifyError(parsed.error)}`
    );
  }
  return parsed.data;
}
