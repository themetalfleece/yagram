import type { Live } from "#config/page-map.types.ts";

/** What the bar holds that a page which is loaded again must not lose. */
export interface Draft {
  question: string;
  /** The answer that waits for the reader, where there is one. */
  ready?: { id: string; address: string } | undefined;
  /** The id of the answer the question follows up on. */
  follows?: string | undefined;
  /** Why the last question failed. */
  problem?: string | undefined;
  /** Whether the question has several lines of room. */
  isLarge?: boolean | undefined;
  /** Whether the reader was typing. */
  isTyping: boolean;
  /** The id of the answer that had the focus. */
  reads?: string | undefined;
}

const EMPTY: Draft = { question: "", isTyping: false };

const STORAGE_KEY = "yagram question";

interface Kept {
  token: string;
  /** The map's. */
  title: string;
  draft: Draft;
}

/**
 * What the page held as it was left. After a restart of the server its answers are gone, and what
 * was typed still holds, unless another map is served at the address now.
 */
export function readDraft({ token }: Live): Draft {
  try {
    const kept: Kept | null = JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) ?? "null"
    );
    if (kept?.token === token) {
      return kept.draft;
    }
    if (kept?.title !== document.title) {
      return EMPTY;
    }
    const { question, isLarge, isTyping } = kept.draft;
    return { question, isLarge, isTyping };
  } catch {
    return EMPTY;
  }
}

export function keepDraft({
  live: { token },
  draft,
}: {
  live: Live;
  draft: Draft;
}): void {
  const kept: Kept = { token, title: document.title, draft };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
  } catch {
    // A browser that keeps nothing starts with an empty bar.
  }
}
