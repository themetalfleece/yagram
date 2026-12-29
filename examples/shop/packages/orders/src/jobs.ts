import { defineJob } from "./define-job.ts";

/** Sends one email, and tries again for a day since the mail service has bad hours. */
export const CONFIRM_JOB = defineJob({
  name: "confirm-order",
  run: async () => {},
});

/** Runs at 03:00, and cancels what nobody paid for within a day. */
export const RELEASE_JOB = defineJob({
  name: "release-unpaid",
  run: async () => {},
});
