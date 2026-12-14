// What the user's friends play, from the client's friend store, read anew at each ask.
import { callOf, held, idOf, listIn, memberOf, numberOf, textOf } from "./client-reads";

/**
 * One friend as the client's friend store keeps them.
 * @since 0.4.0
 */
export interface Friend {
  /** The hash the client names the friend's avatar by. */
  readonly avatarHash?: string;
  /** The app the friend plays now. */
  readonly playingAppId?: number;
  /** The app the client last saw the friend play. */
  readonly lastSeenPlayingAppId?: number;
  /**
   * When the client saw the friend stop playing, in milliseconds since the epoch. The client sets
   * it for a stop it sees, not one from before it started, and does not keep it across restarts.
   */
  readonly lastSeenPlayingAt?: number;
}

/**
 * What the client offers the friend reader now.
 * @since 0.4.0
 */
export interface FriendStoreReport {
  /** Whether the client holds its friend store. */
  readonly store: boolean;
  /** Whether the store has made its list of friends. */
  readonly list: boolean;
}

/**
 * Reads the user's friends.
 * @since 0.4.0
 */
export interface FriendStore {
  /** Every friend, in the client's order; undefined until the client has made the list. */
  friends(): readonly Friend[] | undefined;
  /** What the client offers now. */
  report(): FriendStoreReport;
}

/**
 * What the reader of the user's friends is made over.
 * @category Friends
 */
export interface FriendStoreDeps {
  /** The object the client keeps its friend store on. */
  readonly global: object;
}

const STORE = "friendStore";
const LIST = "allFriends";

// The client keeps the time as a `Date`.
const timeOf = (value: unknown) => {
  const time = numberOf(callOf(value, "getTime"));
  return time !== undefined && time > 0 ? time : undefined;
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
    lastSeenPlayingAt: timeOf(memberOf(raw, "m_dtLastSeenPlaying")),
  });
}

/**
 * The reader of the user's friends, over the object given rather than the global one.
 * @category Friends
 */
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
