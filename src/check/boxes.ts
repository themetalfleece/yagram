import type { Box, DrawnBox, Size } from "../config/map.types.ts";

/** Whether two boxes lie on each other. */
export function doOverlap({
  first,
  second,
}: {
  first: Box;
  second: Box;
}): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

/** The boxes that lie on each other or leave their drawing. */
export function checkBoxes({
  drawing,
  boxes,
  size,
}: {
  /** What to call the drawing in a problem. */
  drawing: string;
  boxes: DrawnBox[];
  size: Size;
}): string[] {
  const overlapping = boxes.flatMap((first, index) =>
    boxes
      .slice(index + 1)
      .filter((second) => doOverlap({ first: first.box, second: second.box }))
      .map(
        (second) =>
          `In the drawing of the ${drawing}, "${first.title}" and "${second.title}" overlap.`
      )
  );
  const outside = boxes
    .filter(
      ({ box }) =>
        box.x < 0 ||
        box.y < 0 ||
        box.x + box.width > size.width ||
        box.y + box.height > size.height
    )
    .map(({ title }) => `"${title}" leaves the drawing of the ${drawing}.`);
  return [...overlapping, ...outside];
}
