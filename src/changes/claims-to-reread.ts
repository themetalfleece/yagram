import { BETWEEN_TEXTS, type Claim, type TextNow } from "../code/claims.ts";
import type { ClaimToReread } from "../config/page-map.types.ts";

type Proofs = Claim["proofs"];

/** What a proof was before, by its place, or by what is left of it when its line or its file has a new name. */
function earlierOf({
  proof: { file, from, text },
  was,
  is,
}: {
  proof: Proofs[number];
  was: Proofs;
  is: Proofs;
}): Proofs[number] | undefined {
  const same = was.find((proof) => proof.file === file && proof.from === from);
  if (same !== undefined) {
    return same;
  }
  const gone = was.filter(
    (proof) =>
      !is.some(
        (other) => other.file === proof.file && other.from === proof.from
      )
  );
  const unchanged = gone.find((proof) => proof.text === text);
  if (unchanged !== undefined) {
    return unchanged;
  }
  // A line that is found by what it says is named anew when it changes.
  const renamed = gone.find(
    (proof) => proof.file === file && proof.from !== "" && from !== ""
  );
  if (renamed !== undefined) {
    return renamed;
  }
  // The code is in another file now, by its line. A whole file is only told by being the one that went.
  const moved = gone.filter((proof) => proof.from === from);
  return from === "" && moved.length > 1 ? undefined : moved[0];
}

/**
 * What bore a claim out before and does not now, though its code reads differently. That can have
 * another name in another file since, or be gone from the map with its proof.
 */
function lostOf({
  was,
  is,
  textNow,
}: {
  was: Proofs;
  is: Proofs;
  textNow: TextNow;
}): Proofs {
  const paired = new Set(is.map((proof) => earlierOf({ proof, was, is })));
  // Code that reads as it did was only taken off the claim, such as for a better proof.
  return was.filter(
    (proof) => !paired.has(proof) && textNow(proof)?.text !== proof.text
  );
}

/** The files of the code that reads differently now, of what bore the claim out before. */
function changedFiles({
  was,
  is,
  textNow,
}: {
  was: Proofs;
  is: Proofs;
  textNow: TextNow | undefined;
}): string[] {
  const earliers = new Map(
    is.map((proof) => [proof, earlierOf({ proof, was, is })])
  );
  const lost = textNow === undefined ? [] : lostOf({ was, is, textNow });
  const others = is.filter((proof) => earliers.get(proof) === undefined);
  const instead = others.length === 0 ? lost : others;
  const changed = is.filter((proof) => {
    const { file, from, text, shown, lines } = proof;
    const earlier = earliers.get(proof);
    // The map can show more or fewer lines of code that stayed as it was.
    const shownAsBefore =
      earlier === undefined || earlier.lines === lines
        ? shown
        : (textNow?.({ file, from, lines: earlier.lines })?.shown ??
          earlier.shown);
    return (
      earlier !== undefined &&
      // Another whole file can be the better proof, and no new place of the one before.
      (earlier.file === file ||
        earlier.from !== "" ||
        textNow?.(earlier)?.text !== earlier.text) &&
      (earlier.text !== text || earlier.shown !== shownAsBefore)
    );
  });
  const all = lost.length === 0 ? changed : [...changed, ...instead];
  return [...new Set(all.map(({ file }) => file))];
}

/** The catalog that a claim is of a thing in. */
function catalogOf({ id }: Claim): string | undefined {
  return /^catalog \S+ /.exec(id)?.[0];
}

function textsOf({ text, texts = [text] }: Claim): string[] {
  return texts;
}

/** What is there more than once. */
function repeatedIn(texts: string[]): Set<string> {
  return new Set(
    [...Map.groupBy(texts, (text) => text)].flatMap(([text, all]) =>
      all.length > 1 ? [text] : []
    )
  );
}

