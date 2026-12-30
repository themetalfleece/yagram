import { describe, expect, it } from "vitest";
import type { Diagram, GraphDiagram } from "../config/map.types.ts";
import {
  EXAMPLE_STATES,
  exampleRepository,
  STATUS_FILE,
} from "../testing/example.ts";
import { namesListed } from "../testing/names-listed.ts";
import { describeDiagram, namesOf } from "./diagrams.ts";
import { layoutGraph } from "./graph-layout.ts";
import { loadGrammars } from "./lists/grammars.ts";

function describeOne({
  diagram,
  files = {},
}: {
  diagram: Diagram;
  files?: Record<string, string | undefined>;
}) {
  return describeDiagram({
    diagram,
    place: "The diagram states",
    repository: exampleRepository(files),
    items: new Map([["jobs", [{ name: "letters" }]]]),
  });
}

it("refuses a tangle that would take minutes to arrange, and draws what is only large", () => {
  function graphOf({ parts, arrows }: { parts: number; arrows: number }) {
    return describeOne({
      diagram: {
        kind: "graph",
        label: "Modules",
        nodes: Object.fromEntries(
          Array.from({ length: parts }, (_, index) => [
            `m${index}`,
            { title: `m${index}` },
          ])
        ),
        arrows: Array.from({ length: arrows }, (_, index) => ({
          from: `m${index % parts}`,
          to: `m${(index * 7 + 1) % parts}`,
        })),
      },
    }).problems;
  }
  expect(graphOf({ parts: 400, arrows: 1200 })).toEqual([
    expect.stringContaining("has 1200 arrows between 400 parts"),
  ]);
  expect(graphOf({ parts: 60, arrows: 60 })).toEqual([]);
});

