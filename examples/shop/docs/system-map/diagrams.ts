import type { Diagram, GraphDiagram } from "yagram";

const STATUS_FILE = "packages/orders/src/status.ts";

/** Nothing says where a part goes. The check holds the parts to the list in the code. */
export const ORDER_STATES: GraphDiagram = {
  kind: "graph",
  label: "An order waits to be paid, then is sent, or is released unpaid",
  direction: "right",
  matches: { file: STATUS_FILE, list: "ORDER_STATUSES" },
  nodes: {
    ordered: { title: "A buyer orders", shape: "start" },
    waiting: {
      title: "Waiting",
      summary: ["the goods are held"],
      shape: "round",
      details: ["For a day, and then until the next 03:00."],
      code: { file: STATUS_FILE, from: "waiting: [" },
    },
    paid: { title: "Paid", shape: "round" },
    sent: {
      title: "Sent",
      shape: "round",
      details: ["Nothing moves it any more."],
    },
    released: {
      title: "Released",
      summary: ["for sale again"],
      shape: "round",
      names: { jobs: ["release-unpaid"] },
      details: ["`release-unpaid` does this at 03:00."],
    },
  },
  arrows: [
    { from: "ordered", to: "waiting" },
    { from: "waiting", to: "paid", text: "the payment arrives" },
    { from: "paid", to: "sent", text: "it leaves the shop" },
    { from: "waiting", to: "released", text: "a day passes", isLater: true },
  ],
};

export const TAKING_ORDER: Diagram = {
  kind: "graph",
  label: "What the site checks before it keeps an order",
  nodes: {
    basket: { title: "A basket arrives", shape: "start", group: "Site" },
    stock: { title: "All in stock?", shape: "decision", group: "Site" },
    refuse: { title: "Name what is missing", group: "Site" },
    keep: { title: "Keep the order", group: "Site" },
    orders: { title: "Orders", shape: "store", group: "Data" },
    queue: { title: "Queue", shape: "store", group: "Data" },
  },
  arrows: [
    { from: "basket", to: "stock" },
    { from: "stock", to: "refuse", text: "no" },
    { from: "stock", to: "keep", text: "yes" },
    { from: "keep", to: "orders", text: "the order" },
    { from: "keep", to: "queue", text: "`confirm-order`" },
  ],
};
