import type { FlowGroup } from "yagram";

/** What happens in the running system, and the cases in which each goes differently. */
export const FLOW_GROUPS: FlowGroup[] = [
  {
    title: "Using the app",
    flows: [
      {
        id: "open-page",
        title: "A user opens a page",
        startedBy: "A user",
        steps: [
          { text: "The browser asks for the page.", signals: ["request"] },
          { text: "The app puts the page together.", boxes: ["app"] },
          {
            text: "The browser shows the page to the user.",
            signals: ["answer"],
          },
        ],
        cases: [
          {
            id: "not-found",
            when: "There is no such page",
            after: 1,
            steps: [
              {
                text: "The app says that nothing is there.",
                signals: ["answer"],
              },
            ],
          },
        ],
      },
    ],
  },
];
