/** Tells whether a list is given more, or less, after it is made. */
import { CHANGING } from "./call-names.ts";
import type { Dialect } from "./dialect.types.ts";
import { callOf, innerOf, isMember } from "./expressions.ts";
import { isPattern, targetOf } from "./patterns.ts";
import {
  type Binding,
  isOwn,
  ownerName,
  type ScopeReader,
  SHARED_SCOPE,
} from "./scopes.ts";
import type { SyntaxNode } from "./syntax.ts";

const CHANGING_CALL = new RegExp(`^${CHANGING}`);

/** What puts something in the place on its left, or takes away what it names. */
const GIVES = new Set([
  "assignment",
  "assignment_expression",
  "assignment_statement",
  "augmented_assignment",
  "augmented_assignment_expression",
  "compound_assignment_expr",
  "for_in_statement",
  "named_expression",
  "operator_assignment",
  "reference_assignment_expression",
]);

const TAKES = new Set([
  "dec_statement",
  "delete_expression",
  "delete_statement",
  "inc_statement",
  "unset_statement",
]);

const PLACES = new Set([
  "array_access",
  "element_access_expression",
  "element_reference",
  "index_expression",
  "subscript",
  "subscript_expression",
]);

/** The functions that change the first thing they are given: `array_push($list, "a")`. */
const CHANGES_FIRST =
  /^\\?(?:array_(?:multisort|pop|push|shift|splice|unshift)|(?:Object\.)?(?:assign|defineProperty)|Reflect\.\w+|Collections\.addAll|Arrays\.fill|copy|delete|setattr|delattr|slices\.(?:Compact|Delete|Insert|Replace)\w*|\w*\.?(?:heappush|heappop|insort\w*)|(?:std::)?(?:erase|erase_if|swap|(?:back_|front_)?inserter)|.*\.(?:push|unshift|splice)\.(?:apply|call))$/;

/** Whether something is taken by reference, for others to change: `&mut LIST`, `ref LIST`. */
function isLent({ type, tokens, children, text }: SyntaxNode): boolean {
  return (
    (type === "reference_expression" &&
      children.some((child) => child.type === "mutable_specifier")) ||
    (type === "argument" &&
      (tokens.includes("ref") || tokens.includes("out"))) ||
    (/^(?:pointer|unary)_expression$/.test(type) && /^&(?!&)/.test(text)) ||
    type === "by_ref"
  );
}

/** Whether a macro of Rust, whose code is no more than words, seems to change what it names. */
function isChangedInMacro(name: SyntaxNode): boolean {
  const { parent } = name;
  if (parent?.type !== "token_tree") {
    return false;
  }
  const around = new RegExp(
    `\\bmut\\s+${name.text}\\b|\\b${name.text}\\s*(?:\\.\\s*${CHANGING}|(?:\\[[^\\]]*\\]\\s*)?[-+|&^]?=(?!=))`
  );
  return around.test(parent.text);
}

/** Whether a method is handed over uncalled, to be given each of something: `more.ForEach(LIST.Add)`. */
function isGivenEach(method: SyntaxNode): boolean {
  let { parent } = method;
  while (parent !== undefined && /^argument/.test(parent.type)) {
    parent = parent.parent;
  }
  return /^for_?each$/i.test((parent && callOf(parent)?.name) ?? "");
}

