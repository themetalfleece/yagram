/** The calls whose names say that they change a list, or make another of it. */

/**
 * The calls after a list that leave its names as they are: what a schema or a column is told of it,
 * and another kind of list with the same in it. Any other may change them.
 */
const KEEPS =
  /^(?:all|array|asreadonly|asstateflow|brand|build|catch|check|clone|collect|comment|copy|default(?:fn|now|random)?|deepfreeze|defined|describe|description|dup|enumname|freeze|index|label|message|meta|nonnull|nonoptional|notnull|null|nullable|nullish|onupdate(?:fn)?|openapi|optional|parallelstream|prefault|primary(?:key)?|readonly|references|refine|register|required|stream|strict|superrefine|title|to(?:array|frozenset|hashset|immutable\w*|list|mutable\w*|set|sortedset|vec)|type|typeerror|unique|values)$/;

/** Whether a call after a list leaves its names as they are: `.optional()`, `.ToHashSet()`. */
export function isKeeping(name: string): boolean {
  return KEEPS.test(name.replace(/[_$]/g, "").toLowerCase());
}

/** The calls that are given a list and make another of it, or ask something of it. */
const COMBINES =
  /^(?:startswith|endswith|isinstance|issubclass|add|addall|addrange|and|append|applyfilters|array(?:column|diff|fill|filter|intersect|keys|map|merge|pad|replace|slice|splice|unique)\w*|chain|choice|concat|delete|diff|difference|drop|dropwhile|\w*by|\w*except|\w*prefix|\w*suffix|exclude|extend|fetch|filter\w*|first|\w*(?<!bud|tar|wid)get\w*|flatmap|head|intersect|intersection|join|last|len|length|(?:lower|upper)\w*|map(?!of$|pedcolumn$)\w*|max|merge|min|minus|noneof|not(?:in|oneof)?|omit|or|pick|plus|prepend|product|push|random|reject|remove|removeall|sample|slice|subtract|subtracting|symmetricdifference|tail|take|takewhile|tl|union|unshift|where|with|without\w*|xor|zip)$/;

/** Where a setting is looked up, and the list is only what stands in for it. */
const SETTINGS = /^(?:config|env|environ|os|process|settings)\b/i;

/** Whether a call that is given a list makes another of it: `without(["a"])`. */
export function isCombining({
  name,
  callee,
}: {
  name: string;
  callee: string;
}): boolean {
  return (
    COMBINES.test(name.replaceAll("_", "").toLowerCase()) ||
    SETTINGS.test(callee)
  );
}

/** How the calls that change a list start, in the languages at hand: `push`, `addAll`, `RemoveAt`. */
export const CHANGING =
  "(?:(?:[aA]dd|append|[cC]lear|delete|[dD]iscard|drain|emplace|erase|[eE]xtend|[iI]nsert|pop|prepend|[pP]ush|put|[rR]emove|resize|[rR]etain|shift|splice|swap_remove|form(?:Intersection|SymmetricDifference|Union)|truncate|unshift|update)(?![a-z])\\w*|(?:(?:[sS]ymmetric)?[eE]xcept|[iI]ntersect|[uU]nion)With|TryAdd|(?:append|extend|pop)left|\\w+_update|(?:assign|copyWithin|fill|forget|keep_if|next|replace|replaceAll|set|SetValue)\\b)";
