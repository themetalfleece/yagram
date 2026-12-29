import { describe, expect, it } from "vitest";
import { claimsToReread, listedClaims } from "../changes/claims-to-reread.ts";
import type { CodeReference, Diagram, Proof } from "../config/map.types.ts";
import { EXAMPLE_CONFIG, exampleRepository } from "../testing/example.ts";
import { claimsOf, plain, textNowIn } from "./claims.ts";
import { definitionAt, partAt } from "./definitions.ts";
import { loadGrammars } from "./lists/grammars.ts";
import { linesOfStatement } from "./sql-statements.ts";

/** The part of a text that starts on the line with `from`. */
function definition({ text, from }: { text: string; from: string }): string {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.includes(from));
  return definitionAt({ lines, start });
}

const DEFINITIONS: [
  language: string,
  from: string,
  part: string,
  rest: string,
][] = [
  [
    "TypeScript",
    "retry",
    "function retry(\n  job: Job\n): number {\n  if (job.isLate) {\n\n    return 0;\n  }\n  return 3;\n}",
    "function other() {}",
  ],
  [
    "Python",
    "def retry",
    "    def retry(\n        self,\n    ) -> int:\n        try:\n            go()\n\n        except Late:\n            return 0",
    "\n    def other(self):\n        pass",
  ],
  [
    "a decorated Python function",
    "@app.post",
    '@app.post("/orders")\n@login\ndef order():\n    return 1',
    "\ndef other():\n    pass",
  ],
  [
    "Ruby",
    "def retry",
    "  def retry\n    go\n  rescue Late\n    0\n  end",
    "\n  def other\n  end",
  ],
  [
    "C#, with its braces on lines of their own",
    "[HttpPost]",
    "    [HttpPost]\n    public int Retry()\n    {\n        return 3;\n    }",
    "\n    public int Other()\n    {\n    }",
  ],
  [
    "Go",
    "func Retry",
    "func Retry(job Job) int {\n\tif job.Late {\n\t\treturn 0\n\t} else {\n\t\treturn 3\n\t}\n}",
    "func Other() {}",
  ],
  [
    "Elixir",
    "def retry",
    "  def retry(job) do\n    go(job)\n  rescue\n    _ -> 0\n  end",
    "\n  def other, do: 1",
  ],
  [
    "YAML",
    "deploy:",
    "  deploy:\n    needs: test\n    steps:\n      - run: go",
    "  other:\n    needs: test",
  ],
  ["a line that opens nothing", "RETRIES", "RETRIES = 3", "OTHER = 4"],
];

describe("definitionAt", () => {
  it.each(DEFINITIONS)(
    "ends what starts on a line of %s where it ends",
    (_, from, part, rest) => {
      expect(definition({ text: `before\n${part}\n${rest}`, from })).toBe(part);
    }
  );
});

const TRAPS: [trap: string, file: string, from: string, part: string][] = [
  [
    "a text that starts at the edge",
    "a.py",
    "def sql",
    'def sql():\n    ask("""\nselect 1\n""")\n    return 1',
  ],
  [
    "a comment at the edge",
    "a.ts",
    "function sql",
    "function sql() {\n  one();\n// two();\n  three();\n}",
  ],
  [
    "a condition on a line of its own",
    "a.rs",
    "fn sql",
    "fn sql<T>(value: T)\nwhere\n    T: Copy,\n{\n    go(value)\n}",
  ],
  [
    "a class whose first line is a decorator",
    "b.py",
    "@model",
    "@model\nclass Order:\n    id = 1\n\n    total = 2",
  ],
  [
    "a comment that leads to a function",
    "b.ts",
    "// Asks",
    "// Asks twice.\n// It is slow.\nfunction ask() {\n  go();\n}",
  ],
  ["the first line of a body", "c.py", "wait(3)", "    wait(3)"],
  [
    "an item of a list, with what is under it",
    "a.md",
    "2. Pay",
    "2. Pay it,\nat once.\n   - By card\n\n   Or by cheque.",
  ],
  ["a language no grammar reads", "a.exs", "def go", "def go do\n  1\nend"],
  [
    "the names of a macro of Rust",
    "schema.rs",
    "orders (id)",
    "    orders (id) {\n        id -> Int4,\n        status -> Varchar,\n    }",
  ],
  [
    "what a class of Qt makes public",
    "counter.h",
    "class Counter",
    "class Counter : public QObject\n{\n    Q_OBJECT\n\npublic:\n    int value() const;\n\npublic slots:\n    void set(int value);\n\nprivate:\n    int m_value = 0;\n};",
  ],
  ["code that is broken", "c.ts", "function go(", "function go( {\n  1\n}"],
];

describe("partAt", () => {
  it.each(TRAPS)("ends a part where it ends, past %s", async (...trap) => {
    const [, file, from, part] = trap;
    await loadGrammars([file]);
    const lines = `def other():\n${part}\n    go()\n\n\nother = 1`
      .replace(/^def other\(\):\n/, file === "c.py" ? "$&" : "")
      .replace("\n    go()", file === "c.py" ? "$&" : "")
      .split("\n");
    const start = lines.findIndex((line) => line.includes(from));
    const repository = exampleRepository({});
    expect(partAt({ file, lines, start, repository })).toBe(part);
  });

  it("takes the function with a decorator that is named by its address", async () => {
    await loadGrammars(["d.py"]);
    const lines =
      '@app.post(\n    "/orders",\n    status_code=201,\n)\ndef order():\n    return 1\n\nother = 1'.split(
        "\n"
      );
    const repository = exampleRepository({});
    expect(partAt({ file: "d.py", lines, start: 1, repository })).toBe(
      lines.slice(1, 6).join("\n")
    );
  });
});

describe("partAt in Markdown", () => {
  it.each([
    [
      "a heading with a line under it",
      "Retries\n-------\n\nThree times.\n\n### Why\n\nSlow.\n",
      "Prices\n------\n\nTen.",
    ],
    [
      "one before such a heading",
      "## Limits\n\nFive.\n\n---\n\n| a |\n| - |\n",
      "Shop\n====\n\nTen.",
    ],
  ])("ends %s at the next like it", (_, part, rest) => {
    const lines = `---\ntitle: A\n---\n\n${part}\n${rest}`.split("\n");
    const repository = exampleRepository({});
    expect(partAt({ file: "a.md", lines, start: 4, repository })).toBe(part);
  });
});

describe("partAt in other documents", () => {
  it.each([
    [
      "a.rst",
      "Refunds\n-------\n\nWithin 14 days.\n\nWhy\n~~~\n\nSlow.\n",
      "Prices\n------\n\nTen.",
    ],
    [
      "a.adoc",
      "== Refunds\n\nWithin 14 days.\n\n----\n== no title\n----\n\n=== Why\n\nSlow.\n",
      "== Prices\n\nTen.",
    ],
    ["a.rst", ".. note::\n\n   Slow.", "Other."],
  ])("ends a section of %s at the next like it", (file, part, rest) => {
    const title = file === "a.rst" ? "====\nShop\n====\n" : "= Shop\n\n\n";
    const lines = `${title}\n${part}\n${rest}`.split("\n");
    const repository = exampleRepository({});
    expect(partAt({ file, lines, start: 4, repository })).toBe(part);
  });
});