describe("namesListed", () => {
  it.each<[string, string]>([
    ["a constant array", 'export const LIST = ["open", "in-use"] as const;'],
    ["a typed array", "const LIST: Status[] = ['open', 'in-use'];"],
    [
      "one an argument holds",
      'const LIST = pgEnum("name", ["open", "in-use"]);',
    ],
    [
      "one with comments",
      'const LIST = [\n  "open", // not "shut"\n  /* "old" */ "in-use",\n];',
    ],
    [
      "a union beside a variable of that type",
      'type LIST = "open" | "in-use";\nconst first: LIST = pick(["open"]);',
    ],
    ["a union", 'export type LIST =\n  | "open"\n  | "in-use";\n'],
    ["an enum with values", 'enum LIST { Open = "open", InUse = "in-use" }'],
    [
      "a Python enum",
      'class LIST(StrEnum):\n    """Where it is."""\n\n    OPEN = "open"\n    IN_USE = "in-use"\n\nOTHER = "x"\n',
    ],
    ["a tuple of Python", 'LIST = ("open", "in-use")\nOTHER = ["x"]\n'],
    ["a Python literal", 'LIST = Literal["open", "in-use"]\n'],
    ["template strings", "const LIST = [`open`, 'in-use'] satisfies X[];"],
    ["a Go slice", 'var LIST = []string{\n\t"open",\n\t"in-use",\n}\n'],
    ["a Rust slice", 'pub const LIST: &[&str] = &["open", "in-use"];'],
    ["a list of a Go type", 'var LIST = []Status{"open", "in-use"}\n'],
    ["a Go array", 'var LIST = [...]string{"open", "in-use"}\n'],
    ["a Rust vector", 'let LIST = vec!["open", "in-use"];'],
    ["a named literal", 'LIST = typing.Literal["open", "in-use"]\n'],
    [
      "a schema with a default",
      'const LIST = z\n  .enum(["open", "in-use"])\n  .default("open")\n  .optional();',
    ],
    [
      "a column",
      'const LIST = mysqlEnum("status", ["open", "in-use"]).notNull();',
    ],
    ["a Zod enum", 'const LIST = z.enum(["open", "in-use"]);'],
    [
      "a union with no semicolon after it",
      'type LIST = "open" | "in-use"\nconst other = "c"\n',
    ],
    ["an enum with a quoted name", 'enum LIST { open, "in-use" }'],
    [
      "a Python class with methods",
      'class LIST(TextChoices):\n    """Doc."""\n    "The states."\n    OPEN = "open", "Open"\n    IN_USE = "in-use", _("In use")\n\n    @property\n    def x(\n        self,\n    ) -> str:\n        y = "nope"\n        return y\n',
    ],
    ["a list of words in Ruby", "LIST = %w[open in-use].freeze\n"],
    [
      "an enum of a database",
      "CREATE TYPE public.LIST AS ENUM ('open', 'in-use');",
    ],
    [
      "constants turned into a Go type",
      'const (\n\tOpen  = LIST("open")\n\tInUse LIST = "in-use"\n)\n',
    ],
    [
      "a C enum beside a function that takes it",
      'enum LIST { open, "in-use" };\nvoid show(enum LIST s) { return; }\n',
    ],

    [
      "some of a schema",
      'const LIST = OTHER.extract(["open", "in-use"], { message: "No" });',
    ],
    [
      "a column with options",
      "LIST = Column(choices(['open', 'in-use'], length=9), nullable=False)\n",
    ],
    [
      "an enum of a database with comments",
      "create type LIST as enum (\n  'open', -- it's new\n  'in-use'\n);",
    ],
    ["an array of C#", 'string[] LIST = new[] { "open", "in-use" };'],
    ["a typed one", 'string[] LIST = new string[] { "open", "in-use" };'],
    ["a list of Java", 'List<String> LIST = List.of("open", "in-use");'],
    ["a list of Kotlin", 'val LIST = listOf("open", "in-use")\n'],
    ["an attribute of Elixir", '  @LIST [:open, :"in-use"]\n'],
    ["symbols of Ruby", 'LIST = [:open, :"in-use"].freeze\n'],
    ["a frozen list", 'LIST = ["open", "in-use"].freeze\n'],
    [
      "a class inside another, with labels",
      'class Order(Model):\n    class LIST(models.TextChoices):\n        OPEN = "open", _("Open")\n        IN_USE = "in-use", "In use"\n\n    status = models.CharField(choices=LIST.choices)\n',
    ],
    [
      "the constants of a Go type",
      'type LIST string\n\nconst (\n\tOpen  LIST = "open"\n\tInUse LIST = "in-use"\n)\nconst Other = "x"\n',
    ],
    [
      "the file's own and not a function's",
      'function f() {\n  const LIST = ["z"];\n}\nexport const LIST = ["open", "in-use"];',
    ],
    [
      "a PHP enum with methods",
      "enum LIST: string {\n  case Open = 'open';\n  case InUse = 'in-use';\n\n  public function label(): string {\n    return match($this) { self::Open => 'Open', default => 'x' };\n  }\n}",
    ],
    ["a Python list", 'LIST = ["open", "in-use"]  # "shut" is gone\n'],
    [
      "two Python names at once",
      'class LIST(Enum):\n    A, B = "open", "in-use"\n',
    ],
  ])("reads %s", (_, text) => {
    expect(namesListed({ text, list: "LIST" })).toEqual({
      names: ["open", "in-use"],
    });
  });

  it("reads a Rust enum by its variants, whatever they hold", () => {
    const text =
      '#[derive(Debug)]\npub enum State {\n    Open,\n    #[serde(rename = "x")]\n    Lent { to: Reader, until: Date },\n    Lost(Date),\n}';
    expect(namesListed({ text, list: "State" })).toEqual({
      names: ["Open", "Lent", "Lost"],
    });
  });

  it.each<[string, string]>([
    [
      "a record of Java",
      "public record Order(UUID id, Status status) implements\n  A,\n  B\n{ public enum STATES { a, b } }",
    ],
    [
      "a class of Kotlin with defaults",
      'class Order(\n  @Column(name = "id") val id: UUID = UUID.randomUUID(),\n) : Base() { enum class STATES(val n: Int = maxOf(1, 2)) { a, b } }',
    ],
    [
      "what Rust implements",
      'impl Order { pub const STATES: [&str; 2] = ["a", "b"]; }\nimpl Parcel { pub const STATES: [&str; 1] = ["c"]; }',
    ],
    [
      "a class of C# with its base below",
      'class Order\n  : Base\n{ static readonly string[] STATES = { "a", "b" }; }\nclass Parcel { static readonly string[] STATES = { "c" }; }',
    ],
    [
      "a namespace beside an interface",
      "interface Order { id: string }\nnamespace Order { export enum STATES { a, b } }",
    ],
    [
      "a class of Ruby with a hash",
      "class Order < Base\n  STATES = %w[a b].freeze\n  NAMES = { a: 1 }\nend\n",
    ],
  ])("reads a list inside %s", (_, text) => {
    expect(namesListed({ text, list: "Order.STATES" })).toEqual({
      names: ["a", "b"],
    });
  });

  it("refuses a group of Go whose first alone has the type, and takes a line of its own", () => {
    const text = 'const (\n\tA State = "a"\n\tB = "b"\n)\n';
    expect(namesListed({ text, list: "State" })).toEqual({ problem: "partly" });
    expect(
      namesListed({
        text: 'const A State = "a"\nconst B = State("b")\n',
        list: "State",
      })
    ).toEqual({ names: ["a", "b"] });
  });

  it("asks which of two classes a list with a type is in", () => {
    const text =
      'class A { \n  static string[] States = { "a" };\n}\nclass B {\n  static string[] States = { "b" };\n}';
    expect(namesListed({ text, list: "States" })).toEqual({
      problem: "several",
    });
  });

  it.each<[string, string, string]>([
    [
      "a message with another inside",
      "Order.Status",
      "message Order {\n  message Item { enum Status { C = 0; } }\n  enum Status { A = 0; B = 1; }\n}",
    ],
    [
      "a class of Python beside one in another",
      "Status",
      "class Order:\n    class Status(Enum):\n        C = 'c'\n\nclass Status(Enum):\n    A = 1\n    B = 2\n",
    ],
    [
      "one beside another in the tests of Rust",
      "Status",
      "enum Status { A, B }\nmod tests { enum Status { C } }",
    ],
    [
      "a list with another in an inner class",
      "Order.STATES",
      "class Order {\n  static STATES = ['A', 'B'];\n  static Item = class {\n    static STATES = ['C'];\n  };\n}",
    ],
  ])("takes the outer one of %s", (_, list, text) => {
    expect(namesListed({ text, list })).toEqual({ names: ["A", "B"] });
  });

  it("keeps an at in a name, which is no word about a member", () => {
    const text = 'enum Actions { Add = "@cart/add", Mail = "a@example.com" }';
    expect(namesListed({ text, list: "Actions" })).toEqual({
      names: ["@cart/add", "a@example.com"],
    });
  });

  it("finds none in what is no list, or has another name", () => {
    for (const text of [
      'const LIST = 5;\nconst OTHER = ["a"];',
      'const MY_LIST = ["a"];',
      'if (LIST === undefined) { return ["a"]; }',
    ]) {
      expect(namesListed({ text, list: "LIST" })).toEqual({
        problem: "none",
      });
    }
  });

  it.each<[string, string]>([
    ["a spread", 'const LIST = [...ACTIVE, "open"];'],
    ["a name among strings", 'const LIST = [OPEN, "in-use"];'],
    ["a union with another type", 'type LIST = Base | "open";'],
    ["a union that goes on with one", 'type LIST = "open" | Base;'],
    ["a type made from another", 'type LIST = Exclude<Status, "draft">;'],
    [
      "a call on another list",
      "const LIST = z.enum(STATUSES)\nconst X = ['a']",
    ],
    [
      "a schema that leaves one out",
      'const LIST = z.enum(["open", "shut"]).exclude(["shut"]);',
    ],
    ["a list that is added to", 'const LIST = ["open"].concat(MORE);'],
    ["a list of objects", 'const LIST = [{ id: "open", label: "Open it" }];'],
    ["an object of lists", 'const LIST = { open: ["in-use"] };'],
    ["a string that is put together", "const LIST = [`open-$" + "{x}`];"],
    ["an enum with a value from elsewhere", "enum LIST { Open = OPEN }"],
    ["a Python enum with a call", "class LIST(Enum):\n    OPEN = make()\n"],
    ["a list without some", 'const LIST = BASE.exclude(["open"]);'],
    ["what is not allowed", "LIST = validate.NoneOf(['open', 'paid'])\n"],
    ["a list with more", 'const LIST = new Set(BASE.concat(["open"]));'],
    ["a list of two in Python", "LIST = tuple(chain(['open'], BASE))\n"],
    ["a list of two in PHP", "const LIST = array_merge(['open'], $base);"],
    ["a list of two in Go", 'var LIST = append([]string{"open"}, base...)\n'],
    ["a list assigned again", "LIST = ['open']\nLIST = [*LIST, 'more']\n"],
    ["a list of Kotlin and more", 'val LIST = listOf("open") + REST\n'],
    ["a list and a name", "const LIST = both(['open'], REST);"],
    ["words added to in Ruby", "LIST = %w[open paid] + EXTRA\n"],
    ["words changed in Ruby", "LIST = %w[open paid].map(&:upcase)\n"],
    [
      "an enum of a database that grows later",
      "CREATE TYPE LIST AS ENUM ('open');\nALTER TYPE LIST ADD VALUE 'paid';",
    ],
    ["a list on a condition", 'LIST = ["open"] if BETA else ["shut"]\n'],
    ["a list that grows later", 'LIST = ["open"]\nLIST += ["shut"]\n'],
  ])("says that it cannot read %s whole", (_, text) => {
    expect(namesListed({ text, list: "LIST" })).toEqual({ problem: "partly" });
  });
});

