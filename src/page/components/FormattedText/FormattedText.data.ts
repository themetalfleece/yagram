/** Text for where no code can be marked, such as a menu. */
export function plainText(text: string): string {
  return text.replaceAll("`", "");
}
