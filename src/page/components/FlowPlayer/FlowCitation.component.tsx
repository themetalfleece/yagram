import { Fragment } from "react";
import { citedIn, documentAddress } from "./FlowPlayer.data.ts";
import type { FlowCitationProps } from "./FlowPlayer.types.ts";
import styles from "./FlowPlayer.module.css";

/** Which numbered items of some documents a flow and its case tell, or nothing for none. */
export function FlowCitation({ citation, shown }: FlowCitationProps) {
  const { id, before, address } = citation;
  const documents = citedIn({ shown, list: id });
  if (documents.length === 0) {
    return null;
  }

  return (
    <p className={styles.quiet} data-citation={id}>
      <span>{`${before}: `}</span>
      {documents.map(({ name, numbers }, index) => (
        <Fragment key={name}>
          {index > 0 && <span>; </span>}
          {address === undefined ? (
            <span>{name}</span>
          ) : (
            <a href={documentAddress({ address, name })}>{name}</a>
          )}
          {numbers.length > 0 && <span>{` ${numbers.join(", ")}`}</span>}
        </Fragment>
      ))}
      <span>.</span>
    </p>
  );
}
