// The signed-in account, from the client's own state: its SteamID64 and, where the client holds
// one, a country; the country the client places its connection in; the account's country, the first
// of those the client names; and the accounts the client keeps on this device to sign in with. Read
// anew at each ask. The client sends no notice of a sign-in, since it starts over for one; its
// scripting object tells when the kept accounts change.
import {
  answerOf,
  callOf,
  held,
  listIn,
  memberOf,
  noticesOver,
  offers,
  registerWith,
  textOf,
} from "./client-reads";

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
 * An account the client keeps on this device to sign in with.
 * @since 0.4.0
 */
export interface KnownAccount {
  /** The account's SteamID64, as text. */
  readonly steamId: string;
  /** The name the account shows to others; left out when the client holds none for it. */
  readonly personaName?: string;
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
  /** Whether the client holds its list of the accounts it keeps on this device. */
  readonly accounts: boolean;
  /** Whether the scripting object offers the notice of the kept accounts changing. */
  readonly notice: boolean;
  /** Whether the reader holds a registration for that notice now. */
  readonly registered: boolean;
  /** Whether the scripting object offers the country of the connection. @since 0.7.0 */
  readonly connectionCountry: boolean;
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
  /**
   * The country the client places its connection to Steam in, by the network address, as a
   * two-letter code; undefined when the client answers with none.
   * @since 0.7.0
   */
  connectionCountry(): Promise<string | undefined>;
  /**
   * The signed-in account's country, as two capital letters: the user's own where the client
   * holds one, else the client's, else the connection's; undefined while nobody is signed in or
   * the client names none. Asks the client only when it holds neither of the first two.
   * @since 0.8.0
   */
  country(): Promise<string | undefined>;
  /**
   * The accounts the client keeps on this device, each once, in the client's order; undefined
   * while the client holds no such list. An account the client names no SteamID64 for is left
   * out.
   */
  accounts(): readonly KnownAccount[] | undefined;
  /**
   * Tells the listener when the kept accounts may have changed; read them again with
   * {@link AccountStore.accounts}. The first listener registers with the client, the last one to
   * leave takes the registration off. Answers the remover.
   */
  subscribe(listener: () => void): () => void;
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
const ACCOUNTS = "loginStore";
const SCRIPTING = "SteamClient";
const USER = "User";
const NOTICE = "RegisterForLoginUsersChanged";
const CONNECTION_COUNTRY = "GetIPCountry";
const STEAM_ID = /^7656119\d{10}$/;
// The id the client holds while nobody is signed in yet. Ids have one length, so comparing them as
// text orders them.
const NOBODY = "76561197960265728";
const COUNTRY = /^[A-Za-z]{2}$/;
// A kept account carries no id of its own: the client names its avatar's file by its SteamID64.
const AVATAR_FILE = /(?:^|[\\/])(7656119\d{10})\.[A-Za-z]+$/;

function userIn(state: unknown): unknown {
  return callOf(state, "GetCurrentUser") ?? memberOf(state, "m_CurrentUser");
}

const countryOf = (value: unknown) => {
  const text = textOf(value);
  return text !== undefined && COUNTRY.test(text) ? text : undefined;
};

type CountrySources = Pick<AccountStore, "user" | "clientCountryCode" | "connectionCountry">;

async function accountCountryOf(sources: CountrySources): Promise<string | undefined> {
  const user = sources.user();
  if (user === undefined) return undefined;
  const held = user.countryCode ?? sources.clientCountryCode();
  return (held ?? (await sources.connectionCountry()))?.toUpperCase();
}

const steamIdIn = (id: string | undefined) =>
  id !== undefined && STEAM_ID.test(id) && id > NOBODY ? id : undefined;

const steamIdOf = (user: unknown) => steamIdIn(textOf(memberOf(user, "strSteamID")));

const avatarIdOf = (account: unknown) =>
  steamIdIn(AVATAR_FILE.exec(textOf(memberOf(account, "avatarUrl")) ?? "")?.[1]);

function accountsIn(store: unknown): unknown[] | undefined {
  return listIn(callOf(store, "GetLoginUsers")) ?? listIn(memberOf(store, "m_vecLoginUsers"));
}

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
 * An account a client's kept sign-in tells; undefined when the client names no SteamID64 for it.
 * @category Account
 */
export function knownAccountOf(raw: unknown): KnownAccount | undefined {
  const steamId = avatarIdOf(raw);
  if (steamId === undefined) return undefined;
  return held({ steamId, personaName: textOf(memberOf(raw, "personaName")) });
}

function knownAccountsOf(list: readonly unknown[]): readonly KnownAccount[] {
  const known = list.map(knownAccountOf).filter((account) => account !== undefined);
  const first = (account: KnownAccount, at: number) =>
    known.findIndex((other) => other.steamId === account.steamId) === at;
  return Object.freeze(known.filter(first));
}

/**
 * The reader of the signed-in account, over the object given rather than the global one.
 * @category Account
 */
export function accountStoreOver(deps: AccountStoreDeps): AccountStore {
  const { global } = deps;
  const user = () => signedInUserOf(userIn(memberOf(global, STATE)));
  const list = () => accountsIn(memberOf(global, ACCOUNTS));
  const scripting = () => memberOf(memberOf(global, SCRIPTING), USER);
  const notices = noticesOver<void>((tell) =>
    [registerWith(scripting(), NOTICE, () => tell())].flatMap((made) => made ?? []),
  );
  const countries: CountrySources = {
    user,
    clientCountryCode: () => countryOf(memberOf(global, CLIENT_COUNTRY)),
    connectionCountry: () =>
      answerOf(() => callOf(scripting(), CONNECTION_COUNTRY)).then(countryOf),
  };
  return {
    ...countries,
    country: () => accountCountryOf(countries),
    accounts: () => {
      const accounts = list();
      return accounts && knownAccountsOf(accounts);
    },
    subscribe: notices.subscribe,
    report: () => ({
      state: memberOf(global, STATE) !== undefined,
      signedIn: user() !== undefined,
      accounts: list() !== undefined,
      notice: offers(scripting(), NOTICE),
      registered: notices.live() > 0,
      connectionCountry: offers(scripting(), CONNECTION_COUNTRY),
    }),
  };
}
