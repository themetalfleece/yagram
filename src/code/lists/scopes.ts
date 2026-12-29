/** Finds what gives a name in a file something, and which of them a place in the code means. */
import type { Dialect, Fields } from "./dialect.types.ts";
import { lastName, unwrapped } from "./expressions.ts";
import { targetOf } from "./patterns.ts";
import { ancestorsOf, fieldOf, plainName, type SyntaxNode } from "./syntax.ts";

/** A place that gives the name something. */
export type Binding = {
  /** The name itself, where it is given. */
  name: SyntaxNode;
  /** The declaration, or the assignment. */
  node: SyntaxNode;
  /** Where the name holds. What is continued elsewhere, such as a namespace, has one key. */
  scope: string;
  /** The classes and the like it stands in, from the outside. */
  owners: string[];
  /** How many scopes it stands in. */
  depth: number;
  isInFunction: boolean;
  /** Whether it is given to something, as in `Order.LIST = [...]`, rather than declared. */
  isOfObject: boolean;
  /** Whether it could be the list: neither a parameter nor a part of something else. */
  canList: boolean;
  /** Whether a variable is given something there, and not only announced. A type is no variable. */
  isGiven: boolean;
  value: SyntaxNode | undefined;
};

/** A plain assignment in every language. */
const ASSIGNMENTS = new Set([
  "assignment",
  "assignment_expression",
  "assignment_statement",
]);

/** What says that a name in a function is the one outside of it. */
const SHARED = new Set([
  "anonymous_function_use_clause",
  "global_declaration",
  "global_statement",
  "nonlocal_statement",
]);

/** The scope of a name that a function shares with what is outside of it. */
export const SHARED_SCOPE = "shared";

const OWN = /^(?:this|self|static|cls|Self|base|super)$/;

/** Whether a word stands for the class it is said in. */
export function isOwn(object: SyntaxNode): boolean {
  return OWN.test(plainName(object.text));
}

function hasField({
  fields,
  node,
}: {
  fields: Fields;
  node: SyntaxNode;
}): boolean {
  return fields[node.parent?.type ?? ""]?.includes(node.field ?? "") === true;
}

