import { namesListed as namesListedIn } from "../code/listed-names.ts";
import { loadGrammars } from "../code/lists/grammars.ts";
import type { Listed } from "../code/lists/listed.ts";

/**
 * What a snippet is of, by the first of these that it matches, as an ending of a file. What only one
 * language writes stands before what several do.
 */
const SIGNS: [RegExp, string][] = [
  [/\bcreate\s+type\b/i, "sql"],
  [
    /@@?map\b|@deprecated\b|"""Not paid|^message |^enum S \{\n {2}OPEN = 0;/m,
    "txt",
  ],
  [/\benum class S\b|\bval |^enum S: Int|enum S \{ A; B; \}/m, "txt"],
  [/^\s*@LIST /m, "ex"],
  [/<\?php|\$LIST|\$base|\$this/, "php"],
  [
    /^(?:const|var|type) \(|:=|\[(?:\.\.\.)?\](?:string|Status)\{|\bfunc |^type LIST string/m,
    "go",
  ],
  [/^const A State\b/m, "go"],
  [/&str|vec!|#\[|<'a>|\bimpl\b|\bmod tests\b/, "rs"],
  [/%w|\.freeze\b|^LIST = \[:|#\{|^LIST = %|^class Order < /m, "rb"],
  [
    /^(?:async )?def |^class \w+(?:\([^{]*\))?:|(?<!let [\s\S]*)^\s*LIST = [[({"%L]|\bLiteral\b|^LIST = (?:Column|tuple)/m,
    "py",
  ],
  [/\bstring\[\]|readonly string|AddRange|\[Description|@new|\[Old\]/, "cs"],
  [/<Page$/m, "tsx"],
  [
    /\b(?:record|List\.of|Arrays\.asList)\b|@JsonProperty\b|List<String>|enum \w+ \{ [A-Z]+(?:;|\("Open)|^(?:public )?class \w+ \{\n {2}enum/m,
    "java",
  ],
];

function fileOf(text: string): string {
  const found = SIGNS.find(([sign]) => sign.test(text));
  return `list.${found?.[1] ?? "ts"}`;
}

await loadGrammars(
  ["ts", ...SIGNS.map(([, ending]) => ending)].map((ending) => `list.${ending}`)
);

/** Reads a list out of a snippet, in the language it looks like. */
export function namesListed({
  text,
  list,
}: {
  text: string;
  list: string;
}): Listed {
  const file = fileOf(text);
  // A real file of PHP starts so, or it is all text.
  const isBare = file.endsWith(".php") && !text.startsWith("<?php");
  return namesListedIn({ file, text: isBare ? `<?php\n${text}` : text, list });
}
