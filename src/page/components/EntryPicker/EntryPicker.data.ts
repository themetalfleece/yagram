import type { MapEntry } from "#config/page-map.types.ts";
import type { EntryRelation } from "./EntryPicker.types.ts";

/** What the entry called `name` is to the picked one, whose users are `users`. */
export function relationTo({
  picked,
  name,
  users,
}: {
  picked: MapEntry | undefined;
  name: string;
  users: string[];
}): EntryRelation {
  if (picked?.name === name) {
    return "picked";
  }
  if (picked?.uses.includes(name) === true) {
    return "uses";
  }
  return users.includes(name) ? "used-by" : "none";
}