describe("partAt in a file of settings", () => {
  it.each([
    [
      "fly.toml",
      "[http_service]\nport = 80\nhosts = [\n  1,\n]\n\n# How many.\nmin = 2",
      "\n[[vm]]\nsize = 1",
    ],
    ["a.toml", "[deploy]\nport = 80", "\n# Where it runs.\n[place]\nport = 1"],
    [
      "deployment.yaml",
      "spec:\n  resources:\n{{ toYaml .Values.resources | indent 4 }}\n  retries: 3",
      "other: 1",
    ],
    [
      "apps/web/Dockerfile",
      "FROM node:26 AS build\nWORKDIR /app\n\nRUN pnpm build",
      "\n# What runs.\nFROM node:26\nCMD a",
    ],
    [
      "Booking.svelte",
      "{#if isPaid}\n  <p>Paid</p>\n{:else}\n  <p>Not yet</p>\n{/if}",
      "<p>Other</p>",
    ],
    [
      "slots.html",
      "{% if slots %}\n  {% if a %}b{% endif %}\n{% else %}\n<p>None</p>\n{% endif %}",
      "<p>Other</p>",
    ],
    ["page.html", '{% include "a.html" %}', "{% if a %}\n{% endif %}"],
    [
      "base.jinja",
      "{%- block content %}\n<p>One</p>\n{% endblock %}",
      "{% block other %}{% endblock %}",
    ],
    [
      "a.blade.php",
      "@if ($paid)\n<p>Paid</p>\n@else\n<p>No</p>\n@endif",
      "<p>Other</p>",
    ],
    [
      "b.blade.php",
      "@elseif (count($a) > 1)\n<p>Many</p>\n@else\n<p>No</p>\n@endif",
      "@if (b)\n@endif",
    ],
    [
      "b.blade.php",
      "@section('sidebar')\n<p>Main</p>\n@show",
      "@section('b')\n@endsection",
    ],
    [
      "b.blade.php",
      "@section('title', 'Orders')",
      "@section('b')\n<p>B</p>\n@endsection",
    ],
    [
      "b.blade.php",
      "@hasSection('nav')\n<p>Nav</p>\n@endif",
      "@if (b)\n@endif",
    ],
    ["b.blade.php", "@else\n<p>In</p>\n@endauth", "@if (b)\n@endif"],
    [
      "b.blade.php",
      "@case(1)\n<p>One</p>\n@break",
      "@case(2)\n<p>Two</p>\n@break\n@endswitch",
    ],
    [
      "b.blade.php",
      "@empty\n<p>None</p>\n@endforelse",
      "<p>Other</p>\n@endforelse",
    ],
    ["b.blade.php", "@empty($a)\n<p>None</p>\n@endempty", "<p>Other</p>"],
    [
      "b.blade.php",
      "@pushOnce('scripts')\n<p>a@b.c @@if</p>\n@endPushOnce",
      "@endif",
    ],
    [
      "b.blade.php",
      "@auth\n{{-- @endauth --}}\n<p>In</p>\n@endauth",
      "@endauth",
    ],
    ["b.blade.php", "@php($a = 1)", "@php\n$b = 1;\n@endphp"],
    ["a.plist", "<key>A</key>\n<integer>3</integer>", "<key>B</key>\n<true/>"],
    ["a.plist", "<key>A</key>\n<true/>", "<key>B</key>\n<true/>"],
    [
      "Info.plist",
      "<key>A</key>\n<array>\n<array>\n<string>a</string>\n</array>\n</array>",
      "<key>B</key>\n<array/>",
    ],
    [
      "a.kt",
      '@Scheduled(\n    fixedDelay = "1m",\n)\nfun a() {\n    b()\n}',
      "fun c() {\n}",
    ],
    [
      "a.swift",
      "@available(\n  iOS 17,\n  *\n)\n@MainActor\nfunc a() {\n  b()\n}",
      "func c() {\n}",
    ],
    [
      "a.dart",
      "@Component(\n  name: 'a',\n)\nclass A {\n  int b = 1;\n}",
      "class C {\n}",
    ],
    [
      "a.ex",
      "@spec a(\n        map()\n      ) :: :ok\ndef a(b) do\n  b\nend",
      "def c do\nend",
    ],
    [
      "a.ex",
      "@spec a(\n  map()\n) :: :ok\ndef a(b) do\n  b\nend",
      "def c do\nend",
    ],
    ["a.rb", "a.each { |b|\n  b.c\n  b.d\n}", "e"],
    [
      "a.m",
      "@implementation A\n\n- (void)pay {\n  [self b];\n}\n\n@end",
      "@implementation C\n@end",
    ],
    [
      "a.h",
      "@interface A : NSObject {\n  int b;\n}\n@property int c;\n- (void)pay;\n@end",
      "@interface C\n@end",
    ],
    ["a.h", "@protocol A;", "@protocol B;\n@end"],
    [
      "deploy.ps1",
      "function New-Shop {\n  New-AzWebApp `\n    -Name $Name `\n    -Plan $Plan `\n    -Location a\n}",
      "function Remove-Shop {\n  Remove-AzWebApp `\n    -Name $Name `\n    -Force\n}",
    ],
    [
      "names.ps1",
      'function Say {\n  Write-Host "Removing `"$x`"" `\n}',
      'function Tell {\n  Write-Host "Made `"$x`"" `\n}',
    ],
    [
      "a.proto",
      'message A {\n  // Such as ", `, [}.\n  string a = 1;\n}',
      "message B {\n  // Or `.\n  string b = 1;\n}",
    ],
    ["id.ex", "def encode(id), do: <<id::32>>", "def decode(id) do\n  id\nend"],
    [
      "a.pas",
      "procedure TOrder.Pay(Amount: Integer);\nvar\n  X: Integer;\nbegin\n  if Amount > 100 then\n  begin\n    X := 1;\n  end;\nend;",
      "procedure TOrder.C;\nbegin\nend;",
    ],
    [
      "a.pas",
      "  TOrder = class(TObject)\n  private\n    FTotal: Integer;\n  public\n    procedure Pay;\n  end;",
      "  TOther = class\n  end;",
    ],
    [
      "a.pas",
      "procedure Pay;",
      "procedure C;\n\nimplementation\n\nvar\n  X: Integer;\nbegin\nend.",
    ],
    ["my.cnf", "[mysqld]\nmax_connections = 10", "[client]\nport = 1"],
    ["a.kt", "  fun go() {\n//        old()\n    b()\n  }", "  fun c() {}"],
    [
      "a.swift",
      '  Go("x") { (a: Int) in\n#if DEBUG\n    b()\n#endif\n    c()\n  }',
      '  Go("y") { }',
    ],
    ["a.sh", "go() {\n  b\n#  old\n  c\n}", "# Next.\nd() {\n  e\n}"],
    [
      "Letters.cs",
      "        async Task Send()\n        {\n#if DEBUG\n            if (isTest || isLocal)\n#else\n            if (isTest)\n#endif\n            {\n                return;\n            }\n#pragma warning disable CS0618\n            client.UseDefaults = true;\n#pragma warning restore CS0618\n            Try(3);\n        }",
      "        void Stop()\n        {\n        }",
    ],
    [
      "Orders.cs",
      '    void Load()\n    {\n        order?.Name = "a";\n        Run(@"\nSELECT name\nFROM orders");\n        Try(3);\n    }',
      "    void Stop()\n    {\n    }",
    ],
    [
      "a.cpp",
      "  void Load() {\n#define CHECK(x) \\\n  if (!(x)) return;\n    CHECK(a)\n    Try(3);\n  }",
      "  void Stop() {\n  }",
    ],
    [
      "a.tf",
      'resource "a" "b" {\n#  old = 1\n  c = 2\n}',
      '# Next.\nresource "d" "e" {}',
    ],
    ["a.yaml", "  go:\n    b: 1\n#    c: 2\n    d: 3", "  e: 1"],
    ["a.sh", 'case "$1" in\nstart)\n\tb\n\t;;\nend)\n\tc\n\t;;\nesac', "d"],
    [
      "a.sh",
      '  case "$1" in\n  start)\n    case "$2" in\n    a) b ;;\n    esac\n    ;;\n  esac',
      "  d",
    ],
    ["b.blade.php", "@csrf", "<p>Other</p>"],
    [
      "a.hbs",
      "{{#if paid}}\n<p>Paid</p>\n{{else}}\n<p>No</p>\n{{/if}}",
      "<p>Other</p>",
    ],
    [
      "a.tmpl",
      "{{ if .Paid }}\n{{ range .All }}a{{ end }}\n{{ else }}\nNo\n{{ end }}",
      "Other",
    ],
    [
      "Shows.razor",
      "@if (shows is null)\n{\n    <p>Loading</p>\n}\nelse\n{\n    <p>All</p>\n}",
      "@code\n{\n    int a;\n}",
    ],
    [
      "a.css",
      ".a:hover,\n.a:focus {\n  color: red;\n}",
      ".b {\n  color: blue;\n}",
    ],
    ["setup.cfg", "[tool]\nport = 80", "[other]\nport = 1"],
    [
      "worker.service",
      "[Service]\nExecStart=/app/worker\nRestart=always\nRestartSec=5",
      "\n[Install]\nWantedBy=multi-user.target",
    ],
    ["Pipfile", '[packages]\nflask = "*"\nrq = "*"', "\n[requires]"],
    [
      "a.yaml",
      "containers: # all\n- name: web\n  image: a\n- name: b",
      "volumes:",
    ],
    ["a.yml", "- name: web\n  image: a", "- name: b"],
    ["a.yaml", "replicas: 2", "containers:\n- name: web"],
    ["a.yaml", "env: &env\n- name: MOST\n  value: 50", "image: a"],
    ["a.yaml", "Value: !Join\n- ','\n- - a", "Type: b"],
    ["a.yaml", "a: &b !!seq # all\n- c", "d: e"],
    ["a.yaml", '"#general":\n- c', "d: e"],
    ["a.yaml", "env: *env", "- name: web"],
    [
      "ci.yml",
      "test:\n  runs-on: a\n#  needs: lint\n  timeout: 5",
      "# Then it goes out.\ndeploy:\n  runs-on: a",
    ],
    [
      "deploy.md",
      "## Deploy\n\n```bash\n# build first\npnpm build\n```\n\nIt waits.",
      "## After",
    ],
    [
      "a.sql",
      "create function go() returns int as $$\nbegin\n  if a > 30 then\n    return 1;\n  end if;\n  return ';';\nend;\n$$ language plpgsql;",
      "select 1;",
    ],
    [
      "loop.sql",
      "for v in\n  select 1\n  order by 1\nLOOP -- each\n  raise notice 'a';\n  execute b;\nEND LOOP;",
      "LOOP\n  a();\nEND LOOP;",
    ],
    [
      "condition.sql",
      "IF a > 0\nTHEN\n  PERFORM a();\n  PERFORM b();\nEND IF;",
      "RETURN 1;",
    ],
    [
      "while.sql",
      "WHILE a > 0\nDO\n  SET a = a - 1;\n  SET b = 1;\nEND WHILE;",
      "SET c = 1;",
    ],
    ["assign.sql", "a := 1;", "LOOP\n  a();\nEND LOOP;"],
    ["block.pgsql", "SELECT 1;", "DO\n$$\nBEGIN\n  PERFORM 1;\nEND\n$$;"],
    ["b.sql", "CREATE VIEW x AS\nSELECT 1 -- one; two\nFROM y;", "SELECT 2;"],
    [
      "mysql.sql",
      "CREATE TRIGGER t AFTER INSERT ON a FOR EACH ROW\nBEGIN\n  UPDATE b SET c = CASE WHEN 1 THEN 2 END;\n  DELETE FROM d;\nEND;",
      "SELECT 1;",
    ],
    [
      "oracle.sql",
      "create or replace procedure p is\n  n number;\nbegin\n  n := 1;\nend;",
      "/\nselect 1;",
    ],
    ["server.sql", "CREATE TABLE a (\n  id int\n)", "GO\nSELECT 1"],
    [
      "variable.sql",
      "CREATE TRIGGER t BEFORE INSERT ON a\n  FOR EACH ROW SET @sum = @sum + NEW.amount;",
      "CREATE TABLE b (id INT);\nCREATE TABLE c (id INT);",
    ],
    [
      "block.sql",
      "CREATE PROCEDURE p()\nBEGIN\n  SET @who = 1;\n  SELECT @who AS who;\nEND;",
      "CREATE TABLE b (id INT);",
    ],
    [
      "delimiter.sql",
      "CREATE PROCEDURE p()\nBEGIN\n  SET @who = 1;\nEND |",
      "DELIMITER ;\nCREATE TABLE b (id INT);",
    ],
    [
      "definer.sql",
      "CREATE DEFINER=`root`@`localhost` PROCEDURE `p` ()\nBEGIN\n  DELETE FROM a;\nEND$$",
      "CREATE DEFINER=`root`@`localhost` PROCEDURE `q` ()\nBEGIN\n  DELETE FROM b;\nEND$$\nDELIMITER ;",
    ],
    [
      "current.sql",
      "CREATE DEFINER = CURRENT_USER TRIGGER t AFTER INSERT ON a FOR EACH ROW\nBEGIN\n  DELETE FROM a;\nEND//",
      "CREATE TABLE b (id INT)//\nDELIMITER ;",
    ],
    [
      "event.sql",
      "CREATE EVENT e ON SCHEDULE EVERY 1 DAY DO\nBEGIN\n  DELETE FROM a;\nEND$$",
      "CREATE TABLE b (id INT)$$\nDELIMITER ;",
    ],
    [
      "stage.sql",
      "create procedure p() returns string language sql as\n$$\nbegin\n  return 'a';\nend;\n$$;",
      "copy into a from @stage;\nselect 1;",
    ],
    [
      "given.sql",
      "CREATE PROCEDURE p @id int AS\nUPDATE a SET b = 1 WHERE id = @id;\nSELECT 1;",
      "GO\nSELECT 1;",
    ],
    [
      "folder.sql",
      "INSERT INTO a VALUES ('D:\\Exports\\', 1);",
      "GO\nINSERT INTO a VALUES ('b', 2);\nGO",
    ],
    ["names.sql", "SELECT 'D:\\Exports\\' AS folder;", "GO\nSELECT 'b' AS c;"],
    [
      "alone.sql",
      "CREATE TRIGGER t ON a AFTER UPDATE AS\nDECLARE @n int;\nSELECT @n = 1;",
      "",
    ],
    [
      "crontab",
      "*/10 * * * * php cron send",
      "*/30 * * * * php cron remind\n# Each night.\n0 2 * * * php cron purge",
    ],
    [
      "cron.d/shop",
      "# Each minute.\n* * * * * a run",
      "*/5 * * * * a go\n0 2 * * * b",
    ],
    ["CODEOWNERS", "* @org/all", "/docs @org/docs"],
    [".github/CODEOWNERS", "/* @org/all", "/docs @org/docs"],
    [
      "functions.sql",
      "CREATE TEMP FUNCTION net(total NUMERIC) AS (total / 1.24);",
      "SELECT net(total) FROM orders WHERE day = @run_date;",
    ],
    [
      "nightly.sql",
      "CREATE PROCEDURE dbo.Nightly AS\nDELETE FROM dbo.a;\nEXEC dbo.Send;",
      "",
    ],
    ["rules.txt", "* At most 3 tries", "* At most 5 days\n\nThat is all."],
    ["a.less", "@base: #f04615;", "@width: 0.5;\n.a {\n  color: @base;\n}"],
    ["d.sql", "begin;", "update a set b = 1;\ncommit;"],
  ])("takes all of %s that starts there", (file, part, rest) => {
    const lines = `${part}\n${rest}\n`.split("\n");
    const repository = exampleRepository({});
    expect(partAt({ file, lines, start: 0, repository }).trimEnd()).toBe(part);
  });
});

const JAVA =
  '@Operation(summary = "a")\n  @PostMapping("/a")\n  public Order post(Order a) {\n    return a;\n  }';
const PHP =
  "#[IsGranted('a')]\n  #[Route('/a')]\n  public function post(): int\n  {\n    return 1;\n  }";
const VIEW =
  'Button("Pay") {\n        pay()\n    }\n    .disabled(total > 100)\n    .padding()';

