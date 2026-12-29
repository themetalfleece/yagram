import type { Descriptions } from "yagram";

export const JOBS: Descriptions = {
  "confirm-order": {
    text: "Tells the buyer that the order was taken. Tries again for a day.",
    when: "After each order",
  },
  "release-unpaid": {
    text: "Puts back in stock what was ordered and never paid for.",
    when: "Daily, 03:00",
  },
};
