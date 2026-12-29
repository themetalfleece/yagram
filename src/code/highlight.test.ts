import { describe, expect, it } from "vitest";
import { highlight } from "./highlight.ts";

const TEXT = `/* A page,
   of one order. */
const limit = 5;
return <Box title="x">{limit}</Box>;
`;

describe("highlight", () => {
  it("says what each piece is, also of a comment that began a line earlier", () => {
    const lines = highlight({ file: "a/Page.tsx", text: TEXT });
    expect(lines[1]).toEqual([
      { text: "   of one order. */", kind: "comment" },
    ]);
    expect(lines[2]).toEqual([
      { text: "const", kind: "keyword" },
      { text: " limit = ", kind: "plain" },
      { text: "5", kind: "value" },
      { text: ";", kind: "plain" },
    ]);
    expect(lines[3]).toContainEqual({ text: "Box", kind: "name" });
    expect(lines[3]).toContainEqual({ text: '"x"', kind: "string" });
  });

  it("keeps every letter", () => {
    const lines = highlight({ file: "Page.tsx", text: TEXT });
    const texts = lines.map((line) => line.map(({ text }) => text).join(""));
    expect(texts.join("\n")).toBe(TEXT);
  });

  it.each(["main.py", "main.rs", "Dockerfile", "ci.yml", "Card.vue"])(
    "reads %s",
    (file) => {
      const [line = []] = highlight({ file, text: "# <b>a</b>\n" });
      expect(line).not.toEqual([]);
    }
  );

  it("leaves a file it has no grammar for as it is", () => {
    expect(highlight({ file: "LICENSE", text: "const a = 5" })).toEqual([
      [{ text: "const a = 5", kind: "plain" }],
    ]);
  });
});
