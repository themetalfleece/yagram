/** Reads and names the sections of `CHANGELOG.md`, which a release is made of. */

const UNRELEASED = "Unreleased";

/** What stands under a version's title, up to the next one, or nothing when it has none. */
export function sectionOf({
  changelog,
  title,
}: {
  changelog: string;
  title: string;
}): string {
  const lines = changelog.split(/\r?\n/);
  const start = lines.indexOf(`## ${title}`);
  if (start === -1) {
    return "";
  }
  const after = lines.slice(start + 1);
  const end = after.findIndex((line) => line.startsWith("## "));
  return after
    .slice(0, end === -1 ? undefined : end)
    .join("\n")
    .trim();
}

/**
 * Names what is unreleased after the version that releases it, and returns that with its text. A
 * version nobody wrote a word about is refused: those who update would not know what is new.
 */
export function releaseSection({
  changelog,
  version,
}: {
  changelog: string;
  version: string;
}): { changelog: string; section: string } {
  const unreleased = sectionOf({ changelog, title: UNRELEASED });
  const own = sectionOf({ changelog, title: version });
  if (unreleased !== "" && own !== "") {
    throw new Error(
      `CHANGELOG.md has both "## ${UNRELEASED}" and "## ${version}". Put them together under "## ${version}".`
    );
  }
  if (own !== "") {
    return { changelog, section: own };
  }
  if (unreleased === "") {
    throw new Error(
      `CHANGELOG.md says nothing of ${version}. Write what is new for those who use yagram under "## ${UNRELEASED}".`
    );
  }
  return {
    changelog: changelog.replace(/^## Unreleased(?=\r?$)/m, `## ${version}`),
    section: unreleased,
  };
}

/** The points of a section. A line that goes on from the one before is none of its own. */
function pointsOf(section: string): string[] {
  return section.split("\n").filter((line) => /^[-*] /.test(line));
}

/**
 * Refuses a version that has more points than when it was released. A pull request that was open
 * meanwhile merges its line there without a conflict, and nobody who updates would be told of it. A
 * line may still be put in other words.
 */
export function refuseLatePoints({
  changelog,
  released,
}: {
  changelog: string;
  /** The changelog as it was at the last release. */
  released: string;
}): void {
  for (const [, title = ""] of released.matchAll(/^## (.+?)\r?$/gm)) {
    const before = pointsOf(sectionOf({ changelog: released, title }));
    const now = pointsOf(sectionOf({ changelog, title }));
    if (title !== UNRELEASED && now.length > before.length) {
      const added = now.filter((point) => !before.includes(point));
      throw new Error(
        `CHANGELOG.md has more under "## ${title}" than when that was released. Move what is new to "## ${UNRELEASED}":\n${added.join("\n")}`
      );
    }
  }
}
