/** Reads a list out of a file's syntax tree. */
import { changeFinder, isChangedAt } from "./changes.ts";
import type { Dialect } from "./dialect.types.ts";
import { type Listed, NONE, PARTLY, SEVERAL } from "./listed.ts";
import { type Binding, scopeReader } from "./scopes.ts";
import { fieldOf, nodesIn, plainName, type SyntaxNode } from "./syntax.ts";
import { readValue } from "./values.ts";

type Candidate = { binding: Binding; listed: Listed; isVariable: boolean };

/** Whether something stands in all of these, in this order: `Order` in `shop.Order`. */
function isWithin({
  owners,
  path,
}: {
  owners: string[];
  path: string[];
}): boolean {
  let index = 0;
  for (const owner of owners) {
    index += owner === path[index] ? 1 : 0;
  }
  return index === path.length;
}

/** Those that stand the least far in, since one in an inner class or a function is another's. */
function outermost(candidates: Candidate[]): Candidate[] {
  const isOutside = candidates.some(({ binding }) => !binding.isInFunction);
  const own = candidates.filter(
    ({ binding }) => !(isOutside && binding.isInFunction)
  );
  const least = Math.min(...own.map(({ binding }) => binding.depth));
  return own.filter(({ binding }) => binding.depth === least);
}

/** Whether a type leaves the value of the same name to say what the names are, as Zod's do. */
function isMadeFrom({ type, name }: { type: string; name: string }): boolean {
  const made = type.replace(/\s+/g, "");
  const from = `typeof${RegExp.escape(name)}(?:\\.(?:enumValues|options|values))?`;
  const isWhole = new RegExp(
    `^(?:\\(?${from}\\)?\\[(?:number|keyof${from})\\]|(?!Exclude|Extract|Omit|Pick)[\\w.]+<${from}>(?:\\[number\\])?|${from}\\.(?:infer|\\w*[tT]ype))$`
  ).test(made);
  // Any other use of the value, or a name of its own, may leave some out or add one.
  return isWhole || !(new RegExp(from).test(made) || /["'`]/.test(made));
}

/** The classes, or the like, of a name, which can be opened more than once. */
function containersOf({
  root,
  dialect,
  name,
}: {
  root: SyntaxNode;
  dialect: Dialect;
  name: string;
}): SyntaxNode[] {
  return nodesIn(root).filter((node) => {
    const field = dialect.containers[node.type];
    const named = field === undefined ? undefined : fieldOf(node, field)?.text;
    return (
      named !== undefined && plainName(named.split("::").at(-1) ?? "") === name
    );
  });
}

type Sought = { root: SyntaxNode; dialect: Dialect; list: string };

function readDeclared({
  root,
  dialect,
  list,
  isLateGiven,
}: Sought & {
  /**
   * Whether the list is what a variable gets after it was announced, as in `let LIST;`. What else
   * gives that variable something, wherever it stands, then leaves in doubt what it holds.
   */
  isLateGiven: boolean;
}): Listed {
  const path = list.split(/::|[.\\]/).map(plainName);
  const last = path.pop() ?? "";
  const names = nodesIn(root).filter(
    ({ children, text }) => children.length === 0 && plainName(text) === last
  );
  const owner = path.at(-1);
  const places =
    owner === undefined ? [root] : containersOf({ root, dialect, name: owner });
  const constants = places
    .map((place) => dialect.constantsOf?.({ root: place, name: last }) ?? NONE)
    .filter((listed) => listed !== NONE);
  const [only, another] = constants;
  if (only !== undefined) {
    return another === undefined ? only : SEVERAL;
  }
  const scopes = scopeReader({ dialect, root });
  const bindings = new Map(
    names.flatMap((name): [SyntaxNode, Binding][] => {
      const binding = scopes.bindingOf(name);
      return binding === undefined ? [] : [[name, binding]];
    })
  );
  const isChangedAfter = changeFinder({ names, bindings, scopes, dialect });

  function isChanged(chosen: Binding): boolean {
    return isLateGiven
      ? names.some(
          (name) =>
            name !== chosen.name &&
            (bindings.get(name)?.isGiven ?? isChangedAt({ name, dialect }))
        )
      : isChangedAfter(chosen);
  }

  const candidates = [...bindings.values()].flatMap((binding): Candidate[] => {
    const { node, value, canList, owners } = binding;
    if (!canList || !isWithin({ owners, path })) {
      return [];
    }
    const enumeration = dialect.enumerations[node.type];
    let listed = NONE;
    if (enumeration !== undefined) {
      listed = node.isBroken ? PARTLY : enumeration(node);
    } else if (value !== undefined) {
      // `STATES = %w[open] if beta` gives it something at times.
      const isAtTimes = node.parent?.type.endsWith("_modifier") === true;
      listed = isAtTimes ? PARTLY : readValue({ value, dialect });
    }
    return listed === NONE
      ? []
      : [{ binding, listed, isVariable: enumeration === undefined }];
  });

  const [first, ...others] = outermost(candidates);
  if (first === undefined) {
    return NONE;
  }
  if (others.length > 0) {
    const both = [first, ...others];
    const type = both.find(
      ({ binding }) => binding.node.type === "type_alias_declaration"
    );
    const value = both.find(({ isVariable }) => isVariable);
    const isOneScope = others.every(
      ({ binding }) => binding.scope === first.binding.scope
    );
    if (
      type !== undefined &&
      value !== undefined &&
      both.length === 2 &&
      isOneScope
    ) {
      if ("names" in type.listed) {
        return type.listed;
      }
      const made = type.binding.value?.text ?? "";
      return isMadeFrom({ type: made, name: last }) && !isChanged(value.binding)
        ? value.listed
        : PARTLY;
    }
    // It is given more, or others, further down.
    return (isOneScope || isLateGiven) &&
      both.every(({ isVariable }) => isVariable)
      ? PARTLY
      : SEVERAL;
  }
  const canChange =
    first.isVariable || first.binding.node.type === "class_definition";
  return canChange && isChanged(first.binding) ? PARTLY : first.listed;
}

/** The names of the list called `list`, which can say what it is in: `Order.Status`. */
export function readTree(sought: Sought): Listed {
  const { root, dialect, list } = sought;
  const declared = readDeclared({ ...sought, isLateGiven: false });
  if (declared !== NONE) {
    return declared;
  }
  const given = dialect.isAssignedAnew
    ? NONE
    : readDeclared({
        ...sought,
        dialect: { ...dialect, isAssignedAnew: true },
        isLateGiven: true,
      });
  // A macro of Rust makes a list out of words: `lazy_static! { static ref LIST: ... }`.
  const isInMacro = nodesIn(root).some(
    ({ type, text }) =>
      type === "token_tree" &&
      new RegExp(`\\bref\\s+${RegExp.escape(list)}\\s*:`).test(text)
  );
  return given === NONE && isInMacro ? PARTLY : given;
}
