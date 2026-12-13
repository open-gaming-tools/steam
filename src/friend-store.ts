// What the user's friends play, from the client's friend store, read anew at each ask.
import { held, idOf, listIn, memberOf, numberOf, textOf } from "./client-reads";

/** One friend as the client's friend store keeps them. */
export interface Friend {
  /** The hash the client names the friend's avatar by. */
  readonly avatarHash?: string;
  /** The app the friend plays now. */
  readonly playingAppId?: number;
  /** The app the client last saw the friend play. */
  readonly lastSeenPlayingAppId?: number;
  /** When the client last saw the friend play, in seconds since the epoch. */
  readonly lastSeenPlaying?: number;
}

/** What the client offers the friend reader now. */
export interface FriendStoreReport {
  /** Whether the client holds its friend store. */
  readonly store: boolean;
  /** Whether the store has made its list of friends. */
  readonly list: boolean;
}

/** Reads the user's friends. */
export interface FriendStore {
  /** Every friend, in the client's order; undefined until the client has made the list. */
  friends(): readonly Friend[] | undefined;
  /** What the client offers now. */
  report(): FriendStoreReport;
}

/** @category Friends */
export interface FriendStoreDeps {
  readonly global: object;
}

const STORE = "friendStore";
const LIST = "allFriends";

const positive = (value: unknown) => {
  const number = numberOf(value);
  return number !== undefined && number > 0 ? number : undefined;
};

/**
 * A friend of the client's as a `Friend`.
 * @category Friends
 */
export function friendOf(raw: unknown): Friend {
  const persona = memberOf(raw, "m_persona");
  return held({
    avatarHash: textOf(memberOf(persona, "m_strAvatarHash")),
    playingAppId: idOf(memberOf(persona, "m_unGamePlayedAppID")),
    lastSeenPlayingAppId: idOf(memberOf(raw, "m_nAppIDLastSeenPlaying")),
    lastSeenPlaying: positive(memberOf(raw, "m_dtLastSeenPlaying")),
  });
}

/** @category Friends */
export function friendStoreOver(deps: FriendStoreDeps): FriendStore {
  const { global } = deps;
  const list = () => listIn(memberOf(memberOf(global, STORE), LIST));
  return {
    friends: () => {
      const friends = list();
      return friends && Object.freeze(friends.map(friendOf));
    },
    report: () => ({
      store: memberOf(global, STORE) !== undefined,
      list: list() !== undefined,
    }),
  };
}
