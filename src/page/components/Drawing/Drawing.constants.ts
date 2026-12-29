/** How far apart the lines of a box's text are, in the drawing's units. */
export const LINE_HEIGHT = 18;

/** Where the first row of a box without a summary is, from its top. */
export const ROWS_TOP = 58;

/** What the lid of a store takes, from its top. */
export const STORE_LID = 18;

/** What each kind of box is called, in the order of the key. */
export const KIND_WORDS = {
  person: "Person",
  browser: "Browser",
  app: "App",
  worker: "Background worker",
  database: "Database",
  queue: "Queue",
  files: "Files",
  service: "Outside service",
} as const;

/** What a changed box and a change in a list are called. */
export const CHANGE_WORDS = {
  added: "New",
  changed: "Changed",
  removed: "Removed",
} as const;

/** The ids of the arrow heads, which the arrows' styles name. */
export const ARROW_HEAD_ID = "arrow";
export const BUSY_ARROW_HEAD_ID = "arrow-on";
export const CHANGED_ARROW_HEAD_IDS = {
  added: "arrow-added",
  changed: "arrow-changed",
  removed: "arrow-removed",
} as const;