describe("namesListed beside others of the name", () => {
  it("reads the list and no parameter", () => {
    const text =
      'function show(LIST = ["z"]) {}\nexport const LIST = ["open", "shut"];';
    expect(namesListed({ text, list: "LIST" })).toEqual({
      names: ["open", "shut"],
    });
  });
});

describe("namesListed with several of a name", () => {
  const model = (name: string, value: string) =>
    `class ${name}(Model):\n    class Status(TextChoices):\n        A = "${value}"\n\n`;
  const text = `${model("Order", "paid")}${model("Parcel", "sent")}`;

  it("reads the one in what it is told, and asks for that", () => {
    expect(namesListed({ text, list: "Status" })).toEqual({
      problem: "several",
    });
    expect(namesListed({ text, list: "Parcel.Status" })).toEqual({
      names: ["sent"],
    });
    expect(namesListed({ text, list: "Order.Status" })).toEqual({
      names: ["paid"],
    });
    expect(namesListed({ text, list: "Letter.Status" })).toEqual({
      problem: "none",
    });
    const lists = (name: string, one: string) =>
      `class ${name}(\n    Model,\n):\n    STATES = ["${one}"]\n\n`;
    const twice = `${lists("Order", "a")}${lists("Parcel", "b")}`;
    expect(namesListed({ text: twice, list: "STATES" })).toEqual({
      problem: "several",
    });
    expect(namesListed({ text: twice, list: "Parcel.STATES" })).toEqual({
      names: ["b"],
    });
    const java =
      "public class Order {\n  enum Status { A, B }\n}\nclass Parcel {\n  enum Status { C, D }\n}";
    expect(namesListed({ text: java, list: "Order.Status" })).toEqual({
      names: ["A", "B"],
    });
  });
});

