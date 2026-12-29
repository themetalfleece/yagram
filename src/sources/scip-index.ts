/**
 * Reads an index of SCIP, https://scip-code.org: which file defines each symbol and which files use
 * it, as the compiler of a language knows it. It is a Protobuf message, of which this takes the few
 * fields a map needs and skips the rest.
 */

/** One file of an index. */
export type IndexedFile = {
  /** From the folder that was indexed, with forward slashes. */
  path: string;
  /** The symbols it defines that other files can use. */
  defines: string[];
  /** The symbols it mentions and does not define. */
  uses: string[];
};

/** Whether a line of a file, counted from 0, is in a test that stands among the code. */
export type IsInTests = (place: { path: string; line: number }) => boolean;

type Field = { number: number; value: number | Uint8Array };

const TRUNCATED = "it ends in the middle of a field";

/** The number that starts at a byte. One too large to be exact is of no use here. */
function numberFrom({ bytes, start }: { bytes: Uint8Array; start: number }): {
  result: number;
  end: number;
} {
  let result = 0;
  let at = start;
  for (let scale = 1; ; scale *= 128) {
    const byte = bytes[at];
    if (byte === undefined) {
      throw new Error(TRUNCATED);
    }
    at += 1;
    result += (byte % 128) * scale;
    if (byte < 128) {
      return { result, end: at };
    }
  }
}

/** The first of the numbers of a list, or 0 when it is empty. */
function numberAt(bytes: Uint8Array): number {
  return bytes.length === 0 ? 0 : numberFrom({ bytes, start: 0 }).result;
}

/** The fields of a message, in their order. */
function* fieldsOf(bytes: Uint8Array): Generator<Field> {
  let at = 0;

  function varint(): number {
    const { result, end } = numberFrom({ bytes, start: at });
    at = end;
    return result;
  }

  function take(length: number): Uint8Array {
    if (at + length > bytes.length) {
      throw new Error(TRUNCATED);
    }
    at += length;
    return bytes.subarray(at - length, at);
  }

  while (at < bytes.length) {
    const tag = varint();
    const [number, type] = [Math.floor(tag / 8), tag % 8];
    if (type === 0) {
      yield { number, value: varint() };
    } else if (type === 2) {
      yield { number, value: take(varint()) };
    } else if (type === 1 || type === 5) {
      take(type === 1 ? 8 : 4);
    } else {
      throw new Error(`it has a field of the unknown type ${type}`);
    }
  }
}

const decoder = new TextDecoder();

/** Where the fields that are read stand in their messages, by `scip.proto`. */
const INDEX_METADATA = 1;
const INDEX_DOCUMENT = 2;
const METADATA_ROOT = 3;
const DOCUMENT_PATH = 1;
const DOCUMENT_OCCURRENCE = 2;
const OCCURRENCE_RANGE = 1;
const OCCURRENCE_SYMBOL = 2;
const OCCURRENCE_ROLES = 3;
/** Newer indexers give a place as a message, whose first field is its line, unless that is 0. */
const OCCURRENCE_LINE_RANGE = 8;
const OCCURRENCE_LINES_RANGE = 9;
const RANGE_LINE = 1;
/** The first bit of an occurrence's roles. */
const IS_DEFINITION = 1;

/**
 * A crate of Rust as a whole, which its first file defines. Whoever writes `crate`, even in
 * `pub(crate)`, mentions it, and uses nothing of that file by it.
 */
const CRATE =
  /^rust-analyzer cargo \S+ \S+ (?:crate|(?:bin|example|test|bench)\/[^/]+)\/$/;

type Occurrence = { symbol: string; roles: number; line: number };

function occurrenceIn(bytes: Uint8Array): Occurrence {
  let symbol = "";
  let roles = 0;
  let line = 0;
  for (const { number, value } of fieldsOf(bytes)) {
    if (typeof value === "number") {
      roles = number === OCCURRENCE_ROLES ? value : roles;
    } else if (number === OCCURRENCE_SYMBOL) {
      symbol = decoder.decode(value);
    } else if (number === OCCURRENCE_RANGE) {
      line = numberAt(value);
    } else if (
      number === OCCURRENCE_LINE_RANGE ||
      number === OCCURRENCE_LINES_RANGE
    ) {
      const first = fieldsOf(value).find(
        (field) => field.number === RANGE_LINE
      );
      line = typeof first?.value === "number" ? first.value : 0;
    }
  }
  return { symbol, roles, line };
}

function fileIn({
  bytes,
  isInTests,
}: {
  bytes: Uint8Array;
  isInTests: IsInTests;
}): IndexedFile {
  let path = "";
  const occurrences: Occurrence[] = [];
  for (const { number, value } of fieldsOf(bytes)) {
    if (typeof value === "number") {
      continue;
    }
    if (number === DOCUMENT_PATH) {
      path = decoder.decode(value);
    } else if (number === DOCUMENT_OCCURRENCE) {
      occurrences.push(occurrenceIn(value));
    }
  }
  const defines = new Set<string>();
  const uses = new Set<string>();
  for (const { symbol, roles, line } of occurrences) {
    // A local one is of its file alone, and its name is used again in others. What a file adds to a
    // global type of TypeScript is no use of that file by whoever has the type.
    const isShared =
      symbol !== "" &&
      !symbol.startsWith("local ") &&
      !CRATE.test(symbol) &&
      !symbol.includes("`/global/");
    if (isShared && !isInTests({ path, line })) {
      (roles % 2 === IS_DEFINITION ? defines : uses).add(symbol);
    }
  }
  return {
    path,
    defines: [...defines],
    uses: [...uses].filter((symbol) => !defines.has(symbol)),
  };
}

/** The folder that was indexed, as an address, and its files. It fails on what is no whole index. */
export function readIndex({
  bytes,
  testsOf = () => () => false,
}: {
  bytes: Uint8Array;
  /** Finds what is a test among the code, which says nothing of what the code itself uses. */
  testsOf?: ((root: string) => IsInTests) | undefined;
}): {
  root: string;
  files: IndexedFile[];
} {
  let root = "";
  const documents: Uint8Array[] = [];
  for (const { number, value } of fieldsOf(bytes)) {
    if (typeof value === "number") {
      continue;
    }
    if (number === INDEX_METADATA) {
      const named = fieldsOf(value).find(
        (field) => field.number === METADATA_ROOT
      )?.value;
      root = named instanceof Uint8Array ? decoder.decode(named) : "";
    } else if (number === INDEX_DOCUMENT) {
      documents.push(value);
    }
  }
  const isInTests = testsOf(root);
  return {
    root,
    files: documents.map((document) => fileIn({ bytes: document, isInTests })),
  };
}
