/**
 * A made-up map with what the maps of this repository are too small for: many boxes that nobody
 * placed, a long data model, and a system in one column.
 */
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const GROUPS = ["In the browser", "Our servers", "Our storage", "Others"];
const KINDS = ["browser", "app", "database", "service"];

/** Boxes that each lead to the next and to the one after it, and flows along them. */
function systemOf({
  count,
  direction,
}: {
  count: number;
  direction: "down" | undefined;
}) {
  const ids = Array.from({ length: count }, (_, index) => `box${index}`);
  const nodes = Object.fromEntries(
    ids.map((id, index) => {
      const group = Math.floor((index * GROUPS.length) / count);
      return [
        id,
        {
          title: index === 3 ? "COMMUNICATION_WITHDRAWN" : `Part ${index + 1}`,
          kind: KINDS[group],
          group: direction === undefined ? GROUPS[group] : undefined,
          summary: ["what it is", "in two lines"],
          details: Array.from(
            { length: 4 },
            () => "Something it does, told in a sentence that takes two lines."
          ),
        },
      ];
    })
  );
  const connections = ids.flatMap((from, index) =>
    [1, 5].flatMap((ahead) => {
      const to = ids[index + ahead];
      return to === undefined
        ? []
        : [{ signal: `${from}-${ahead}`, from, to, label: "sends" }];
    })
  );
  const steps = connections
    .filter((_, index) => index % 3 === 0)
    .slice(0, 8)
    .map(({ signal }, index) => ({
      text: `The part sends what it has on to the next one, for the ${index + 1}. time.`,
      signals: [signal],
    }));
  return {
    label: "Parts that send to each other",
    direction,
    nodes,
    connections,
    flows: [
      {
        title: "All",
        flows: [
          { id: "all", title: "It is sent", startedBy: "A user", steps },
          {
            id: "back",
            title: "It is sent back",
            startedBy: "A user",
            steps: steps.toReversed(),
          },
          // Letters as wide as they are high, beside the last of a sequence.
          {
            id: "wide",
            title: "確認メールを送る",
            startedBy: "A user",
            steps: [
              ...steps.slice(0, 1),
              {
                text: "ワーカーが確認メールを作成し、データベースに保存してから送信します。",
                boxes: ids.slice(1, 2),
              },
            ],
          },
        ].map((flow) => ({ ...flow, tells: {}, cases: [] })),
      },
    ],
  };
}

const TABLES = Array.from({ length: 24 }, (_, index) => ({
  name:
    index % 7 === 0 ? `user_notification_preferences_${index}` : `t${index}`,
  uses: [index - 1, index - 4, index - 9]
    .filter((other) => other >= 0 && other % 7 !== 0)
    .map((other) => `t${other}`),
  rows: ["id uuid", "created_at timestamp", "updated_at timestamp"],
}));

/** Longer than a phone is wide, with nowhere to break. */
const JOBS = ["send_weekly_subscription_renewal_reminder_emails", "clean_up"];

/** As many as fit in a row, with names that do not. */
const PACKAGES = [
  "customer-support-tools",
  "notification-preferences",
  "subscription-billing",
  "search",
  "warehouse-integrations",
  "design-system",
].map((name) => ({
  path: `packages/${name}`,
  manifest: "",
  description: "Something the others share.",
  imports: [],
  libraries: [],
}));

const STATES = ["ordered", "paid", "packed", "sent"];

/** Played over more steps than a window has room for under the drawing or beside it. */
const STEPPED_DIAGRAM = {
  kind: "diagram",
  id: "states",
  title: "What becomes of an order",
  diagram: {
    kind: "graph",
    label: "An order is paid, packed and sent",
    nodes: Object.fromEntries(STATES.map((title) => [title, { title }])),
    arrows: STATES.slice(1).map((to, index) => ({ from: STATES[index], to })),
  },
  steps: Array.from({ length: 12 }, (_, index) => ({
    text: `For the ${index + 1}. time the order goes on, which is told in a sentence that takes a few lines.`,
    boxes: [STATES[index % STATES.length]],
  })),
};

const TIGHT_BUTTON = `import { createElement } from "react";
function Button({ appearance, size, className = "", ...rest }) {
  const tag = rest.href === undefined ? "button" : "a";
  return createElement(tag, { ...rest, className: "tight " + className });
}
export const components = { Button };
`;

/** Writes the map into a repository of its own, and returns the map's folder. */
export async function writeLargeMap({
  folder,
  count,
  direction,
  hasTightButtons = false,
}: {
  folder: string;
  /** Of the system's boxes. */
  count: number;
  direction?: "down" | undefined;
  /** Whether it brings a button of its own, one line high, as many design systems have. */
  hasTightButtons?: boolean;
}): Promise<string> {
  const map = join(folder, "docs/system-map");
  const system = systemOf({ count, direction });
  const descriptions = Object.fromEntries(
    TABLES.map(({ name }) => [name, "Keeps something, and says since when."])
  );
  await mkdir(map, { recursive: true });
  await writeFile(
    join(map, "map.config.mjs"),
    `const tables = ${JSON.stringify(TABLES)};
const jobs = ${JSON.stringify(JOBS.map((name) => ({ name })))};
const packages = ${JSON.stringify(PACKAGES)};
export default {
  title: "A large map",
  ${hasTightButtons ? 'components: "./components.mjs", theme: "./theme.css",' : ""}
  system: ${JSON.stringify(system)},
  codebase: {
    sections: [{
      kind: "catalog", id: "tables", noun: "table", title: "Data model",
      source: { find: () => tables }, descriptions: ${JSON.stringify(descriptions)},
      show: { as: "diagram" },
    }, {
      kind: "catalog", id: "jobs", noun: "job", title: "Jobs",
      source: { find: () => jobs },
      show: { as: "table", columns: ["Job", "What it does"] },
      descriptions: ${JSON.stringify(Object.fromEntries(JOBS.map((name) => [name, "Runs once a week, and tells who has to pay soon."])))},
    }, {
      kind: "workspaces", title: "Packages",
      source: { find: () => packages },
    }, ${JSON.stringify(STEPPED_DIAGRAM)}],
  },
};
`
  );
  if (hasTightButtons) {
    await writeFile(join(map, "components.mjs"), TIGHT_BUTTON);
    await writeFile(
      join(map, "theme.css"),
      ".tight { height: 36px; padding: 8px 16px; border: 1px solid; white-space: nowrap; }"
    );
  }
  execFileSync("git", ["init", "--quiet"], { cwd: folder });
  return map;
}
