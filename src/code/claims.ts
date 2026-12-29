/**
 * What the map says of the code, each sentence with the code that bears it out. A comparison of two
 * versions tells which sentences to read again: the ones whose words stayed while that code changed.
 */

import { posix } from "node:path";
import { flowAddress, TOUR_ADDRESS } from "../config/addresses.ts";
import type {
  CodeReference,
  DiagramSection,
  FlowStep,
  MapConfig,
  Proof,
  Section,
  SystemMap,
} from "../config/map.types.ts";
import type { Repository } from "../sources/source.types.ts";
import { bracketAt } from "./brackets.ts";
import { descriptionsOf } from "./catalog.ts";
import { STRING } from "./comments.ts";
import { DIRECTIVE, decoratorsIn } from "./decorators.ts";
import { partAt } from "./definitions.ts";
import type { ItemsById } from "./describe-map.ts";
import { findLines } from "./excerpts.ts";
import { filledFile } from "./filled-file.ts";
import { whyMissing } from "./repository.ts";

/** A definition of the code, a section of a document or a whole file, as a claim stands on it. */
type ProofText = {
  file: string;
  /** Where in the file it starts, or nothing for all of it. */
  from: string;
  text: string;
  /** The lines the page shows of it, which can go on after its end. */
  shown: string;
  /** How many lines those are, and 0 for what the page does not show. */
  lines: number;
};

