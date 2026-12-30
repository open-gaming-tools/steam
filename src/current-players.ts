// How many people play an app on Steam right now, as Steam's public Web API counts them: one ask per
// read, with nothing kept between reads. Only the capacity: how often to ask, what to keep and what
// to make of the number are the caller's.
import { idOf, memberOf, numberOf } from "./client-reads";

/**
 * Why a read gave no count: `bad-app`, not a Steam app id; `unreachable`, the ask did not reach
 * Steam or its answer could not be read (no network, a blocked cross-origin ask, an abort);
 * `refused`, Steam answered with an error status and nothing of its own; `no-count`, Steam answered
 * without a count, as for an app it does not count, which comes with an error status.
 * @since 0.6.0
 */
export type CurrentPlayersRefusal = "bad-app" | "unreachable" | "refused" | "no-count";

/**
 * What a read of the current players came to.
 * @since 0.6.0
 */
export type CurrentPlayersRead =
  | { readonly ok: true; readonly count: number }
  | { readonly ok: false; readonly reason: CurrentPlayersRefusal };

/**
 * The part of an HTTP answer the reader uses.
 * @since 0.6.0
 */
export interface CurrentPlayersAnswer {
  /** Whether the status is a success. */
  readonly ok: boolean;
  /** The body, read as JSON. */
  json(): Promise<unknown>;
}

/**
 * A function that asks an address and answers it, as `fetch` does; a host can pass one that asks
 * from outside the client's page, where a cross-origin ask from the page is blocked.
 * @since 0.6.0
 */
export type CurrentPlayersFetch = (
  address: string,
  init?: { readonly signal?: AbortSignal },
) => Promise<CurrentPlayersAnswer>;

/**
 * What a read takes; every option may be left out.
 * @since 0.6.0
 */
export interface CurrentPlayersReadOptions {
  /** Ends the ask early; the read then answers `unreachable`. */
  readonly signal?: AbortSignal;
}

/**
 * What the reader offers now.
 * @since 0.6.0
 */
export interface CurrentPlayersReport {
  /** Whether it holds a function to ask Steam with. */
  readonly fetch: boolean;
}

/**
 * Reads how many people play an app on Steam right now.
 * @since 0.6.0
 */
export interface CurrentPlayers {
  /** One ask to Steam's public Web API for the app's current player count. */
  read(appId: number, options?: CurrentPlayersReadOptions): Promise<CurrentPlayersRead>;
  /** The address one read asks, or undefined for an id that is not an app's. */
  address(appId: number): string | undefined;
  /** What the reader offers now. */
  report(): CurrentPlayersReport;
}

/**
 * What `currentPlayersOver` asks Steam with.
 * @category Current players
 */
export interface CurrentPlayersDeps {
  /** The function that asks an address; undefined when there is none. */
  readonly fetch?: CurrentPlayersFetch;
}

const ENDPOINT = "https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/";
// Steam's answer for a count it gives.
const COUNTED = 1;

const refused = (reason: CurrentPlayersRefusal): CurrentPlayersRead =>
  Object.freeze({ ok: false, reason });

/**
 * The count in Steam's answer, or undefined when the answer holds none.
 * @category Current players
 */
export function currentPlayersOf(body: unknown): number | undefined {
  const response = memberOf(body, "response");
  if (memberOf(response, "result") !== COUNTED) return undefined;
  const count = numberOf(memberOf(response, "player_count"));
  return count !== undefined && Number.isInteger(count) && count >= 0 ? count : undefined;
}

// Steam answers an app it does not count with an error status and a result of its own.
const refusalOf = (body: unknown): CurrentPlayersRead =>
  numberOf(memberOf(memberOf(body, "response"), "result")) === undefined
    ? refused("refused")
    : refused("no-count");

const addressOf = (appId: number): string | undefined =>
  idOf(appId) === undefined ? undefined : `${ENDPOINT}?appid=${appId}`;

// What the answer's body holds, or undefined when it cannot be read.
const bodyOf = (answer: CurrentPlayersAnswer): Promise<{ readonly body: unknown } | undefined> =>
  Promise.resolve()
    .then(() => answer.json())
    .then(
      (body) => ({ body }),
      () => undefined,
    );

async function ask(
  fetch: CurrentPlayersFetch,
  address: string,
  signal: AbortSignal | undefined,
): Promise<CurrentPlayersRead> {
  const answer = await Promise.resolve()
    .then(() => fetch(address, signal ? { signal } : undefined))
    .catch(() => undefined);
  if (answer === undefined) return refused("unreachable");
  const read = await bodyOf(answer);
  if (!answer.ok) return refusalOf(read?.body);
  if (read === undefined) return refused("unreachable");
  const count = currentPlayersOf(read.body);
  return count === undefined ? refused("no-count") : Object.freeze({ ok: true, count });
}

/**
 * The reader of the current players, over the function given.
 * @category Current players
 */
export function currentPlayersOver(deps: CurrentPlayersDeps): CurrentPlayers {
  return {
    read: (appId, options = {}) => {
      const address = addressOf(appId);
      if (address === undefined) return Promise.resolve(refused("bad-app"));
      if (!deps.fetch) return Promise.resolve(refused("unreachable"));
      return ask(deps.fetch, address, options.signal);
    },
    address: addressOf,
    report: () => ({ fetch: deps.fetch !== undefined }),
  };
}
