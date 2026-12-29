import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { reloadFailed } from "./reload-failed.ts";

describe("reloadFailed", () => {
  let root = "";

  function write(file: string) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), String(Math.random()));
  }

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
    execFileSync("git", ["init", "--quiet"], { cwd: root });
    write("map/theme.css");
    write("gone.css");
    write("made/css/dark/other.css");
    write("part/css/other.css");
    write("app/other.css");
    for (const folder of ["part", "app"]) {
      execFileSync("git", ["init", "--quiet"], { cwd: join(root, folder) });
    }
    const submodule = '[submodule "part"]\n\tpath = part\n';
    writeFileSync(join(root, ".gitmodules"), submodule);
    writeFileSync(join(root, ".gitignore"), "made\nnode_modules\n");
  });

  afterEach(() => rmSync(root, { recursive: true }));

  /** What looks after a page. `errors` is what a try finds, which a test may change. */
  function follow({
    errors,
    isOfLook = true,
  }: {
    errors: string[];
    isOfLook?: boolean;
  }) {
    const onChange = vi.fn();
    const showAgain = vi.fn();
    const findErrors = vi.fn(async () => [...errors]);
    const failed = reloadFailed({
      mapFolder: join(root, "map"),
      rootOf: () => join(root, "app"),
      isOfLook: () => isOfLook,
      findErrors,
      onChange,
      showAgain,
    });
    const id = `${join(root, "map/theme.css")}?failed=1`;
    const error = { message: "No.", stack: "", id };
    return { failed, error, onChange, showAgain, findErrors };
  }

  /** The same after a page has just failed on its theme. */
  async function fail() {
    const errors = ["Another.", "No."];
    const all = follow({ errors });
    await all.failed.note(all.error);
    // The first look tries once more, and tells the pages that connected late.
    await all.failed.look();
    expect(all.findErrors).toHaveBeenCalledTimes(2);
    expect(all.showAgain).toHaveBeenCalledTimes(1);
    all.findErrors.mockClear();
    all.showAgain.mockClear();
    // A disk's clock moves on in steps.
    await setTimeout(20);
    return { ...all, errors };
  }

  it.each([
    ["is written", () => write("map/theme.css")],
    ["is new", () => write("map/colors.css")],
    ["is new in a folder that git ignores", () => write("made/colors.css")],
    ["is new deep in such a folder", () => write("made/css/dark/colors.css")],
    ["is new in the code of another repository", () => write("app/colors.css")],
    ["is new in a submodule", () => write("part/css/colors.css")],
    [
      "comes with a package",
      () => {
        write("node_modules/ui/theme.css");
        write("node_modules/.package-lock.json");
      },
    ],
    [
      "comes with a package of Yarn 1",
      () => write("node_modules/.yarn-integrity"),
    ],
    ["comes with a scoped package", () => write("node_modules/@ui/a/a.css")],
    ["is gone", () => rmSync(join(root, "gone.css"))],
    [
      "has another name",
      () => renameSync(join(root, "gone.css"), join(root, "map/back.css")),
    ],
  ])("loads pages again once when a file %s", async (_, change) => {
    const { failed, onChange, errors } = await fail();
    errors.length = 0;
    change();
    await failed.look();
    await failed.look();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("follows what git ignores also beside a folder with more files than it can", async () => {
    writeFileSync(join(root, ".gitignore"), "made\nimages\n");
    mkdirSync(join(root, "images"));
    for (let index = 0; index <= 20_000; index += 1) {
      writeFileSync(join(root, "images", String(index)), "");
    }
    const { failed, onChange, errors } = await fail();
    errors.length = 0;
    write("made/colors.css");
    await failed.look();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("loads pages again when the error was mended before it could be found", async () => {
    const { failed, error, onChange } = follow({ errors: [] });
    await failed.note(error);
    expect(onChange).toHaveBeenCalledTimes(1);
    // One that is back at once can't be found, and pages would load for ever.
    await failed.note(error);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("leaves pages alone that show an error of something else", async () => {
    const { failed, error, onChange, findErrors } = follow({
      errors: ["Another."],
      isOfLook: false,
    });
    await failed.note(error);
    write("map/theme.css");
    await failed.look();
    expect(findErrors).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("follows an error of an unknown file that a try finds too", async () => {
    const errors = ["No."];
    const { failed, error, onChange } = follow({ errors, isOfLook: false });
    await failed.note(error);
    errors.length = 0;
    await setTimeout(20);
    write("map/theme.css");
    await failed.look();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("leaves pages alone that have loaded since", async () => {
    const { failed, onChange } = await fail();
    failed.forget();
    write("map/theme.css");
    await failed.look();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves pages alone as long as they would show the same error", async () => {
    const { failed, onChange, findErrors } = await fail();
    write("map/other.css");
    await failed.look();
    await failed.look();
    expect(findErrors).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the error again that an update took off the pages", async () => {
    const { failed, error, showAgain, onChange } = await fail();
    failed.noteUpdate();
    await failed.look();
    await failed.look();
    expect(showAgain).toHaveBeenCalledTimes(1);
    expect(showAgain).toHaveBeenCalledWith(error);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not take an error it shows again for a new one", async () => {
    const { failed, error, showAgain } = await fail();
    // The plugin hears of whatever pages are told, this too.
    showAgain.mockImplementation(() => void failed.note(error));
    failed.noteUpdate();
    for (let look = 0; look < 4; look += 1) {
      await failed.look();
    }
    expect(showAgain).toHaveBeenCalledTimes(1);
  });

  it("loads pages again when a file was back before the error was looked for", async () => {
    const errors = ["No."];
    const { failed, error, onChange } = follow({ errors });
    await failed.note(error);
    errors.length = 0;
    await failed.look();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("goes by the error that pages were told last when there are two", async () => {
    const errors = ["No.", "Another."];
    const { failed, error, onChange, findErrors } = follow({ errors });
    const other = { ...error, message: "Another." };
    await Promise.all([failed.note(other), failed.note(error)]);
    await failed.note(other);
    expect(findErrors).toHaveBeenCalledTimes(1);
    await failed.look();
    errors.splice(0, 1);
    write("map/other.css");
    await failed.look();
    expect(onChange).not.toHaveBeenCalled();
    errors.splice(0, 1, "No.");
    await setTimeout(20);
    write("map/other.css");
    await failed.look();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("makes one try at a time", async () => {
    const errors = ["No.", "Another."];
    const { failed, error, findErrors } = follow({ errors });
    let running = 0;
    let most = 0;
    findErrors.mockImplementation(async () => {
      running += 1;
      most = Math.max(most, running);
      await setTimeout(20);
      running -= 1;
      return [...errors];
    });
    const other = { ...error, message: "Another." };
    await Promise.all([failed.note(error), failed.look(), failed.note(other)]);
    await failed.look();
    expect(most).toBe(1);
  });

  it("never waits for a file whose changes mend the error, however often", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const errors: string[] = [];
      const { failed, error, onChange } = follow({ errors });
      for (let count = 1; count <= 8; count += 1) {
        errors.push("No.");
        await failed.note(error);
        await failed.look();
        errors.length = 0;
        await setTimeout(20);
        write("made/css/dark/other.css");
        await failed.look();
        expect(onChange).toHaveBeenCalledTimes(count);
        failed.forget();
        vi.setSystemTime(Date.now() + 120_000);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("is not stopped by a try that ends early, as when the server starts again", async () => {
    const { failed, onChange, errors, findErrors } = await fail();
    findErrors.mockRejectedValueOnce(new Error("Closed."));
    errors.length = 0;
    write("map/theme.css");
    await failed.look();
    expect(onChange).not.toHaveBeenCalled();
    await failed.look();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("tries less and less for a file that changes for nothing, and at once for another", async () => {
    const { failed, findErrors } = await fail();
    // On a busy computer the tries can take longer than a file has to wait.
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    for (let count = 0; count < 10; count += 1) {
      write("dev.log");
      await failed.look();
      await setTimeout(20);
    }
    expect(findErrors).toHaveBeenCalledTimes(3);
    write("map/theme.css");
    await failed.look();
    expect(findErrors).toHaveBeenCalledTimes(4);
  });

  it("follows the files of a map that is in no repository", async () => {
    rmSync(join(root, ".git"), { recursive: true });
    const { failed, onChange, errors } = await fail();
    errors.length = 0;
    write("map/css/colors.css");
    await failed.look();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
