// The apps a user wishes for on Steam: the signed-in user's, as the store gives them to the session
// the client keeps signed in, and any account's, as Steam's public Web API gives them with the day
// each was added. One ask per read, with nothing kept between reads.
import { idOf, memberOf } from "./client-reads";

/**
 * One app on a wishlist.
 * @since 0.7.0
 */
export interface WishlistItem {
  /** The app's id. */
  readonly appId: number;
  /** When the user added it, in seconds since 1970; absent where the answer gives no date. */
  readonly addedAt?: number;
}

/**
 * Why a read gave no wishlist: `bad-account`, not a SteamID64; `unreachable`, the ask did not
 * reach Steam or its answer could not be read (no network, a blocked ask, an abort); `refused`,
 * Steam answered with an error status; `no-list`, Steam answered without a list, as for a session
 * nobody is signed in to.
 * @since 0.7.0
 */
export type WishlistRefusal = "bad-account" | "unreachable" | "refused" | "no-list";

/**
 * What a read of a wishlist came to.
 * @since 0.7.0
 */
export type WishlistRead =
  | { readonly ok: true; readonly items: readonly WishlistItem[] }
  | { readonly ok: false; readonly reason: WishlistRefusal };

/**
 * The part of an HTTP answer the reader uses.
 * @since 0.7.0
 */
export interface WishlistAnswer {
  /** Whether the status is a success. */
  readonly ok: boolean;
  /** The body, read as JSON. */
  json(): Promise<unknown>;
}

/**
 * A function that asks an address and answers it, as `fetch` does. The session's read asks with
 * `credentials: "include"`, so the store sees the session the client keeps signed in.
 * @since 0.7.0
 */
export type WishlistFetch = (
  address: string,
  init?: { readonly signal?: AbortSignal; readonly credentials?: "include" },
) => Promise<WishlistAnswer>;

/**
 * What a read takes; every option may be left out.
 * @since 0.7.0
 */
export interface WishlistReadOptions {
  /** Ends the ask early; the read then answers `unreachable`. */
  readonly signal?: AbortSignal;
}

/**
 * What the reader offers now.
 * @since 0.7.0
 */
export interface WishlistReport {
  /** Whether it holds a function to ask Steam with. */
  readonly fetch: boolean;
}

/**
 * Reads wishlists from Steam.
 * @since 0.7.0
 */
export interface Wishlist {
  /**
   * The signed-in user's wishlist, as the store gives it to the session the client keeps: the app
   * ids in the store's order, with no dates.
   */
  session(options?: WishlistReadOptions): Promise<WishlistRead>;
  /**
   * The wishlist of the account with this SteamID64, as Steam's public Web API gives it: each app
   * with when it was added, in the store's order, the same as the session's.
   */
  account(steamId: string, options?: WishlistReadOptions): Promise<WishlistRead>;
  /** What the reader offers now. */
  report(): WishlistReport;
}

/**
 * What `wishlistOver` asks Steam with.
 * @category Wishlist
 */
export interface WishlistDeps {
  /** The function that asks an address; undefined when there is none. */
  readonly fetch?: WishlistFetch;
}

const SESSION = "https://store.steampowered.com/dynamicstore/userdata/";
const ACCOUNT = "https://api.steampowered.com/IWishlistService/GetWishlist/v1/";
const STEAM_ID = /^7656119\d{10}$/;

const refused = (reason: WishlistRefusal): WishlistRead => Object.freeze({ ok: false, reason });

const listOf = (items: WishlistItem[] | undefined): WishlistRead =>
  items ? Object.freeze({ ok: true, items: Object.freeze(items) }) : refused("no-list");

// Every entry an app id, or no list at all: a list with anything else is not the one asked for.
function idsOf(list: unknown): WishlistItem[] | undefined {
  if (!Array.isArray(list)) return undefined;
  const ids = list.map(idOf);
  return ids.every((id) => id !== undefined)
    ? ids.map((appId) => Object.freeze({ appId }))
    : undefined;
}

/**
 * The items of the store's answer to the session's read; undefined when it holds no list.
 * @category Wishlist
 */
export const sessionWishlistOf = (body: unknown): WishlistItem[] | undefined =>
  idsOf(memberOf(body, "rgWishlist"));

function accountItemOf(raw: unknown): WishlistItem | undefined {
  const appId = idOf(memberOf(raw, "appid"));
  if (appId === undefined) return undefined;
  const addedAt = idOf(memberOf(raw, "date_added"));
  return Object.freeze(addedAt === undefined ? { appId } : { appId, addedAt });
}

/**
 * The items of the Web API's answer for an account; undefined when it holds no list.
 * @category Wishlist
 */
export function accountWishlistOf(body: unknown): WishlistItem[] | undefined {
  const list = memberOf(memberOf(body, "response"), "items");
  if (!Array.isArray(list)) return undefined;
  const items = list.map(accountItemOf);
  return items.every((item) => item !== undefined) ? items : undefined;
}

async function ask(
  fetch: WishlistFetch,
  address: string,
  init: Parameters<WishlistFetch>[1],
  itemsOf: (body: unknown) => WishlistItem[] | undefined,
): Promise<WishlistRead> {
  let body: unknown;
  try {
    const answer = await fetch(address, init);
    if (!answer.ok) return refused("refused");
    body = await answer.json();
  } catch {
    return refused("unreachable");
  }
  return listOf(itemsOf(body));
}

const isSteamId = (value: unknown): value is string =>
  typeof value === "string" && STEAM_ID.test(value);

function accountRead(
  fetch: WishlistFetch | undefined,
  steamId: string,
  signal: AbortSignal | undefined,
): Promise<WishlistRead> {
  if (!isSteamId(steamId)) return Promise.resolve(refused("bad-account"));
  if (!fetch) return Promise.resolve(refused("unreachable"));
  const init = signal ? { signal } : undefined;
  return ask(fetch, `${ACCOUNT}?steamid=${steamId}`, init, accountWishlistOf);
}

/**
 * The reader of wishlists, over the function given.
 * @category Wishlist
 */
export function wishlistOver(deps: WishlistDeps): Wishlist {
  const { fetch } = deps;
  return {
    session: (options = {}) =>
      fetch
        ? ask(fetch, SESSION, { credentials: "include", signal: options.signal }, sessionWishlistOf)
        : Promise.resolve(refused("unreachable")),
    account: (steamId, options = {}) => accountRead(fetch, steamId, options.signal),
    report: () => ({ fetch: fetch !== undefined }),
  };
}