describe("namesListed of what is made anew", () => {
  it.each<[string, string]>([
    [
      "under a flag of Python",
      'LIST = ["open"]\nif BETA:\n    LIST = LIST + ["paid"]\n',
    ],
    [
      "under a flag, whole",
      'LIST = ["open"]\nif BETA:\n    LIST = ["open", "paid"]\n',
    ],
    [
      "in a function of Go",
      'var LIST = []string{"open"}\n\nfunc init() {\n\tif beta {\n\t\tLIST = append(LIST, "paid")\n\t}\n}\n',
    ],
    [
      "on one line",
      'let LIST = ["open"];\nif (beta) { LIST = LIST.concat("b"); }',
    ],
    ["by PHP", "<?php\n$LIST = ['a'];\n$LIST[] = 'b';"],
    [
      "by PHP in a class",
      "class A {\n  protected $LIST = ['a'];\n  function f() { $this->LIST[] = 'b'; }\n}",
    ],
    [
      "by Java",
      'class A {\n  static final Set<String> LIST = new HashSet<>(Arrays.asList("a"));\n  static { LIST.addAll(MORE); }\n}',
    ],
    [
      "by C#",
      'class A {\n  static readonly List<string> LIST = ["a"];\n  static A() { LIST.AddRange(MORE); }\n}',
    ],
    [
      "by C# anew",
      'class A {\n  static string[] LIST = { "a" };\n  static A() { LIST = LIST.Append("b").ToArray(); }\n}',
    ],
    ["by Ruby", "LIST = %w[a]\nLIST.concat(%w[b])\n"],
    ["by Python", 'LIST = {"a", "b"}\nLIST -= {"a"}\n'],
    ["in a block", 'let LIST = ["open"];\nif (beta) {\n  LIST = ["b"];\n}'],
    ["by its place", 'const LIST = ["open"];\nLIST[1] = "b";'],
    ["without one of its own", 'LIST = ["open", "paid"][1:]\n'],
    ["but for a helper's", 'const LIST = allExcept(["open", "paid"]);'],
    [
      "by a rename of SQL",
      "CREATE TYPE list AS ENUM ('a'); CREATE TYPE new AS ENUM ('a', 'b'); ALTER TYPE new RENAME TO list;",
    ],
    ["by what holds", 'type LIST = "a" extends X ? "b" : "c";'],
    ["of put together strings", 'LIST = ["a#{x}", "b"]\n'],
  ])("refuses one: %s", (_, text) => {
    expect(
      namesListed({ text, list: text.includes("TYPE list") ? "list" : "LIST" })
    ).toEqual({ problem: "partly" });
  });

  it.each<[string, string]>([
    [
      "a variable in a function",
      'LIST = ["open", "in-use"]\n\ndef f():\n    LIST = ["x"]\n    g(LIST=LIST)\n',
    ],
    ["a name handed on", 'LIST = ["open", "in-use"]\ng(\n    LIST=LIST,\n)\n'],
    [
      "a type in a function",
      'function f() {\n  type LIST = "x";\n}\nexport type LIST = "open" | "in-use";',
    ],
    [
      "a class with a private method before it",
      'class A {\n  #refresh() {\n    go();\n  }\n  static LIST = ["open", "in-use"];\n}',
    ],
  ])("reads the file's own beside %s", (_, text) => {
    expect(namesListed({ text, list: "LIST" })).toEqual({
      names: ["open", "in-use"],
    });
  });

  it.each<[string, string]>([
    [
      "types of SQL",
      "CREATE TYPE sales.status AS ENUM ('open'); CREATE TYPE stock.status AS ENUM ('sent');",
    ],
    [
      "types of namespaces",
      'namespace A { export type status = "open" }\nnamespace B { export type status = "sent" }',
    ],
  ])("asks which of two %s", (_, text) => {
    expect(namesListed({ text, list: "status" })).toEqual({
      problem: "several",
    });
  });

  it.each<[string, string]>([
    [
      "Java",
      'enum LIST { OPEN("Open (new), 1) first"), PAID("a; b"); String s; }',
    ],
    [
      "GraphQL",
      'enum LIST {\n  "Placed, and; not paid"\n  OPEN @deprecated(reason: "No (more), please")\n  PAID\n}',
    ],
    [
      "C#",
      'enum LIST { [Description("Is [open], yes")] OPEN, [A] [B("]")] PAID }',
    ],
    [
      "Rust",
      'enum LIST {\n  #[error("got [{0}]")]\n  OPEN(String),\n  PAID,\n}',
    ],
    [
      "SQL",
      "CREATE TYPE LIST AS ENUM ('OPEN', -- 1) isn't paid\n 'PAID' -- 2) is\n);",
    ],
  ])("reads members whatever is said of them, in %s", (_, text) => {
    expect(namesListed({ text, list: "LIST" })).toEqual({
      names: ["OPEN", "PAID"],
    });
  });

  it.each<[string, string]>([
    [
      "a helper on one line",
      'const LIST = z.enum(["a"]);\nexport const parse = (value: unknown) => LIST.parse(value);',
    ],
    [
      "a chain on its own line",
      'const LIST = ["a"];\nconst rank =\n  LIST.findIndex((each) => each === name);\nLIST.toSorted();',
    ],
    [
      "a list made from it",
      'const LIST = ["a"];\nconst more = LIST.concat("b");',
    ],
    [
      "a call for each",
      'const LIST = ["a"];\nLIST.forEach((each) => {\n  go(each);\n});',
    ],
    [
      "a property of JSX",
      'const LIST = ["a"];\nconst page = (\n  <Page\n    LIST={LIST}\n    LIST={LIST.length}\n  />\n);',
    ],
    [
      "the end of a method of Ruby",
      "LIST = %w[a]\ndef at(name)\n  LIST.index(name)\nend",
    ],
    [
      "the end of a function of Rust",
      'const LIST: [&str; 1] = ["a"];\nfn size() -> usize {\n    LIST.len()\n}',
    ],
    [
      "a stream of Java",
      'class A {\n  static final List<String> LIST = List.of("a");\n  void go() { LIST.stream().forEach(this::go); }\n}',
    ],
  ])("reads a list that is only used, by %s", (_, text) => {
    expect(namesListed({ text, list: "LIST" })).toEqual({ names: ["a"] });
  });

  it("keeps a member that C# writes with an at, and no constructor", () => {
    expect(
      namesListed({
        text: "public enum Status { @new, [Old] open, @event = 3, paid, }",
        list: "Status",
      })
    ).toEqual({ names: ["new", "open", "event", "paid"] });
    expect(namesListed({ text: "enum S { ONLY; S() {} }", list: "S" })).toEqual(
      { names: ["ONLY"] }
    );
    expect(namesListed({ text: "enum S { A; B; }", list: "S" })).toEqual({
      names: ["A", "B"],
    });
  });
});