/** The one of these that shares the most texts with a claim. Nothing where two share as much. */
function closest({
  claim,
  among,
  common,
}: {
  claim: Claim;
  among: Claim[];
  /** Texts that say nothing of which is which, such as a team that has many things. */
  common: Set<string>;
}): Claim | undefined {
  const own = textsOf(claim).filter((text) => !common.has(text));
  const counts = among.map(
    (other) => textsOf(other).filter((text) => own.includes(text)).length
  );
  const most = Math.max(0, ...counts);
  const isAlone = counts.filter((count) => count === most).length === 1;
  return most > 0 && isAlone ? among[counts.indexOf(most)] : undefined;
}

/** The things of catalogs by what alone is said to describe one of them. */
function byDescription(claims: Claim[]): Map<string, Claim> {
  const described = Map.groupBy(
    claims.filter(({ description }) => description !== undefined),
    (claim) => `${catalogOf(claim)}\n${claim.description}`
  );
  return new Map(
    [...described].flatMap(([key, [claim, ...others]]) =>
      claim === undefined || others.length > 0 ? [] : [[key, claim]]
    )
  );
}

/**
 * Today's name for each thing of an earlier version that has another one since. Its description
 * tells, also where another thing has the old name now, as the items of a list do when one is put
 * before them. Where that was reworded, the other texts tell, for a name that is gone.
 */
function newNames({
  claims,
  now,
}: {
  claims: Claim[];
  now: Claim[];
}): Map<Claim, string> {
  const names = new Map<Claim, string>();
  const describedNow = byDescription(now);
  const nowById = new Map(now.map((claim) => [claim.id, claim]));
  for (const [key, claim] of byDescription(claims)) {
    const is = describedNow.get(key);
    const hasStayed = nowById.get(claim.id)?.description === claim.description;
    if (is !== undefined && is.id !== claim.id && !hasStayed) {
      names.set(claim, is.id);
    }
  }
  const taken = new Set(names.values());
  const ids = new Set(claims.map(({ id }) => id));
  const fresh = now.filter(
    (claim) =>
      catalogOf(claim) &&
      claim.text !== "" &&
      !ids.has(claim.id) &&
      !taken.has(claim.id)
  );
  const gone = claims.filter(
    (claim) =>
      !nowById.has(claim.id) &&
      catalogOf(claim) !== undefined &&
      !names.has(claim)
  );
  for (const claim of gone) {
    const at = fresh.findIndex(
      (other) =>
        other.text === claim.text && catalogOf(other) === catalogOf(claim)
    );
    for (const { id } of at === -1 ? [] : fresh.splice(at, 1)) {
      names.set(claim, id);
    }
  }
  // Of the others some texts can have stayed, when each is the closest to the other.
  const left = gone.filter((claim) => !names.has(claim));
  for (const claim of left) {
    const isOfSame = (other: Claim) => catalogOf(other) === catalogOf(claim);
    const common = repeatedIn(now.filter(isOfSame).flatMap(textsOf));
    const among = fresh.filter(isOfSame);
    const renamed = closest({ claim, among, common });
    const back =
      renamed &&
      closest({ claim: renamed, among: left.filter(isOfSame), common });
    if (renamed !== undefined && back === claim) {
      names.set(claim, renamed.id);
    }
  }
  return names;
}

/** The claims of an earlier version, each thing of a catalog under the name it has today. */
function named({ claims, now }: { claims: Claim[]; now: Claim[] }): Claim[] {
  const names = newNames({ claims, now });
  const taken = new Set(names.values());
  return claims.flatMap((claim) => {
    const id = names.get(claim);
    if (id !== undefined) {
      return [{ ...claim, id }];
    }
    // Another thing has its name now, and this one is gone.
    return taken.has(claim.id) ? [] : [claim];
  });
}

/** Each text of a claim that has several, as a claim of its own. */
function byText(claim: Claim): Claim[] {
  const { texts = [] } = claim;
  return texts.length < 2
    ? [claim]
    : texts.map((text) => ({
        ...claim,
        text,
        texts: undefined,
        isOfSeveral: true,
      }));
}

