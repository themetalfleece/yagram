import type { Size } from "#config/map.types.ts";
import type { Change, PageDrawing } from "#config/page-map.types.ts";
import { CHANGE_WORDS } from "../Drawing/Drawing.constants.ts";

/** What a drawing's width and height must be for a card over one half to leave the other in sight. */
const ROOMY: Size = { width: 900, height: 480 };

export function isRoomy({ width, height }: Size): boolean {
  return width >= ROOMY.width && height >= ROOMY.height;
}

/**
 * What the arrows at a box carry, out of it and into it, each after what became of it in a
 * comparison. One without a label says only where it goes.
 */
export function linksOf({
  system: { nodes, connections },
  id,
  changes = {},
}: {
  system: PageDrawing;
  id: string;
  /** By the arrow's path. */
  changes?: Record<string, Change> | undefined;
}): { out: string[]; in: string[] } {
  const links: ReturnType<typeof linksOf> = { out: [], in: [] };
  for (const { from, to, label, path } of connections) {
    const change = changes[path];
    const word = change === undefined ? "" : `${CHANGE_WORDS[change]}: `;
    const said = label === undefined ? "" : `${label.text} `;
    if (from === id) {
      links.out.push(`${word}${said}→ ${nodes[to]?.title}`);
    } else if (to === id) {
      links.in.push(`${word}${said}← ${nodes[from]?.title}`);
    }
  }
  return links;
}
