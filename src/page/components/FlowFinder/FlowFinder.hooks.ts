import type { ChangeEvent, MouseEvent } from "react";
import { findById } from "#page/model/flow-finder.ts";
import type { FlowFinderProps } from "./FlowFinder.types.ts";

/** What typing in the search does. */
export function useFlowSearch(onQueryChange: (query: string) => void) {
  return function handleSearch(event: ChangeEvent<HTMLInputElement>) {
    onQueryChange(event.target.value);
  };
}

/** What picking a flow does, which also ends a search. */
export function useFlowPick({
  groups,
  onQueryChange,
  onOpen,
}: Pick<FlowFinderProps, "groups" | "onQueryChange" | "onOpen">) {
  return function handleFlow(id: string) {
    const picked = findById({
      flows: groups.flatMap(({ flows }) => flows),
      id,
    });
    onQueryChange("");
    if (picked !== undefined) {
      onOpen(picked);
    }
  };
}

/** What pressing something the search found does. */
export function useFoundFlow({
  groups,
  onOpen,
}: Pick<FlowFinderProps, "groups" | "onOpen">) {
  return function handleFound(event: MouseEvent<HTMLButtonElement>) {
    const picked = findById({
      flows: groups.flatMap(({ flows }) => flows),
      id: event.currentTarget.value,
    });
    if (picked !== undefined) {
      onOpen(picked);
    }
  };
}
