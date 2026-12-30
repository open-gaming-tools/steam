// A reader's searches, each one made only when a caller asks.
import { RETRIES } from "./resolve";

export const SEARCHES = 1 + RETRIES;
const REST = 2_000;

export interface Searched {
  readonly searches: number;
  // When the last search began.
  readonly searchedAt: number;
}

export const searchesLeft = ({ searches }: Searched): number => Math.max(SEARCHES - searches, 0);

const dueAt = (one: Searched): number => (searchesLeft(one) > 0 ? 0 : one.searchedAt + REST);

/** How long until one of these may be looked for: 0 for now, undefined with none of them. */
export const restOf = (open: readonly Searched[], now: number): number | undefined =>
  open.length > 0 ? Math.max(0, Math.min(...open.map(dueAt)) - now) : undefined;

/** Makes the read and answers what it gives. */
export function inTurn<T>(
  rest: number,
  after: (ms: number, task: () => void) => () => void,
  read: () => Promise<T>,
): Promise<T> {
  if (rest === 0) return read();
  return new Promise<void>((resolve) => void after(rest, resolve)).then(read);
}