describe("partAt in a template", () => {
  it.each([
    [
      "wp.php",
      "<?php if ( have_posts() ) : ?>\n\t<?php while ( have_posts() ) : the_post(); ?>\n\t\t<h2><?php the_title(); ?></h2>\n\t<?php endwhile; ?>\n<?php else : ?>\n\t<p>None</p>\n<?php endif; ?>",
    ],
    [
      "archive.php",
      "<?php if ( have_posts() ) : ?>\n<h1>One</h1>\n<?php\n\twhile ( have_posts() ) :\n\t\tthe_post();\n\tendwhile;\n\tthe_posts_navigation();\nelse :\n\tget_template_part( 'none' );\nendif;",
      "?>",
    ],
    [
      "page.php",
      "<?php if ( have_posts() ) : while ( have_posts() ) : the_post(); ?>\n<h2><?php the_title(); ?></h2>\n<?php endwhile; endif; ?>",
    ],
    [
      "home.php",
      "<?php get_header(); if ( have_posts() ) : ?>\n<h2>One</h2>\n<?php endif; ?>",
    ],
    ["notice.php", "<?php if ( ! is_home() ) {\n\tnote( 30 );\n}"],
    ["menu.php", "<?php wp_nav_menu( array(\n\t'menu' => 'a',\n) ); ?>"],
    ["row.phtml", "<?= $this->render( 'x', [\n  'a' => 1,\n] ) ?>"],
    [
      "nested.php",
      "<?php if ( $a ) : ?>\n<?php\nif ( $b ) :\n\tb();\n?>\n<p>B</p>\n<?php endif; ?>\n<p>A</p>\n<?php endif; ?>",
    ],
    [
      "loop.php",
      "<?php while ( have_posts() ) : the_post(); ?>\n<h2>One</h2>\n<?php endwhile; ?>",
    ],
    [
      "each.phtml",
      "<?php foreach ($items as $item): ?>\n<li><?= $item->name ?></li>\n<?php endforeach; ?>",
    ],
    [
      "brace.php",
      "<?php if ($paid) { ?>\n<p>Paid</p>\n<?php } else { ?>\n<p>No</p>\n<?php } ?>",
    ],
    [
      "templates/ingress.yaml",
      "{{- if .Values.ingress.enabled -}}\napiVersion: v1\nspec:\n  {{- range .Values.hosts }}\n  - {{ . }}\n  {{- end }}\n{{- end }}",
    ],
    [
      "deployment.yaml",
      "  {{- if not .Values.scaled }}\n  replicas: 1\n  {{- end }}",
    ],
    [
      "show.html.erb",
      "<% if @order.paid? %>\n  <p>Thanks</p>\n<% else %>\n<%= form_with model: @order do |f| %>\n  <%= f.submit %>\n<% end %>\n<% end %>",
    ],
    [
      "form.html.erb",
      '<%= form_with model: @order do |f| %>\n<%= f.submit "Pay" if open? %>\n<% end %>',
    ],
    [
      "show.ejs",
      "<% if (paid) { %>\n<p>Paid</p>\n<% } else { %>\n<p>No</p>\n<% } %>",
    ],
    [
      "show.html.heex",
      "<%= if @paid do %>\n<p>Paid</p>\n<% else %>\n<p>No</p>\n<% end %>",
    ],
    ["a.vue", '<script setup lang="ts">\nconst a = 1;\n\nsave(a);\n</script>'],
    ["Jenkinsfile", "sh '''\npnpm build\n'''"],
    [
      "cart.php",
      '<form action="<?php echo $url; ?>">\n  <?php wp_nonce_field(); ?>\n  <p>Free over 50</p>',
      "<p>Other</p>",
    ],
    [
      "docker/Dockerfile",
      "RUN set -eux; \\\n  mkdir /data; \\\n# Any user may write.\n  chmod 777 /data",
      "CMD a",
    ],
    ["a.sh", "docker run \\\n--rm \\\napp", "echo b"],
    [
      "Shop.sol",
      "function refund(\n    address buyer,\n    uint256 amount\n)\n    public\n    returns (bool)\n{\n    require(amount <= 100);\n}",
      "function pay() public {}",
    ],
    [
      "a.swift",
      "func refund(\n  order: Order\n) -> Bool\n{\n  return order.total < 100\n}",
      "let b = 1",
    ],
    [
      "b.swift",
      "if let a = b {\n  c()\n} else if let d = e,\n  let f = g\n{\n  h()\n}",
      "i()",
    ],
    [
      "a.ps1",
      "function Get-Total (\n  [int] $a\n)\n{\n  $a * 2\n}",
      "Get-Total 1",
    ],
    [
      "a.dart",
      "final a = await plan(\n    order.customer, Duration(days: 3), order.language);",
      "final b = await print(a);\nif (b.isLate) {\n  c();\n}",
    ],
    [
      "older.dart",
      "  Map<String, dynamic> toJson() => {\n        'name': name,\n        'of': {\n          'a': 1,\n        },\n      };",
      "  bool get isKnown => true;\n\n  void signOut() {\n    a();\n  }",
    ],
    [
      "newer.dart",
      "  void a() {\n    if (b) {\n      // An open {\n      c();\n    }\n  }",
      "  void d() {}",
    ],
    ["a.scala", "val a = plan(\n  order, days = 3)", "if (a) {\n  b()\n}"],
    ["a.kt", "if (a) {\n  b()\n}\n// Late\nelse {\n  c()\n}", "d()"],
    [
      "b.dart",
      "  if (a) {\n    b();\n  }\n  // Late\n  else {\n    c();\n  }",
      "  // Of the next\n  d();",
    ],
    [
      "c.swift",
      "switch name {\ncase a:\nreturn b(\n  c: d,\n  e: f)\n\ncase g:\nif h {\n  i()\n}\nj()\ndefault:\nk()\n}",
      "l()",
    ],
    [
      "d.swift",
      "Benchmark(\n  a,\n  with: b)\n{ [weak self] benchmark in\n  c()\n}",
      "d()",
    ],
    [
      "deploy.sh",
      '    --env)\n      ENV="$2"\n      shift 2\n      ;;',
      '    --tag=*)\n      TAG="$2"\n      ;;\n  esac',
    ],
    [
      "bin/deploy",
      "    -h | --help)\n      usage\n      ;;",
      "    --dry-run)\n      DRY=1\n      ;;",
    ],
    [
      "a.css",
      "  --paper: white;",
      "  --ink: black;\n  --font:\n    Inter,\n    sans-serif;",
    ],
    [
      "a.scss",
      "  > li {\n    color: red;\n  }",
      "  > a {\n    color: blue;\n  }",
    ],
    ["b.scss", "button, // 1\ninput {\n  color: red;\n}", "p {\n}"],
    ["b.css", "#a { color: red; }", "#b { color: blue; }"],
    ["c.css", "* { margin: 0; }", "body { margin: 1px; }"],
    ["e.swift", "#Preview {\n  A()\n}", "#Preview {\n  B()\n}"],
    ["b.prisma", "  @@index([a])", "  @@index([b])"],
    ["a.prisma", "  start DateTime", "  end   DateTime"],
    ["b.graphql", "  start: Date!", "  end: Date!"],
    ["a.lua", "-- Of the order\nfunction a()\n  b()\nend", "c()"],
    ["c.dart", "  final a = b;", "  // Alone\n  {\n    c();\n  }"],
    ["b.kt", "  @Id @GeneratedValue val id: Long,", "  val name: String,"],
    [
      "a.ipynb",
      '    "def train(a):\\n",\n    "    epochs = 10\\n",\n    "\\n",\n    "    return fit(a, epochs)\\n",',
      '    "train(\\"b\\")"\n   ]',
    ],
    ["a.markdown", "## Refunds\n\nWithin 30 days.\n\nIn full.", "## Other"],
    [
      "a.ex",
      "def run(path) do\n  read(path)\nafter\n  File.rm(path)\nend",
      "def other, do: 1",
    ],
    [
      "a.component.html",
      "@if (paid) {\n  <p>Paid</p>\n}\n@else {\n  <p>No</p>\n}",
      "<p>Other</p>",
    ],
    [
      "Makefile",
      "build: deps\n\tgo build\nifeq ($(OS),linux)\n\tstrip app\nendif",
      "test:\n\tgo test",
    ],
    ["a.hbs", "{{#> layout }}\n<p>One</p>\n{{/layout}}"],
    ["b.hbs", '{{#*inline "nav"}}\n<p>One</p>\n{{/inline}}'],
    ["a.ftl", "<#if paid>\n<p>Paid</p>\n<#else>\n<p>No</p>\n</#if>"],
    ["a.haml", "- if paid\n  %p Paid\n- else\n  %p No"],
    ["a.mako", "% if paid:\n    Paid\n% else:\n    No\n% endif"],
    ["model.sql", "{% if is_incremental() %}\nwhere a > 1\n{% endif %}"],
    ["tasks.svelte", "{#each tasks as task}\n<p>One</p>\n{/each}"],
    [
      "tornado.html",
      "{% if paid %}\n<p>Paid</p>\n{% for a in b %}\n<p>One</p>\n{% end %}\n{% else %}\n<p>No</p>\n{% end %}",
    ],
    [
      "qute.html",
      "{#if order.isPaid}\n<p>Paid</p>\n{#include nav /}\n{#else if order.isLate}\n<p>Late</p>\n{#else}\n<p>No</p>\n{/if}",
    ],
    ["qute.txt", "{#for item in items}\n{item.name}\n{/for}"],
    ["a.tpl", "{if $paid}\n<p>Paid</p>\n{else}\n<p>No</p>\n{/if}"],
    ["a.latte", "{foreach $a as $b}\n<p>{$b}</p>\n{/foreach}"],
    [
      "a.vm",
      "#if($paid)\n#foreach($a in $b)\n$a\n#end\n#elseif($late)\nLate\n#else\nNo\n#end",
    ],
    [
      "App.swift",
      '#if DEBUG\nlet url = "a"\n#if os(iOS)\nlet b = 1\n#endif\n#elseif BETA\nlet url = "b"\n#else\nlet url = "c"\n#endif',
      "let other = 1",
    ],
    ["a.frag", "#ifdef FOG\nuniform float fog;\n#endif", "void main() {}"],
    [
      "Makefile",
      "ifeq (,$(shell go env GOBIN))\nGOBIN=a\nelse ifdef CI\nGOBIN=b\nelse\nGOBIN=c\nendif",
      "all: build",
    ],
    ["go.mk", "define USAGE\nHow to\nuse it\nendef", "all: build"],
    [
      "CMakeLists.txt",
      "if(WIN32)\nset(A 1)\nif(B)\nset(B 1)\nendif()\nelseif(APPLE)\nset(A 2)\nelse()\nset(A 3)\nendif()",
      "project(shop)",
    ],
    [
      ".htaccess",
      "<IfModule mod_rewrite.c>\nRewriteEngine On\nRewriteRule a b\n</IfModule>",
      "Options -Indexes",
    ],
    [
      "fonts.conf",
      '<match>\n<match name="a"/>\n<match>b</match>\n<edit>c</edit>\n</match>',
      "<match>\n</match>",
    ],
    ["fonts.conf", '<match name="a"/>', "<match>\n</match>"],
    ["a.jte", "@if(paid)\n<p>Paid</p>\n@else\n<p>No</p>\n@endif"],
    [
      "a.edge",
      "@if(paid)\n@include('nav')\n@each(a in b)\n<p>One</p>\n@end\n@else\n<p>No</p>\n@end",
    ],
    ["a.jsp", '<c:if test="paid">\n<c:out value="a" />\n<p>Paid</p>\n</c:if>'],
    ["other.jinja", "{% else %}\n<p>No</p>\n{% endif %}"],
    ["page.blade.php", "@include('nav')"],
    ["title.blade.php", "@section('title', 'Orders')"],
  ])(
    "takes a block to where it closes, in %s",
    async (file, part, after = "<p>After</p>") => {
      await loadGrammars([file]);
      const rest = file.endsWith(".blade.php")
        ? "@section('content')\n@endsection"
        : after;
      const lines = `${part}\n${rest}\n`.split("\n");
      const repository = exampleRepository({});
      expect(partAt({ file, lines, start: 0, repository })).toBe(part);
    }
  );
});

describe("partAt inside a statement of SQL", () => {
  const PAID =
    "paid as (\n  select id, count(*) as n -- (all\n  from orders\n  where status = 'paid)'\n)";
  const lines =
    `with orders as (\n  select * from raw\n),\n\n${PAID},\n\nfinal as (\n  select 1\n)\n\nselect * from final`.split(
      "\n"
    );
  const repository = exampleRepository({});
  function from(words: string): string {
    const start = lines.findIndex((line) => line.includes(words));
    return partAt({ file: "models/a.sql", lines, start, repository });
  }

  it("ends what a `with` names where its brackets close", () => {
    expect(from("paid as (")).toBe(`${PAID},`);
    expect(from("final as (")).toBe("final as (\n  select 1\n)");
  });

  it.each([
    [
      "`), b as (`",
      "WITH a AS (\n  SELECT 1\n), b AS (\n  SELECT (2)\n)",
      2,
      3,
    ],
    [
      "a branch in capitals",
      "IF (TG_OP = 'DELETE') THEN\n  a();\nELSIF (TG_OP = 'UPDATE') THEN\n  b();\nELSE\n  c();\nEND IF;",
      0,
      7,
    ],
    [
      "a routine with a `case` of statements",
      "create procedure a()\nbegin\n  case x\n    when 1 then set y = 1;\n  end case;\nend;",
      0,
      6,
    ],
    [
      "what a function is given",
      "select cron.schedule(\n  'clean',\n  '0 3 * * *',\n  $$delete from a$$\n);",
      2,
      1,
    ],
    [
      "the name of a job",
      "select cron.schedule(\n  'clean',\n  '0 3 * * *',\n  $$delete from a$$\n);",
      1,
      3,
    ],
    [
      "the name of a job with a remark behind it",
      "select cron.schedule(\n  'clean', -- its name\n  '0 3 * * *', -- at 3\n  $$delete from a$$\n);",
      1,
      3,
    ],
    [
      "`) with check (`",
      "create policy a on b using (\n  c = 1\n) with check (\n  c = 2\n);",
      2,
      3,
    ],
    [
      "`) returns table (`",
      "create function a(\n  b int\n) returns table (\n  c int\n) language sql as $$\n  select 1;\n$$;",
      2,
      5,
    ],
    [
      "the name of a job of Oracle",
      "begin\n  dbms_scheduler.create_job (\n    job_name => 'clean',\n    job_action => 'a.b'\n  );\nend;",
      2,
      2,
    ],
    [
      "a value of an `enum`",
      "create type a as enum (\n  'paid',\n  'sent'\n);",
      1,
      1,
    ],
    [
      "a value of an `in`",
      "select * from a where b in (\n  'paid',\n  'sent'\n);",
      1,
      1,
    ],
  ])("ends %s", (_, text, start, length) => {
    const all = `${text}\nSELECT 3;`.split("\n");
    const part = partAt({ file: "a.sql", lines: all, start, repository });
    expect(part).toBe(all.slice(start, start + length).join("\n"));
  });

  it.each(["kt", "swift", "dart", "scala", "groovy", "ex"])(
    "holds a call from the name it is given first in .%s, and no list from its first",
    (ending) => {
      const lines =
        'run(\n  "clean",\n  "0 3 * * *",\n)\nlistOf(\n  "a",\n  "b",\n)'.split(
          "\n"
        );
      const partFrom = (start: number) =>
        partAt({ file: `a.${ending}`, lines, start, repository });
      expect(partFrom(1)).toBe('  "clean",\n  "0 3 * * *",');
      expect(partFrom(5)).toBe('  "a",');
    }
  );

  it.each([
    [
      "kt",
      'composable(\n  "orders/{id}", arguments = listOf(ID),\n) { entry ->\n  Order(entry)\n}',
    ],
    [
      "kt",
      'composable(\n  route = "orders/{id}", // one\n  arguments = listOf(ID),\n) {\n  Order()\n}',
    ],
    [
      "swift",
      'register(\n  forTaskWithIdentifier: "clean",\n  using: nil\n) { task in\n  clean(30)\n}',
    ],
    [
      "kt",
      "composable(\n  route = Routes.ORDER,\n  arguments = listOf(ID),\n) {\n  Order()\n}",
    ],
    ["swift", "observe(\n  .orderPaid,\n  on: .main\n) { _ in\n  reload()\n}"],
    ["swift", 'dialog(\n  "Delete?"\n) {\n  Button("Yes")\n}'],
  ])("holds the block after such a call in .%s: %s", (ending, call) => {
    const lines = `${call}\nnext()`.split("\n");
    const part = partAt({ file: `a.${ending}`, lines, start: 1, repository });
    expect(part).toBe(call.split("\n").slice(1).join("\n"));
  });

  it("reads `) or (` on to where that closes", () => {
    const text =
      "create policy a on b using (\n  (\n    c = 1\n  ) or (\n    c = 2\n  )\n);";
    const all = text.split("\n");
    const part = partAt({ file: "a.sql", lines: all, start: 3, repository });
    expect(part).toBe("  ) or (\n    c = 2\n  )");
  });

  it("ends a line of it there too", () => {
    expect(from("where status")).toBe("  where status = 'paid)'");
  });
});

describe("partAt on a routine of a package of Oracle", () => {
  const lines = [
    "CREATE OR REPLACE PACKAGE BODY orders_admin AS",
    "  PROCEDURE announced(p_id NUMBER);",
    "",
    "  PROCEDURE close_old IS",
    "    v_days NUMBER := CASE WHEN late THEN 1 ELSE 2 END;",
    "    FUNCTION today RETURN DATE IS",
    "    BEGIN",
    "      RETURN SYSDATE;",
    "    END today;",
    "  BEGIN",
    "    IF v_days > 1 THEN",
    "      DELETE FROM orders WHERE created < today - 30; -- the end",
    "    END IF;",
    "  END close_old;",
    "",
    "  FUNCTION one RETURN NUMBER IS",
    "  BEGIN",
    "    RETURN 1;",
    "  END;",
    "END orders_admin;",
    "/",
  ];

  it.each(["a.sql", "a.pkb"])("holds it to its `end` in %s", (file) => {
    const repository = exampleRepository({});
    const from = (start: number) =>
      partAt({ file, lines, start, repository }).split("\n").length;
    expect([1, 3, 5, 15].map(from)).toEqual([1, 11, 4, 4]);
    expect(from(0)).toBe(20);
  });
});

describe("partAt on a statement with an apostrophe in a text", () => {
  const rest = [
    "    SET NEW.size = CASE WHEN NEW.total > 9 THEN 'big' ELSE 'small' END;",
    "    SET NEW.updated_at = NOW();",
    "END;",
    "",
    "CREATE TABLE later (id int);",
    "INSERT INTO later VALUES ('it''s');",
  ];

  it.each([
    "'can\\'t ship'",
    "'the buyers\\' orders'",
    "'say \\'no\\''",
    "'can''t ship'",
    "q'[can't ship]'",
    "q'!can't ship!'",
    "NQ'{can't ship}'",
    "REPLACE(note, '\\', '/')",
    "'C:\\'",
  ])("ends where it does with %s", (text) => {
    const lines = [
      "CREATE TRIGGER orders_ship BEFORE UPDATE ON orders FOR EACH ROW",
      "BEGIN",
      `    SET NEW.note = ${text};`,
      ...rest,
    ];
    const repository = exampleRepository({});
    const from = (start: number) =>
      partAt({ file: "a.sql", lines, start, repository }).split("\n").length;
    expect([0, 2, 7].map(from)).toEqual([6, 1, 1]);
  });
});

