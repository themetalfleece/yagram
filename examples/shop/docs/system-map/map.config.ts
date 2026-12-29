import { defineMap } from "yagram";
import { namedCalls } from "yagram/sources/calls";
import { numberedItems } from "yagram/sources/documents";
import { npmWorkspaces } from "yagram/sources/workspaces";
import { JOBS } from "./descriptions/jobs.js";
import { ROUTES } from "./descriptions/routes.js";
import { ORDER_STATES, TAKING_ORDER } from "./diagrams.js";
import { FLOW_GROUPS } from "./flows.js";
import { SITE_ROUTES } from "./site-routes.js";
import { CONNECTIONS, SYSTEM_NODES, ZONES } from "./system.js";
import { TOUR } from "./tour.js";

export default defineMap({
  title: "How the shop fits together",
  intro:
    "Click any box to see what it does. Pick what happens, step through it to watch the data move, then see what can go differently.",
  // The example lives inside another repository. Yours is found by itself.
  root: "../..",
  theme: "theme.css",
  components: "components.tsx",

  // The check fails when a numbered behaviour of the specs is told by no flow.
  told: [
    {
      id: "specs",
      noun: "behaviour",
      source: numberedItems({ folder: "docs/specs", heading: "Behaviour" }),
      cite: { before: "In the specs" },
    },
  ],

  system: {
    label:
      "A buyer's browser asks the site, which keeps orders and jobs in a database. A worker runs the jobs and sends emails through a mail service",
    size: { width: 1180, height: 420 },
    nodes: SYSTEM_NODES,
    connections: CONNECTIONS,
    zones: ZONES,
    flows: FLOW_GROUPS,
    tour: TOUR,
    searchHint: "sold out, email…",
    sections: [
      {
        kind: "diagram",
        id: "order-states",
        title: "Where an order can be",
        text: "Drawn from a list in the code: a new state fails the check until it is here.",
        diagram: ORDER_STATES,
      },
      {
        kind: "diagram",
        id: "taking-an-order",
        title: "What the site checks",
        diagram: TAKING_ORDER,
      },
      {
        kind: "catalog",
        id: "jobs",
        noun: "job",
        title: "The jobs in the queue",
        source: namedCalls({ callee: "defineJob" }),
        isTold: true,
        descriptions: JOBS,
        fields: [{ name: "when", says: "when it runs" }],
        show: { as: "table", columns: ["Job", "When", "What it does"] },
      },
      {
        kind: "facts",
        title: "Limits",
        facts: [
          {
            value: "1 day",
            description:
              "to pay, before the next night's job puts the goods back",
            proof: [
              {
                file: "packages/orders/src/jobs.ts",
                from: "/** Runs at 03:00, and cancels",
              },
              {
                file: "docs/specs/orders.md",
                from: "4. An order not paid for",
              },
            ],
          },
          {
            value: "1 day",
            description: "of tries to send an email",
            proof: [
              {
                file: "packages/orders/src/jobs.ts",
                from: "/** Sends one email, and tries again",
              },
            ],
          },
        ],
      },
    ],
  },

  codebase: {
    sections: [
      {
        kind: "workspaces",
        title: "The apps, and the packages they share",
        text: "Arrows point to what a workspace imports.",
        // Without a layout, the package arranges them.
        source: npmWorkspaces(),
      },
      {
        kind: "catalog",
        id: "routes",
        noun: "route",
        title: "Addresses",
        source: SITE_ROUTES,
        descriptions: ROUTES,
        isTold: true,
        show: { as: "table", columns: ["Address", "What answers"] },
      },
      {
        kind: "places",
        title: "The rest of the repository",
        places: [{ path: "docs/specs", description: "What the shop must do" }],
      },
    ],
  },
});