/** The names of a class or the like, of which `a::b` has two, or none for what is no such thing. */
function namesOfOwner({
  node,
  dialect: { containers },
}: {
  node: SyntaxNode;
  dialect: Dialect;
}): string[] {
  const { parent, type } = node;
  const field = containers[type];
  if (field === undefined) {
    return [];
  }
  const holder =
    fieldOf(node, field) ??
    // A class without a name of its own is called by what it is given to.
    fieldOf(parent, "name") ??
    fieldOf(parent, "property") ??
    fieldOf(parent, "left");
  return (holder?.text ?? "")
    .replace(/<.*>/s, "")
    .replace(/["'\s]/g, "")
    .split(/::|[.\\]/)
    .filter((name) => name !== "");
}

/** Reads where names hold in a file. */
export function scopeReader({
  dialect,
  root,
}: {
  dialect: Dialect;
  root: SyntaxNode;
}) {
  const { functions, blocks, containers, variables, others } = dialect;
  const keys = new Map<SyntaxNode, string>([[root, "file"]]);

  const isScope = ({ type }: SyntaxNode) =>
    functions.includes(type) ||
    blocks.includes(type) ||
    Object.hasOwn(containers, type);

  function ownersOf(node: SyntaxNode): string[] {
    return [...ancestorsOf(node)]
      .toReversed()
      .flatMap((outer) => namesOfOwner({ node: outer, dialect }));
  }

  function keyOf(scope: SyntaxNode): string {
    const known = keys.get(scope);
    if (known !== undefined) {
      return known;
    }
    const key = Object.hasOwn(containers, scope.type)
      ? keyOfOwners([
          ...ownersOf(scope),
          ...namesOfOwner({ node: scope, dialect }),
        ])
      : `scope ${keys.size}`;
    keys.set(scope, key);
    return key;
  }

  function keyOfOwners(owners: string[]): string {
    return `in ${owners.join(".")}`;
  }

  /** The scopes a node is in, from the closest. The name of a function stands outside of it. */
  function scopesOf(node: SyntaxNode): SyntaxNode[] {
    const scopes = [...ancestorsOf(node)].filter(
      (outer) => isScope(outer) || outer === root
    );
    const [closest, ...rest] = scopes;
    return node.parent === closest &&
      /^(?:name|declarator)$/.test(node.field ?? "") &&
      closest !== root
      ? rest
      : scopes;
  }

  return {
    keyOf,
    keyOfOwners,
    ownersOf,
    scopesOf,
    isFunction: ({ type }: SyntaxNode) => functions.includes(type),
    isContainer: ({ type }: SyntaxNode) => Object.hasOwn(containers, type),
    isOpen: ({ type }: SyntaxNode) => dialect.openContainers.includes(type),

    /** What a name is given where it stands, or nothing where it is only used. */
    bindingOf(name: SyntaxNode): Binding | undefined {
      const { node: target, owners: objects, isPart } = targetOf(name);
      const { parent: node } = target;
      // A loop over a name that is there already gives that one each value.
      const isLoopOfAnother =
        node?.type === "for_in_statement" &&
        !["const", "let", "var"].some((word) => node.tokens.includes(word));
      // In PHP what a loop goes over comes first, and what it gives after it.
      const isLoopedOver =
        node?.type === "foreach_statement" &&
        target.field === undefined &&
        node.children[0] === target;
      if (node === undefined || isLoopOfAnother || isLoopedOver) {
        return undefined;
      }
      const isEnumeration =
        dialect.enumerations[node.type] !== undefined &&
        /^(?:declarator|left|name)$/.test(target.field ?? "");
      const isVariable =
        hasField({ fields: variables, node: target }) &&
        // What stands after a name without a field is its value.
        (target.field !== undefined || node.children[0] === target);
      const isAssigned =
        ASSIGNMENTS.has(node.type) &&
        target.field === "left" &&
        !node.tokens.some((token) => /^[^=]+=$/.test(token)) &&
        (dialect.isAssignedAnew || objects.length > 0);
      if (
        !(
          isEnumeration ||
          isVariable ||
          isAssigned ||
          hasField({ fields: others, node: target })
        )
      ) {
        return undefined;
      }
      const scopes = scopesOf(target);
      const outside = ownersOf(name);
      const said = objects
        .toReversed()
        .filter((object) => !isOwn(object))
        .flatMap(({ text }) => text.split(/::|->|[.\\]/))
        .map(plainName)
        .filter((owner) => owner !== "" && !OWN.test(owner));
      // `var` of JavaScript holds in all of its function, whatever block it stands in.
      const isHoisted =
        node.parent?.type === "variable_declaration" &&
        node.parent.tokens.includes("var");
      const scope =
        scopes.find((each) => !(isHoisted && blocks.includes(each.type))) ??
        root;
      const isOther = !(isEnumeration || isVariable || isAssigned);
      const value =
        fieldOf(node, "value") ??
        fieldOf(node, "default_value") ??
        fieldOf(node, "right") ??
        // Some grammars name only what is before it.
        node.children
          .slice(node.children.indexOf(target) + 1)
          .findLast(
            ({ field, type }) =>
              field === undefined && !/argument_list$/.test(type)
          );
      const isShared = scopes
        .filter(({ type }) => functions.includes(type))
        .slice(0, 1)
        .some((each) => sharesName({ scope: each, name }));
      // `Order.LIST` said within `Order` is not in an `Order` of its own.
      const own = outside.lastIndexOf(said[0] ?? "");
      const owners = [
        ...outside.slice(0, own === -1 ? undefined : own),
        ...said,
      ];
      const plainly = isShared ? SHARED_SCOPE : keyOf(scope);
      return {
        name,
        node,
        scope: objects.length > 0 ? keyOfOwners(owners) : plainly,
        owners,
        depth: scopes.length + said.length,
        isInFunction: scopes.some(({ type }) => functions.includes(type)),
        isOfObject: objects.length > 0,
        canList: !isOther && !isPart,
        isGiven: !isEnumeration && (isOther || isPart || value !== undefined),
        value: isPart || isOther ? undefined : value,
      };
    },
  };
}

export type ScopeReader = ReturnType<typeof scopeReader>;

/** Whether a function says that a name in it is the one outside: `global LIST`. */
function sharesName({
  scope,
  name,
}: {
  scope: SyntaxNode;
  name: SyntaxNode;
}): boolean {
  const said = new RegExp(`\\b${RegExp.escape(plainName(name.text))}\\b`);
  const left = [...scope.children];
  for (let next = left.pop(); next !== undefined; next = left.pop()) {
    if (SHARED.has(next.type) && said.test(next.text)) {
      return true;
    }
    // A function in it speaks for itself.
    if (!/(?:function|class|method|lambda)/.test(next.type)) {
      left.push(...next.children);
    }
  }
  return false;
}

/** What an object of a member is called at its end, without casts: `Order` of `shop.Order`. */
export function ownerName(object: SyntaxNode): string {
  return lastName(unwrapped(object));
}
