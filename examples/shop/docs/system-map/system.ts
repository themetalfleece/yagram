import type { Connection, SystemNode, Zone } from "yagram";

export const SYSTEM_NODES: Record<string, SystemNode> = {
  buyer: {
    title: "Buyer's browser",
    kind: "browser",
    summary: ["the shop's pages"],
    details: [
      "Shows what is for sale, and keeps the basket until it is ordered.",
    ],
    box: { x: 30, y: 60, width: 220, height: 100 },
    proof: [{ file: "apps/site/package.json", from: '"description":' }],
  },
  site: {
    title: "Site",
    kind: "app",
    summary: ["apps/site", "{count:routes} addresses"],
    details: [
      "Answers every page and takes orders at `/api/orders`.",
      "It leaves slow work to the worker, so no buyer waits for an email.",
    ],
    technical: ["Next.js, in `apps/site`."],
    box: { x: 460, y: 60, width: 220, height: 100 },
    proof: [
      { file: "apps/site/package.json" },
      { file: "apps/site/app/api/orders/route.ts" },
    ],
  },
  store: {
    title: "Database",
    kind: "database",
    summary: ["orders, stock", "and the queue"],
    details: [
      "Holds the orders, what is in stock, and the jobs for the worker. An order and its job are saved together, so no order is saved without the job that sends its email.",
    ],
    technical: ["An order and its job are saved in one transaction."],
    box: { x: 900, y: 60, width: 220, height: 100 },
  },
  worker: {
    title: "Worker",
    kind: "worker",
    summary: ["apps/worker", "{count:jobs} jobs"],
    details: ["Takes one job at a time out of the queue."],
    technical: [
      "A Node program, in `apps/worker`. Its jobs are in `packages/orders`.",
    ],
    box: { x: 900, y: 290, width: 220, height: 100 },
    proof: [
      { file: "apps/worker/package.json", from: '"description":' },
      { file: "packages/orders/src/jobs.ts" },
    ],
  },
  mail: {
    title: "Mail service",
    kind: "service",
    summary: ["another company's"],
    details: ["Sends the emails. It can be down for an hour."],
    technical: ["Called through `packages/mail`."],
    box: { x: 460, y: 290, width: 220, height: 100 },
    proof: [{ file: "packages/mail/package.json", from: '"description":' }],
  },
};

export const CONNECTIONS: Connection[] = [
  {
    signal: "request",
    from: "buyer",
    to: "site",
    path: "M250 92 H456",
    label: { text: "requests", x: 353, y: 82 },
  },
  {
    signal: "answer",
    from: "site",
    to: "buyer",
    path: "M460 128 H254",
    label: { text: "pages", x: 353, y: 148 },
  },
  {
    signal: "keep",
    from: "site",
    to: "store",
    path: "M680 92 H896",
    label: { text: "orders and jobs", x: 788, y: 82, isOnTint: true },
  },
  {
    signal: "read",
    from: "store",
    to: "site",
    path: "M900 128 H684",
    label: { text: "stock", x: 788, y: 148, isOnTint: true },
  },
  {
    signal: "take-job",
    from: "store",
    to: "worker",
    path: "M980 160 V286",
    label: { text: "jobs", x: 950, y: 236 },
  },
  {
    signal: "settle",
    from: "worker",
    to: "store",
    path: "M1045 290 V164",
    label: { text: "results", x: 1085, y: 236 },
  },
  {
    signal: "email",
    from: "worker",
    to: "mail",
    path: "M900 340 H684",
    label: { text: "emails", x: 788, y: 330 },
  },
];

export const ZONES: Zone[] = [
  { title: "Our server", box: { x: 430, y: 10, width: 720, height: 170 } },
];
