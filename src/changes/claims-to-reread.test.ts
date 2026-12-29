import { expect, it } from "vitest";
import type { Claim } from "../code/claims.ts";
import {
  claimsToReread,
  laterClaimIn,
  laterClaims,
  listedClaims,
} from "./claims-to-reread.ts";

function claimWith(
  ...proofs: [from: string, text: string, file?: string][]
): Claim {
  return {
    id: "a",
    place: "Limits",
    address: undefined,
    text: "Tries three times.",
    needsProof: true,
    namesCode: proofs.length > 0,
    missesCode: false,
    proofs: proofs.map(([from, text, file = "a.ts"]) => ({
      file,
      from,
      text,
      shown: "",
      lines: 0,
    })),
  };
}

it("finds a proof that was added later, also under the line it had then", () => {
  const added = claimWith(["retry(times)", "return times;"]);
  const [later] = laterClaims({ before: [claimWith()], after: [added] });
  if (later === undefined) {
    throw new Error("The proof is not told to be new.");
  }
  const then = claimWith(["retry()", "return 3;"]);
  expect(laterClaimIn({ later, claims: [then] })).toBe(then);
  expect(laterClaimIn({ later, claims: [claimWith()] })).toBeUndefined();
});

it.each<{
  name: string;
  was: Claim;
  is: Claim;
  now?: string;
  because: string[] | undefined;
}>([
  {
    name: "moved under another name",
    was: claimWith(["send()", "return 3;"]),
    is: claimWith(["deliver()", "return 1;", "b.ts"]),
    because: ["b.ts"],
  },
  {
    name: "gone with its proof",
    was: claimWith(["send()", "send();"], ["retry()", "return 3;"]),
    is: claimWith(["send()", "send();"]),
    because: ["a.ts"],
  },
  {
    name: "as it was, and only off the sentence",
    was: claimWith(["send()", "send();"], ["retry()", "return 3;"]),
    is: claimWith(["send()", "send();"]),
    now: "return 3;",
    because: undefined,
  },
  {
    name: "as it was, beside a better proof",
    was: claimWith(["send()", "return 3;"]),
    is: claimWith(["TRIES", "3", "b.ts"]),
    now: "return 3;",
    because: undefined,
  },
  {
    name: "gone while the map still names it, which the check says",
    was: claimWith(["send()", "return 3;"]),
    is: { ...claimWith(), missesCode: true },
    because: undefined,
  },
  {
    name: "in files of a folder with a new name",
    was: claimWith(["", "one", "a/1.ts"], ["", "two", "a/2.ts"]),
    is: claimWith(["", "one", "b/1.ts"], ["", "two", "b/2.ts"]),
    because: undefined,
  },
])("tells whether to read a sentence whose code is $name", (each) => {
  const { was, is, now, because } = each;
  const found = claimsToReread({
    before: [was],
    after: [is],
    textNow: () => (now === undefined ? undefined : { text: now, shown: now }),
  });
  expect(found[0]?.because).toEqual(because);
});

it("finds a new sentence also where it stood on other code", () => {
  const is = claimWith(["deliver()", "return 1;", "b.ts"]);
  const later = laterClaims({ before: [], after: [is] });
  const was = claimWith(["send()", "return 3;"]);
  const found = later.map((each) =>
    laterClaimIn({ later: each, claims: [was] })
  );
  expect(found).toEqual([undefined, was]);
});

it("follows a thing of a catalog to the name it has since", () => {
  const thing = (name: string, code: string, text = "Tries three times.") => ({
    ...claimWith(["", code, name]),
    id: `catalog jobs ${name}`,
    text,
  });
  const reread = (before: Claim[], after: Claim[]) =>
    claimsToReread({ before, after, textNow: () => undefined }).map(
      ({ because }) => because
    );
  const mail = thing("send-mail", "tries: 3");
  expect(reread([mail], [thing("post-mail", "tries: 5")])).toEqual([
    ["post-mail"],
  ]);
  // Another sentence was written for the new name, and two of the same words stay apart.
  expect(reread([mail], [thing("post-mail", "tries: 5", "Tries.")])).toEqual(
    []
  );
  expect(reread([mail], [mail, thing("post-mail", "tries: 5")])).toEqual([]);
  const other = { ...thing("mail", "tries: 5"), id: "catalog hooks mail" };
  expect(reread([mail], [other])).toEqual([]);
  // The name of its first version is gone by the time it gets another.
  const [later] = laterClaims({ before: [], after: [thing("post-mail", "5")] });
  if (later === undefined) {
    throw new Error("The thing is not told to be new.");
  }
  expect(laterClaimIn({ later, claims: [mail] })?.proofs).toEqual(mail.proofs);
});