describe("namesListed for enums of other languages", () => {
  it.each<[string, string]>([
    ["Prisma", 'enum S {\n  OPEN @map("open")\n  PAID\n\n  @@map("s")\n}'],
    [
      "GraphQL",
      'enum S {\n  """Not paid."""\n  OPEN\n  "It is paid"\n  PAID\n}',
    ],
    ["protobuf", "enum S {\n  OPEN = 0;\n  PAID = 1;\n}"],
    ["Rust", "pub enum S<'a> {\n  OPEN(&'a str),\n  PAID(&'a str),\n}"],
    [
      "Java",
      'public enum S {\n  @JsonProperty("open") OPEN("open"),\n  PAID("paid");\n\n  private final String code;\n  S(String code) { this.code = code; }\n}',
    ],
    [
      "Kotlin",
      'enum class S(val code: String) {\n  OPEN("open"), PAID("paid");\n\n  fun isOpen() = this == OPEN\n}',
    ],
    ["C#", 'enum S {\n  [Description("Open")]\n  OPEN,\n  PAID = 2\n}'],
    [
      "Swift",
      "enum S: Int {\n  case OPEN, PAID\n  var next: S { switch self { case .OPEN: return .PAID; default: return self } }\n}",
    ],
    [
      "Python with labels",
      'class S(IntegerChoices):\n  OPEN = 1, "Open"\n  PAID = 2\n',
    ],
    [
      "Python by itself",
      "class S(Enum):\n  OPEN = auto()\n  PAID = enum.auto()\n",
    ],
    [
      "Go, counted",
      "const (\n\tOPEN S = iota\n\tPAID\n)\n\nconst (\n\tX = iota\n\tY\n)\n",
    ],
    ["TypeScript", "const enum S {\n  OPEN = 1 << 0,\n  PAID = 1 << 1,\n}"],
  ])("reads every member in %s", (_, text) => {
    expect(namesListed({ text, list: "S" })).toEqual({
      names: ["OPEN", "PAID"],
    });
  });
});

describe("describeDiagram", () => {
  it("finds a place for every part, in the order the arrows lead", () => {
    const { diagram, problems } = describeOne({ diagram: EXAMPLE_STATES });
    expect(problems).toEqual([]);
    if (diagram.kind !== "graph") {
      throw new Error("It is a graph");
    }
    const { nodes, connections, zones } = diagram.drawing;
    const tops = Object.values(nodes).map(({ box }) => box.y);
    expect(tops).toEqual(tops.toSorted((first, second) => first - second));
    expect(new Set(tops).size).toBe(4);
    expect(connections.map(({ signal }) => signal)).toEqual([
      "begin to open",
      "money",
      "a letter",
    ]);
    expect(zones.map(({ title }) => title)).toEqual(["Before"]);
    expect(nodes.open?.code?.firstLine).toBe(1);
  });

  it("fails when the code's list and the parts differ", () => {
    const files = {
      [STATUS_FILE]: 'export const STATUSES = ["open", "paid", "back"];',
    };
    expect(describeOne({ diagram: EXAMPLE_STATES, files }).problems).toEqual([
      'The diagram states lacks "back", which STATUSES has.',
      'The diagram states has "sent", which STATUSES has not.',
    ]);
  });

  it("does not send to the list of another class", () => {
    const file = "src/order.kt";
    const diagram = {
      ...EXAMPLE_STATES,
      matches: { file, list: "Pay.Status" },
    };
    const files = {
      [file]:
        "class Order { enum class Status { A, B } }\nclass Pay { val x = 1 }",
    };
    expect(describeOne({ diagram, files }).problems).toEqual([
      expect.stringContaining("no list of names is found"),
    ]);
  });

  it("says to name a list without its namespace", () => {
    const diagram = {
      ...EXAMPLE_STATES,
      matches: { file: STATUS_FILE, list: "Shop.Orders.STATUSES" },
    };
    const files = { [STATUS_FILE]: 'export const STATUSES = ["open"];' };
    expect(describeOne({ diagram, files }).problems).toEqual([
      expect.stringContaining(
        'Name it without its namespace: `list: "STATUSES"`.'
      ),
    ]);
  });

  it.each<[string, Partial<GraphDiagram>, string]>([
    [
      "a list that is not found",
      { matches: { file: STATUS_FILE, list: "OTHER" } },
      "where no list of names is found",
    ],
    [
      "a list of a file that is gone",
      { matches: { file: "lost.ts", list: "A" } },
      "matches a list of lost.ts, which is gone",
    ],
    [
      "a catalog that is gone",
      { matches: { catalog: "lost" } },
      'matches "lost", which is no catalog',
    ],
    [
      "an arrow to nothing",
      { arrows: [{ from: "open", to: "lost" }] },
      'an arrow at "lost", which is no part',
    ],
    ["no parts", { nodes: {}, arrows: [], matches: undefined }, "no parts"],
    [
      "a name of the list that would not be held to it",
      {
        nodes: {
          ...EXAMPLE_STATES.nodes,
          open: { title: "O", shape: "start" },
        },
      },
      'draws "open", which STATUSES has, with the shape "start". Give it another',
    ],
    [
      "a name that is gone",
      {
        matches: undefined,
        arrows: [],
        nodes: { a: { title: "A", names: { jobs: ["lost"] } } },
      },
      'says "a" is lost, which is gone',
    ],
  ])("reports %s", (_, change, problem) => {
    const diagram = { ...EXAMPLE_STATES, ...change };
    expect(describeOne({ diagram }).problems.join("\n")).toContain(problem);
  });

  it.each<[string, string | undefined, number]>([
    ["asks for signals where a step's text is on two arrows", undefined, 1],
    ["lets a step light two arrows of one signal", "yes", 0],
  ])("%s", (_, signal, count) => {
    const arrows = ["keep", "send"].map((to) => ({
      from: "ask",
      to,
      text: "yes",
      signal,
    }));
    const { problems } = describeDiagram({
      diagram: {
        kind: "graph",
        label: "An order",
        nodes: {
          ask: { title: "In stock?", shape: "decision" },
          keep: { title: "Keep it" },
          send: { title: "Send it" },
        },
        arrows,
      },
      steps: [{ text: "It is there.", signals: ["yes"] }],
      place: "The panel",
      repository: exampleRepository({}),
      items: new Map(),
    });
    expect(
      problems.filter((problem) =>
        problem.includes('several arrows with the text "yes"')
      )
    ).toHaveLength(count);
    expect(problems).toHaveLength(count);
  });

  it("reports a message of someone who is not in the sequence, and shows the others", () => {
    const { diagram, problems } = describeOne({
      diagram: {
        kind: "sequence",
        label: "",
        actors: { a: { title: "A" } },
        messages: [
          { from: "a", to: "a", text: "It thinks." },
          { from: "a", to: "b", text: "It tells." },
        ],
      },
    });
    expect(problems).toEqual([
      'The diagram states has a message of "b", who is not in it.',
    ]);
    expect(diagram).toMatchObject({
      sequence: { messages: [{ text: "It thinks." }] },
    });
  });
});

