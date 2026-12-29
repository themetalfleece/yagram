import { Fragment } from "react";
import type { CodeNamesProps } from "./CodeNames.types.ts";

/** A sentence that lists names as code, such as "Imports a, b.", or nothing without names. */
export function CodeNames({ before, names }: CodeNamesProps) {
  if (names.length === 0) {
    return null;
  }

  return (
    <>
      <span>{`${before} `}</span>
      {names.map((name, index) => (
        <Fragment key={name}>
          {index > 0 && <span>, </span>}
          <code>{name}</code>
        </Fragment>
      ))}
      <span>{". "}</span>
    </>
  );
}