/** What a claim is of, with what it says: one that says something else now was read already. */
function withKeys(claims: Claim[]): [string, Claim][] {
  const times = new Map<string, number>();
  return claims.flatMap(byText).map((claim) => {
    const key = `${claim.id}\n${claim.text}`;
    const time = times.get(key) ?? 0;
    times.set(key, time + 1);
    // Two steps of a flow can use the same words of different code.
    return [`${key}\n${time}`, claim];
  });
}

/** A claim to read again, with what tells the part that has it, as the texts of one are told as one. */
export type FoundClaim = ClaimToReread & Pick<Claim, "id" | "isOfSeveral">;

/** Each text once, with all there is to read it again for, and those of one part as one. */
export function listedClaims(found: FoundClaim[]): ClaimToReread[] {
  const byPart = Map.groupBy(
    found,
    ({ id, place, address, text, isOfSeveral = false }) =>
      isOfSeveral
        ? [place, address, id].join("\n")
        : [place, address, "", text].join("\n")
  );
  return [...byPart.values()].flatMap((same) => {
    const [first] = same;
    if (first === undefined) {
      return [];
    }
    const { place, address } = first;
    const texts = [...new Set(same.map(({ text }) => text))].map((text) => ({
      text,
      because: [
        ...new Set(
          same.flatMap((other) => (other.text === text ? other.because : []))
        ),
      ],
    }));
    return [
      ...Map.groupBy(texts, ({ because }) => because.join("\n")).values(),
    ].map((alike) => ({
      place,
      address,
      text: alike.map(({ text }) => text).join(BETWEEN_TEXTS),
      because: alike[0]?.because ?? [],
    }));
  });
}

function foundWith({
  claim: { id, place, address, text, isOfSeveral },
  because,
}: {
  claim: Claim;
  because: string[];
}): FoundClaim {
  return { id, isOfSeveral, place, address, text, because };
}

/** The claims that say what they said while the code that bears them out changed. */
export function claimsToReread({
  before,
  after,
  textNow,
}: {
  before: Claim[];
  after: Claim[];
  textNow: TextNow;
}): FoundClaim[] {
  // Two arrows between the same boxes, or two facts, can differ by their words alone.
  const earlier = new Map(withKeys(named({ claims: before, now: after })));
  return withKeys(after).flatMap(([key, claim]) => {
    const { proofs, missesCode } = claim;
    const was = earlier.get(key);
    if (was === undefined) {
      return [];
    }
    const because = changedFiles({
      was: was.proofs,
      is: proofs,
      // The check tells of code that is gone while the map still names it.
      textNow: missesCode ? undefined : textNow,
    });
    return because.length === 0 ? [] : [foundWith({ claim, because })];
  });
}

/** The claims that stood on other code in a version, which reads differently now. */
export function claimsThatLost({
  between,
  after,
  textNow,
}: {
  between: Claim[];
  after: Claim[];
  textNow: TextNow;
}): FoundClaim[] {
  const earlier = new Map(withKeys(between));
  return withKeys(after).flatMap(([key, claim]) => {
    const { proofs, missesCode } = claim;
    const was = earlier.get(key);
    if (was === undefined || missesCode) {
      return [];
    }
    const lost = lostOf({ was: was.proofs, is: proofs, textNow });
    const because = [...new Set(lost.map(({ file }) => file))];
    return because.length === 0 ? [] : [foundWith({ claim, because })];
  });
}

/** A proof that an earlier version lacks, with its sentence, which can be older or as new. */
export type LaterClaim = {
  /** What tells the claim apart from the others of its version. */
  key: string;
  claim: Claim;
  /**
   * A sentence can get its proofs one by one, and the code of each counts from when that came. Without
   * one it is the sentence itself, which can have stood on other code at first.
   */
  added: Proofs[number] | undefined;
  /**
   * How many lines the page has to show of that code, since more of them can be shown later, and then
   * what those say counts from there. None for the code itself.
   */
  shows: number;
  /** All that its version says. */
  now: Claim[];
};

