import { statSync } from "node:fs";
import type { ResolvedConfig } from "vite";

/** A module's name with a count in it, before anything that its end says. */
function nameOf({ id, count }: { id: string; count: number }): string {
  if (count === 0) {
    return id;
  }
  const [file = "", ...query] = id.split("?");
  return `${file}?${[`again=${count}`, ...query].join("&")}`;
}

/** When the file of a module was last written, or nothing for a module without one. */
function writtenAt(id: string): number | undefined {
  const [file = ""] = id.split("?");
  try {
    return statSync(file, { throwIfNoEntry: false })?.mtimeMs;
  } catch {
    // An older Tailwind is asked for every module, also for one whose name can be no file's.
    return undefined;
  }
}

/** What Tailwind made a style from: its text, and when each file of it was last written. */
type Made = { code: string; times: Map<string, number | undefined> };

/** Whether Tailwind would take a style for the one it made, when it is another. */
function isMissed({
  id,
  code,
  made,
}: {
  id: string;
  code: string;
  made: Made;
}): boolean {
  return [...made.times].some(([file, noted]) => {
    const now = writtenAt(file);
    if (noted === undefined || now === undefined) {
      return false;
    }
    // Text that was read just before its file was written, or a copy that was put back.
    return now < noted || (file === id && now === noted && made.code !== code);
  });
}

/**
 * Has Tailwind's plugin give each style as its files are now, or say what is wrong with it. It notes
 * when a file was last written, and gives what it made before where that is no later. That is wrong
 * after it failed, for text that was read just before the file was written, for a file put back with
 * its older time, and while it still makes the style. So one is made at a time, and after the others
 * it is asked under another name.
 */
export function tailwindAfresh(config: ResolvedConfig): void {
  for (const plugin of config.plugins) {
    const { name, transform } = plugin;
    if (!name.startsWith("@tailwindcss/vite") || transform === undefined) {
      continue;
    }
    // A plugin gives the function alone, or with what it is for.
    const make = typeof transform === "object" ? transform.handler : transform;
    const counts = new Map<string, number>();
    const lasts = new Map<string, Made>();
    const running = new Map<string, Promise<unknown>>();
    const makeNext: typeof make = async function (code, id, options) {
      const made = lasts.get(id);
      const isOld = made !== undefined && isMissed({ id, code, made });
      const count = (counts.get(id) ?? 0) + (isOld ? 1 : 0);
      counts.set(id, count);
      const files = new Set([id]);
      const watch = this.addWatchFile;
      // It names each file that the style imports.
      this.addWatchFile = (file) => {
        files.add(file);
        watch.call(this, file);
      };
      try {
        return await make.call(this, code, nameOf({ id, count }), options);
      } catch (error) {
        counts.set(id, count + 1);
        throw error;
      } finally {
        this.addWatchFile = watch;
        const times = new Map(
          [...files].map((file) => [file, writtenAt(file)])
        );
        lasts.set(id, { code, times });
      }
    };
    const again: typeof make = function (code, id, options) {
      const next = () => makeNext.call(this, code, id, options);
      const made = (running.get(id) ?? Promise.resolve()).then(next, next);
      running.set(id, made);
      return made;
    };
    if (typeof transform === "object") {
      transform.handler = again;
    } else {
      plugin.transform = again;
    }
  }
}
