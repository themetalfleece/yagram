import type { Source } from "yagram";

const TASK =
  /^@task\("([^"]+)"\)\n(?:async )?def \w+\([^)]*\)[^:\n]*:\n(?: {4}"""([^"]+)""")?/gm;

function tasksIn({ file, text }: { file: string; text: string }) {
  const tasks = [...text.matchAll(TASK)];
  // One that is written in another way would be missing from the map, and nobody would know.
  if (tasks.length !== [...text.matchAll(/^@task\b/gm)].length) {
    throw new Error(
      `${file} has a task without a name in quotes, or written in a way python-tasks.ts does not read.`
    );
  }
  return tasks.map(([, name = "", description]) => ({ name, description }));
}

/**
 * The functions under `@task`, each described by its docstring. A source that returns a
 * `description` takes the place of a file of them. Without a docstring there is none, and the
 * check says so.
 */
export const PYTHON_TASKS: Source = {
  find: ({ files, read }) =>
    files
      .filter((file) => file.endsWith(".py"))
      .flatMap((file) => tasksIn({ file, text: read(file) })),
};
