import { expect, it } from "vitest";
import { partAt } from "./definitions.ts";

const COBOL = `       PROCEDURE DIVISION.
       1000-MAIN SECTION.
       1000-START.
           PERFORM 3000-check-payment.
       3000-CHECK-PAYMENT.
      * ONLY EUROS
           IF PAY-CURRENCY NOT = 'EUR'
      * REJECTED
             MOVE 'R' TO PAY-STATUS
           END-IF.
           EVALUATE TRUE
      * TOO MUCH
             WHEN PAY-AMOUNT > 5000
               MOVE 'H' TO PAY-STATUS
           END-EVALUATE.
      * NEXT
       4000-WRITE.
           WRITE PAY-RECORD.`;
const NUMBERED = COBOL.split("\n")
  .map((line, index) => `${index}`.padStart(6, "0") + line.slice(6))
  .join("\n");
const RECORD = `       01 WS-LIMITS.
      * IN EUROS
          05 WS-MAX PIC 9(5) VALUE 5000.
       01 WS-OTHER PIC X.`;
const FORTRAN = `      DO 10 I = 1, N
C     Only what grows
        A = A + G(I)
   10 CONTINUE`;
const JCL = `//PAY JOB (1),'PAY'
//SORT EXEC PGM=SORT
//SYSIN DD *
  SORT FIELDS=(1,8,CH,A)
/*
//SORTOUT DD DSN=PAY.SORTED,
//           DISP=(NEW,CATLG)
//* THE NEXT
//POST EXEC PGM=POST
//LOG DD SYSOUT=*`;
const NEXTFLOW = `process ALIGN {
    input:
    path reads

    script:
    def limit = { it > 1 }
    """
    # output:
    bwa mem -T 30 \${reads} > out.sam
    """
}

workflow {
    main:
    ALIGN(Channel.of(1).map { it })

    emit:
    ALIGN.out
}`;
const TEX = `\\section{Methods}
We tested plants.
In all, 85 percent grew.

\\subsection{Light}
\\begin{table}
\\begin{tabular}{l}
12 hours \\\\
\\end{tabular}
\\end{table}
\\section*{Results}
They followed light.`;
const QUARTO = `## Methods

Of 40 plants.

\`\`\`{r}
grow <- function(x) {
  x + 1
}
\`\`\`

## Results`;

it.each([
  ["pay.cbl", COBOL, "3000-CHECK-PAYMENT.\n", "END-EVALUATE."],
  ["pay.cbl", NUMBERED, "3000-CHECK-PAYMENT.\n", "END-EVALUATE."],
  ["pay.cbl", COBOL, "EVALUATE TRUE", "END-EVALUATE."],
  ["pay.cbl", COBOL, "1000-MAIN", "WRITE PAY-RECORD."],
  ["pay.cpy", RECORD, "01 WS-LIMITS", "VALUE 5000."],
  ["grow.f", FORTRAN, "DO 10", "10 CONTINUE"],
  ["pay.jcl", JCL, "//SORT ", "DISP=(NEW,CATLG)"],
  ["pay.jcl", JCL, "//SORTOUT", "DISP=(NEW,CATLG)"],
  ["pay.jcl", JCL, "//SYSIN", "/*"],
  ["pay.jcl", JCL, "//POST", "SYSOUT=*"],
  ["align.nf", NEXTFLOW, "input:", "path reads"],
  ["align.nf", NEXTFLOW, "script:", '"""'],
  ["align.nf", NEXTFLOW, "main:", "map { it })"],
  ["align.nf", NEXTFLOW, "emit:", "ALIGN.out"],
  ["align.nf", NEXTFLOW, "process ALIGN", "}"],
  ["paper.tex", TEX, "\\section{Methods}", "\\end{table}"],
  ["paper.tex", TEX, "\\begin{table}", "\\end{table}"],
  ["paper.tex", TEX, "We tested", "85 percent grew."],
  ["paper.tex", TEX, "\\section*{Results}", "They followed light."],
  ["paper.qmd", QUARTO, "## Methods", "```"],
  ["paper.qmd", QUARTO, "grow <-", "}"],
  ["notes.org", "* One\ntext\n** In\nmore\n* Two", "* One", "more"],
  ["paper.typ", "= One\ntext\n== In\nmore\n= Two", "= One", "more"],
])("%s: %#", (file, text, from, last) => {
  const lines = text.split("\n");
  const start = text.slice(0, text.indexOf(from)).split("\n").length - 1;
  const repository = { root: "", files: [file], read: () => text };
  const part = partAt({ file, lines, start, repository }).trimEnd();
  expect(part.slice(-last.length)).toBe(last);
});