/** Each proof that a claim got after an earlier version, or came with, and each new claim itself. */
export function laterClaims({
  before,
  after,
}: {
  before: Claim[];
  after: Claim[];
}): LaterClaim[] {
  const earlier = new Map(withKeys(named({ claims: before, now: after })));
  return withKeys(after).flatMap(([key, claim]) => {
    const version = earlier.get(key);
    const was = version?.proofs ?? [];
    const added = claim.proofs.flatMap((proof) => {
      const earlier = earlierOf({ proof, was, is: claim.proofs });
      const showsMore = proof.lines > Math.max(1, earlier?.lines ?? 0);
      return [
        ...(earlier === undefined ? [{ added: proof, shows: 0 }] : []),
        ...(showsMore ? [{ added: proof, shows: proof.lines }] : []),
      ];
    });
    // What a catalog says stands on one place alone.
    const isNew =
      version === undefined &&
      claim.proofs.length > 0 &&
      !claim.id.startsWith("catalog ");
    const itself = isNew ? [{ added: undefined, shows: 0 }] : [];
    return [...added, ...itself].map((what) => ({
      key,
      claim,
      ...what,
      now: after,
    }));
  });
}

/** The claims that a version between two others has, with a proof that neither has. */
export function lostClaims({
  before,
  between,
  after,
}: {
  before: Claim[];
  between: Claim[];
  after: Claim[];
}): LaterClaim[] {
  const now = new Map(withKeys(after));
  return laterClaims({ before, after: between }).filter(
    (later) =>
      later.added !== undefined &&
      later.shows === 0 &&
      now.get(later.key)?.missesCode === false &&
      laterClaimIn({ later, claims: after }) === undefined
  );
}

/** A version is asked for each later claim, of which there can be hundreds. */
const known = new WeakMap<Claim[], WeakMap<Claim[], Map<string, Claim>>>();

/** The claims of a version by their keys, with the names that things have in another one. */
function byKeyIn({
  claims,
  now,
}: {
  claims: Claim[];
  now: Claim[];
}): Map<string, Claim> {
  const byVersion = known.get(claims) ?? new WeakMap();
  known.set(claims, byVersion);
  const byKey = byVersion.get(now) ?? new Map(withKeys(named({ claims, now })));
  byVersion.set(now, byKey);
  return byKey;
}

/**
 * A later claim as a version has it, when that one has the sentence with the proof that was added. The
 * line that names the code can have been another one there.
 */
export function laterClaimIn({
  later: { key, claim, added, shows, now },
  claims,
}: {
  later: LaterClaim;
  claims: Claim[];
}): Claim | undefined {
  const found = byKeyIn({ claims, now }).get(key);
  const was = found?.proofs ?? [];
  const then = added && earlierOf({ proof: added, was, is: claim.proofs });
  const isThere =
    added === undefined
      ? was.length > 0
      : then !== undefined && then.lines >= shows;
  return isThere ? found : undefined;
}

/**
 * Whether a version that lacks a later claim has its words all the same, and only not the code they
 * stand on. For a thing of a catalog, which is gone with its code, only the check says so there.
 */
export function isSaidIn({
  later: { key, claim, added },
  claims,
  problems,
}: {
  later: LaterClaim;
  claims: Claim[];
  problems: string[];
}): boolean {
  if (added !== undefined && claim.id.startsWith("catalog ")) {
    return problems.some((problem) => problem.includes(added.file));
  }
  return byKeyIn({ claims, now: claims }).get(key)?.missesCode === true;
}

/** A sentence to read again, for a terminal. */
export function claimText({ place, text, because }: ClaimToReread): string {
  const said = text === "" ? "" : `: "${text}"`;
  return `- ${place}${said} (${because.join(", ")})`;
}
