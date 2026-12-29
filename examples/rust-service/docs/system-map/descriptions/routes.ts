import type { Descriptions } from "yagram";

export const ROUTE_DESCRIPTIONS: Descriptions = {
  "GET /books": "Every book, and whether it is on its shelf",
  "POST /loans": "Lends a book, or says who has it",
  "POST /loans/{id}/return": "Puts a book back on its shelf",
};
