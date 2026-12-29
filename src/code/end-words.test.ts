import { expect, it } from "vitest";
import { partAt } from "./definitions.ts";

it.each([
  [
    "a.bas",
    "Public Sub Charge(id)\n    On Error GoTo Failed\n    If a Then Exit Sub\n    Pay id\n    Exit Sub\nFailed:\n    Warn id\nEnd Sub\nSub Other()\nEnd Sub",
    "Public Sub",
    8,
  ],
  [
    "a.vhd",
    "  count : process(clk)\n    variable n : integer;\n  begin\n    n := 1;\n  end process;\n  other <= 1;",
    "count :",
    5,
  ],
  [
    "a.vhd",
    "function max(a : integer) return integer is\nbegin\n  return a;\nend function;\nfunction min(a : integer)",
    "function max",
    4,
  ],
  [
    "a.vhd",
    "procedure add(a : integer) is\nbegin\n  b;\nend;\nprocedure c is\nbegin\n  d;\nend procedure;",
    "procedure add",
    4,
  ],
  [
    "p.vhd",
    "procedure add (\n  a : integer;\n  b : integer\n);\nprocedure add (\n  a : bit\n) is\nbegin\nend procedure;",
    "procedure add",
    4,
  ],
  [
    "a.v",
    "module pay(clk);\nwire a;\nassign a = 1;\nendmodule\nmodule b;\nendmodule",
    "module pay",
    4,
  ],
  [
    "p.vhd",
    "function max(a : integer) return integer;\nfunction min is\nend function;",
    "function max",
    1,
  ],
  [
    "a.sv",
    "always @(posedge clk)\nbegin\n  n <= 1;\nend\nassign b = n;",
    "always",
    4,
  ],
  [
    "a.adb",
    "   procedure Charge is\n   begin\n      Pay;\n   exception\n      when others => Warn;\n   end Charge;\n   procedure B is",
    "procedure Charge",
    6,
  ],
  [
    "a.abap",
    "FORM charge.\n* Too much is refused\n  IF a > 5.\n* Really\n    b = 1.\n  ENDIF.\nENDFORM.\nFORM other.",
    "FORM charge",
    7,
  ],
  [
    "a.abap",
    "  IF a > 5.\n* Really\n    b = 1.\n  ENDIF.\n  c = 1.",
    "IF a",
    4,
  ],
  [
    "charge.m",
    "function ok = charge(amount)\n% CHARGE  Say whether\nlimit = 5000;\nif amount > limit\nok = 0;\nend\n\n% Next\nfunction b\nx = 1;",
    "function ok",
    6,
  ],
  [
    "a.f",
    "      SUBROUTINE PAY(ID)\n      INTEGER ID\nC     Refuse\n      IF (A .GT. 5) THEN\n        CALL REFUSE(ID,\n     $       A)\n      END IF\n   10 RETURN\n      END\n      SUBROUTINE B",
    "SUBROUTINE PAY",
    9,
  ],
  [
    "a.f",
    "      IF (A .GT. 5) THEN\n        CALL REFUSE(ID,\n     $       A)\n   10   B = 1\n      END IF\n      C = 1",
    "IF (A",
    5,
  ],
  [
    "a.f",
    "      DO 20 I = 1, N\n      A = 1\n   20 CONTINUE\n      B = 1",
    "DO 20",
    3,
  ],
  [
    "free.cbl",
    "PROCEDURE DIVISION.\nCHECK-PAY SECTION.\nFIRST-CHECK.\n*> only euros\n    MOVE 1 TO A.\nNEXT-ONE.\n    MOVE 2 TO A.\nLAST-PART SECTION.",
    "CHECK-PAY",
    6,
  ],
  [
    "free.cbl",
    "PROCEDURE DIVISION.\nFIRST-CHECK.\n*> only euros\n    MOVE 1 TO A.\nNEXT-ONE.",
    "FIRST-CHECK",
    3,
  ],
  [
    "a.tex",
    "\\begin{itemize}\n\\item We pay back:\n  \\begin{itemize}\n  \\item all\n  \\end{itemize}\n\\item No\n\\end{itemize}",
    "\\item We",
    4,
  ],
  ["a.tex", "\\textbf{Refunds.} We pay\nin 30 days.\n\nNo.", "\\textbf", 2],
  [
    "a.robot",
    "    IF    $a\n      Pay\n    ELSE\n      Warn\n    END\n    B",
    "IF",
    5,
  ],
  ["a.asm", "pay:\n  jz .no\n.no:\n  ret\nother:\n  ret", "pay:", 4],
  [
    "a.jcl",
    "//LIB DD DSN=A,\n//*   DISP=OLD\n//     DISP=SHR\n//* Next\n//B DD DSN=B",
    "//LIB",
    3,
  ],
  [
    "a.sv",
    "module blink(\n  input clk\n);\nalways @(posedge clk) begin\n  n <= 1;\nend\nassign b = n;\nendmodule\nmodule c;",
    "module blink",
    8,
  ],
  [
    "a.vhd",
    "main : process(clk)\nvariable n : integer;\nbegin\nif a then\n  n := 1;\nend if;\nend process;\nb <= 1;",
    "main :",
    7,
  ],
  [
    "a.vhd",
    "u1 : entity work.pay\nport map (a => b);\nend architecture;\nentity c is\nend entity;",
    "u1 :",
    1,
  ],
  [
    "a.sas",
    "%macro refund(id);\n%local days;\ndata late;\nset a;\nrun;\n%macro b;\n%mend b;\n%mend refund;\n%let a=1;",
    "%macro refund",
    8,
  ],
  [
    "a.sas",
    "data late;\n/* run; */\nset a;\nrun;\nproc sql;\nselect 1;\nquit;",
    "data late",
    4,
  ],
  [
    "a.sas",
    "proc sql;\nselect 1;\nselect 2;\nquit;\nproc print;\nrun;",
    "proc sql",
    4,
  ],
  ["a.sas", "proc sql;\nselect 1;\ndata b;\nset a;\nrun;", "proc sql", 2],
  [
    "a.sas",
    "proc sql;\n  create table late as\n  select a\n  from b\n  where c = ';'\n  and d;\nquit;",
    "create table",
    5,
  ],
  [
    "a.sas",
    "data _null_;\ncall execute('proc print; run;');\nstop;\nrun;\n%let a=1;",
    "data _null_",
    4,
  ],
  [
    "a.sv",
    "  always @(posedge clk) begin\n    if (rst)\n      a <= 0;\n`ifdef HAS_LIMIT\n    else if (late)\n      a <= 2;\n`endif\n    else\n      a <= 1;\n  end\n  assign b = a;",
    "always",
    10,
  ],
  [
    "a.h",
    "class SHOP_EXPORT Refund\n    : public Order {\npublic:\n  void charge();\n#pragma mark - Days\nprivate:\n  int days = 30;\n};\nint b;",
    "class SHOP",
    8,
  ],
  [
    "a.c",
    "static int __init pay_probe(int id,\n    int days) {\n  if (days)\n    goto out;\n  return 1;\nout:\n  return 0;\n}\nint b;",
    "static int",
    8,
  ],
  ["a.pyx", "row = 1\nb = 2\nend_row = 3", "row =", 1],
  ["a.org", "#+BEGIN_SRC sh\nrun\n#+END_SRC\ntext", "#+BEGIN", 3],
])("%s: %#", (file, text, from, count) => {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.includes(from));
  const repository = { root: "", files: [file], read: () => text };
  const part = partAt({ file, lines, start, repository });
  expect(part.trimEnd().split("\n")).toHaveLength(count);
});
