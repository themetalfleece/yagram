import { useState } from "react";
import { itemAddress } from "#config/addresses.ts";
import type { PagePart } from "#config/page-map.types.ts";
import type { Item } from "#page/model/map-state.ts";

/**
 * The picked thing of a part, by its name: `first` until the page's address names another, or the
 * reader picks one, which gives the page the address of that.
 */
export function usePickedItem({
  part,
  first,
  item,
}: {
  part: PagePart;
  first: string;
  item: Item | undefined;
}) {
  const [last, setLast] = useState(item);
  const [picked, setPicked] = useState(item?.name ?? first);
  if (item !== last) {
    setLast(item);
    // An address of the part alone leaves it at what was picked.
    if (item !== undefined) {
      setPicked(item.name);
    }
  }

  function pick(name: string) {
    history.replaceState(null, "", itemAddress({ part, name }));
    setPicked(name);
  }

  return { picked, pick };
}
