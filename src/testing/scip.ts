/** Writes parts of an index of SCIP, as an indexer does. */

/** A field of a Protobuf message: a number, a text or a message. */
export function field(number: number, value: number | string | Buffer): Buffer {
  if (typeof value === "number") {
    return Buffer.from([number * 8, value]);
  }
  const bytes = Buffer.from(value);
  const length: number[] = [];
  for (let rest = bytes.length; ; rest = Math.floor(rest / 128)) {
    length.push((rest % 128) + (rest >= 128 ? 128 : 0));
    if (rest < 128) {
      break;
    }
  }
  return Buffer.concat([Buffer.from([number * 8 + 2, ...length]), bytes]);
}

/** A place where a file defines a symbol, with a role of 1, or uses it. */
export function occurrence({
  symbol,
  roles,
}: {
  symbol: string;
  roles: number;
}) {
  // Its place in the file comes first, as packed numbers.
  const place = field(1, Buffer.from([3, 4, 9]));
  return field(
    2,
    Buffer.concat([place, field(2, symbol), field(3, roles), field(5, 1)])
  );
}
