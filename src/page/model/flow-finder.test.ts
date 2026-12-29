import { describe, expect, it } from "vitest";
import type { PageCase, PageFlow } from "#config/page-map.types.ts";
import { idOf, searchFlows } from "./flow-finder.ts";

function step(text: string) {
  return { text, signals: [], code: undefined };
}

function flowCase(id: string, when: string): PageCase {
  return { id, when, after: 0, steps: [step("It ends.")] };
}

function flow(
  given: Pick<PageFlow, "id" | "title"> & Partial<PageFlow>
): PageFlow {
  return { startedBy: "A visitor", steps: [], cases: [], ...given };
}

const GROUPS = [
  {
    title: "Visiting",
    flows: [
      flow({
        id: "home",
        title: "Someone types a name",
        steps: [step("They open a game from a collection, or a list.")],
      }),
      flow({
        id: "pane",
        title: "They open a game from a collection",
        cases: [
          flowCase("drag", "They drag the divider"),
          flowCase("offline", "The `browser` is offline"),
        ],
      }),
      flow({ id: "game", title: "Open a game" }),
    ],
  },
];

function search(query: string): string[] {
  return searchFlows({ groups: GROUPS, query }).map(idOf);
}

describe("searchFlows", () => {
  it("puts the flow of that name first, then its cases, then what only its steps say", () => {
    expect(search("they open a game from a collection")).toEqual([
      "pane",
      "pane/drag",
      "home",
    ]);
  });

  it("puts a whole name before a part of one, and a part before scattered words", () => {
    expect(search("Open a game")).toEqual([
      "game",
      "pane",
      "pane/drag",
      "home",
    ]);
    expect(search("collection game")).toEqual(["pane", "home"]);
  });

  it("finds a case by its own words, whatever their marks and letters", () => {
    expect(search("BROWSER is")).toEqual(["pane/offline"]);
  });
});
