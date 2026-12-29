/** What reading a list out of code gives. */
export type Listed =
  | { names: string[] }
  /**
   * `none` when nothing of that name lists names, `partly` when some cannot be read, `several` when
   * more than one thing has the name.
   */
  | { problem: "none" | "partly" | "several" };

export const NONE: Listed = { problem: "none" };
export const PARTLY: Listed = { problem: "partly" };
export const SEVERAL: Listed = { problem: "several" };

/** All of these names, or a problem when one of them could not be read. */
export function whole(names: (string | undefined)[]): Listed {
  const read = names.filter((name) => name !== undefined);
  if (read.length < names.length) {
    return PARTLY;
  }
  // One that is said twice, as an enum of numbers can say it both ways, is still one.
  return read.length === 0 ? NONE : { names: [...new Set(read)] };
}