describe("layoutGraph", () => {
  function part(id: string, group?: string) {
    return {
      id,
      title: id,
      summary: [],
      rows: [],
      shape: "box" as const,
      group,
    };
  }

  it("keeps boxes apart, and every one inside the drawing, with arrows both ways and to itself", () => {
    const ids = ["a", "b", "c", "d", "group 0"];
    const { size, boxes, arrows } = layoutGraph({
      direction: "right",
      nodes: ids.map((id, index) => part(id, index < 2 ? "Ours" : undefined)),
      arrows: [
        { from: "a", to: "b", text: "there" },
        { from: "b", to: "a", text: "and back" },
        { from: "a", to: "a", text: undefined },
        { from: "b", to: "c", text: undefined },
        { from: "a", to: "lost", text: undefined },
      ],
    });
    const placed = [...boxes.values()];
    for (const [index, first] of placed.entries()) {
      expect(first.x + first.width).toBeLessThanOrEqual(size.width);
      expect(first.y + first.height).toBeLessThanOrEqual(size.height);
      for (const second of placed.slice(index + 1)) {
        const isApart =
          first.x + first.width <= second.x ||
          second.x + second.width <= first.x ||
          first.y + first.height <= second.y ||
          second.y + second.height <= first.y;
        expect(isApart).toBe(true);
      }
    }
    expect(arrows.map(({ path }) => path !== "")).toEqual([
      true,
      true,
      true,
      true,
      false,
    ]);
    expect(new Set(arrows.map(({ path }) => path)).size).toBe(5);
  });

  it.each(["right", "down"] as const)(
    "keeps an arrow that leaves apart from the heads of those that come, to the %s",
    (direction) => {
      for (const shape of ["box", "round", "store", "decision"] as const) {
        const { boxes, arrows } = layoutGraph({
          direction,
          nodes: ["queued", "sending", "paused", "dead"].map((id) => ({
            ...part(id),
            shape,
          })),
          arrows: [
            { from: "queued", to: "sending", text: "takes" },
            { from: "queued", to: "paused", text: "pauses" },
            { from: "sending", to: "queued", text: "failed" },
            { from: "sending", to: "dead", text: "gives up" },
            { from: "dead", to: "queued", text: "again" },
          ],
        });
        const { x, y, width, height } = boxes.get("queued") ?? {
          x: 0,
          y: 0,
          width: 0,
          height: 0,
        };
        const at = arrows.map(({ path }) =>
          (path.match(/-?[\d.]+/g) ?? []).map(Number)
        );
        const ends = [
          at[0]?.slice(0, 2),
          at[1]?.slice(0, 2),
          at[2]?.slice(-2),
          at[4]?.slice(-2),
        ].map((point = []) => point[direction === "right" ? 1 : 0] ?? 0);
        const [first, last] =
          direction === "right" ? [y, y + height] : [x, x + width];
        expect(Math.min(...ends)).toBeGreaterThan(first);
        expect(Math.max(...ends)).toBeLessThan(last);
        const [takes = 0, pauses = 0, ...coming] = ends;
        for (const come of coming) {
          for (const leave of [takes, pauses]) {
            expect(Math.abs(come - leave)).toBeGreaterThan(8);
          }
        }
      }
    }
  );

  it("bends an arrow between the lines of boxes, and not behind one that is wider than its own", () => {
    const wide = "a much longer name than the others have";
    for (const shape of ["box", "decision", "round"] as const) {
      const { boxes, arrows } = layoutGraph({
        direction: "right",
        nodes: [
          part("site"),
          { ...part("records"), title: wide },
          { ...part("database"), shape },
          { ...part("queue"), shape },
        ],
        arrows: ["records", "database", "queue"].map((to) => ({
          from: "site",
          to,
          text: undefined,
        })),
      });
      const { x = 0 } = boxes.get("records") ?? {};
      for (const { path } of arrows) {
        const points = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(
          ([, across, down]) => [Number(across), Number(down)]
        );
        const within = points.filter(([across = 0]) => across > x);
        const [, level] = points.at(-1) ?? [];
        expect(within.every(([, down]) => down === level)).toBe(true);
      }
    }
  });

  it("leads no arrow around a box that nothing connects with its own", () => {
    // Beside the first two pairs stands a third one, whose boxes reach further a letter at a time.
    for (const direction of ["right", "down"] as const) {
      for (let letters = 1; letters <= 60; letters += 1) {
        const rows = Array.from(
          { length: letters % 12 },
          (_, row) => `r${row}`
        );
        const { arrows } = layoutGraph({
          direction,
          nodes: [
            ...["carts", "users", "jobs", "runs"].map((id) => part(id)),
            { ...part("log"), title: "l".repeat(letters), rows },
            { ...part("templates"), rows },
          ],
          arrows: [
            { from: "carts", to: "users", text: undefined },
            { from: "jobs", to: "runs", text: undefined },
            { from: "log", to: "templates", text: undefined },
          ],
        });
        for (const { path } of arrows) {
          const numbers = (path.match(/-?[\d.]+/g) ?? []).map(Number);
          const along = numbers.filter(
            (_, index) => index % 2 === (direction === "right" ? 0 : 1)
          );
          expect(along).toEqual(along.toSorted((one, two) => one - two));
        }
      }
    }
  });

  it("points each arrow at its box, also at one a little narrower than another", () => {
    for (const direction of ["right", "down"] as const) {
      for (const shape of ["box", "round", "store", "decision"] as const) {
        const { boxes, arrows } = layoutGraph({
          direction,
          nodes: [
            part("api"),
            { ...part("one"), title: "Job runner", shape },
            { ...part("two"), title: "Job runners", shape },
          ],
          arrows: ["one", "two"].map((to) => ({
            from: "api",
            to,
            text: undefined,
          })),
        });
        for (const [index, { path }] of arrows.entries()) {
          const numbers = (path.match(/-?[\d.]+/g) ?? []).map(Number);
          const [turnX = 0, turnY = 0, x = 0, y = 0] = numbers.slice(-4);
          const box = boxes.get(["one", "two"][index] ?? "");
          expect(direction === "right" ? x > turnX : y > turnY).toBe(true);
          expect(direction === "right" ? x < (box?.x ?? 0) + 100 : true).toBe(
            true
          );
        }
      }
    }
  });

  it("gives a part room for its summary above its rows", () => {
    const [plain, both] = [[], ["one for each purchase"]].map((summary) => {
      const table = { ...part("a"), rows: ["id", "total"], summary };
      const { boxes } = layoutGraph({
        nodes: [table],
        arrows: [],
        direction: "down",
      });
      return boxes.get("a")?.height ?? 0;
    });
    expect((both ?? 0) - (plain ?? 0)).toBe(18);
  });

  it("puts parts that nothing connects in rows, and gives each arrow to its own box a line and a label of its own", () => {
    const ids = Array.from({ length: 30 }, (_, index) => `part-${index}`);
    const own = { from: "part-0", to: "part-0" };
    const { size, arrows } = layoutGraph({
      direction: "down",
      nodes: ids.map((id) => part(id)),
      arrows: [
        { ...own, text: "again" },
        { ...own, text: "and again" },
      ],
    });
    expect(size.width).toBeLessThan(1300);
    expect(size.height).toBeGreaterThan(200);
    const [first, second] = arrows;
    expect(first?.path).not.toBe(second?.path);
    expect(first?.label?.y).not.toBe(second?.label?.y);
  });

  it.each(["right", "down"] as const)(
    "keeps labels of own arrows, and zones with long titles, off everything else, leading %s",
    (direction) => {
      const { boxes, arrows, zones } = layoutGraph({
        direction,
        nodes: [
          part("a", "A title much wider than its one box is"),
          part("b", "Another title much wider than its box"),
          part("c"),
        ],
        arrows: [
          { from: "c", to: "a", text: undefined },
          { from: "c", to: "b", text: undefined },
          { from: "c", to: "c", text: "tries this once more" },
          { from: "c", to: "c", text: "and again" },
        ],
      });
      const labels = arrows.flatMap(({ label }) =>
        label === undefined
          ? []
          : [
              {
                x: label.x - label.text.length * 3.8,
                y: label.y - 15,
                width: label.text.length * 7.6,
                height: 18,
              },
            ]
      );
      expect(labels).toHaveLength(2);
      const [first, second] = zones.map(({ box }) => box);
      const c = boxes.get("c");
      const all = [...labels, first, second, c].flatMap((box) => box ?? []);
      expect(all).toHaveLength(5);
      for (const [index, one] of all.entries()) {
        for (const other of all.slice(index + 1)) {
          expect(
            one.x + one.width <= other.x ||
              other.x + other.width <= one.x ||
              one.y + one.height <= other.y ||
              other.y + other.height <= one.y
          ).toBe(true);
        }
      }
    }
  );
});

