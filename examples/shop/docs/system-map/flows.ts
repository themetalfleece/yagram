import type { FlowGroup } from "yagram";

export const FLOW_GROUPS: FlowGroup[] = [
  {
    title: "Buying",
    flows: [
      {
        id: "look",
        title: "A buyer looks around",
        startedBy: "A buyer",
        tells: { routes: ["/"] },
        steps: [
          {
            text: "The browser asks for the shop.",
            signals: ["request"],
            proof: [{ file: "apps/site/app/page.tsx" }],
          },
          {
            text: "The database tells the site what is in stock.",
            signals: ["read"],
          },
          {
            text: "The buyer sees the page, with the prices.",
            signals: ["answer"],
          },
        ],
        cases: [],
      },
      {
        id: "order",
        title: "A buyer orders",
        startedBy: "A buyer",
        tells: {
          routes: ["/api/orders", "/orders/[id]"],
          jobs: ["confirm-order"],
          specs: ["orders 1", "orders 3"],
        },
        steps: [
          {
            text: "The browser posts the basket to `/api/orders`.",
            signals: ["request"],
            proof: [{ file: "apps/site/app/api/orders/route.ts" }],
          },
          {
            text: "The site checks that everything is in stock.",
            signals: ["read"],
            proof: [
              {
                file: "docs/specs/orders.md",
                from: "1. An order is taken when",
              },
            ],
          },
          {
            text: "It saves the order, and leaves a job for the worker to confirm it by email.",
            signals: ["keep"],
          },
          {
            text: "The buyer sees the order's page at once, without waiting for the email.",
            signals: ["answer"],
            proof: [
              { file: "apps/site/app/orders/[id]/page.tsx" },
              { file: "apps/worker/package.json", from: '"description":' },
            ],
          },
          {
            text: "The worker takes the job and writes the email.",
            signals: ["take-job"],
            proof: [
              {
                file: "packages/orders/src/jobs.ts",
                from: "/** Sends one email, and tries again",
              },
              { file: "apps/worker/package.json", from: '"description":' },
            ],
          },
          {
            text: "It hands the email to the mail service, which delivers it.",
            signals: ["email"],
            proof: [
              { file: "packages/mail/package.json", from: '"description":' },
            ],
          },
        ],
        cases: [
          {
            id: "sold-out",
            when: "Something in the basket is sold out",
            after: 2,
            tells: { specs: ["orders 2"] },
            steps: [
              {
                text: "The site doesn't take the order, and tells the buyer what is missing.",
                signals: ["answer"],
                proof: [
                  {
                    file: "docs/specs/orders.md",
                    from: "2. An order with something sold out",
                  },
                ],
              },
            ],
          },
          {
            id: "mail-down",
            when: "The mail service is down",
            after: 5,
            steps: [
              {
                text: "The mail service doesn't answer, so the worker tries again later, for up to a day. The order is safe. If the service isn't back within that day, the buyer gets no email.",
                signals: ["email", "settle"],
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
    ],
  },
  {
    title: "Upkeep",
    flows: [
      {
        id: "night",
        title: "Unpaid orders are cancelled",
        startedBy: "A schedule",
        tells: { jobs: ["release-unpaid"], specs: ["orders 4"] },
        steps: [
          {
            text: "At 03:00 the worker starts the job `release-unpaid`.",
            signals: ["take-job"],
            proof: [
              {
                file: "packages/orders/src/jobs.ts",
                from: "/** Runs at 03:00, and cancels",
              },
            ],
          },
          {
            text: "It cancels every order that nobody paid for within a day. What was in them is for sale again.",
            signals: ["settle"],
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
        ],
        cases: [],
      },
    ],
  },
];