describe("partAt on SQL, by the database that the file shows", () => {
  it.each([
    ["MySQL", "'An order in \\'open\\' can not be shipped'", "DELIMITER $$"],
    ["MySQL", "'Jeux d\\'été'", ") ENGINE=InnoDB;"],
    ["MySQL", "'Rock \\'n\\' Roll'", "INSERT INTO `a` VALUES (1);"],
    ["MySQL", '"the buyer\'s own"', "INSERT INTO `a` VALUES (1);"],
    ["MySQL", "1 # the buyer's own\n   ", "INSERT INTO `a` VALUES (1);"],
    ["SQL Server", "N'D:\\Exports\\' + @name", "SET NOCOUNT ON;"],
    ["SQL Server", "REPLACE(N'D:\\Exports\\' , 'a', 'b')", "GO"],
    ["Postgres", "E'An order in \\'open\\' waits'", "SELECT 1;"],
    ["any", "'Non c\\'è'", "SELECT 1;"],
    ["any", "'Rock \\'n\\' Roll'", "SELECT 1;"],
    ["Postgres", "REPLACE('a\\', 'b')", "SELECT E'can\\'t';"],
    ["Postgres", "'D:\\Exports\\' || name", "-- as `orders`, before"],
  ])("ends a statement of %s with %s where it does", (_, text, sign) => {
    const lines = [
      ...sign.split("\n"),
      "",
      ...`UPDATE orders SET note = ${text}, size = 1;`.split("\n"),
      "UPDATE orders SET note = 'it''s', size = 2;",
      "DELETE FROM orders;",
    ];
    const start = lines.findIndex((line) => line.startsWith("UPDATE"));
    const repository = exampleRepository({});
    expect(partAt({ file: "a.sql", lines, start, repository })).toBe(
      `UPDATE orders SET note = ${text}, size = 1;`
    );
  });
});

it("ends a query below a remark of dbt that has an apostrophe", () => {
  const lines = [
    "{# It doesn't include refunds #}",
    "with orders as (",
    "  select 1",
    "),",
    "payments as (",
    "  select 'card'",
    "),",
    "final as (",
    "  select 2",
    ")",
    "select * from final",
  ];
  const repository = exampleRepository({});
  expect(partAt({ file: "a.sql", lines, start: 4, repository })).toBe(
    "payments as (\n  select 'card'\n),"
  );
});

it.each([
  ["a.ts", "export function pay() {\n  return retry(send, 3);\n}"],
  ["A.java", "  void pay() {\n    retry(3);\n  }"],
  ["a.zig", "fn pay() void {\n    retry(3);\n}"],
])(
  "holds what a line in the middle of a comment of %s is about",
  (file, code) => {
    const indent = /^\s*/.exec(code)?.[0] ?? "";
    const lines = [
      `${indent}/**`,
      `${indent} * Pays.`,
      `${indent} * Tries three times.`,
      `${indent} */`,
      ...code.split("\n"),
      "",
      `${indent}const OTHER = 1;`,
    ];
    const repository = exampleRepository({});
    const part = partAt({ file, lines, start: 2, repository });
    expect(part).toBe(lines.slice(2, 7).join("\n"));
  }
);

it("holds one entry of a map of Sass, and each selector of a rule", () => {
  const repository = exampleRepository({});
  const lines = [
    "$grid: (",
    "  xs: 0,",
    "  'sm': 576px,",
    "  md: 768px",
    ");",
    "a:hover,",
    "a:focus {",
    "  color: red;",
    "}",
  ];
  const from = (start: number) =>
    partAt({ file: "a.scss", lines, start, repository }).split("\n").length;
  expect([1, 2, 5].map(from)).toEqual([1, 1, 4]);
});

describe("partAt on a link of a chain", () => {
  it.each([
    [
      "a.go",
      'package a\n\nfunc a() error {\n\treturn b().\n\t\tFor(&C{}).\n\t\tWhere(sq.Eq{\n\t\t\t"id": 3,\n\t\t}).\n\t\tComplete(r)\n}',
      '\t\tWhere(sq.Eq{\n\t\t\t"id": 3,\n\t\t}).',
    ],
    [
      "a.js",
      "a.\n  where({\n    id: 3,\n  }).\n  go();",
      "  where({\n    id: 3,\n  }).",
    ],
    [
      "a.go",
      "package a\n\nfunc a() {\n\tb().\n\t\tFor(1).\n\t\tGo(\n\t\t\t2,\n\t\t)\n}",
      "\t\tFor(1).",
    ],
  ])(
    "holds a whole one whose dot ends the line above, in %s",
    async (file, text, part) => {
      await loadGrammars([file]);
      const lines = text.split("\n");
      const start = lines.indexOf(part.split("\n")[0] ?? "");
      const repository = exampleRepository({});
      expect(partAt({ file, lines, start, repository })).toBe(part);
    }
  );

  const rules = [
    "http.authorizeHttpRequests(",
    "    rules ->",
    "        rules",
    '            .requestMatchers("/results/**")',
    '            .hasAnyRole("NURSE", "DOCTOR")',
    '            .requestMatchers(HttpMethod.GET, "/open").permitAll()',
    "            .requestMatchers(",
    '                "/docs/**",',
    '                "/reports/**")',
    "            // The staff alone.",
    '            .hasRole("STAFF")',
    "            .requestMatchers(",
    '                "/orders"',
    "            )",
    '            .hasRole("CLERK")',
    "            .anyRequest()",
    "            .authenticated());",
    "http.logout();",
  ];

  it.each([
    ["on one line", 3, 5],
    ["beside who may", 5, 6],
    ["on lines of their own", 6, 11],
    ["from the first of them", 7, 11],
    ["from the last of them", 8, 11],
    ["from who may, which counts alone", 10, 11],
    ["that end on a line of their own", 12, 15],
    ["that are all the others", 15, 17],
    ["after the chain", 17, 18],
  ])("takes who may open addresses of Spring %s", async (_, start, end) => {
    await loadGrammars(["a.java"]);
    const repository = exampleRepository({});
    const lines = ["class A {", "  void a() {", ...rules, "  }", "}"];
    const part = partAt({
      file: "a.java",
      lines,
      start: start + 2,
      repository,
    });
    expect(part).toBe(rules.slice(start, end).join("\n"));
  });

  const chain = [
    "router",
    '  .route("/")',
    "  .get(async (request, response) => {",
    "    response.json(await all());",
    "  })",
    "  // One.",
    '  .route("/:id")',
    "  // It is gone for good.",
    "  .delete(remove);",
    "",
    "other();",
  ];

  it.each([
    ["takes what is of its name, to the next one", 1, 5],
    ["takes the last one to the end of the chain", 6, 9],
    ["takes one that names nothing by itself", 2, 5],
  ])("%s", async (_, start, end) => {
    await loadGrammars(["a.ts"]);
    const repository = exampleRepository({});
    const part = partAt({ file: "a.ts", lines: chain, start, repository });
    expect(part.trim()).toBe(chain.slice(start, end).join("\n").trim());
  });

  it.each([
    {
      says: "a table that a migration makes",
      lines: [
        "  await db.schema",
        '    .createTable("pages")',
        '    .addColumn("id", "uuid", (column) =>',
        "      column.primaryKey()",
        "    )",
        '    .addUniqueConstraint("pages_url", ["url"])',
        "    .execute();",
        "",
        "  await db.schema",
        '    .createTable("tags")',
        "    .execute();",
      ],
      end: 7,
    },
    {
      says: "a query of a table, with one in it",
      lines: [
        "  const late = await db",
        '    .selectFrom("orders")',
        "    .where(({ exists }) =>",
        "      exists(",
        "        db",
        '          .selectFrom("mails")',
        '          .select("id")',
        "      )",
        "    )",
        "    .execute();",
        "  return late;",
      ],
      end: 10,
    },
    {
      says: "a query of a table that has no quotes, with another of its links",
      lines: [
        "  await db",
        "    .from(orders) // all of them",
        "    .insert(rows)",
        "    .limit(50);",
        "  other();",
      ],
      end: 4,
    },
    {
      says: "a query that only says so",
      lines: [
        "  return await ctx.db",
        '    .query("orders")',
        '    .withIndex("by_day")',
        "    .take(20);",
        "  other();",
      ],
      end: 4,
    },
    {
      says: "a query of Go, whose dots end the lines",
      lines: [
        '\tquery := sq.Select("id").',
        '\t\tFrom("orders").',
        '\t\tWhere(sq.Eq{"late": true}).',
        "\t\t// Not all of them.",
        "\t\tLimit(50)",
        "\tother()",
      ],
      end: 5,
    },
    {
      says: "a query past a remark of Python",
      lines: [
        "    rows = (",
        "        select(User.id)",
        "        .select_from(User)",
        "        # Not the ones who left.",
        "        .where(User.is_here)",
        "    )",
      ],
      start: 2,
      end: 5,
    },
    {
      says: "what is put into a table",
      lines: [
        "  await db.createQueryBuilder()",
        "    .into(User)",
        "    .values(rows)",
        "    .execute();",
        "}",
      ],
      end: 4,
    },
    {
      says: "one table of several",
      lines: [
        "  return schema",
        '    .createTable("a", (t) => t.increments())',
        '    .createTable("b", (t) => {',
        "      t.increments();",
        "    });",
      ],
      end: 2,
    },
    {
      says: "a query of an entity by its type",
      lines: [
        "  return client",
        '    .from<Order>(Order, "order")',
        '    .where("order.isOpen", { at: now() })',
        "    .getMany();",
        "}",
      ],
      end: 4,
    },
    {
      says: "a query past a text of several lines",
      lines: [
        "  const { data } = await supabase",
        "    .from('orders')",
        "    .select(`",
        "    id,",
        "  lines ( name, it's )",
        "    `)",
        "    .eq('state', 'open')",
        "    .limit(50);",
        "  other(`x`);",
      ],
      end: 8,
    },
    {
      says: "a query past a text of Python",
      lines: [
        "    rows = (",
        "        select(User)",
        "        .select_from(User)",
        '        .where(text("""',
        "  \"left\" is null and name = 'a'",
        '        """))',
        "        .limit(50)",
        "    )",
      ],
      start: 2,
      end: 7,
    },
    {
      says: "a query past a text of Go",
      lines: [
        '	query := sq.Select("id").',
        '		From("orders").',
        "\t\tWhere(`",
        "late = true",
        "\t\t`).",
        "\t\tLimit(50)",
        "\tother()",
      ],
      end: 6,
    },
    {
      says: "a query past a link that may have nothing",
      lines: [
        "  return db",
        "    .from(ORDERS)",
        "    .fetchOne()",
        "    ?.toOrder();",
        "}",
      ],
      end: 4,
    },
    {
      says: "a command with options",
      lines: [
        "  program",
        '    .command("serve", { isDefault: true })',
        '    .option("--port <port>")',
        '    .command("stop")',
      ],
      end: 3,
    },
    {
      says: "a command that is described beside its name, and not the next",
      lines: [
        "  cli",
        "    .command('rm <dir>', 'Remove a dir')",
        "    .option('--tries <n>', 'Tries', { default: 3 })",
        "    .command('add', {",
        "      isDefault: true,",
        "    });",
      ],
      end: 3,
    },
    {
      says: "a query past an expression with a quote",
      lines: [
        "  return db",
        "    .from('users')",
        '    .map((row) => row.name.replace(/[,"]/g, ""))',
        "    .limit(50);",
        '  other("x");',
      ],
      end: 4,
    },
    {
      says: "an update that a link of the same name sends off",
      lines: [
        "  return client",
        '    .update("update orders set late = ?")',
        "    .param(true)",
        "    .update();",
        "}",
      ],
      end: 4,
    },
    {
      says: "no more of a route that is all there",
      lines: [
        "  return new Router()",
        '    .route("/a", get(a))',
        "    .layer(trace);",
      ],
      end: 2,
    },
  ])("holds $says", async ({ lines, start = 1, end }) => {
    await loadGrammars(["a.ts"]);
    const code = ["async function run(db) {", ...lines, "}"];
    const repository = exampleRepository({});
    const part = partAt({
      file: "a.ts",
      lines: code,
      start: start + 1,
      repository,
    });
    expect(part).toBe(lines.slice(start, end).join("\n"));
  });
});

it("holds a query of PHP from its table on", async () => {
  await loadGrammars(["a.php"]);
  const lines = [
    "<?php",
    "$late = $db->createQueryBuilder()",
    "    ->select('id')",
    "    ->from('orders')",
    "    ->where('late = 1')",
    "    ->setMaxResults(50);",
    "$other = 1;",
  ];
  const repository = exampleRepository({});
  const part = partAt({ file: "a.php", lines, start: 3, repository });
  expect(part).toBe(lines.slice(3, 6).join("\n"));
});

describe("partAt without a grammar", () => {
  const repository = exampleRepository({});

  /** Each part starts the file, with a line after it that is no part of it. */
  it.each([
    [
      "every branch of Lua",
      "a.lua",
      "if n < 3 then\n  again()\nelseif n < 5 then\n  later()\nelse\n  alert()\nend",
    ],
    ["the condition of a loop", "a.lua", "repeat\n  again()\nuntil n > 3"],
    [
      "every branch of PowerShell",
      "a.ps1",
      "if ($n -lt 3) {\n  Again\n}\nelseif ($n -lt 5)\n{\n  Later\n}\nElse\n{\n  Alert\n}",
    ],
    [
      "a text at the edge in PowerShell",
      "a.ps1",
      '$query = @"\nselect 1\n\nfrom a\n"@',
    ],
    [
      "every branch of Visual Basic",
      "a.vb",
      "If n < 3 Then\n  Again()\nElseIf n < 5 Then\n  Later()\nElse\n  Alert()\nEnd If",
    ],
    [
      "a body under Pascal's `begin`",
      "a.pas",
      "procedure Pay;\nbegin\n  Take;\nend;",
    ],
    [
      "a text at the edge in Elixir",
      "a.ex",
      '@prompt """\nYou help.\n\nNever promise.\n"""',
    ],
    [
      "a text at the edge in Swift",
      "a.swift",
      'let text = """\nYou help.\n""" + more',
    ],
    [
      "a type of GraphQL under its description",
      "a.graphql",
      '"""\nAn order.\n"""\ntype Order {\n  id: ID!\n}',
    ],
    ["what a model of dbt says of itself", "a.sql", "{{ config(a='b') }}"],
    ["the last branch before an `else ->`", "a.kt", "is Paid -> keep()"],
    ["a line under a comment of three quotes", "a.vb", "x = 1 ''' odd"],
  ])("ends %s", (_, file, part) => {
    const after = file === "a.kt" ? "else -> drop()" : "other = 1";
    const lines = `${part}\n${after}\nmore = """`.split("\n");
    expect(partAt({ file, lines, start: 0, repository })).toBe(part);
  });

  it("ends the last line of such a text there", () => {
    const lines = 'text = """\nOne.\nTwo."""\nmore = """a"""'.split("\n");
    expect(partAt({ file: "a.ex", lines, start: 2, repository })).toBe(
      'Two."""'
    );
  });
});

