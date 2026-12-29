/**
 * Where a block ends that a word or a tag closes, in the languages where what is in it often stands
 * no further in: templates, conditions of a preprocessor, and a few kinds of settings.
 */
import { bladeBlockAt } from "./blade-blocks.ts";

/** What has other branches, or a list that can be empty. */
const BRANCHING =
  "(?:if|unless|ifchanged|for|foreach|forelse|while|case|switch|each|with|list)";

/** A file of make. */
export const IS_MAKEFILE = /(?:^|\/)(?:GNU)?makefile[^/]*$|\.mk$/i;

type TemplateLanguage = {
  files: RegExp;
  /** The first line of a block, with the word it opens when its closing tag says it again. */
  first: RegExp;
  /** The first line of another branch, which goes on to where the block of all of them closes. */
  other: RegExp;
  /** What opens a block of a word, and what closes it. */
  opens: (word: string) => RegExp;
  closes: (word: string) => RegExp;
};

const LANGUAGES: TemplateLanguage[] = [
  {
    // Jinja, Django, Twig, Nunjucks and Liquid, also in the files that Ansible and dbt fill in.
    files:
      /\.(?:html?|xml|txt|md|ya?ml|sls|sql|conf|j2|jinja2?|njk|twig|liquid|tera|djhtml|peb|pebble|volt)$/i,
    first: /^\s*\{%[-~+]?\s*(\w+)/,
    other: /^\s*\{%[-~+]?\s*(?:else|elif|elsif|elseif|empty|when)\b/,
    opens: (word) => new RegExp(`\\{%[-~+]?\\s*${word}\\b`, "g"),
    closes: (word) => new RegExp(`\\{%[-~+]?\\s*end${word}\\b`, "g"),
  },
  {
    // The `if (...): ?>` of WordPress and others.
    files: /(?<!\.blade)\.(?:php|phtml|ctp)$/i,
    first:
      /^\s*<\?(?:php)?\s*(if|for|foreach|while|switch)\b(?:(?!\?>).)*\)\s*:/,
    other: /^\s*<\?(?:php)?\s*(?:else|elseif)\b(?:(?!\?>).)*:/,
    opens: (word) =>
      new RegExp(`<\\?(?:php)?\\s*${word}\\b(?:(?!\\?>).)*\\)\\s*:`, "g"),
    closes: (word) => new RegExp(`<\\?(?:php)?\\s*end${word}\\b`, "g"),
  },
  {
    files: /(?<!\.blade)\.(?:php|phtml|ctp)$/i,
    first: /^\s*<\?(?:php)?\s*(?!\})(?:(?!\?>).)*\{\s*\?>/,
    other: /^\s*<\?(?:php)?\s*\}\s*else/,
    opens: () => /\{\s*\?>/g,
    closes: () => /<\?(?:php)?\s*\}/g,
  },
  {
    files: /\.(?:hbs|handlebars|mustache)$/i,
    // Also the content a partial is given, `{{#> card}}`, and a partial written in place.
    first: /^\s*\{\{~?(?:#[*>]?|\^)\s*([\w-]+)/,
    other: /^\s*\{\{~?\s*else\b/,
    opens: (word) =>
      new RegExp(`\\{\\{~?(?:#[*>]?|\\^)\\s*${word}(?![\\w-])`, "g"),
    closes: (word) => new RegExp(`\\{\\{~?/\\s*${word}(?![\\w-])`, "g"),
  },
  {
    // Templates of Go, and with them the charts of Helm.
    files: /\.(?:html?|txt|ya?ml|tmpl|gotmpl|gohtml|tpl)$/i,
    first: /^\s*\{\{-?\s*(?:block|define|if|range|with)\b/,
    other: /^\s*\{\{-?\s*else\b/,
    opens: () => /\{\{-?\s*(?:block|define|if|range|with)\b/g,
    closes: () => /\{\{-?\s*end\b/g,
  },
  {
    // The tags of Rails and Phoenix, whose blocks end with a word.
    files: /\.(?:erb|eex|heex|leex)$/i,
    first:
      /^\s*<%[-_=]*\s*(?:(?:if|unless|case|for|while|until)\b|(?:(?!%>).)*(?:\bdo\b\s*(?:\|[^|]*\|\s*)?|\bfn\b[^>]*->\s*)-?%>)/,
    other: /^\s*<%[-_]?\s*(?:else|elsif|when|in)\b/,
    opens: () =>
      /<%[-_=]*\s*(?:(?:if|unless|case|for|while|until)\b|(?:(?!%>).)*(?:\bdo\b\s*(?:\|[^|]*\|\s*)?|\bfn\b[^>]*->\s*)-?%>)/g,
    closes: () => /<%[-_]?\s*end\b/g,
  },
  {
    files: /\.(?:ejs|eta)$/i,
    first: /^\s*<%[-_]?\s*(?!\})(?:(?!%>).)*\{\s*[-_]?%>/,
    other: /^\s*<%[-_]?\s*\}\s*else/,
    opens: () => /\{\s*[-_]?%>/g,
    closes: () => /<%[-_]?\s*\}/g,
  },
  {
    files: /\.svelte$/i,
    first: /^\s*\{\s*#\s*(\w+)/,
    other: /^\s*\{\s*:/,
    opens: (word) => new RegExp(`\\{\\s*#\\s*${word}\\b`, "g"),
    closes: (word) => new RegExp(`\\{\\s*/\\s*${word}\\b`, "g"),
  },
  {
    // The parts of a component, whose code often stands at the edge.
    files: /\.(?:vue|svelte|html?)$/i,
    first: /^\s*<(script|style|template)\b(?![^>]*\/>)/,
    other: /(?!)/,
    opens: (word) => new RegExp(`<${word}\\b(?![^>]*/>)`, "g"),
    closes: (word) => new RegExp(`</${word}\\b`, "g"),
  },
  {
    // FreeMarker.
    files: /\.ftlh?$/i,
    first: /^\s*<#(\w+)/,
    other: /^\s*<#else/,
    opens: (word) => new RegExp(`<#${word}\\b`, "g"),
    closes: (word) => new RegExp(`</#${word}\\b`, "g"),
  },
  {
    // Tornado, which ends every block with the same word.
    files: /\.html?$/i,
    first: /^\s*\{%\s*(?:apply|block|for|if|try|while)\b(?!.*\{%\s*end\s*%\})/,
    other: /^\s*\{%\s*(?:else|elif|except|finally)\b/,
    opens: () => /\{%\s*(?:apply|block|for|if|try|while)\b/g,
    closes: () => /\{%\s*end\s*%\}/g,
  },
  {
    // Qute, whose `{#include a /}` is whole.
    files: /\.(?:html?|txt|md|qute)$/i,
    first: /^\s*\{#(?!(?:else|is|case)\b)([\w-]+)(?![^}]*\/\})/,
    other: /^\s*\{#(?:else|case)\b/,
    opens: (word) => new RegExp(`\\{#${word}(?![\\w-])(?![^}]*/\\})`, "g"),
    closes: (word) => new RegExp(`\\{/${word}(?![\\w-])`, "g"),
  },
  {
    // Smarty and Latte.
    files: /\.(?:tpl|latte|smarty)$/i,
    first: /^\s*\{(?!else|case\b)([a-z]\w*)(?![^}]*\/\})/i,
    other: /^\s*\{(?:else\w*|foreachelse|case)\b/,
    opens: (word) => new RegExp(`\\{${word}\\b(?![^}]*/\\})`, "g"),
    closes: (word) => new RegExp(`\\{/${word}\\b`, "g"),
  },
  {
    // Velocity.
    files: /\.(?:vm|vtl)$/i,
    first: /^\s*#(?:if|foreach|macro|define)\b/,
    other: /^\s*#else/,
    opens: () => /(?<!#)#(?:if|foreach|macro|define)\b/g,
    closes: () => /(?<!#)#(?:end\b|\{end\})/g,
  },
  {
    files: /\.[jk]te$/i,
    first: /^\s*@(if|for|raw)\b/,
    other: /^\s*@else/,
    opens: (word) => new RegExp(`(?<!\\w)@${word}\\b`, "g"),
    closes: (word) => new RegExp(`(?<!\\w)@end${word}\\b`, "g"),
  },
  {
    // Edge of Adonis, where `@!` is whole, and so are the tags left out here.
    files: /\.edge$/i,
    first:
      /^\s*@(?!(?:assign|debugger|else\w*|end\w*|eval|include\w*|inject|let|newError|vite)\b)[a-z]/i,
    other: /^\s*@else/,
    opens: () =>
      /^\s*@(?!(?:assign|debugger|else\w*|end\w*|eval|include\w*|inject|let|newError|vite)\b)[a-z]/gi,
    closes: () => /^\s*@end\b/g,
  },
  {
    // The tags of JSP, such as `<c:if>`.
    files: /\.(?:jspf?|jspx|tagx?)$/i,
    first: /^\s*<(\w+:\w+)(?![^>]*\/>)/,
    other: /^\s*<c:otherwise\b/,
    opens: (word) =>
      new RegExp(
        `<${word === BRANCHING ? "c:choose" : word}\\b(?![^>]*/>)`,
        "g"
      ),
    closes: (word) =>
      new RegExp(`</${word === BRANCHING ? "c:choose" : word}\\b`, "g"),
  },
  {
    // What a compiler leaves out, in the languages without a grammar here.
    files:
      /\.(?:swift|mm?|vb|fsx?|glsl|vert|frag|geom|comp|wgsl|hlsl|metal|shader|cginc|s|asm|dtsi?)$/i,
    first: /^\s*#\s*if(?:n?def)?\b/i,
    other: /^\s*#\s*el(?:se|if)/i,
    opens: () => /^\s*#\s*if(?:n?def)?\b/gi,
    closes: () => /^\s*#\s*end\s?if\b/gi,
  },
  {
    files: IS_MAKEFILE,
    first: /^ *ifn?(?:eq|def)\b/,
    other: /^ *else\b/,
    opens: () => /^ *ifn?(?:eq|def)\b/g,
    closes: () => /^ *endif\b/g,
  },
  {
    files: IS_MAKEFILE,
    first: /^ *(?:override +)?define\b/,
    other: /(?!)/,
    opens: () => /^ *(?:override +)?define\b/g,
    closes: () => /^ *endef\b/g,
  },
  {
    files: /(?:^|\/)CMakeLists\.txt$|\.cmake$/i,
    first: /^\s*(if|foreach|while|function|macro|block)\s*\(/i,
    other: /^\s*else(?:if)?\s*\(/i,
    opens: (word) => new RegExp(`^\\s*${word}\\s*\\(`, "gi"),
    closes: (word) => new RegExp(`^\\s*end${word}\\s*\\(`, "gi"),
  },
  {
    // Apache.
    files: /(?:^|\/)\.htaccess$|\.(?:conf|vhost)$/i,
    first: /^\s*<([A-Z]\w+)\b[^>]*(?<!\/)>\s*$/i,
    other: /(?!)/,
    opens: (word) => new RegExp(`<${word}\\b(?![^>]*/>)`, "gi"),
    closes: (word) => new RegExp(`</${word}\\b`, "gi"),
  },
];

/** A block to the word or the tag that closes it, however its lines are indented. */
export function templateBlockAt({
  file,
  lines,
  start,
}: {
  file: string;
  lines: string[];
  start: number;
}): string | undefined {
  if (/\.blade\.php$/i.test(file)) {
    return bladeBlockAt({ lines, start });
  }
  const line = lines[start] ?? "";
  for (const { files, first, other, opens, closes } of LANGUAGES) {
    const isOther = other.test(line);
    const found = first.exec(line);
    if (!files.test(file) || (found === null && !isOther)) {
      continue;
    }
    const word = isOther ? BRANCHING : (found?.[1] ?? "");
    const [opening, closing] = [opens(word), closes(word)];
    let depth = isOther ? 1 : 0;
    for (let index = start; index < lines.length; index += 1) {
      const tags = lines[index] ?? "";
      depth += (tags.match(opening) ?? []).length;
      depth -= (tags.match(closing) ?? []).length;
      if (depth <= 0) {
        return lines.slice(start, index + 1).join("\n");
      }
    }
  }
  return undefined;
}
