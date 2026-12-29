import { describe, expect, it } from "vitest";
import { refuseLatePoints, releaseSection, sectionOf } from "./changelog.ts";

const CHANGELOG = `# Changelog

## Unreleased

- A new diagram.

## 0.1.0

The first version.

- A page.
`;

describe("the changelog of a release", () => {
  it("takes what is unreleased, and names it after the version", () => {
    const { changelog, section } = releaseSection({
      changelog: CHANGELOG,
      version: "0.2.0",
    });
    expect(section).toBe("- A new diagram.");
    expect(changelog).toContain("## 0.2.0\n\n- A new diagram.");
    expect(changelog).not.toContain("Unreleased");
  });

  it("takes a version's own section, up to the next title", () => {
    const changelog = CHANGELOG.replace("Unreleased", "0.2.0");
    expect(releaseSection({ changelog, version: "0.1.0" })).toEqual({
      changelog,
      section: "The first version.\n\n- A page.",
    });
    expect(sectionOf({ changelog, title: "0.2.0" })).toBe("- A new diagram.");
  });

  it("refuses a release that nobody wrote about", () => {
    for (const changelog of [
      CHANGELOG.replace("- A new diagram.", ""),
      CHANGELOG.replace("## Unreleased\n\n- A new diagram.", ""),
    ]) {
      expect(() => releaseSection({ changelog, version: "0.2.0" })).toThrow(
        "says nothing of 0.2.0"
      );
    }
  });

  it("refuses a line that came to a version after its release, and lets one be reworded", () => {
    const released = CHANGELOG.replace("Unreleased", "0.2.0");
    const late = released.replace("- A new", "- BREAKING: a name.\n- A new");
    expect(() => refuseLatePoints({ changelog: late, released })).toThrow(
      'Move what is new to "## Unreleased":\n- BREAKING: a name.'
    );
    const reworded = `## Unreleased\n\n- More.\n\n${released.replace("A new", "Another")}`;
    expect(() =>
      refuseLatePoints({ changelog: reworded, released })
    ).not.toThrow();
  });

  it("refuses to guess between two sections", () => {
    expect(() =>
      releaseSection({ changelog: CHANGELOG, version: "0.1.0" })
    ).toThrow("Put them together");
  });
});
