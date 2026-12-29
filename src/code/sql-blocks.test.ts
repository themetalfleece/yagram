import { expect, it } from "vitest";
import { partAt } from "./definitions.ts";

/** The last line of what starts at the line that has these words. */
function lastLine({
  file = "a.sql",
  from,
  text,
}: {
  file?: string;
  from: string;
  text: string;
}): string | undefined {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.includes(from));
  const repository = { root: "", files: [file], read: () => text };
  return partAt({ file, lines, start, repository }).split("\n").at(-1)?.trim();
}

const PROCEDURE = `CREATE OR REPLACE PROCEDURE close_month(p_month DATE) IS
  PROCEDURE log_it(p_text VARCHAR2) IS
  BEGIN
    INSERT INTO logs (text) VALUES (p_text);
  END log_it;
BEGIN
  log_it('start');
  DELETE FROM carts WHERE created_at < p_month - 90;
END close_month;
/
DROP TABLE x;`;

const PACKAGE = `CREATE OR REPLACE PACKAGE BODY orders
AS
  c_days CONSTANT NUMBER := 90;
  PROCEDURE one IS
  BEGIN
    IF c_days > 3 THEN NULL; END IF;
  END one;
BEGIN
  g_ready := TRUE;
END orders;
/
CREATE TABLE x (a NUMBER);`;

const TRIGGER = `CREATE OR REPLACE TRIGGER t_orders
FOR UPDATE ON orders
COMPOUND TRIGGER
BEFORE STATEMENT IS
BEGIN
  g := 0;
END BEFORE STATEMENT;
AFTER EACH ROW IS
BEGIN
  g := g + 1;
END AFTER EACH ROW;
END t_orders;
/`;

const FORMATTED = `create function remind() returns void as $$
BEGIN
    FOR r IN
    SELECT
        id
    FROM
        orders
    ORDER BY
        id LOOP
            PERFORM
                send_reminder (r.email);
            IF r.id > 3 THEN
                sent := sent + 1;
            END IF;
        END LOOP;
    RETURN;
END;
$$ language plpgsql;`;

const CONDITION = `BEGIN
IF CASE WHEN a THEN 1 ELSE 2 END = 2 THEN
x := 1;
ELSIF "end" = 'end if' THEN
x := 2;
END IF;
y := 3;
END;`;

const REPEAT = `CREATE PROCEDURE send()
BEGIN
  send_loop: REPEAT
    CALL send_batch();
    SET tries = tries + 1;
  UNTIL tries >= 5
  END REPEAT;
  SET done = 1;
END`;

const UPSERT = `CREATE PROCEDURE dbo.Save @Id INT AS
	SET NOCOUNT ON
	IF EXISTS (SELECT 1 FROM Orders WHERE Id = @Id)
		UPDATE Orders SET Tries = 1 WHERE Id = @Id;
	ELSE
	BEGIN
		INSERT INTO Orders (Id) VALUES (@Id);
		INSERT INTO Logs (Id) VALUES (@Id);
	END
	SELECT 1;`;

const LABELS = `create function streaks() returns void as $$
<<main>>
DECLARE
  n int := 0;
BEGIN
  <<players>>
  FOR p IN SELECT * FROM players LOOP
    IF p.a THEN
      n := 1;
    END IF;
  END LOOP players;
  <<batches>>
  LOOP
    n := n + 1;
    EXIT batches WHEN n > 3;
  END LOOP batches;
END main;
$$ language plpgsql;`;

const REMARKED = `create function close() returns void as $$
begin
  FOR o IN
    SELECT id FROM orders
  LOOP
    BEGIN
      -- One bad order must not stop the others, which are charged all the same
      PERFORM charge(o.id);
      EXIT WHEN o.end > 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'order %', o.id;
    END;
    PERFORM notify(o.id);
  END LOOP;
  RETURN;
end;
$$ language plpgsql;`;