/** Two labels of one branch, the second under a comment, before a branch of its own. */
const SHARED =
  'case "a": // First.\n    // Or paid.\n    case "b":\n      keep(3);\n      break;';

describe("partAt on a label of a switch", () => {
  it.each([
    ["a.ts", "switch (a) {\n    ", "\n}"],
    ["a.js", "switch (a) {\n    ", "\n}"],
    ["A.java", "class A { void a() {\n  switch (a) {\n    ", "\n}}}"],
    ["A.cs", "class A { void B() {\n  switch (a) {\n    ", "\n}}}"],
    ["a.c", "void a() {\n  switch (a) {\n    ", "\n}}"],
    ["a.cpp", "void a() {\n  switch (a) {\n    ", "\n}}"],
    ["a.php", "<?php\n  switch ($a) {\n    ", "\n}"],
  ])("takes the branch it shares, in %s", async (file, before, after) => {
    await loadGrammars([file]);
    const other = '\n    case "c":\n    default:\n      drop();\n      break;';
    const lines = `${before}${SHARED}${other}${after}\n`.split("\n");
    const repository = exampleRepository({});
    const parts = ['case "a"', 'case "b"', 'case "c"'].map((from) => {
      const start = lines.findIndex((line) => line.includes(from));
      return partAt({ file, lines, start, repository }).trim();
    });
    expect(parts).toEqual([
      SHARED,
      SHARED.slice(SHARED.indexOf('case "b"')),
      other.trim(),
    ]);
  });

  it("does so without a grammar, and ends at the branch after it", () => {
    const shared = '  case "a":\n  case "b":\n    keep(3);\n    break;';
    const lines = `${shared}\n  case "c":\n    drop();`.split("\n");
    expect(definitionAt({ file: "a.dart", lines, start: 0 })).toBe(shared);
  });
});

describe("partAt in a body", () => {
  it.each([
    ["a.java", "class A {\n  ", JAVA, "@PostMapping", "\n\n  int other;\n}"],
    [
      "a.php",
      "<?php\nclass A {\n  ",
      PHP,
      "#[Route",
      "\n\n  public int $a;\n}",
    ],
    [
      "a.swift",
      "var body: some View {\n    ",
      VIEW,
      "Button(",
      '\n    Text("a")\n}',
    ],
    [
      "b.swift",
      "func say() {\n    ",
      "switch status {\n    case .late:\n        a()\n    default:\n        b()\n    }",
      "switch",
      "\n    c()\n}",
    ],
    [
      "c.swift",
      "class A {\n    ",
      '@AppStorage("limit") var limit = 10',
      "@App",
      "\n    func pay() {\n    }\n}",
    ],
    [
      "a.kt",
      "class A {\n  ",
      "@Inject lateinit var a: B",
      "@Inject",
      "\n  fun go() {\n  }\n}",
    ],
    [
      "b.kt",
      "class A {\n  ",
      "@Test\n  fun go() {\n    a()\n  }",
      "@Test",
      "\n  val b = 1\n}",
    ],
    ...["class A", "@Hilt\nclass A"].map((head) => [
      "c.kt",
      "",
      `${head}\n@Inject\n@Named(\n    "b"\n)\ninternal constructor(\n    val b: B,\n) : C() {\n  fun go() {\n    a()\n  }\n}`,
      head.slice(0, 5),
      "\n\nclass D",
    ]),
    [
      "d.kt",
      "class A {\n  ",
      "object B",
      "object",
      "\n  constructor(a: Int) {\n    b()\n  }\n}",
    ],
    ["e.kt", "", "class A", "class", "\n@Inject\nclass B constructor(b: B)"],
    [
      "a.ex",
      "defmodule A do\n  ",
      "@timeout 5_000",
      "@timeout",
      "\n  def go, do: 1\nend",
    ],
    [
      "b.ex",
      "defmodule A do\n  ",
      '@doc "Goes."\n  def go do\n    1\n  end',
      "@doc",
      "\n  def b, do: 1\nend",
    ],
    [
      "a.sql",
      "create table a (\n  ",
      "status text,",
      "status",
      "\n  note text\n);",
    ],
    ["b.sql", "insert into a values\n  ", "('a', 1),", "('a'", "\n  ('b', 2);"],
    [
      "c.sql",
      "select a from (b)\n",
      "where a > 1\nand b > 2;",
      "where",
      "\nselect 1;",
    ],
    [
      "a.py",
      "class A:\n    ",
      "# How often.\n    tries = 3",
      "# How",
      "\n\n    def go(self):\n        pass",
    ],
    [
      "b.ts",
      "app.post(\n  ",
      '"/orders",\n  requireUser,\n  async () => {\n    go(3);\n  }\n);',
      '"/orders"',
      '\napp.get("/a", b);',
    ],
    ["c.ts", "throw new Error(\n  ", '"gone"', "gone", "\n);\ngo();"],
    [
      "a.rs",
      "fn a() -> Router {\n    Router::new()\n        .route(\n            ",
      '"/a/{id}",\n            get(one).put(two),\n        )',
      '"/a/{id}"',
      '\n        .route("/b", get(b))\n}',
    ],
    [
      "d.py",
      "app.add_api_route(\n    ",
      '"/a",\n    go,\n    methods=["GET"],\n)',
      '"/a"',
      "\nb = 1",
    ],
    [
      "c.cs",
      "class A\n{\n    void Go()\n    {\n        app.MapPost(\n            ",
      '"/a",\n            () => 1);',
      '"/a"',
      "\n        b();\n    }\n}",
    ],
    ["b.py", "go(\n    ", "http.URL,", "http", "\n    other,\n)"],
    [
      "a.go",
      "func go() {\n\t",
      "// How often.\n\ttries := 3",
      "// How",
      "\n\tgo(tries)\n}",
    ],
    [
      "a.rb",
      "class A\n  ",
      "# How often.\n  TRIES = 3",
      "# How",
      "\n\n  def go\n    1\n  end\nend",
    ],
    [
      "a.tsx",
      "const a = (\n  <Button\n    ",
      "disabled={total > 100}",
      "disabled",
      "\n    onClick={pay}\n  />\n);",
    ],
    [
      "a.css",
      "@media print {\n  a {\n  }\n}\n",
      "h1 {\n  color: red;\n}",
      "h1",
      "\n.card {\n}",
    ],
    ["b.css", "", "@media print {\n  a {\n  }\n}", "@media", "\n.card {\n}"],
  ])(
    "takes no more and no less in %s",
    async (file, before, part, from, after) => {
      await loadGrammars([file]);
      const lines = `${before}${part}${after}\n`.split("\n");
      const start = lines.findIndex((line) => line.includes(from));
      const repository = exampleRepository({});
      const said = part
        .split("\n")
        .slice(part.slice(0, part.indexOf(from)).split("\n").length - 1);
      expect(partAt({ file, lines, start, repository }).trim()).toBe(
        said.join("\n").trim()
      );
    }
  );
});

it("keeps the spaces of a command, which say what it is given", () => {
  const [apart, together] = ["rm -rf a /b", "rm -rf a/b"].map((text) =>
    plain({ file: "clean.sh", text })
  );
  expect(apart).not.toBe(together);
});

const FILE = "worker/retry.py";
const DOCUMENT = "docs/rules.md";
const BEFORE = {
  [FILE]:
    "def retry(job):\n    wait(3)\n    return go(job)\n\ndef other():\n    pass\n",
  [DOCUMENT]:
    "# Rules\n\n## Retry\n\nThree times.\n\n### Why\n\nMail is slow.\n\n## Refund\n\nNever.\n",
};

/** The places to read again after files changed, when a step, a box, an arrow and a fact name code. */
function reread({
  files,
  code,
  proof,
  before = {},
  later = { code, proof },
}: {
  files: Record<string, string>;
  before?: Record<string, string> | undefined;
  code?: CodeReference | undefined;
  proof?: Proof[] | undefined;
  later?:
    | { code?: CodeReference | undefined; proof?: Proof[] | undefined }
    | undefined;
}) {
  function claims({
    said,
    changed,
  }: {
    said: { code?: CodeReference | undefined; proof?: Proof[] | undefined };
    changed: Record<string, string>;
  }) {
    return claimsOf({
      config: {
        ...EXAMPLE_CONFIG,
        codebase: undefined,
        system: {
          label: "A queue",
          nodes: {
            queue: {
              title: "Queue",
              summary: ["Holds jobs"],
              details: [],
              ...said,
            },
            worker: { title: "Worker", summary: [], details: [] },
          },
          connections: [
            { signal: "take", from: "queue", to: "worker", ...said },
          ],
          flows: [
            {
              title: "All",
              flows: [
                {
                  id: "retry",
                  title: "A job fails",
                  startedBy: "The queue",
                  steps: [{ text: "It tries again.", ...said }],
                  cases: [
                    {
                      id: "late",
                      when: "It is late",
                      after: 1,
                      steps: [{ text: "It gives up.", ...said }],
                    },
                  ],
                },
              ],
            },
          ],
          sections: [
            {
              kind: "facts",
              title: "Limits",
              facts: [{ value: "3", description: "tries", proof: said.proof }],
            },
          ],
        },
      },
      items: new Map(),
      repository: exampleRepository(changed),
    }).claims;
  }
  return claimsToReread({
    before: claims({
      said: { code, proof },
      changed: { ...BEFORE, ...before },
    }),
    after: claims({ said: later, changed: { ...BEFORE, ...files } }),
    textNow: textNowIn(exampleRepository({ ...BEFORE, ...files })),
  });
}

