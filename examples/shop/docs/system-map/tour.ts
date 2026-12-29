import type { TourStep } from "yagram";

export const TOUR: TourStep[] = [
  {
    title: "A shop is a site",
    text: "A buyer's browser asks the site for a page, and the site answers with what is for sale.",
    adds: ["buyer", "site"],
  },
  {
    title: "The database remembers the orders",
    text: "The buyer orders a lamp. The site has to remember that tomorrow, even after a restart, so it saves the order in a database. What is in stock is there too.",
    adds: ["store"],
    flow: "look",
  },
  {
    title: "A worker does the slow part",
    text: "The buyer gets an email that confirms the order. Sending it can take a while, so the site only leaves a job in the database. The buyer goes on, and the worker does the job.",
    adds: ["worker"],
  },
  {
    title: "Another company sends the emails",
    text: "The worker hands the email to a mail service. That service is sometimes down, so the worker keeps trying for a day before it gives up.",
    adds: ["mail"],
    code: {
      file: "packages/orders/src/jobs.ts",
      from: "export const CONFIRM_JOB",
      lines: 4,
    },
    flow: "order/mail-down",
  },
];