describe("an enum of a migration", () => {
  const MADE = "CREATE TYPE state AS ENUM ('open', 'paid');";
  const ADDED = "-- one more\nALTER TYPE public.state ADD VALUE 'sent';";

  function read(files: Record<string, string>, file: string, list = "state") {
    return namesOf({
      matches: { file, list },
      repository: {
        root: "/",
        files: Object.keys(files),
        read: (path) => files[path] ?? "",
      },
      items: new Map(),
    });
  }

  it("is not whole when another migration beside it changes it", () => {
    expect(read({ "db/1.sql": MADE, "db/2.sql": ADDED }, "db/1.sql")).toContain(
      "matches state of db/1.sql, which db/2.sql changes. Name a list that is whole in one file"
    );
    const own = {
      "prisma/migrations/1/migration.sql": MADE,
      "prisma/migrations/2/migration.sql": ADDED,
    };
    expect(read(own, "prisma/migrations/1/migration.sql")).toContain(
      "which prisma/migrations/2/migration.sql changes"
    );
    const both = {
      "migrations/1_make/up.sql": MADE,
      "migrations/2_more/up.sql": ADDED,
    };
    expect(read(both, "migrations/1_make/up.sql")).toContain(
      "which migrations/2_more/up.sql changes"
    );
  });

  it("is not whole either when the migrations are code", async () => {
    await loadGrammars(["a.py", "a.ts"]);
    const python = {
      "versions/1.py": `def upgrade():\n    op.execute("${MADE}")\n`,
      "versions/2.py": `def upgrade():\n    op.execute("""${ADDED}""")\n`,
    };
    expect(read(python, "versions/1.py")).toContain(
      "which versions/2.py changes"
    );
    const script = {
      "db/1.ts": `await sql\`${MADE}\`.execute(db);`,
      "db/2.ts": "// ALTER TYPE state ADD VALUE 'x'",
    };
    expect(read(script, "db/1.ts")).toEqual(["open", "paid"]);
  });

  it.each([
    ["db/2.rb", "execute <<~SQL\n  ALTER TYPE state ADD VALUE 'sent';\nSQL\n"],
    ["db/2.py", `op.execute("ALTER TYPE state " "ADD VALUE 'sent'")`],
    ["db/2.ts", `q.query("ALTER TYPE \\"state\\" ADD VALUE 'sent'");`],
    ["db/2.rb", 'add_enum_value :state, "sent"'],
    ["db/2.py", 'op.sync_enum_values(\n  "public", "state", ["open"])'],
    [
      "db/2.py",
      'op.alter_column("a", type_=sa.Enum("open", "sent", name="state"))',
    ],
    ["db/2.py", 'op.execute("ALTER TYPE state RENAME TO state_old")'],
    ["db/2.py", 'sa.Enum("open", name="state").create(op.get_bind())'],
    [
      "db/2.py",
      'new = sa.Enum("open", name="state")\nnew.create(op.get_bind())',
    ],
    ["db/2.py", 'new = sa.Enum(*new_options, name="state")'],
    [
      "db/2.py",
      'op.alter_column("a", "b", existing_type=sa.Enum("open", "paid", name="state"), type_=sa.Enum("open", name="state"))',
    ],
    ["db/2.js", 'pgm.addTypeValue("state", "sent");'],
    [
      "db/2.exs",
      'execute """\nALTER TYPE state ADD VALUE IF NOT EXISTS \'sent\'\n"""',
    ],
    ["db/2.kt", `exec("""ALTER TYPE state ADD VALUE 'sent'""")`],
  ])("sees the change in %s however it is written", async (file, text) => {
    await loadGrammars([file]);
    const first = file.replace("2", "1");
    const made = file.endsWith("rb") ? `execute "${MADE}"` : `run("${MADE}")`;
    expect(read({ [first]: made, [file]: text }, first)).toContain(
      `which ${file} changes`
    );
  });

  it.each([
    ['"public"."state"', "public.state", 'ALTER TYPE "public"."state"', true],
    ["public.state", "public.state", "alter type STATE", true],
    ["app.state", "app.state", "alter type blog.state", false],
    ["state", "state", "alter type other_state", false],
  ])("knows %s, called %s, in another: %s", (made, list, altered, isSeen) => {
    const files = {
      "db/1.sql": `CREATE TYPE ${made} AS ENUM ('open', 'paid');`,
      "db/2.sql": `${altered} ADD VALUE 'sent';`,
    };
    const names = read(files, "db/1.sql", list);
    if (isSeen) {
      expect(names).toContain("which db/2.sql changes");
    } else {
      expect(names).toEqual(["open", "paid"]);
    }
  });

  it("reads one that Elixir makes in a text of several lines", () => {
    const files = {
      "db/1.exs": `execute """\nCREATE TYPE state AS ENUM (\n  'open',\n  'paid'\n)\n"""`,
    };
    expect(read(files, "db/1.exs")).toEqual(["open", "paid"]);
  });

  it("sees the change of one that SQLAlchemy made", async () => {
    await loadGrammars(["a.py"]);
    const files = {
      "db/1.py": 'state = postgresql.ENUM("open", "paid", name="state")',
      "db/2.py": `op.execute("${ADDED.split("\n")[1]}")`,
    };
    expect(read(files, "db/1.py")).toContain("which db/2.py changes");
    const used = 'sa.Column("a", sa.Enum("open", "paid", name="state"))';
    const fewer = 'sa.Column("b", sa.Enum("open", name="state"))';
    expect(
      read({ "db/1.py": files["db/1.py"], "db/2.py": fewer }, "db/1.py")
    ).toEqual(["open", "paid"]);
    const others = { "db/1.py": files["db/1.py"], "db/2.py": used };
    expect(read(others, "db/1.py")).toEqual(["open", "paid"]);
  });

  it("is whole when others say nothing of it, and in the schema made from them", () => {
    const names = ["open", "paid"];
    const other = "CREATE TABLE a (b state); -- ALTER TYPE state ADD VALUE 'x'";
    expect(read({ "db/1.sql": MADE, "db/2.sql": other }, "db/1.sql")).toEqual(
      names
    );
    expect(
      read(
        { "db/schema.sql": MADE, "db/migrations/2.sql": ADDED },
        "db/schema.sql"
      )
    ).toEqual(names);
  });
});