describe("a proof in a query that stands in a text", () => {
  const query = [
    "DELETE FROM bookings",
    "WHERE status = 'expired'",
    "AND held_until < now() - interval '90 days'",
  ].join("\n");

  it.each([
    ["a.py", 'cursor.execute(\n"""\n', '\n""",\n[now],\n)\nlater()'],
    ["b.py", 'QUERY = f"""SELECT 1;\n', '"""\nlater()'],
    ["a.ts", "const old = sql`\n", "\n`;\nlater();"],
    ["a.go", "func f() {\ndb.Exec(`\n", "`, now)\nlater()\n}"],
    ["A.java", 'class A {\n@Query("""\n', '\n""")\nvoid f();\n}'],
    ["A.cs", 'class A {\nvoid F() {\nc.Run("""\n', '\n""", x);\nG();\n}\n}'],
    ["B.cs", 'class A {\nvoid F() {\nc.Run(@"\n', '\n", x);\nG();\n}\n}'],
    ["a.rs", 'fn f() {\nquery(r#"\n', '\n"#);\nlater();\n}'],
    ["a.php", '<?php\n$old = $db->query("\n', '\n");\nlater();'],
    ["b.php", "<?php\n$old = <<<SQL\n", "\nSQL;\nlater();"],
    ["a.rb", "run <<~SQL\n", "\nSQL\nlater"],
    ["a.kt", 'q("""\n', '\n""".trimIndent())\nlater()'],
    ["a.sh", "psql <<SQL\n", "\nSQL\nlater"],
    ["b.sh", "it=1 # don't\npsql -c \"\n", '\n"\nlater'],
    ["c.sh", 'psql "$URL" -c "SELECT 1;\n', '"\nlater "a\nb"'],
    ["a.yaml", "data:\n  old.sql: |\n", "\nlast: 1"],
    [
      "b.yaml",
      "steps:\n  - run: |\n      psql <<SQL\n",
      "\n      SQL\n      later",
    ],
    [
      "c.yaml",
      'steps:\n  - run: |\n      psql -c "\n',
      '\n      "\n      later',
    ],
    ["a.vue", "<script>\nconst old = sql`\n", "\n`;\nlater();"],
    ["a.pl", 'my $old = "\n', '\n";\nlater();'],
  ])("holds the statement to its end in %s", async (file, before, after) => {
    await loadGrammars([file]);
    const indent = file.endsWith(".yaml") ? "      " : "";
    const text = `${before}${query.replace(/^/gm, indent)}${after}`;
    const lines = text.split("\n");
    const start = lines.indexOf(`${indent}DELETE FROM bookings`);
    const part = partAt({
      file,
      lines,
      start,
      repository: exampleRepository({ [file]: text }),
    });
    expect(part.split("\n")).toHaveLength(3);
    expect(part).toContain("90 days");
  });

  it.each([
    ["a.ts", "const old = sql`\n", "$" + "{shop}", "\n`;\nlater();"],
    ["b.ts", "const old = `\n", "\\`shop\\`", "\n`;\nlater();"],
    ["a.py", 'q = f"""\n', "{shop}", '\n"""\nlater()'],
    ["A.cs", 'class A {\nvoid F() {\nc.Run($"""\n', "{shop}", '\n""");\n}\n}'],
    ["a.php", '<?php\n$old = "\n', "{$db->shop}", '\n";\nlater();'],
    ["b.php", "<?php\n$old = <<<'SQL'\n", "1", "\nSQL;\nlater();"],
    ["a.rb", 'run "\n', "#{shop}", '\n"\nlater'],
  ])(
    "holds one with something put into it in %s",
    async (file, before, put, after) => {
      await loadGrammars([file]);
      const text = `${before}DELETE FROM bookings\nWHERE shop = ${put}\nAND paid = 0\nAND days > 90${after}`;
      const lines = text.split("\n");
      const repository = exampleRepository({ [file]: text });
      for (const [from, count] of [
        ["DELETE", 4],
        ["WHERE", 3],
      ] as const) {
        const start = lines.findIndex((line) => line.startsWith(from));
        const part = partAt({ file, lines, start, repository });
        expect(part.split("\n")).toHaveLength(count);
      }
    }
  );

  it.each([
    ["INSERT OR REPLACE INTO settings", ""],
    ["INSERT OR IGNORE INTO settings", ""],
    ["UPDATE orders", "BEGIN;\n"],
    ["DELETE FROM orders", "PRAGMA foreign_keys = ON;\n"],
    ["FROM Order o WHERE o.paid = 1", ""],
    ["DELETE Order o WHERE o.paid = 1", ""],
  ])("knows the start of one: %s", async (first, before) => {
    await loadGrammars(["a.ts"]);
    const text = `db.exec(\`\n${before}${first}\nSET a = 1\nVALUES (7);\nSELECT 1;\n\`);`;
    const lines = text.split("\n");
    const part = partAt({
      file: "a.ts",
      lines,
      start: lines.indexOf(first),
      repository: exampleRepository({ "a.ts": text }),
    });
    expect(part).toBe(`${first}\nSET a = 1\nVALUES (7);`);
  });

  it.each([
    [
      "a query after two dashes",
      "kubectl exec a -- psql -c \"\nDELETE FROM old\nWHERE it = 'b'\n\"",
    ],
    [
      "a text that takes a value in",
      'NOTE="Sent\nOn: $(date "+%F")\nKept: 30\n"',
    ],
    ["a program between quotes", "awk '\n{ n += $1 }\nEND { print n }\n' log"],
    [
      "a word joined from texts",
      "psql -c 'SELECT 1\nWHERE a = '\"$A\"'\nLIMIT 3'",
    ],
    ["a branch", "if a; then\nb\nelse\nc <<END\nd\nEND\nfi"],
    [
      "a command over lines that takes a text",
      "docker compose exec db \\\n  psql -v a=1 <<'SQL'\nUPDATE a\n   SET b = 1\nSQL",
    ],
    [
      "a command over lines with two queries",
      'psql "$URL" \\\n  -c "\nDELETE FROM a\n" \\\n  -c "VACUUM a" > b.csv || exit 1',
    ],
    ["a choice", "case $1 in\na) b ;;\n*)\nc ;;\nesac"],
    ["a loop", 'while read -r a; do\nb "it\'s"\ndone < c'],
  ])("holds a shell to the end of %s", async (_, part) => {
    await loadGrammars(["a.sh", "a.yaml"]);
    const after = "echo 'later'";
    const script = `echo "it's"\n${part}\n${after}`;
    const inside = script.replace(/^/gm, "          ");
    for (const [file, text] of [
      ["a.sh", script],
      ["bin/a", `#!/usr/bin/env bash\n${script}`],
      ["a.yaml", `steps:\n  - run: |\n${inside}\n  - run: later`],
      ["b.yaml", `job:\n  script:\n    - |\n${inside}\n    - later`],
    ] as const) {
      const lines = text.split("\n");
      const start = lines.findIndex(
        (line) => line.trimStart() === part.split("\n")[0]
      );
      const found = partAt({
        file,
        lines,
        start,
        repository: { root: "", files: [file], read: () => text },
      });
      expect(found.replace(/^ {10}/gm, "")).toBe(part);
    }
  });

  it.each([
    "docker run --detach \\\n  --memory 512m \\\n  shop/web",
    'psql "$URL" -c "\n  delete from a\n"',
  ])(
    "holds a command of a script between a pipeline and an `||`: %s",
    async (command) => {
      const text = `pg_dump "$URL" | gzip | aws s3 cp - "s3://a/b.gz"\n\n${command}\n\ncurl -fsS localhost/health || exit 1`;
      await loadGrammars(["a.sh"]);
      const lines = text.split("\n");
      const repository = { root: "", files: ["a.sh"], read: () => text };
      expect(partAt({ file: "a.sh", lines, start: 2, repository })).toBe(
        command
      );
      const option = partAt({ file: "a.sh", lines, start: 3, repository });
      expect(option).toBe(lines[3]);
    }
  );

  it("holds a command of an image to the end of the file it writes", () => {
    const run =
      "RUN mkdir /a && \\\n  cat > /a/b <<EOF\nport 80\n\nroot /c\nEOF";
    const lines = `FROM a\n${run}\nUSER b`.split("\n");
    expect(definitionAt({ file: "Dockerfile", lines, start: 1 })).toBe(run);
  });

  it.each([
    ["two variables", "tries=0 max=3"],
    ["variables of texts", "A=\"b c\" D=$(date) E='f' # both"],
    ["a word that its grammar takes for a command", "a[1]=2 b=3"],
  ])("holds a loop of a shell after %s", async (_, before) => {
    await loadGrammars(["a.sh"]);
    const loop = "  while a; do\n    b\n\n    sleep 5\n  done";
    const text = `run() {\n  ${before}\n${loop}\n  c\n}`;
    const lines = text.split("\n");
    const repository = { root: "", files: ["a.sh"], read: () => text };
    expect(partAt({ file: "a.sh", lines, start: 2, repository })).toBe(loop);
  });

  it.each([
    ["an action of Helm", "  start.sh: |-", "  "],
    ["a task of Ansible", "    ansible.builtin.shell: |", "      "],
    ["commands of cloud-init", "runcmd:\n  - |", "    "],
    ["a key that says nothing", ".setup: &setup\n  - |", "    "],
  ])("holds a script in YAML to its end in %s", async (_, key, indent) => {
    await loadGrammars(["a.yaml"]);
    const part = [
      `${indent}  if [ -f a ]; then`,
      "{{- if .Values.strict }}",
      `${indent}    b \\`,
      "{{- end }}",
      `${indent}      --c`,
      `${indent}  else`,
      "{% if strict %}",
      "{% endif %}",
      `${indent}    d {{ .Values.e }}`,
      `${indent}  fi`,
    ].join("\n");
    const text = `a: 1\n${key}\n${indent}  z\n${part}\n${indent}  later\nb: 1`;
    const lines = text.split("\n");
    const repository = { root: "", files: ["a.yaml"], read: () => text };
    const start = lines.indexOf(`${indent}  if [ -f a ]; then`);
    expect(partAt({ file: "a.yaml", lines, start, repository })).toBe(part);
  });

  it.each([
    ["a.conf.j2", "[global]\ncipher=aes", "\n\n[later]\na=1"],
    ["a.service.j2", "[Service]\nRestart=no", "\n[Install]\na=1"],
    [
      "a.yml.j2",
      "list:\n- a: 1\n{% if b %}\n- b: 2\n{% endif %}",
      "\nlater: 1",
    ],
    ["a.sh.j2", "if a; then\n  b\nelse\n  c\nfi", "\nlater"],
    ["project.godot", "[physics]\n\nticks=60", "\n\n[later]\na=1"],
    [
      "a.tscn",
      '[node name="A" groups=["b"]]\nspeed = 3',
      '\n\n[node name="C"]',
    ],
    ["inventories/production", "[web]\na.example", "\n\n[db]\nb.example"],
    [
      "a.exs",
      "  defp w(%{a: a}) when a < 2, do: 40\n  # The rest.\n  defp w(_), do: 20",
      "\n\n  defp x(_), do: 1",
    ],
    [
      "a.erl",
      'w(D) when D < 2 ->\n  % Not 100 %.\n  io:format("5%."); % One.\nw(_) -> 20. % Two',
      "\n\nx(_) -> 1.",
    ],
    [
      "Cargo.toml",
      '[package.metadata.deb]\nsection = "a" # [\nassets = [\n  ["b", "c"], # d\n\n  ["e", "f"]\n]',
      "\n\n# Later.\n[[bin]]\na = 1",
    ],
    ["last.toml", "[a]\nb = 1\n\nc = 2", "\n"],
    [
      "Dockerfile",
      "# The image.\n# Two lines.\nFROM a AS b\nUSER c\n\nRUN d",
      "\n\n# Next.\nFROM e",
    ],
    ["fly.toml", '# One.\n[a]\nb = "c"\n\nd = 2', "\n\n# Two.\n[e]\nf = 1"],
    ["a.service", "; One.\n[Service]\nA=1\nB=2", "\n\n[Install]\nC=3"],
    ["tox.ini", "# One.\na = 1", "\n\n[b]\nc = 1"],
    ["a.toml", "## One.\n[[a]]\nb = 1\nc = 2", "\n\n[d]\ne = 1"],
    [
      "a.yaml",
      "# One.\n# Two.\ningress:\n- from: b\n  ports:\n  - port: 1\n- from: c",
      "\negress: d",
    ],
    ["a.yaml", "# One.\nenv:\n{{- if .a }}\n  b: c\n{{- end }}", "\nd: e"],
    [
      "templates/_pod.tpl",
      "containers:\n{{- if .Values.a }}\n  - name: a\n    env: b\n{{- end }}\n  - name: c",
      "\n{{- with .Values.b }}\nvolumes: 1\n{{- end }}",
    ],
    [
      "text.yaml",
      '  a.yml: |\n{{ tpl (.Files.Get "a.yml") . | indent 4 }}',
      "\n  b.yml: |-\n{{ toYaml .Values.b | indent 4 }}",
    ],
    [
      "templates/_run.tpl",
      '    if [ -n "$A" ]; then\n        one\n    else\n        two {{ .Values.a }}\n    fi',
      "\n    three\n{{- end }}",
    ],
    [
      "templates/_case.tpl",
      'case "$A" in\none)\n    run {{ .Values.a }}\n    ;;\nesac',
      "\nthree\n{{- end }}",
    ],
    [
      "templates/_nginx.tpl",
      "location / {\n    root {{ .Values.a }};\n}",
      "\nlocation /b {\n}",
    ],
    [
      "nginx.sls",
      "nginx:\n  pkg.installed:\n    - name: nginx\n{% if a %}\n    - version: 1\n{% endif %}\n  service.running:\n    - enable: True",
      "\n\n{% for b in c %}\n{{ b }}:\n  user.present: []\n{% endfor %}",
    ],
    [
      "users.sls",
      "{% for b in c %}\n{{ b }}:\n  user.present:\n    - home: d\n{% endfor %}",
      "\nother: 1",
    ],
    [
      "compose.yml.j2",
      "services:\n{# The web server #}\n  web:\n    image: a",
      "\n{# Its nets. #}\nnetworks: {}",
    ],
    [
      "remark.yaml",
      "  containers:\n{{/*\nThe main one.\nif: only\n*/}}\n    - name: a\n      image: b",
      "\n{{- /* Later. */}}\n  volumes: []",
    ],
    ["over.yaml", "{{- /*\nOne.\n*/}}\n  a:\n    b: 1", "\n  c: 1"],
    [
      "set.yaml",
      "server:\n  a: 1\n{% set x = [\n  'b',\n] %}\n  c: 2",
      "\nother: 1",
    ],
    [
      "database.yml",
      'default:\n  a: 1\n<% if ENV["POOL"] %>\n  pool: 5\n<% end %>',
      "\n\ntest:\n  b: 1",
    ],
    [
      "range.yaml",
      "  ports:\n  {{- range $a, $b := .c }}\n    - name: {{ $a }}\n  {{- end }}",
      "\n  {{- with .d }}\n  d: 1\n  {{- end }}",
    ],
    [
      "if.yaml",
      "  volumes:\n  - name: a\n  {{- if .b }}\n  - name: b\n  {{- end }}",
      "\n{{- end }}",
    ],
    [
      "value.yaml",
      "  resources:\n  {{- toYaml .a | nindent 12 }}",
      "\n  {{- if .b }}\n  b: 1",
    ],
    ["beside.yaml", "  name: a", '\n  {{- include "labels" . | nindent 2 }}'],
    [
      "else.yaml",
      "  image: a",
      "\n  {{- else }}\n  image: b\n  {{- end }}\n  c: 1",
    ],
    [
      "text.yaml",
      "  app.conf: |\n    a\n  {{- if .b }}\n    b\n  {{- end }}",
      "\n  other: 1",
    ],
    ["a.tsx", "{/* One. */}\n{b > 1 ? (\n  <C d={2} />\n) : null}", "\n<E />"],
    ["a.clj", ";; One.\n(defn a []\n  (b 1))", "\n(def c 1)"],
    [
      "a.html.erb",
      "<%# One. %>\n<% if a %>\n<p>b</p>\n<% end %>",
      "\n<p>c</p>",
    ],
    ["Dockerfile", "RUN a && \\\nb && \\\nc", "\nRUN d"],
    [
      "mise.toml",
      "[tasks.a]\nrun = '''\nif [ $# -ne 1 ]; then # [\n[b]\nfi\n'''\nc = \"[\"",
      "\n\n[tasks.d]\nrun = 1",
    ],
    [
      "b.tscn",
      '[node name="A"]\ntext = "One [b]\n[color=#ff0000]Two[/color] [\n[c]"\nd = 1',
      '\n\n[node name="C"]',
    ],
    ["a.hs", "w :: Int -> Int\nw 0 = 1\nw n =\n  2", "\n\nx = 3"],
  ])("holds all that belongs together in %s", async (file, part, after) => {
    await loadGrammars([file]);
    const text = `${part}${after}\n`;
    const repository = { root: "", files: [file], read: () => text };
    expect(
      partAt({ file, lines: text.split("\n"), start: 0, repository })
    ).toBe(part);
  });

  it("ends a comment over the end of a block where it ends", () => {
    const text = "if (a) {\n  b();\n  // One.\n} else {\n  c();\n}\n";
    const repository = { root: "", files: ["a.ts"], read: () => text };
    const lines = text.split("\n");
    expect(partAt({ file: "a.ts", lines, start: 2, repository })).toBe(
      "  // One."
    );
  });

  it("holds a table after a text that opens a bracket", () => {
    const part = "[tasks.b]\nrun = 1\nkeep = 14";
    const text = `[tasks.a]\nrun = """\n[ $# -gt 0 ] # [\n"""\n\n${part}\n\n[c]\n`;
    const repository = { root: "", files: ["mise.toml"], read: () => text };
    const lines = text.split("\n");
    expect(partAt({ file: "mise.toml", lines, start: 5, repository })).toBe(
      part
    );
  });

  it("holds a key of a step beside its script, and that script to its end", async () => {
    await loadGrammars(["a.yaml"]);
    const env = "    env:\n      A: 1\n\n      B: 2";
    const chain = "      const a = b\n        .c()\n        .d();";
    const text = `steps:\n  - script: |\n${chain}\n      e();\n${env}\n  - run: a`;
    const lines = text.split("\n");
    const repository = { root: "", files: ["a.yaml"], read: () => text };
    const partOf = (start: number) =>
      partAt({ file: "a.yaml", lines, start, repository });
    expect(partOf(lines.indexOf("    env:"))).toBe(env);
    expect(partOf(2)).toBe(chain);
    expect(partOf(5)).toBe("      e();");
  });

  it("holds a section of settings in a ConfigMap", () => {
    const part = "    [a]\n    b=1\n    c=2";
    const text = `data:\n  app.ini: |\n${part}\n\n    [d]\n    e=1\nf: 1`;
    const lines = text.split("\n");
    const repository = { root: "", files: ["a.yaml"], read: () => text };
    expect(partAt({ file: "a.yaml", lines, start: 2, repository })).toBe(part);
  });

  it("holds a script of PowerShell, and one line of a folded text, in YAML", async () => {
    await loadGrammars(["a.yaml"]);
    const text = [
      "steps:",
      "  - pwsh: |",
      "      if (Test-Path a) {",
      "        b",
      "      } else {",
      "        c",
      "      }",
      "      d",
      "  - run: >",
      "      docker build",
      "      --tag a",
      "      .",
      "",
      "      docker push",
      "  - ansible.builtin.command: >",
      "      docker run;",
      "      docker rm",
      "      a",
    ].join("\n");
    const lines = text.split("\n");
    const repository = { root: "", files: ["a.yaml"], read: () => text };
    function lengthAt(start: number): number {
      const part = partAt({ file: "a.yaml", lines, start, repository });
      return part.split("\n").length;
    }
    expect(lengthAt(2)).toBe(5);
    expect(lengthAt(9)).toBe(3);
    expect(lengthAt(13)).toBe(1);
    // A `;` ends a command as a line does.
    expect(lengthAt(15)).toBe(1);
    expect(lengthAt(16)).toBe(2);
  });

  it("holds a branch of a shell where its grammar stops reading", async () => {
    await loadGrammars(["a.sh"]);
    const branch =
      '  if ! owns "$FILE"; then\n    fail "no"\n  else\n    go\n  fi';
    const text = `a() {\n  local FILE="\${2##"$ROOT"}"\n${branch}\n}\nb() {\n  c\n}`;
    const lines = text.split("\n");
    const repository = { root: "", files: ["a.sh"], read: () => text };
    const found = partAt({ file: "a.sh", lines, start: 2, repository });
    // The line that closes it can be left out.
    expect(branch).toContain(found);
    expect(found).toContain("    go");
  });

  it("holds a command of a shell to where its quotes close", () => {
    const text =
      "awk '\n/late/ { n += 1 }\nEND { print n }\n' log\necho \"it's\"\nlater";
    const lines = text.split("\n");
    function lengthAt(start: number): number {
      return definitionAt({ file: "a.sh", lines, start }).split("\n").length;
    }
    expect(lengthAt(0)).toBe(4);
    expect(lengthAt(1)).toBe(1);
    expect(lengthAt(4)).toBe(1);
  });

  it("takes no sentence for a query, and no second statement for the first", async () => {
    await loadGrammars(["a.py"]);
    const text = [
      'HELP = """',
      "Select those from a shop.",
      "Or none.",
      '"""',
      'QUERY = """',
      "select a",
      "from b;",
      "select c from d;",
      '"""',
      'PROMPT = """',
      "never guess",
      "answer in words",
      '"""',
    ].join("\n");
    function lengthAt(start: number): number {
      return partAt({
        file: "a.py",
        lines: text.split("\n"),
        start,
        repository: exampleRepository({ "a.py": text }),
      }).split("\n").length;
    }
    expect(lengthAt(1)).toBe(1);
    expect(lengthAt(5)).toBe(2);
    expect(lengthAt(10)).toBe(1);
  });
});