/** Whether what is done with a name where it stands changes what it holds. */
export function isChangedAt({
  name,
  dialect,
}: {
  name: SyntaxNode;
  dialect: Dialect;
}): boolean {
  const { node: target } = targetOf(name);
  if (name.parent?.type === "ERROR" || isChangedInMacro(name)) {
    return true;
  }
  let node = target;
  let isPlace = false;
  for (;;) {
    const { parent, field } = node;
    if (parent === undefined) {
      return false;
    }
    const { type, children, tokens } = parent;
    const isFirst = children[0] === node;
    const isStep = tokens.includes("++") || tokens.includes("--");
    if (isLent(parent) || TAKES.has(type) || tokens.includes("delete")) {
      return !isPlace || !isLent(parent);
    }
    if (GIVES.has(type)) {
      return field === "left" || field === "name";
    }
    if (isStep) {
      return true;
    }
    if (type === "field_initializer" && isFirst) {
      // A constructor of C++ gives it something else than its default: `Order() : states{"a"} {}`. In
      // Rust it is a field of another thing: `Config { states: states.clone() }`.
      return /^(?:argument|initializer)_list$/.test(
        children.at(-1)?.type ?? ""
      );
    }
    if (type === "method_reference" && isFirst) {
      return !isPlace && CHANGING_CALL.test(children.at(-1)?.text ?? "");
    }
    if (type === "foreach_statement" && isFirst) {
      // PHP writes one with its key as a pair: `$key => &$value`.
      return children.some((child) =>
        [child, ...child.children].some((part) => part.type === "by_ref")
      );
    }
    if (/^binary(?:_expression)?$/.test(type) && isFirst) {
      // It adds to a list of Ruby or Qt, and to nothing in the others that have it.
      return tokens.includes("<<");
    }
    const call = callOf(parent);
    if (call?.receiver === node) {
      return (
        !isPlace &&
        (CHANGING_CALL.test(call.name) ||
          dialect.changing?.test(
            `${call.name}${/[!?]$/.exec(call.callee)?.[0] ?? ""}`
          ) === true)
      );
    }
    if (isMember(parent) && isFirst) {
      const called = parent.parent && callOf(parent.parent);
      if (called?.receiver === node) {
        return !isPlace && CHANGING_CALL.test(called.name);
      }
      if (isGivenEach(parent)) {
        return (
          !isPlace && CHANGING_CALL.test(parent.children.at(-1)?.text ?? "")
        );
      }
      // A field of it, such as its length. One of Python's own, such as `__doc__`, holds no name.
      if (/\b__\w+__$/.test(parent.text)) {
        return false;
      }
      // What a `ref` of Vue or React holds is the list itself.
      isPlace = !/\.(?:value|current)$/.test(parent.text);
    } else if (PLACES.has(type) && isFirst) {
      isPlace = true;
    } else if (/^arguments$|argument_list$/.test(type)) {
      const given = parent.parent && callOf(parent.parent);
      // Go's `copy` fills the first of two. That of Python gives another one.
      const isCopied = given?.callee === "copy" && children.length === 1;
      return isFirst && !isCopied && CHANGES_FIRST.test(given?.callee ?? "");
    } else if (innerOf(parent) !== node && !isPattern(parent)) {
      return false;
    }
    node = parent;
  }
}

/** The bindings of one name in a file, and what of the file means which. */
export function changeFinder({
  names,
  bindings,
  scopes,
  dialect,
}: {
  /** Every place of the file that has the name. */
  names: SyntaxNode[];
  bindings: Map<SyntaxNode, Binding>;
  scopes: ScopeReader;
  dialect: Dialect;
}): (list: Binding) => boolean {
  const known = [...bindings.values()];

  /** Whether a name by itself means the list. One that is declared closer means that. */
  function meansPlainly({
    name,
    list,
  }: {
    name: SyntaxNode;
    list: Binding;
  }): boolean {
    let isInFunction = false;
    for (const scope of scopes.scopesOf(name)) {
      const isHidden =
        scopes.isContainer(scope) && isInFunction && !scopes.isOpen(scope);
      const key = scopes.keyOf(scope);
      if (!isHidden && known.some((binding) => binding.scope === key)) {
        return key === list.scope;
      }
      isInFunction ||= scopes.isFunction(scope);
    }
    // Nothing says what it is, so it may be the list.
    return true;
  }

  /** Whether a name in something else means the list: `this.LIST`, `Order.LIST`. */
  function meansWithin({
    name,
    object,
    list,
  }: {
    name: SyntaxNode;
    object: SyntaxNode;
    list: Binding;
  }): boolean {
    if (list.owners.length === 0) {
      return /^(?:(?:module\.)?exports|globalThis|window|crate|self|super)$/.test(
        object.text
      );
    }
    if (isOwn(object)) {
      const own = scopes.scopesOf(name).find(scopes.isContainer);
      const key = own === undefined ? list.scope : scopes.keyOf(own);
      return (
        key === list.scope || known.every((binding) => binding.scope !== key)
      );
    }
    const owner = ownerName(object);
    // Any object may be one of the class, unless it is another class that has the name too.
    const declared = known.filter(
      ({ isOfObject }) => list.isOfObject || !isOfObject
    );
    return (
      list.owners.at(-1) === owner ||
      declared.every((binding) => binding.owners.at(-1) !== owner)
    );
  }

  return (list) =>
    names.some((name) => {
      if (name === list.name) {
        return false;
      }
      const binding = bindings.get(name);
      const [object] = targetOf(name).owners;
      if (binding !== undefined && object !== undefined) {
        // `module.exports.LIST = LIST` hands out the list as it is.
        const isItself =
          list.owners.length === 0 &&
          binding.value !== undefined &&
          names.includes(binding.value) &&
          meansPlainly({ name: binding.value, list });
        return (
          !isItself && binding.isGiven && meansWithin({ name, object, list })
        );
      }
      if (binding !== undefined) {
        return (
          binding.isGiven &&
          (binding.scope === list.scope || binding.scope === SHARED_SCOPE)
        );
      }
      if (!isChangedAt({ name, dialect })) {
        return false;
      }
      return object === undefined
        ? meansPlainly({ name, list })
        : meansWithin({ name, object, list });
    });
}