it("keeps the lines of a box that stayed while another was reworded", () => {
  const box = (code: string, ...texts: string[]): Claim => ({
    ...claimWith(["schedule:", code]),
    id: "box grower",
    place: "The box Disk grower",
    text: texts.join(" / "),
    texts,
  });
  const reread = (after: Claim) =>
    listedClaims(
      claimsToReread({
        before: [box("*/10", "Makes it larger", "Every ten minutes.", "a.yml")],
        after: [after],
        textNow: () => undefined,
      })
    ).map(({ text }) => text);
  const five = "*/5";
  expect(
    reread(box(five, "Makes it larger", "Every ten minutes.", "b.yml"))
  ).toEqual(["Makes it larger / Every ten minutes."]);
  expect(
    reread(box(five, "Makes it larger", "Every ten minutes.", "a.yml"))
  ).toEqual(["Makes it larger / Every ten minutes. / a.yml"]);
  expect(reread(box(five, "Grows it", "Every five.", "b.yml"))).toEqual([]);
});

it("does not take two arrows between the same boxes for one", () => {
  const arrow = (text: string, code: string): Claim => ({
    ...claimWith(["send()", code]),
    id: "arrow uses a b",
    text,
  });
  const found = claimsToReread({
    before: [arrow("sends", "1"), arrow("asks", "1")],
    after: [arrow("sends", "2"), arrow("asks", "2")],
    textNow: () => undefined,
  });
  expect(listedClaims(found).map(({ text }) => text)).toEqual([
    "sends",
    "asks",
  ]);
});

it("counts lines that the page came to show from the version that did", () => {
  const step = (lines: number, shown: string): Claim => {
    const claim = claimWith(["key", "key"]);
    return {
      ...claim,
      proofs: claim.proofs.map((proof) => ({ ...proof, shown, lines })),
    };
  };
  const reviewed = [step(1, "key")];
  const raised = [step(2, "key tries: 3")];
  const [later] = laterClaims({
    before: reviewed,
    after: [step(2, "key tries: 9")],
  });
  if (later === undefined) {
    throw new Error("The lines are not told to be new.");
  }
  expect(laterClaimIn({ later, claims: reviewed })).toBeUndefined();
  expect(laterClaimIn({ later, claims: raised })).toBe(raised[0]);
});

it("follows a thing with another name by those of its texts that stayed", () => {
  const thing = (name: string, code: string, ...texts: string[]): Claim => ({
    ...claimWith(["", code, name]),
    id: `catalog jobs ${name}`,
    text: texts.join(" / "),
    texts,
  });
  const reread = (before: Claim[], after: Claim[]) =>
    listedClaims(
      claimsToReread({ before, after, textNow: () => undefined })
    ).map(({ text, because }) => [text, ...because]);
  const clean = thing("clean", "0 3 * * *", "Empties carts.", "At three.");
  const expire = thing("expire", "0 * * * *", "Drops carts.", "At three.");
  expect(reread([clean], [expire])).toEqual([["At three.", "expire"]]);
  // What another has too does not tell which one it was.
  const other = thing("mail", "1", "Sends mail.", "At three.");
  expect(reread([clean, other], [expire, other])).toEqual([]);
  // Neither does what two new ones have.
  const second = thing("sweep", "2", "Sweeps.", "At three.");
  expect(reread([clean], [expire, second])).toEqual([]);
});

it("tells things of a catalog apart by what describes them, whatever their names", () => {
  const thing = (name: string, code: string, ...texts: string[]): Claim => ({
    ...claimWith(["", code, name]),
    id: `catalog jobs ${name}`,
    description: texts[0],
    text: texts.join(" / "),
    texts,
  });
  const reread = (before: Claim[], after: Claim[]) =>
    listedClaims(
      claimsToReread({ before, after, textNow: () => undefined })
    ).map(({ text, because }) => [text, ...because]);
  const carts = thing("expire", "1 day", "Drops carts after a day.", "Nightly");
  const renamed = thing("release", "3 days", carts.texts?.[0] ?? "", "Hourly");
  const report = thing("report", "mail", "Mails the figures.", "Nightly");
  expect(reread([carts], [renamed, report])).toEqual([
    ["Drops carts after a day.", "release"],
  ]);
  // Another one can take the old name, as items with numbers do when one is put before them.
  const old = [thing("1", "a", "First."), thing("2", "tried 3", "Second.")];
  const moved = [
    thing("1", "new", "Law."),
    thing("2", "a", "First."),
    thing("3", "tried 5", "Second."),
  ];
  expect(reread(old, moved)).toEqual([["Second.", "3"]]);
  // Two that swapped their names, of which one has other code.
  const swapped = [thing("1", "tried 4", "Second."), thing("2", "a", "First.")];
  expect(reread(old, swapped)).toEqual([["Second.", "1"]]);
});
