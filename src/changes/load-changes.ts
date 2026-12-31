import { existsSync, realpathSync, symlinkSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { findRoot, git, openRepository } from "../code/repository.ts";
import {
  hasConfig,
  type LoadedMap,
  loadSnapshotMap,
} from "../config/load-map.ts";
import type { MapChanges } from "../config/page-map.types.ts";
import {
  claimsThatLost,
  claimsToReread,
  isSaidIn,
  type LaterClaim,
  laterClaimIn,
  laterClaims,
  listedClaims,
  lostClaims,
} from "./claims-to-reread.ts";
import { compareMaps, type MapVersion } from "./compare-maps.ts";
import { changedFiles, repositoryAt } from "./earlier-files.ts";
import {
  doesTell,
  flowsToReread,
  laterFlows,
  lostFlows,
  type ToldFlow,
} from "./flows-to-reread.ts";
import { earlierFolders } from "./map-moves.ts";
import { forkPoint, withSnapshot } from "./snapshot.ts";
import { describeStory, readStory } from "./story.ts";
import { structureChanges } from "./structure.ts";

/** A version of a map, with what is wrong with it there. */
type ReadVersion = MapVersion & { problems: string[] };

/**
 * Lets a map that moved find the packages it has of its own, which are installed where it is now. Those
 * of the root and of each package are there already.
 */
function linkOwnPackages({
  root,
  folder,
  earlier,
}: {
  root: string;
  folder: string;
  /** Its folder in the snapshot. */
  earlier: string;
}): void {
  const link = join(earlier, "node_modules");
  let holder = folder;
  while (holder !== root && !existsSync(join(holder, "node_modules"))) {
    holder = dirname(holder);
  }
  if (holder !== root && !existsSync(link)) {
    symlinkSync(join(holder, "node_modules"), link, "junction");
  }
}

/** The version of a commit never changes, and the dev server asks for it at every edit. */
const versions = new Map<string, ReadVersion | undefined>();

async function versionAt({
  root,
  folder,
  before,
  base: { name, revision },
}: {
  root: string;
  folder: string;
  /** The folders it was in earlier. */
  before: string[];
  base: MapChanges["base"];
}): Promise<ReadVersion | undefined> {
  const key = [folder, ...before, revision].join("\n");
  if (!versions.has(key)) {
    versions.set(
      key,
      await withSnapshot({
        root,
        revision,
        folder,
        async use(snapshot) {
          const earlier = [folder, ...before]
            .map((each) => join(snapshot.root, relative(root, each)))
            .find(hasConfig);
          if (earlier === undefined) {
            return undefined;
          }
          linkOwnPackages({ root, folder, earlier });
          try {
            return await loadSnapshotMap({ folder: earlier, snapshot });
          } catch (error) {
            const reason = error instanceof Error ? error.message : `${error}`;
            // The snapshot's folder has another name each time, and is gone by now. A syntax error names it
            // from the folder the command runs in.
            const snapshotFolder = new RegExp(
              `(?:\\.\\./)+[^\\[\\n]*?${basename(dirname(snapshot.root))}/files`,
              "g"
            );
            throw new Error(
              `The map as it was at ${name} cannot be read, so there is nothing to compare with. ${reason.replace(snapshotFolder, () => root).replaceAll(snapshot.root, root)}`
            );
          }
        },
      })
    );
  }
  return versions.get(key);
}

/**
 * What differs between the working tree's map and the one at the commit it left `base` at, what the
 * branch did to the structure of the code, and what its story tells.
 */
export async function loadChanges({
  loaded: { folder: named, root: described, map, items, claims, textNow },
  base: name,
  storyFile,
}: {
  loaded: LoadedMap;
  base: string;
  /** What an agent tells of the branch, or a pull request's description that holds it. */
  storyFile?: string | undefined;
}): Promise<MapChanges> {
  const root = findRoot(named);
  // Git names the root without links, and a path between the two needs both alike.
  const folder = realpathSync(named);
  const top = realpathSync(root);
  const base = { name, revision: forkPoint({ root, base: name }) };
  const before = await versionAt({
    root: top,
    folder,
    before: earlierFolders(folder),
    base,
  });
  const place = {
    top,
    root: realpathSync(described),
    revision: base.revision,
  };
  const earlier = repositoryAt(place);
  const now = openRepository(described);
  const mapFolder = `${relative(place.root, folder).split(sep).join("/")}/`;
  const told = storyFile === undefined ? undefined : readStory(storyFile);
  return {
    ...compareMaps({
      base,
      before,
      after: { map, items, claims, textNow },
    }),
    structure: structureChanges({
      before: earlier,
      after: now,
      files: changedFiles(place),
      // A map at the root is beside the code, and only its config is told apart.
      isLeftOut: (file) =>
        mapFolder === "/"
          ? /^map\.config\.\w+$/.test(file)
          : file.startsWith(mapFolder),
    }),
    story:
      told === undefined
        ? undefined
        : await describeStory({
            told,
            before: {
              map: before?.map,
              items: before?.items,
              repository: earlier,
            },
            after: { map, items, repository: now },
          }),
  };
}

/** What git said of commits by their hashes, which is the same each time. Many sentences ask for it. */
const answers = new Map<string, string>();

function gitOnce({ root, args }: { root: string; args: string[] }): string {
  const key = [root, ...args].join("\n");
  const said = answers.get(key) ?? git({ folder: root, args });
  answers.set(key, said);
  return said;
}

/** Folders as git names them from the root. */
function pathsOf({
  root,
  folders,
}: {
  root: string;
  folders: string[];
}): string[] {
  return folders.map((folder) => relative(root, folder) || ".");
}

/**
 * The commits from one to another, the oldest first, or those of them that changed what is in some folders.
 * A merge counts as one.
 */
function commitsBetween({
  root,
  folders,
  from,
  to,
}: {
  root: string;
  folders?: string[];
  from: string;
  to: string;
}): string[] {
  function listed(...range: string[]): string[] {
    const args = ["rev-list", "--first-parent", ...range];
    return gitOnce({ root, args }).split("\n").filter(Boolean);
  }
  const all = listed(`${from}..${to}`).reverse();
  const [oldest] = all;
  if (folders === undefined || oldest === undefined) {
    return all;
  }
  // Git leaves out a merge that changed the folder when all before it is left out. So it gets to see
  // the commit before the oldest one too.
  const [, , left] = listed("--max-count=3", oldest);
  const range = left === undefined ? [to] : [to, `^${left}`];
  const changed = new Set(
    listed(...range, "--", ...pathsOf({ root, folders }))
  );
  return all.filter((commit) => changed.has(commit));
}

/**
 * What a version of the map has of something that it says now: the thing with its code, or only the
 * words. Those stand alone while the code has yet to come, or moved and the map did not follow.
 */
type Told<Found> =
  { found: Found } | { isSaid: boolean; isUnreadable?: boolean | undefined };

/** What is so at a commit. A map that does not load there may say it. */
type ToldAt<Found> = (revision: string) => Promise<Told<Found>>;

/** The first of these commits that has it, each of which was looked at or lies before one that has. */
async function firstOfMap<Found>({
  commits,
  toldAt,
}: {
  /** Those that changed the map, the oldest first. */
  commits: string[];
  toldAt: ToldAt<Found>;
}): Promise<number> {
  // One with the words alone tells nothing of when they got their code, so the ones around it have to.
  const left = [...commits.keys()];
  let first = commits.length;
  let start = 0;
  // The last one first, which tells whether it is committed at all. Then by halves.
  let middle = left.length - 1;
  let end = left.length;
  while (start < end) {
    const index = left[middle] ?? 0;
    const told = await toldAt(commits[index] ?? "");
    if ("found" in told) {
      first = index;
      end = middle;
    } else if (told.isSaid) {
      left.splice(middle, 1);
      end -= 1;
    } else if (first === commits.length) {
      return first;
    } else {
      start = middle + 1;
    }
    middle = first === commits.length ? end - 1 : Math.floor((start + end) / 2);
  }
  return first;
}

/**
 * The first of these commits that has it, when the map already says it at the first and the code comes
 * and can go again. It mostly comes at once, so the steps are small at the start and grow.
 */
async function firstOfCode<Found>({
  commits,
  toldAt,
}: {
  commits: string[];
  toldAt: ToldAt<Found>;
}): Promise<string | undefined> {
  let before = -1;
  let index = 0;
  while (before < commits.length - 1) {
    if ("found" in (await toldAt(commits[index] ?? ""))) {
      break;
    }
    before = index;
    index = Math.min(commits.length - 1, index + 1 + Math.floor(index / 4));
  }
  if (before === commits.length - 1) {
    return undefined;
  }
  while (index - before > 1) {
    const middle = Math.floor((before + index) / 2);
    if ("found" in (await toldAt(commits[middle] ?? ""))) {
      index = middle;
    } else {
      before = middle;
    }
  }
  return commits[index];
}

/**
 * What is looked for as it was when it was written. What a merge brought was written on the branch,
 * where the code can be older than what it was merged with. A map that is committed before its code
 * has it from the commit that brings that.
 */
async function firstWritten<Found>({
  root,
  folders,
  from,
  to,
  toldAt,
}: {
  root: string;
  /** Those the map is and was in. */
  folders: string[];
  from: string;
  to: string;
  toldAt: ToldAt<Found>;
}): Promise<Found | undefined> {
  /** As it was on a branch that this commit merged. */
  async function onBranchOf(revision: string): Promise<Found | undefined> {
    const [, onto = "", ...merged] = gitOnce({
      root,
      args: ["rev-list", "--parents", "--max-count=1", revision],
    })
      .trim()
      .split(" ");
    for (const branch of merged) {
      const written = await firstWritten({
        root,
        folders,
        from: onto,
        to: branch,
        toldAt,
      });
      if (written !== undefined) {
        return written;
      }
    }
    return undefined;
  }

  async function writtenAt(revision: string): Promise<Found | undefined> {
    const written = await onBranchOf(revision);
    const told = await toldAt(revision);
    return written ?? ("found" in told ? told.found : undefined);
  }

  const commits = commitsBetween({ root, folders, from, to });
  const first = await firstOfMap({ commits, toldAt });
  // Those right before it that have the words alone, from the one that wrote them.
  let oldest = first;
  while (oldest >= 0) {
    const told = await toldAt(commits[oldest - 1] ?? from);
    if ("found" in told || !told.isSaid) {
      break;
    }
    oldest -= 1;
  }
  for (let index = oldest; index < first; index += 1) {
    const revision = commits[index] ?? from;
    const next = commits[index + 1];
    const told = await toldAt(revision);
    if ("isUnreadable" in told && told.isUnreadable && index < first - 1) {
      // It was mended by another commit to the map, and not by one that brought code.
      continue;
    }
    const written = index < 0 ? undefined : await onBranchOf(revision);
    if (written !== undefined) {
      return written;
    }
    const brought = await firstOfCode({
      commits: commitsBetween({ root, from: revision, to: next ?? to }).filter(
        (commit) => commit !== next
      ),
      toldAt,
    });
    if (brought !== undefined) {
      return writtenAt(brought);
    }
  }
  const revision = commits[first];
  return revision === undefined ? undefined : writtenAt(revision);
}

/** Each of these once, with all there is to read it again for. */
function eachOnce<Named extends { because: string[] }>(
  all: Named[],
  keyOf: (named: Named) => string
): Named[] {
  return [...Map.groupBy(all, keyOf).values()].flatMap((same) =>
    same.slice(0, 1).map((first) => ({
      ...first,
      because: [...new Set(same.flatMap(({ because }) => because))],
    }))
  );
}

/**
 * The sentences of a map whose code changed since a commit and whose words did not, and the flows
 * that tell of something which did. One that was written after it counts from the commit that wrote
 * it.
 */
export async function rereadSince({
  loaded: { folder: named, map, items, claims, textNow },
  base,
}: {
  loaded: LoadedMap;
  base: MapChanges["base"];
}): Promise<Pick<MapChanges, "claims" | "reread">> {
  const root = realpathSync(findRoot(named));
  const folder = realpathSync(named);
  const after = { map, items, claims, textNow };
  const moved = earlierFolders(folder);
  const folders = [folder, ...moved];
  const before = await versionAt({ root, folder, before: moved, base });
  const earlier = before?.claims ?? [];

  /** One commit of many can hold a map that did not work, which takes as long to find out. */
  const unreadable = new Set<string>();

  async function loadedAt(
    revision: string
  ): Promise<ReadVersion | "unreadable" | undefined> {
    if (unreadable.has(revision)) {
      return "unreadable";
    }
    try {
      const base = { name: revision, revision };
      return await versionAt({ root, folder, before: moved, base });
    } catch {
      unreadable.add(revision);
      return "unreadable";
    }
  }

  const head = git({ folder: root, args: ["rev-parse", "HEAD"] }).trim();

  /** Looks for what the base does not have yet. */
  function written<Found>({
    to = head,
    toldIn,
  }: {
    /** The last commit that can have it. */
    to?: string | undefined;
    toldIn: (version: ReadVersion) => Told<Found>;
  }): Promise<Found | undefined> {
    return firstWritten({
      root,
      folders,
      from: base.revision,
      to,
      async toldAt(revision) {
        const version = await loadedAt(revision);
        if (version === "unreadable") {
          return { isSaid: true, isUnreadable: true };
        }
        return version === undefined ? { isSaid: false } : toldIn(version);
      },
    });
  }

  /** A claim as it was when it got a proof. */
  function claimWhen(later: LaterClaim, to?: string) {
    return written({
      to,
      toldIn(version) {
        const claim = laterClaimIn({ later, claims: version.claims });
        return claim === undefined
          ? { isSaid: isSaidIn({ later, ...version }) }
          : { found: claim };
      },
    });
  }

  /** The version in which a flow came to tell of something. */
  function versionWhen({
    flow,
    asIn,
    to,
  }: {
    flow: ToldFlow;
    /** The version that the flow was read in, which says what its names stand for. */
    asIn: Pick<ReadVersion, "items">;
    to?: string;
  }) {
    return written({
      to,
      toldIn(version) {
        const told = doesTell({ flow, asIn, version });
        return told === true
          ? { found: version }
          : { isSaid: told === "by name" };
      },
    });
  }

  const found = claimsToReread({ before: earlier, after: claims, textNow });
  for (const later of laterClaims({ before: earlier, after: claims })) {
    const was = await claimWhen(later);
    if (was !== undefined) {
      found.push(
        ...claimsToReread({ before: [was], after: [later.claim], textNow })
      );
    }
  }
  const reread = before === undefined ? [] : flowsToReread({ before, after });
  for (const flow of laterFlows({ before, after })) {
    const was = await versionWhen({ flow, asIn: after });
    if (was !== undefined) {
      const changed = flowsToReread({ before: was, after });
      reread.push(...changed.filter(({ id }) => id === flow.id));
    }
  }

  // What came after the base and is gone again, which neither of the two tells of.
  const lookedAt = new Set<string>();
  function isNew(key: string): boolean {
    const isFirst = !lookedAt.has(key);
    lookedAt.add(key);
    return isFirst;
  }
  // Each version since then, as any line of a map can take something off what it says.
  const args = [
    ...["rev-list", `${base.revision}..HEAD`, "--"],
    ...pathsOf({ root, folders }),
  ];
  const versions = git({ folder: root, args }).split("\n").filter(Boolean);
  for (const revision of versions) {
    const between = await loadedAt(revision);
    if (between === "unreadable" || between === undefined) {
      continue;
    }
    for (const later of lostClaims({
      before: earlier,
      between: between.claims,
      after: claims,
    })) {
      const { file, from } = later.added ?? {};
      const was = isNew([later.key, file, from].join("\n"))
        ? await claimWhen(later, revision)
        : undefined;
      if (was !== undefined) {
        found.push(
          ...claimsThatLost({ between: [was], after: claims, textNow })
        );
      }
    }
    for (const flow of lostFlows({ before, between, after })) {
      // A number can have been of several things in turn.
      const texts = Object.entries(flow.tells ?? {}).flatMap(([list, names]) =>
        (between.items.get(list) ?? [])
          .filter(({ name }) => names.includes(name))
          .map(({ text }) => text)
      );
      const was = isNew(JSON.stringify([flow.id, flow.tells, texts]))
        ? await versionWhen({ flow, asIn: between, to: revision })
        : undefined;
      if (was !== undefined) {
        const changed = flowsToReread({ before: was, after });
        reread.push(...changed.filter(({ id }) => id === flow.id));
      }
    }
  }
  return {
    claims: listedClaims(found),
    reread: eachOnce(reread, ({ id }) => id),
  };
}