describe("claims", () => {
  const from = "def retry";
  const proof = [{ file: FILE, from }];
  const changed = { [FILE]: BEFORE[FILE].replace("wait(3)", "wait(4)") };

  it("names each sentence whose definition changed further down than its first line", () => {
    const places = reread({ files: changed, proof });
    expect(places.map(({ place, address }) => [place, address])).toEqual([
      ["A job fails, step 1", "#flow/retry:1"],
      ["A job fails: It is late, step 2", "#flow/retry/late:2"],
      ["The box Queue", undefined],
      ["The arrow from Queue to Worker", undefined],
      ["Limits", undefined],
    ]);
    expect(new Set(places.flatMap(({ because }) => because))).toEqual(
      new Set([FILE])
    );
    expect(reread({ files: changed, code: { file: FILE, from } })).toHaveLength(
      4
    );
  });

  it("says nothing of a change beside the definition, of one it moved with, or of its layout", () => {
    const beside = BEFORE[FILE].replace("pass", "go()");
    const moved = `import time\n\n${BEFORE[FILE]}`;
    const laidOut = BEFORE[FILE].replace(
      "def retry(job):",
      "def retry(\n    job,\n):"
    );
    for (const text of [beside, moved, laidOut]) {
      expect(reread({ files: { [FILE]: text }, proof })).toEqual([]);
    }
  });

  it("finds a line that a formatter lined up again", () => {
    const go = "const (\n\tmost = 6\n)";
    const lined = "const (\n\tmost   = 6\n\tlonger = 1\n)";
    const before = { "a.go": go };
    const proof = [{ file: "a.go", from: "most = " }];
    expect(reread({ files: { "a.go": lined }, before, proof })).toEqual([]);
    const other = { "a.go": lined.replace("6", "7") };
    expect(reread({ files: other, before, proof })).toHaveLength(5);
  });

  it("sees a line of Python that moved further in or out, and not one laid out anew", () => {
    const [before, laidOut, moved] = [
      "def go(a):\n    for b in a:\n        ask(b)\n        mail(a)\n",
      "def go(\n  a,\n):\n  for b in a:\n    ask(\n  b)\n\n    mail(a)\n",
      "def go(a):\n    for b in a:\n        ask(b)\n    mail(a)\n",
    ].map((text) => ({ "a.py": text }));
    const proof = [{ file: "a.py", from: "def go(" }];
    expect(reread({ files: laidOut ?? {}, before, proof })).toEqual([]);
    expect(reread({ files: moved ?? {}, before, proof })).toHaveLength(5);
  });

  it("takes what the parts, arrows and messages of a diagram say of their code", () => {
    const code = { file: "a.ts", from: "wait(" };
    const graph: Diagram = {
      kind: "graph",
      label: "A loan",
      nodes: {
        held: { title: "Held", details: ["For two days."], code },
        free: { title: "Free", code },
      },
      arrows: [{ from: "held", to: "free", text: "two days pass", code }],
    };
    const sequence: Diagram = {
      kind: "sequence",
      label: "A bid",
      actors: { room: { title: "Room" }, user: { title: "User" } },
      messages: [{ from: "room", to: "user", text: "two more", code }],
    };
    function claimsWith(text: string) {
      return claimsOf({
        config: {
          ...EXAMPLE_CONFIG,
          system: undefined,
          codebase: {
            sections: [graph, sequence].map((diagram) => ({
              kind: "diagram",
              id: diagram.kind,
              title: diagram.label,
              diagram,
            })),
          },
        },
        items: new Map(),
        repository: exampleRepository({ "a.ts": text }),
      }).claims;
    }
    const again = claimsToReread({
      before: claimsWith("wait(2);"),
      after: claimsWith("wait(4);"),
      textNow: () => undefined,
    });
    expect(again.map(({ place, text }) => `${place}: ${text}`)).toEqual([
      "A loan: Held: For two days.",
      "A loan: the part: Free",
      "A loan: the arrow from Held to Free: two days pass",
      "A bid: message 1, from Room to User: two more",
    ]);
  });

  it("asks no code of a person", () => {
    const box = { title: "", summary: [], details: [], x: 0, y: 0 };
    const { claims } = claimsOf({
      config: {
        ...EXAMPLE_CONFIG,
        codebase: undefined,
        system: {
          label: "A shop",
          connections: [],
          flows: [],
          nodes: {
            user: { ...box, kind: "person" },
            site: { ...box, kind: "app" },
          },
        },
      },
      items: new Map(),
      repository: exampleRepository({}),
    });
    expect(claims.map(({ id, needsProof }) => [id, needsProof])).toEqual([
      ["box user", false],
      ["box site", true],
    ]);
  });

  it("tells two facts of the same words apart by their values", () => {
    function claimsWith(text: string) {
      return claimsOf({
        config: {
          ...EXAMPLE_CONFIG,
          system: undefined,
          codebase: {
            sections: [
              {
                kind: "facts",
                title: "Limits",
                facts: ["a", "b"].map((name) => ({
                  value: name,
                  description: "tries",
                  proof: [{ file: `${name}.ts` }],
                })),
              },
            ],
          },
        },
        items: new Map(),
        repository: exampleRepository({ "a.ts": text, "b.ts": "go();" }),
      }).claims;
    }
    const again = claimsToReread({
      before: claimsWith("one();"),
      after: claimsWith("two();"),
      textNow: () => undefined,
    });
    expect(again.map(({ because }) => because)).toEqual([["a.ts"]]);
  });

  it("takes the decorators above a definition for a part of it", () => {
    const before = {
      "a.ts": "class A {\n  @Retry(3)\n  go() {\n    b();\n  }\n}",
    };
    const files = { "a.ts": before["a.ts"].replace("3", "4") };
    const proof = [{ file: "./a.ts", from: "go() {" }];
    expect(reread({ files, before, proof })).toHaveLength(5);
  });

  it.each([
    ["a.scala", "def go() =\n  if a > 0 then\n    b()\n    c()\n  d()\n", 5],
    ["a.scala", "def go() = {\n  if (a) {\n    b()\n    c()\n  }\n}\n", 0],
  ])("tells what a line further in says, in %s", (file, text, count) => {
    const files = { [file]: text.replace("    c()", "  c()") };
    const proof = [{ file, from: "def go()" }];
    expect(reread({ files, before: { [file]: text }, proof })).toHaveLength(
      count
    );
  });

  it.each([
    "User[]",
    "{ id: string; go: () => void }[]",
    "Array<Pick<User, 'id'>>",
    "User",
  ])("takes all of a query typed %s", async (type) => {
    await loadGrammars(["a.ts"]);
    const text = `export async function all(id: string) {\n  const rows = await sql<${type}>\`\nSELECT *\nFROM users\nWHERE id = \${id}\n  \`;\n  return rows;\n}\n\nconst other = 1;\n`;
    const proof = [{ file: "a.ts", from: "const rows" }];
    const before = { "a.ts": text };
    const inQuery = { "a.ts": text.replace("WHERE id", "WHERE no") };
    expect(reread({ files: inQuery, before, proof })).toHaveLength(5);
    const after = { "a.ts": text.replace("return rows", "return []") };
    expect(reread({ files: after, before, proof })).toEqual([]);
  });

  it("ends an item of a YAML list that starts with a key before the next item", () => {
    const text =
      'rules:\n  - apiGroups:\n      - ""\n    resources: ["pods"]\n  - apiGroups:\n      - ""\n    resources: ["secrets"]\n---\nother: 1\n';
    const before = { "role.yaml": text };
    const proof = [{ file: "role.yaml", from: "rules:" }];
    const files = { "role.yaml": text.replace("secrets", "nodes") };
    expect(reread({ files, before, proof })).toHaveLength(5);
    const first = text.replace("  - apiGroups:", "  - apiGroups: # Pods.");
    const ofFirst = [{ file: "role.yaml", from: "- apiGroups: # Pods." }];
    const afterFirst = (value: string, by: string) =>
      reread({
        files: { "role.yaml": first.replace(value, by) },
        before: { "role.yaml": first },
        proof: ofFirst,
      });
    expect(afterFirst("secrets", "nodes")).toEqual([]);
    expect(afterFirst("pods", "nodes")).toHaveLength(5);
  });

  it("takes all of a long decorator, with a template in it", () => {
    const rows = Array.from({ length: 200 }, (_, row) => `      <p>${row}</p>`);
    const text = `@Component({\n  template: \`\n    @if (count() < 1000) {\n${rows.join("\n")}\n    }\n  \`,\n})\nexport class A {}\n`;
    const files = { "a.ts": text.replace("1000", "2000") };
    const proof = [{ file: "a.ts", from: "export class A" }];
    expect(reread({ files, before: { "a.ts": text }, proof })).toHaveLength(5);
  });

  it.each([
    [
      "a.py",
      "@app.task(\n    bind=True,\n    tries=3,\n)\ndef go(a):\n    b()\n",
    ],
    ["a.py", "@app.task(tries=3)\n# Slow.\n@login\ndef go(a):\n    b()\n"],
    [
      "A.java",
      "class A {\n  @Retry(\n    tries = 3\n  )\n  void go(int a) {\n  }\n}\n",
    ],
    ["a.rs", "#[retry(\n    tries = 3\n)]\nfn go(a: u32) {}\n"],
    ["a.go", "package a\n\n//go:embed 3.sql\nvar go(a string)\n"],
    [
      "a.go",
      "package a\n\n// Gets one.\n//\n//encore:api auth path=/3/:id\nfunc go(a string) {}\n",
    ],
    [
      "a.go",
      "package a\n\n// How long.\n// +kubebuilder:validation:Maximum=3\n// +optional\nfunc go(a string) {}\n",
    ],
  ])("takes one over several lines too, in %s", async (file, text) => {
    await loadGrammars([file]);
    const proof = [
      { file, from: "go(a" },
      { file, from: "go(int a" },
    ].filter(({ from }) => text.includes(from));
    const files = { [file]: text.replace("3", "4") };
    expect(reread({ files, before: { [file]: text }, proof })).toHaveLength(5);
  });

  it.each([
    [
      "a.cs",
      "class A\n{\n    [HttpPost]\n    public async Task<Order> Post(Order a)\n    {\n        return a.Total > 3;\n    }\n\n    int other = 1;\n}\n",
      "Post(",
    ],
    [
      "a.php",
      "<?php\nclass A {\n  #[Route('/a')]\n  public function post(int $a): bool\n  {\n    return $a > 3;\n  }\n\n  private int $other = 1;\n}\n",
      "function post",
    ],
    [
      "a.java",
      'class A {\n  @Bean\n  Chain chain(Http a) {\n    return a.matches("3");\n  }\n\n  int other = 1;\n}\n',
      "chain(Http",
    ],
    [
      "a.c",
      "static int\npay(int a)\n{\n  return a > 3;\n}\n\nint other = 1;\n",
      "pay(int",
    ],
    [
      "a.c",
      "static PyObject *\npay(PyObject *self, int a)\n{\n  return a > 3 ? self : NULL;\n}\n\nint other = 1;\n",
      "pay(PyObject",
    ],
    [
      "a.c",
      'static const char *const\nnames[] = {\n  "3",\n};\n\nint other = 1;\n',
      "names[]",
    ],
    [
      "a.c",
      "static char **\npay(int a);\n\nstatic char **\npay_all(int a)\n{\n  return a > 3 ? all : NULL;\n}\n\nint other = 1;\n",
      "pay_all(",
    ],
    [
      "a.cpp",
      "const std::string &\nOrder::name(int a) const\n{\n  return names[a + 3];\n}\n\nint other = 1;\n",
      "Order::name",
    ],
    [
      "a.cpp",
      "Order &\nOrder::operator=(const Order &a)\n{\n  total = a.total + 3;\n  return *this;\n}\n\nint other = 1;\n",
      "Order::operator=",
    ],
    [
      "a.cpp",
      'TEST(A, B) {\n  EXPECT_DEATH(T x(1), "");\n}\n\nTEST(A, C) {\n  EXPECT_EQ(pay(1), 3);\n}\n\nint other = 1;\n',
      "TEST(A, C)",
    ],
    [
      "a.ts",
      "class A {\n  @Input()\n  columns = {\n    a: 3,\n  };\n\n  other = 1;\n}\n",
      "columns",
    ],
  ])(
    "takes all of one that has an attribute or a type above it, in %s",
    async (file, text, from) => {
      await loadGrammars([file]);
      const before = { [file]: text };
      const proof = [{ file, from }];
      const files = { [file]: text.replace("3", "4") };
      expect(reread({ files, before, proof })).toHaveLength(5);
      const beside = { [file]: text.replace("other = 1", "other = 2") };
      expect(reread({ files: beside, before, proof })).toEqual([]);
    }
  );

  it("takes a decorated line above for the neighbour it is", () => {
    const text =
      "class A {\n  @IsString() name: string;\n  @Max(10) amount: number;\n}\n";
    const proof = [{ file: "a.ts", from: "amount" }];
    const files = { "a.ts": text.replace("name:", "name?:") };
    expect(reread({ files, before: { "a.ts": text }, proof })).toEqual([]);
  });

  it.each([
    ["a.rb", "QUERY =", "QUERY = <<~SQL\n  select 3\nSQL\nOTHER = 1\n"],
    [
      "a.tf",
      "resource",
      'resource "a" "b" {\n  policy = <<EOF\n{ "a": 1 }\nEOF\n  max = 3\n}\n',
    ],
    ["a.sh", "go()", "go() {\n  cat << EOF\nhello\nEOF\n  sleep 3\n}\n"],
  ])("goes on after a text at the edge, in %s", async (file, from, text) => {
    await loadGrammars([file]);
    const before = { [file]: text };
    const proof = [{ file, from }];
    const files = { [file]: text.replace("3", "4") };
    expect(reread({ files, before, proof })).toHaveLength(5);
    const beside = { [file]: `${text}more = 5\n` };
    expect(reread({ files: beside, before, proof })).toEqual([]);
  });

  it.each([
    [
      "a.ts",
      "const go = db.from(a).where(b);\n",
      "const go = db\n  .from(a)\n  .where(b);\n",
    ],
    ["a.ts", "type go = 'a' | 'b';\n", 'type go =\n  | "a"\n  | "b"\n'],
    [
      "a.tsx",
      "const go = () => <b>Hi, you</b>;\n",
      "const go = () => (\n  <b>Hi, you</b>\n);\n",
    ],
    [
      "a.ts",
      "const go = async () => { await b(); c(); };\n",
      "const go = async () => {\n  await b();\n  c();\n};\n",
    ],
    ["a.py", "go = a.b(1).c(2)\n", "go = (\n    a.b(1)\n    .c(2)\n)\n"],
    [
      "a.py",
      "def go():\n    if a and b:\n        c()\n",
      "def go():\n    if (\n        a\n        and b\n    ):\n        c()\n",
    ],
    [
      "a.go",
      "package a\n\nfunc go() int { return a*b }\n",
      "package a\n\nfunc go() int { return a * b }\n",
    ],
  ])(
    "sees no change where a formatter laid it out anew: %s %s",
    async (file, text, laidOut) => {
      await loadGrammars([file]);
      const from =
        /^.*\bgo\b/m.exec(laidOut)?.[0].replace(/^.*?(?=\S+$)/, "") ?? "";
      const proof = [{ file, from: text.includes(from) ? from : "go" }];
      const before = { [file]: text };
      expect(reread({ files: { [file]: laidOut }, before, proof })).toEqual([]);
      const other = { [file]: laidOut.replace(/\bb\b/, "x") };
      expect(reread({ files: other, before, proof })).toHaveLength(5);
    }
  );

  it.each([
    ["a.ts", "return a && b || c;", "return a && (b || c);"],
    ["a.ts", "return a === b || c;", "return a === (b || c);"],
    ["a.ts", 'return a.join(", ");', 'return a.join(",");'],
    ["a.ts", "a = 'Bearer ' + b;", "a = 'Bearer' + b;"],
    ["a.go", "return a && b || c", "return a && (b || c)"],
    ["a.py", "return not a or b", "return not (a or b)"],
    ["a.py", "return (a,)", "return (a)"],
    ["a.rs", "a(b)", "a(b);"],
    ["a.sh", "echo '$A'", 'echo "$A"'],
    ["a.yaml", "note: see (a\n  - b\n    - c", "note: see (a\n  - b\n  - c"],
  ])("sees what no formatter does, in %s: %s", (file, text, changed) => {
    expect(plain({ file, text })).not.toBe(plain({ file, text: changed }));
  });

  it("tells by its look what code without a file is written in", () => {
    const python = "for a in b:\n    c(a)\n    d(a)";
    expect(plain({ text: python })).not.toBe(
      plain({ text: "for a in b:\n    c(a)\nd(a)" })
    );
    expect(plain({ text: "const a = () => {\n  b('c');\n};" })).toBe(
      plain({ text: 'const a = () => { b("c") }' })
    );
  });

  it.each([
    "CREATE PROCEDURE a @b int AS\nSET NOCOUNT ON;\nINSERT INTO c SELECT 1;\nDELETE FROM d;",
    "CREATE PROC a AS\nIF 1 = 1 BEGIN\n  SELECT 1;\nEND;\nDELETE FROM d;",
  ])("takes a routine of SQL Server up to its go", (text) => {
    expect(linesOfStatement(`${text}\nGO\nSELECT 2;\nGO`)).toBe(
      text.split("\n").length
    );
  });

  it.each([
    [
      "a function of Postgres, whatever address comes later",
      "create function a() returns trigger as $$\nbegin\n  return new;\nend;\n$$ language plpgsql;",
      "create policy b on c using (d like '%@shop.com');",
    ],
    [
      "a trigger of Postgres, before a block",
      "create trigger a after insert on b\n  execute procedure c();",
      "do $$\nbegin\n  perform 1;\nend $$;",
    ],
    [
      "a procedure of MySQL with a delimiter of its own",
      "CREATE PROCEDURE a()\nBEGIN\n  SELECT 1;\nEND //",
      "CREATE PROCEDURE b()\nBEGIN\n  SELECT 2;\nEND //",
    ],
  ])("ends %s", (_, text, rest) => {
    expect(linesOfStatement(`${text}\n\n${rest}\n`)).toBe(
      text.split("\n").length
    );
  });

  it.each([
    [
      "an object of a list, in Terraform",
      "main.tf",
      '    { name = "RETRIES", value = "3" },',
      '    { name = "LOG_LEVEL", value = "info" },',
    ],
    [
      "an object of a list, in JSON",
      "plans.json",
      '  { "id": "free", "price": 0 },',
      '  { "id": "team", "price": 9 }',
    ],
    [
      "a line before a when, in Kotlin",
      "Orders.kt",
      "    val order = repo.find(id)",
      "    when (order.status) {\n        PAID -> send()\n    }",
    ],
    [
      "a custom property, in CSS",
      "a.css",
      "  --color-brand: #1f6b45;",
      "  --color-sky: #abc;",
    ],
    ["a text with an open bracket", "a.txt", "See JsonPatch([", "More of it."],
  ])("takes nothing after %s", (_, file, line, rest) => {
    expect(
      definitionAt({ file, lines: [line, ...rest.split("\n")], start: 0 })
    ).toBe(line);
  });

  it("calls it no change when another comes after the last of a list", () => {
    const proof = [{ file: "limits.json", from: '"most"' }];
    const before = { "limits.json": '{\n  "most": 30\n}' };
    const another = { "limits.json": '{\n  "most": 30,\n  "least": 1\n}' };
    const other = { "limits.json": '{\n  "most": 40\n}' };
    expect(reread({ files: another, before, proof })).toEqual([]);
    expect(reread({ files: other, before, proof })).not.toEqual([]);
  });

  it("holds a sentence to all of a file that is named without a line", () => {
    const files = { [FILE]: BEFORE[FILE].replace("pass", "go()") };
    expect(reread({ files, proof: [{ file: FILE }] })).toHaveLength(5);
  });

  it("holds a sentence to a section of a document, with the ones under it", () => {
    const section = [{ file: DOCUMENT, from: "## Retry" }];
    const why = BEFORE[DOCUMENT].replace("slow", "fast");
    const refund = BEFORE[DOCUMENT].replace("Never", "Always");
    expect(reread({ files: { [DOCUMENT]: why }, proof: section })).not.toEqual(
      []
    );
    expect(reread({ files: { [DOCUMENT]: refund }, proof: section })).toEqual(
      []
    );
  });

  it("knows a definition whose first line changed, and code that is only shown further", () => {
    const files = {
      [FILE]: BEFORE[FILE].replace("def retry(job)", "def again(job)"),
    };
    const later = { proof: [{ file: FILE, from: "def again" }] };
    expect(reread({ files, proof, later })).not.toEqual([]);
    expect(
      reread({
        files: {},
        code: { file: FILE, from, lines: 2 },
        later: { code: { file: FILE, from, lines: 6 } },
      })
    ).toEqual([]);
  });

  it.each([
    ["changed, with one more line shown", "fee = total * 5", 4, 4],
    ["stayed, with one more line shown", "fee = total * 2", 4, 0],
    ["stayed, with one line less shown", "fee = total * 2", 2, 0],
    ["changed, with one line less shown", "fee = total * 5", 2, 4],
    [
      "changed at its end alone, with one more line shown",
      "fee = total * 25",
      4,
      4,
    ],
    ["went, with one line less shown", undefined, 2, 4],
  ])("knows shown code that %s", (_, fee, lines, named) => {
    function pay(line: string | undefined) {
      const body = ["total = add(order)", "log(order)", line, "charge(total)"];
      return { "pay.py": body.filter((each) => each !== undefined).join("\n") };
    }
    const code = { file: "pay.py", from: "total = add", lines: 3 };
    expect(
      reread({
        before: pay("fee = total * 2"),
        files: pay(fee),
        code,
        later: { code: { ...code, lines } },
      })
    ).toHaveLength(named);
  });

  it("follows code to another file, where it changed too", () => {
    const MOVED = "queue/retry.py";
    for (const line of [from, undefined]) {
      const before = [{ file: FILE, from: line }];
      const later = { proof: [{ file: MOVED, from: line }] };
      const as = (text: string) => ({
        files: { [FILE]: "", [MOVED]: text },
        later,
      });
      expect(reread({ ...as(BEFORE[FILE]), proof: before })).toEqual([]);
      expect(reread({ ...as(changed[FILE]), proof: before })).toHaveLength(5);
    }
  });

  it("holds what is said of a thing of a catalog to the code its source gives", () => {
    function claims(text: string | undefined) {
      return claimsOf({
        config: {
          ...EXAMPLE_CONFIG,
          system: undefined,
          codebase: {
            sections: [
              {
                kind: "catalog",
                id: "jobs",
                noun: "job",
                title: "Jobs",
                source: { find: () => [] },
                descriptions: { mail: "Sends it three times." },
                show: { as: "table", columns: ["Job", "What it does"] },
              },
            ],
          },
        },
        items: new Map([["jobs", [{ name: "mail", text }]]]),
        repository: exampleRepository({}),
      }).claims;
    }
    expect(
      listedClaims(
        claimsToReread({
          before: claims("tries: 3"),
          after: claims("tries: 4"),
          textNow: () => undefined,
        })
      )
    ).toEqual([
      {
        place: "Jobs",
        address: undefined,
        text: "Sends it three times.",
        because: ["mail"],
      },
    ]);
    expect(claims(undefined)).toEqual([]);
  });

  it("fails on a proof that is gone, with where it was named", () => {
    const { problems } = claimsOf({
      config: {
        ...EXAMPLE_CONFIG,
        system: undefined,
        codebase: {
          sections: [
            {
              kind: "facts",
              title: "Limits",
              facts: [
                {
                  value: "3",
                  description: "tries",
                  proof: [{ file: "gone.py" }, { file: FILE, from: "def no" }],
                },
              ],
            },
          ],
        },
      },
      items: new Map(),
      repository: exampleRepository(BEFORE),
    });
    expect(problems).toEqual([
      "Limits is borne out by gone.py, which is gone, or which git ignores.",
      `Limits is borne out by a line of ${FILE} that is gone: "def no"`,
    ]);
  });
});

it("tells one emoji in a text from another", () => {
  const [party, ball] = ["🎉", "🎊"].map((sign) =>
    plain({ file: "a.ts", text: `say("Done ${sign}");` })
  );
  expect(party).not.toBe(ball);
});
