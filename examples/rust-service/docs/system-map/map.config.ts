import { defineMap } from "yagram";
import { cargoWorkspaces } from "yagram/sources/cargo";
import { ROUTE_DESCRIPTIONS } from "./descriptions/routes.js";
import { ROUTES } from "./sources.js";

export default defineMap({
  title: "How the library lends books",
  // The example lives inside another repository. Yours is found by itself.
  root: "../..",
  system: {
    label: "The lending desk asks the server, which keeps loans in SQLite",
    nodes: {
      desk: {
        title: "Lending desk",
        kind: "browser",
        summary: ["a browser"],
        details: ["Where the librarian lends books and takes them back."],
        proof: [
          { file: "crates/api/src/main.rs", from: "let app = Router::new()" },
        ],
      },
      server: {
        title: "Server",
        kind: "app",
        summary: ["crates/api", "{count:routes} addresses"],
        details: ["Answers the desk, and writes to late readers once a day."],
        proof: [
          {
            file: "crates/api/src/main.rs",
            from: "/// The server also sends the day's reminders",
          },
        ],
      },
      store: {
        title: "SQLite",
        kind: "database",
        summary: ["books and loans"],
        details: ["One file on the server's disk."],
        proof: [{ file: "crates/store/Cargo.toml", from: "description =" }],
      },
    },
    connections: [
      {
        signal: "ask",
        from: "desk",
        to: "server",
        label: "loans",
      },
      {
        signal: "answer",
        from: "server",
        to: "desk",
        label: "answers",
      },
      {
        signal: "keep",
        from: "server",
        to: "store",
        label: "keeps",
      },
    ],
    flows: [
      {
        title: "At the desk",
        flows: [
          {
            id: "lend",
            title: "A reader borrows a book",
            startedBy: "The librarian",
            tells: { routes: ["GET /books", "POST /loans"] },
            steps: [
              {
                text: "The desk finds the book.",
                signals: ["ask", "answer"],
                proof: [
                  { file: "crates/api/src/main.rs", from: '.route("/books"' },
                ],
              },
              {
                text: "The server keeps the loan.",
                signals: ["ask", "keep"],
                proof: [
                  { file: "crates/api/src/main.rs", from: '.route("/loans",' },
                  { file: "crates/store/Cargo.toml", from: "description =" },
                ],
              },
            ],
            cases: [
              {
                id: "lent",
                when: "Someone else has it",
                after: 1,
                steps: [
                  {
                    text: "The server says who, and keeps nothing.",
                    signals: ["answer"],
                  },
                ],
              },
            ],
          },
          {
            id: "return",
            title: "A book comes back",
            startedBy: "The librarian",
            tells: { routes: ["POST /loans/{id}/return"] },
            steps: [
              {
                text: "The server closes the loan.",
                signals: ["ask", "keep"],
                proof: [
                  {
                    file: "crates/api/src/main.rs",
                    from: '.route("/loans/{id}/return"',
                  },
                ],
              },
            ],
            cases: [],
          },
        ],
      },
      {
        title: "On a schedule",
        flows: [
          {
            id: "remind",
            title: "A late reader gets a reminder",
            startedBy: "A schedule, once a day",
            tells: {},
            steps: [
              {
                text: "The server looks for the loans that are past their day.",
                signals: ["keep"],
                proof: [{ file: "crates/mailer/src/lib.rs" }],
              },
              {
                text: "It writes to the reader of each one.",
                boxes: ["server"],
                proof: [{ file: "crates/mailer/src/lib.rs" }],
              },
            ],
            cases: [],
          },
        ],
      },
    ],
  },
  codebase: {
    sections: [
      { kind: "workspaces", title: "The crates", source: cargoWorkspaces() },
      {
        kind: "catalog",
        id: "routes",
        noun: "address",
        title: "Addresses",
        source: ROUTES,
        descriptions: ROUTE_DESCRIPTIONS,
        isTold: true,
        show: { as: "table", columns: ["Address", "What it does"] },
      },
    ],
  },
});
