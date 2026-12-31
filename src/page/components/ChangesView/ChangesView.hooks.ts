import { useState } from "react";
import type { PageStoryFlow } from "#config/page-map.types.ts";

/** Which way through a workflow shows: how it goes now, unless it is gone or the reader asks. */
export function useSide({ after }: Pick<PageStoryFlow, "after">) {
  const [isBefore, setIsBefore] = useState(after === undefined);

  function handleBefore() {
    setIsBefore(true);
  }

  function handleNow() {
    setIsBefore(false);
  }

  return { isBefore, handleBefore, handleNow };
}