const WHILE = `SET NOCOUNT ON
	WHILE 1 = 1
	BEGIN;
		SET @x = 3;
		DELETE FROM a;
	END;
	SELECT 1;`;

it.each([
  ["a procedure past those it declares", PROCEDURE, "END close_month;"],
  ["a package past its routines", PACKAGE, "END orders;"],
  ["a compound trigger past its sections", TRIGGER, "END t_orders;"],
])("takes %s", (_, text, end) => {
  expect(lastLine({ from: "CREATE OR REPLACE", text })).toBe(end);
});

it.each([
  [
    "a loop whose query stands as far out",
    { text: FORMATTED, from: "FOR r IN" },
    "END LOOP;",
  ],
  [
    "a condition with a case in it",
    { text: CONDITION, from: "IF CASE" },
    "END IF;",
  ],
  [
    "what a loop repeats until",
    { text: REPEAT, from: "REPEAT" },
    "END REPEAT;",
  ],
  [
    "the other branch of SQL Server",
    { text: UPSERT, from: "IF EXISTS" },
    "END",
  ],
  [
    "the loop under a label",
    { text: LABELS, from: "<<players>>" },
    "END LOOP players;",
  ],
  [
    "a bare loop under one",
    { text: LABELS, from: "<<batches>>" },
    "END LOOP batches;",
  ],
  [
    "the block under one, with what it declares",
    { text: LABELS, from: "<<main>>" },
    "END main;",
  ],
  [
    "a loop past a block that starts with a remark",
    { text: REMARKED, from: "FOR o IN" },
    "END LOOP;",
  ],
  ["a begin with a semicolon", { text: WHILE, from: "WHILE" }, "END;"],
])("takes %s", (_, part, end) => {
  expect(lastLine(part)).toBe(end);
});

it("does not take a function called like a block for one", () => {
  const text =
    "SELECT\n  IF(a > 1, 1, 2) AS x\nFROM t;\nBEGIN\n  SET x = 1;\nEND;";
  expect(lastLine({ from: "IF(", text })).not.toBe("END;");
});

it.each([
  [
    "a.scala",
    "def late(max: Int) = for",
    "def late(max: Int) = for\n  o <- orders\nyield o.filter(_.age > 30)\n\nval x = 1",
    "yield o.filter(_.age > 30)",
  ],
  [
    "b.scala",
    "for",
    "for\n  o <- orders\ndo\n  send(o)\n\nval x = 1",
    "send(o)",
  ],
  [
    "a.cr",
    "case status",
    "case status\nwhen 500\n  retry\nelse\n  stop\nend\nputs 1",
    "end",
  ],
  [
    "a.nim",
    "case status",
    "case status\nof 500:\n  retry()\nelse:\n  stop()\necho 1",
    "stop()",
  ],
  [
    "a.pl",
    "if ($x)",
    "if ($x)\n{\n  a();\n}\nelsif ($y)\n{\n  b();\n} # both\nc();",
    "} # both",
  ],
])("goes on with the branches in %s", (file, from, text, end) => {
  const last = lastLine({ file, from, text });
  expect(last).toBe(end);
});

it("takes the last line in brackets, unless it only closes them", () => {
  const query = (last: string) =>
    `delete from sessions where user_id in (\n  select id from users\n  where gone is not null\n    and gone < now() - interval ${last};`;
  const within = { from: "where gone" };
  expect(lastLine({ ...within, text: query("'30 days')") })).toContain("30");
  expect(lastLine({ ...within, text: query("'30 days'\n)") })).toContain("30");
});

it("takes a long text of a notebook's cell whose lines stand at the edge", () => {
  const cell = [
    'QUERY = """',
    "SELECT id",
    "WHERE total > 10",
    '"""',
    "run(QUERY)",
  ];
  const text = JSON.stringify(
    cell.map((line) => `${line}\n`),
    undefined,
    1
  );
  const end = lastLine({ file: "a.ipynb", from: "QUERY =", text });
  expect(end).toBe(String.raw`"\"\"\"\n",`);
});
