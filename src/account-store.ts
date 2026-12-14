// The signed-in account, from the client's own state: its SteamID64 and, where the client holds
// one, a country. Read anew at each ask; the client sends no notice of a sign-in, since it starts
// over for one.
import { callOf, memberOf, textOf } from "./client-reads";

/**
 * The signed-in user as the client's state holds it.
 * @since 0.4.0
 */
export interface SignedInUser {
  /** The account's SteamID64, as text. */
  readonly steamId: string;
  /**
   * The account's country, as a two-letter code; left out when the client's user holds none, as
   * on the client's current builds.
   */
  readonly countryCode?: string;
}

/**
 * What the client offers the account reader now.
 * @since 0.4.0
 */
export interface AccountStoreReport {
  /** Whether the client holds its own state, which holds the user. */
  readonly state: boolean;
  /** Whether a user is signed in now. */
  readonly signedIn: boolean;
}

/**
 * Reads the signed-in account.
 * @since 0.4.0
 */
export interface AccountStore {
  /** The user signed in now; undefined while nobody is. */
  user(): SignedInUser | undefined;
  /**
   * The country the client itself names, as a two-letter code, whoever is signed in; undefined
   * when the client holds none, as on its current builds.
   */
  clientCountryCode(): string | undefined;
  /** What the client offers now. */
  report(): AccountStoreReport;
}

/**
 * What the reader of the signed-in account is made over.
 * @category Account
 */
export interface AccountStoreDeps {
  /** The object the client keeps its own state on. */
  readonly global: object;
}

const STATE = "App";
const CLIENT_COUNTRY = "g_strCountryCode";
const STEAM_ID = /^7656119\d{10}$/;
// The id the client holds while nobody is signed in yet. Ids have one length, so comparing them as
// text orders them.
const NOBODY = "76561197960265728";
const COUNTRY = /^[A-Za-z]{2}$/;

function userIn(state: unknown): unknown {
  return callOf(state, "GetCurrentUser") ?? memberOf(state, "m_CurrentUser");
}

const countryOf = (value: unknown) => {
  const text = textOf(value);
  return text !== undefined && COUNTRY.test(text) ? text : undefined;
};

const steamIdOf = (user: unknown) => {
  const id = textOf(memberOf(user, "strSteamID"));
  return id !== undefined && STEAM_ID.test(id) && id > NOBODY ? id : undefined;
};

/**
 * The signed-in user a client user object tells; undefined while nobody is signed in.
 * @category Account
 */
export function signedInUserOf(user: unknown): SignedInUser | undefined {
  const steamId = steamIdOf(user);
  if (steamId === undefined) return undefined;
  const countryCode =
    countryOf(memberOf(user, "strCountryCode")) ?? countryOf(memberOf(user, "strCountry"));
  return Object.freeze(countryCode ? { steamId, countryCode } : { steamId });
}

/**
 * The reader of the signed-in account, over the object given rather than the global one.
 * @category Account
 */
export function accountStoreOver(deps: AccountStoreDeps): AccountStore {
  const { global } = deps;
  const user = () => signedInUserOf(userIn(memberOf(global, STATE)));
  return {
    user,
    clientCountryCode: () => countryOf(memberOf(global, CLIENT_COUNTRY)),
    report: () => ({
      state: memberOf(global, STATE) !== undefined,
      signedIn: user() !== undefined,
    }),
  };
}