/** How a decorator or an attribute starts: `@app.task`, `#[serde`, `[Required`. Or a directive. */
const SAYS_OF_NEXT = /^\s*(?:@[\w[]|#!?\[|\[[A-Z][\w.]*[\](,<])/;
const IS_DIRECTIVE = new RegExp(`^\\s*${DIRECTIVE.source}`, "i");
/**
 * The most lines above a definition that are searched for one. All of a module of NestJS stands in
 * its decorator, and so can the whole template of a component of Angular.
 */
const MOST_ABOVE = 2000;

/** The decorators right above a line, which are a part of what starts there. */
function saidAbove({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): string {
  const indent = /^\s*/.exec(lines[start] ?? "")?.[0] ?? "";
  let found = "";
  for (
    let index = start - 1;
    index >= Math.max(0, start - MOST_ABOVE);
    index -= 1
  ) {
    const line = lines[index] ?? "";
    // One further in is of something else, such as the `@if` in a template that a decorator holds.
    if (
      line.startsWith(indent) &&
      !/^\s/.test(line.slice(indent.length)) &&
      (SAYS_OF_NEXT.test(line) || IS_DIRECTIVE.test(line))
    ) {
      const decorators = decoratorsIn(lines.slice(index, start).join("\n"));
      if (decorators === undefined) {
        break;
      }
      found = decorators;
    }
  }
  return found;
}

/** Something the map says of the code. */
export type Claim = {
  /** The same in every version of the map: a flow's id with the words, a box's id, an arrow's ends. */
  id: string;
  /** Where it stands, in words: `Someone orders, step 2`. */
  place: string;
  /** Where the page shows it, when it has an address of its own. */
  address: string | undefined;
  text: string;
  /** What it says line by line, when that is more than one: each can go stale while another is reworded. */
  texts?: string[] | undefined;
  /** Of a thing in a catalog, the sentence on what it is, which its fields stand beside. */
  description?: string | undefined;
  /** Whether it is one of those, told by itself. */
  isOfSeveral?: boolean | undefined;
  /** Whether it says how something works, so that without code it can go stale unseen. */
  needsProof: boolean;
  /** Whether it names any, also when that is gone. */
  namesCode: boolean;
  /** Whether some of the code it names is not where it says. */
  missesCode: boolean;
  proofs: ProofText[];
};

/** Where how far in a line stands says what it belongs to. */
const BY_INDENT =
  /\.(?:pyi?|ya?ml|sass|haml|slim|pug|coffee|gd|nim|fsx?|scala|sc|hs|star|bzl|bazel)$/i;

/**
 * Lines with a mark of how deep each stands, such as the third level. Between brackets a formatter
 * breaks and moves them as it likes, so those there have none.
 */
function withDepths({ file, text }: { file: string; text: string }): string {
  // Words of YAML can have a round one alone: `note: see (a`.
  const [opening, closing] = /\.ya?ml$/i.test(file)
    ? [/[[{]/g, /[\]}]/g]
    : [/[([{]/g, /[)\]}]/g];
  // A text over several lines stands as it likes, and a bracket in it is no bracket.
  const code = text.replace(/("""|'''|```)[\s\S]*?\1/g, (string) =>
    string.replace(/^.*$/gm, (...found) => (found[1] === 0 ? "_" : "\0"))
  );
  const codeLines = code.split("\n");
  const indents: number[] = [];
  let open = 0;
  let goesOn = false;
  return text
    .split("\n")
    .map((line, index) => {
      if (line.trim() === "") {
        return "";
      }
      const written = codeLines[index] ?? "";
      const isWithin = open > 0 || goesOn || written.startsWith("\0");
      const code = written.replace(
        /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#.*/g,
        ""
      );
      const change =
        (code.match(opening) ?? []).length - (code.match(closing) ?? []).length;
      open = Math.max(0, open + change);
      goesOn = code.endsWith("\\");
      if (isWithin) {
        return line;
      }
      const indent = line.length - line.trimStart().length;
      while (indents.length > 1 && (indents.at(-1) ?? 0) > indent) {
        indents.pop();
      }
      if (indent > (indents.at(-1) ?? -1)) {
        indents.push(indent);
      }
      return `¶${indents.length} ${line.trimStart()}`;
    })
    .join("\n");
}

/** What a value starts after that a formatter can put in brackets, of JavaScript and of Python. */
const BEFORE_VALUE = {
  script:
    /(?:(?<![=!<>])=|=>|(?<!\?)[?:]|\breturn|(?:&&|\|\||\?\?)(?=\s*\(\s*<))\s*(?=\()/g,
  python: /(?:(?<![=!<>:])=|\b(?:assert|elif|if|return|while))\s*(?=\()/g,
};

/**
 * A text without the brackets that a formatter puts around a value it breaks into lines. Those around
 * a part of a condition stay, since they say what goes with what.
 */
function withoutSpareBrackets({
  text,
  language,
}: {
  text: string;
  language: keyof typeof BEFORE_VALUE;
}): string {
  let plainText = text;
  for (const { 0: before, index } of text.matchAll(BEFORE_VALUE[language])) {
    const open = index + before.length;
    const bracket = bracketAt(text.slice(open));
    if (bracket !== undefined) {
      const { inside, after } = bracket;
      const isMarkup = /^\s*</.test(inside);
      const goesOnToColon = language === "python" || before.startsWith("?");
      const isWhole =
        /^\s*(?:[;,)\]}]|$)|^[ \t]*\n(?!\s*[.?:&|+\-*/=<[(])/.test(after) ||
        (goesOnToColon && /^\s*:/.test(after));
      // With a comma it can be a tuple, and with a brace first it is an object.
      if (
        isWhole &&
        inside.trim() !== "" &&
        !/^\s*\{/.test(inside) &&
        (isMarkup || !inside.includes(","))
      ) {
        const close = open + inside.length + 1;
        // Of the same length, so the other places stay where they are.
        plainText = `${plainText.slice(0, open)} ${plainText.slice(open + 1, close)} ${plainText.slice(close + 1)}`;
      }
    }
  }
  return plainText;
}

const SCRIPT = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/i;
const PYTHON = /\.pyi?$/i;
const COMMANDS =
  /\.(?:sh|bash|zsh|fish|mk)$|(?:^|\/)(?:Dockerfile|Makefile|Justfile)\b/i;

/** A file's name for code that is known only by its own, such as a job's: what it seems to be. */
function likelyFile(text: string): string {
  if (
    /^\s*(?:(?:async\s+)?(?:def|for|with)|class|elif|else|if|try|while)\b[^{;]*:[ \t]*(?:#.*)?$/m.test(
      text
    )
  ) {
    return "a.py";
  }
  if (!/[{}();]/.test(text) && /^\s+[\w-]+:(?:\s|$)/m.test(text)) {
    return "a.yaml";
  }
  const isScript =
    /=>|\b(?:async|await|export|function)\b|\bconst \w+ = /.test(text) &&
    !/\b(?:fn|func|def|namespace|public)\b|<\?php/.test(text);
  return isScript ? "a.ts" : "";
}

/** Where an apostrophe is mostly one, and no string starts with it. */
const PROSE = /^$|\.(?:adoc|html?|markdown|mdx?|rst|txt)$/i;

/** Strings in letters that no rule of layout touches. In prose only those that say no word. */
function withFixedStrings({
  file,
  text,
}: {
  file: string;
  text: string;
}): string {
  return text.replace(new RegExp(STRING.source, "g"), (string) => {
    const isProse = PROSE.test(file) && /[\p{L}\p{N}]/u.test(string);
    // One over several lines moves with the code around it.
    return isProse || string.includes("\n")
      ? string
      : `${string.slice(0, 1)}${string
          .slice(1, -1)
          .replace(/[^\p{L}\p{N}_]/gu, (sign) =>
            String.fromCodePoint(0xe000 + ((sign.codePointAt(0) ?? 0) % 0x1900))
          )}${string.slice(-1)}`;
  });
}

/**
 * A text without what the formatters of its language change, to compare it with another. Without a
 * file, what it is written in is told by how it looks.
 */
export function plain({
  file = "",
  text,
}: {
  file?: string | undefined;
  text: string;
}): string {
  const name =
    file === ""
      ? likelyFile(text)
      : filledFile({ file, lines: text.split("\n") });
  const isScript = SCRIPT.test(name);
  const isPython = PYTHON.test(name);
  let bare = withFixedStrings({
    file: name,
    text: BY_INDENT.test(name) ? withDepths({ file: name, text }) : text,
  })
    // A list over several lines can end with a comma. In one line it can make a tuple.
    .replace(/,(?=\s*\n\s*[)\]}])/g, "");
  if (isScript || isPython) {
    bare = withoutSpareBrackets({
      text: bare,
      language: isScript ? "script" : "python",
    }).replaceAll("'", '"');
  }
  if (/\.ya?ml$/i.test(name)) {
    bare = bare.replaceAll("'", '"');
  }
  bare = (isScript ? bare.replaceAll(";", " ") : bare).replace(/\s+/g, " ");
  // Between two words a space says something, and beside a sign it does not, but in a command.
  bare = COMMANDS.test(name)
    ? bare.trim()
    : bare.replace(/(?<![\p{L}\p{N}_]) | (?![\p{L}\p{N}_])/gu, "");
  return isScript ? bare.replace(/([=:<(,])\|(?!\|)/g, "$1") : bare;
}

function proofText({
  proof: { file: named, from = "" },
  lines: shownLines = 0,
  repository,
}: {
  proof: Proof;
  /** How many of its lines the page shows. */
  lines?: number | undefined;
  repository: Repository;
}): ProofText | string {
  const file = posix.normalize(named);
  if (from === "") {
    return repository.files.includes(file)
      ? {
          file,
          from,
          text: plain({ file, text: repository.read(file) }),
          shown: "",
          lines: 0,
        }
      : `is borne out by ${file}, ${whyMissing({ file, repository })}`;
  }
  const found = findLines({ code: { file, from }, repository });
  if (typeof found === "string") {
    return found.replace(/^shows/, "is borne out by");
  }
  const { start } = found;
  const lines = found.whole.split("\n");
  const part = partAt({ file, lines, start, repository });
  return {
    file,
    from,
    text: plain({
      file,
      // The last of a list gets a comma when another comes after it. In Python one makes a tuple.
      text: `${saidAbove({ lines, start })}${PYTHON.test(file) ? part : part.replace(/,\s*$/, "")}`,
    }),
    shown: plain({
      file,
      text: lines.slice(start, start + shownLines).join("\n"),
    }),
    lines: shownLines,
  };
}

/**
 * What starts on a line of a file now, or all of it, also when the map does not name it, with as
 * many of its lines as asked for.
 */
export type TextNow = (place: {
  file: string;
  from: string;
  lines: number;
}) => Pick<ProofText, "text" | "shown"> | undefined;

/** Reads what a proof of an earlier version would be on in this one. */
export function textNowIn(repository: Repository): TextNow {
  return ({ file, from, lines }) => {
    const proof = proofText({ proof: { file, from }, lines, repository });
    return typeof proof === "string" ? undefined : proof;
  };
}

type Said = Omit<Claim, "missesCode" | "namesCode" | "proofs"> & {
  code: CodeReference | undefined;
  proof: Proof[] | undefined;
};

function saidInFlows({ flows }: SystemMap): Said[] {
  function saidBy({
    steps,
    title,
    id,
    before,
  }: {
    steps: FlowStep[];
    title: string;
    id: string;
    /** How many steps of the flow come before. */
    before: number;
  }): Said[] {
    return steps.map(({ text, code, proof }, index) => ({
      id: `flow ${id} ${text}`,
      place: `${title}, step ${before + index + 1}`,
      needsProof: true,
      address: `${flowAddress(id)}:${before + index + 1}`,
      text,
      code,
      proof,
    }));
  }
  return flows
    .flatMap((group) => group.flows)
    .flatMap(({ id, title, steps, cases }) => [
      ...saidBy({ steps, title, id, before: 0 }),
      ...cases.flatMap((flowCase) =>
        saidBy({
          steps: flowCase.steps,
          title: `${title}: ${flowCase.when}`,
          id: `${id}/${flowCase.id}`,
          before: flowCase.after,
        })
      ),
    ]);
}

/** What stands between two texts of one part, where they are told as one. */
export const BETWEEN_TEXTS = " / ";

/** The texts of a part, also as one, with a mark for each number the page counts. */
function saying(all: string[]): Pick<Claim, "text" | "texts"> {
  const texts = all
    .filter((text) => text !== "")
    .map((text) => text.replace(/\{count:[^}]*\}/g, "…"));
  return { text: texts.join(BETWEEN_TEXTS), texts };
}

function saidInDrawing({ nodes, connections }: SystemMap): Said[] {
  function titleOf(id: string): string {
    return nodes[id]?.title ?? id;
  }
  return [
    ...Object.entries(nodes).map(
      ([
        id,
        { kind, title, summary, details, technical = [], code, proof },
      ]) => ({
        id: `box ${id}`,
        place: `The box ${title}`,
        // No code says who somebody is.
        needsProof: kind !== "person",
        address: undefined,
        ...saying([summary.join(", "), ...details, ...technical]),
        code,
        proof,
      })
    ),
    ...connections.map(({ signal, from, to, label, code, proof }) => ({
      id: `arrow ${signal} ${from} ${to}`,
      place: `The arrow from ${titleOf(from)} to ${titleOf(to)}`,
      needsProof: false,
      address: undefined,
      text: (typeof label === "string" ? label : label?.text) ?? "",
      code,
      proof,
    })),
  ];
}

function saidInFacts(sections: Section[]): Said[] {
  return sections.flatMap((section) =>
    section.kind === "facts"
      ? section.facts.map(({ value, description, proof }) => ({
          id: `fact ${section.title} ${description}`,
          place: section.title,
          needsProof: true,
          address: undefined,
          text: `${value}: ${description}`,
          code: undefined,
          proof,
        }))
      : []
  );
}

/** What the parts of a diagram say beside their names, of those that name their code. */
function saidByParts({ id: section, title, diagram }: DiagramSection): Said[] {
  function saidOf({
    id,
    place,
    text,
    texts,
    code,
  }: Pick<Said, "code" | "id" | "place" | "text" | "texts">): Said[] {
    return code === undefined || text === ""
      ? []
      : [
          {
            id: `diagram ${section} ${id}`,
            place: `${title}: ${place}`,
            needsProof: false,
            address: `#diagram/${section}`,
            text,
            texts,
            code,
            proof: undefined,
          },
        ];
  }
  if (diagram.kind === "sequence") {
    const { actors, messages } = diagram;
    return messages.flatMap(({ from, to, text, code }, index) =>
      saidOf({
        id: `message ${from} ${to}`,
        place: `message ${index + 1}, from ${actors[from]?.title ?? from} to ${actors[to]?.title ?? to}`,
        text,
        code,
      })
    );
  }
  const { nodes, arrows } = diagram;
  return [
    ...Object.entries(nodes).flatMap(
      ([id, { title: name, summary = [], rows = [], details = [], code }]) => {
        const said = saying([summary.join(", "), rows.join(", "), ...details]);
        // One that says no more than its title, such as a question, stands on its code too.
        return saidOf({
          id: `part ${id}`,
          place: said.text === "" ? "the part" : name,
          ...(said.text === "" ? { text: name } : said),
          code,
        });
      }
    ),
    ...arrows.flatMap(({ from, to, text = "", code }) =>
      saidOf({
        id: `arrow ${from} ${to}`,
        place: `the arrow from ${nodes[from]?.title ?? from} to ${nodes[to]?.title ?? to}`,
        text,
        code,
      })
    ),
  ];
}

function saidInDiagrams(sections: Section[]): Said[] {
  return sections.flatMap((section) =>
    section.kind === "diagram"
      ? [
          ...(section.steps ?? []).map(({ text, code, proof }, index) => ({
            id: `diagram ${section.id} ${text}`,
            place: `${section.title}, step ${index + 1}`,
            needsProof: true,
            address: `#diagram/${section.id}`,
            text,
            code,
            proof,
          })),
          ...saidByParts(section),
        ]
      : []
  );
}

/** The steps of a tour of its own. One made from the boxes says what they say. */
function saidInTour({ tour = [] }: SystemMap): Said[] {
  return tour.map(({ title, text, code }, index) => ({
    id: `tour ${title}`,
    place: `The guided tour, step ${index + 1}`,
    needsProof: false,
    address: `${TOUR_ADDRESS}:${index + 1}`,
    text,
    code,
    proof: undefined,
  }));
}

/** What the map says of each thing of a catalog whose source gives its code. */
function saidInCatalogs({
  sections,
  items,
}: {
  sections: Section[];
  items: ItemsById;
}): Claim[] {
  return sections.flatMap((section) => {
    if (section.kind !== "catalog") {
      return [];
    }
    const written = new Map(
      descriptionsOf(section).map(({ name, description }) => [
        name,
        description,
      ])
    );
    return (items.get(section.id) ?? []).flatMap(
      ({ name, text, description }) => {
        const said = written.get(name) ?? description;
        if (text === undefined || said === undefined) {
          return [];
        }
        const { text: sentence, ...fields } =
          typeof said === "string" ? { text: said } : said;
        return [
          {
            id: `catalog ${section.id} ${name}`,
            place: section.title,
            // Its source gives the code, so nobody has to name it.
            needsProof: false,
            namesCode: true,
            missesCode: false,
            address: undefined,
            description: sentence === "" ? undefined : sentence,
            ...saying([
              sentence,
              ...Object.values(fields).filter(
                (field) => typeof field === "string"
              ),
            ]),
            proofs: [
              {
                file: name,
                from: "",
                text: plain({ text }),
                shown: "",
                lines: 0,
              },
            ],
          },
        ];
      }
    );
  });
}

type Halves = Pick<MapConfig, "system" | "codebase">;

function sectionsIn({ system, codebase }: Halves): Section[] {
  return [...(system?.sections ?? []), ...(codebase?.sections ?? [])];
}

/** All that a map says with a `code` or a `proof` of its own. */
function saidIn({ system, codebase }: Halves): Said[] {
  const sections = sectionsIn({ system, codebase });
  return [
    ...(system === undefined
      ? []
      : [
          ...saidInTour(system),
          ...saidInFlows(system),
          ...saidInDrawing(system),
        ]),
    ...saidInDiagrams(sections),
    ...saidInFacts(sections),
  ];
}

/** The files of the proofs in a map, whose grammars tell where a definition ends. */
export function provingFilesOf({ system, codebase }: Halves): string[] {
  const files = saidIn({ system, codebase }).flatMap(({ code, proof = [] }) => [
    ...(code === undefined ? [] : [code.file]),
    ...proof.filter(({ from }) => from !== undefined).map(({ file }) => file),
  ]);
  return [...new Set(files)];
}

/** Every claim of a map with its code, and what is wrong with where that code is said to be. */
export function claimsOf({
  config: { system, codebase },
  items,
  repository,
}: {
  config: MapConfig;
  /** What the sources of its catalogs found. */
  items: ItemsById;
  repository: Repository;
}): { claims: Claim[]; problems: string[] } {
  const problems: string[] = [];
  const claims = saidIn({ system, codebase }).map(
    ({ code, proof = [], ...claim }) => {
      const shown =
        code && proofText({ proof: code, lines: code.lines ?? 1, repository });
      const named = proof.map((each) => proofText({ proof: each, repository }));
      const wrong = named.filter((each) => typeof each === "string");
      problems.push(
        ...[...new Set(wrong)].map((problem) => `${claim.place} ${problem}`)
      );
      // What is wrong with code that is shown is said where it is shown.
      const proofs = [shown, ...named].filter(
        (each) => typeof each === "object"
      );
      // One whose code moved away has a problem of its own, and names code all the same.
      const namesCode = code !== undefined || proof.length > 0;
      const missesCode = typeof shown === "string" || wrong.length > 0;
      return { ...claim, namesCode, missesCode, proofs };
    }
  );
  return {
    claims: [
      ...claims,
      ...saidInCatalogs({ sections: sectionsIn({ system, codebase }), items }),
    ],
    problems,
  };
}
