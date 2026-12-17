// The user's friends from the client's friend store: who they are, how they show to others and
// what they play, the user's own presence and the groups the user made. Read anew at each ask;
// nothing here changes a presence. The friends interface's store tells when a presence changes.
import {
  callOf,
  flagOf,
  held,
  idOf,
  listIn,
  memberOf,
  noticesOver,
  numberOf,
  offers,
  registerWith,
  textOf,
} from "./client-reads";

/**
 * How someone shows to others: the states the client knows by these names. A friend who chose to
 * show as invisible reads `offline`, as the client gives it.
 * @since 0.4.0
 */
export type PersonaState =
  | "offline"
  | "online"
  | "busy"
  | "away"
  | "snooze"
  | "looking-to-trade"
  | "looking-to-play"
  | "invisible";

/**
 * One friend, or the user, as the client's friend store keeps them.
 * @since 0.4.0
 */
export interface Friend {
  /** The SteamID64 the client gives, as text. */
  readonly steamId?: string;
  /** The name they show to others. */
  readonly name?: string;
  /** The name the user gave them. */
  readonly nickname?: string;
  /** How they show to others now. */
  readonly state?: PersonaState;
  /** Whether they play now, a Steam game or another one. */
  readonly inGame?: boolean;
  /** The address of their avatar at full size, as the client makes it. */
  readonly avatarUrl?: string;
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
 * A group of friends the user made.
 * @since 0.4.0
 */
export interface FriendGroup {
  /** The client's number for the group. */
  readonly id: number;
  /** The name the user gave it. */
  readonly name?: string;
  /** The SteamID64 of each friend in it, in the client's order. */
  readonly memberIds: readonly string[];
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
  /** Whether the client holds the user's own presence. */
  readonly self: boolean;
  /** Whether the client holds the list of the groups the user made. */
  readonly groups: boolean;
  /** Whether the friends interface's store offers its notice of a presence changing. */
  readonly notice: boolean;
  /** Whether the reader holds a registration for that notice now. */
  readonly registered: boolean;
}

/**
 * Reads the user's friends, the user's own presence and the user's groups.
 * @since 0.4.0
 */
export interface FriendStore {
  /** Every friend, in the client's order; undefined until the client has made the list. */
  friends(): readonly Friend[] | undefined;
  /** The user as others see them; undefined while the client holds no presence of the user's. */
  self(): Friend | undefined;
  /** The groups the user made, in the client's order; undefined while the client holds none. */
  groups(): readonly FriendGroup[] | undefined;
  /**
   * Tells the listener when a presence may have changed, or what someone plays; read again. The
   * first listener registers with the client, the last one to leave takes the registrations off.
   * Answers the remover.
   */
  subscribe(listener: () => void): () => void;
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
const INTERFACE = "m_FriendsUIFriendStore";
const GROUPS = "FriendGroupStore";
const NOTICES = ["AddPersonaStateChangedCallback", "AddPlayerGameChangedCallback"];
const STEAM_ID = /^7656119\d{10}$/;

// The client's numbers for each state.
const STATES: readonly PersonaState[] = [
  "offline",
  "online",
  "busy",
  "away",
  "snooze",
  "looking-to-trade",
  "looking-to-play",
  "invisible",
];

// The client keeps the time as a `Date`.
const timeOf = (value: unknown) => {
  const time = numberOf(callOf(value, "getTime"));
  return time !== undefined && time > 0 ? time : undefined;
};

const stateOf = (value: unknown) => {
  const state = numberOf(value);
  return state === undefined ? undefined : STATES[state];
};

const steamIdOf = (raw: unknown) => {
  const id = textOf(memberOf(raw, "steamid64"));
  return id !== undefined && STEAM_ID.test(id) ? id : undefined;
};

/**
 * A friend of the client's as a `Friend`.
 * @category Friends
 */
export function friendOf(raw: unknown): Friend {
  const persona = memberOf(raw, "m_persona");
  return held({
    steamId: steamIdOf(raw),
    name: textOf(memberOf(persona, "m_strPlayerName")),
    nickname: textOf(memberOf(raw, "nickname")),
    state: stateOf(memberOf(persona, "m_ePersonaState")),
    inGame: flagOf(memberOf(persona, "is_ingame")),
    avatarUrl: textOf(memberOf(persona, "avatar_url_full")),
    avatarHash: textOf(memberOf(persona, "m_strAvatarHash")),
    playingAppId: idOf(memberOf(persona, "m_unGamePlayedAppID")),
    lastSeenPlayingAppId: idOf(memberOf(raw, "m_nAppIDLastSeenPlaying")),
    lastSeenPlayingAt: timeOf(memberOf(raw, "m_dtLastSeenPlaying")),
  });
}

/**
 * A group the user made as a `FriendGroup`; undefined when the client gives it no number.
 * @category Friends
 */
export function friendGroupOf(raw: unknown): FriendGroup | undefined {
  const id = numberOf(memberOf(raw, "id"));
  if (id === undefined) return undefined;
  const members = listIn(memberOf(raw, "member_list_unsorted")) ?? [];
  const memberIds = members.map(steamIdOf).filter((member) => member !== undefined);
  return held({ id, name: textOf(memberOf(raw, "name")), memberIds: Object.freeze(memberIds) });
}

function groupsIn(store: unknown): readonly FriendGroup[] | undefined {
  const list = listIn(memberOf(store, "user_groups"));
  return list && Object.freeze(list.map(friendGroupOf).filter((group) => group !== undefined));
}

/**
 * The reader of the user's friends, over the object given rather than the global one.
 * @category Friends
 */
export function friendStoreOver(deps: FriendStoreDeps): FriendStore {
  const { global } = deps;
  const list = () => listIn(memberOf(memberOf(global, STORE), LIST));
  const friendsUi = () => memberOf(memberOf(global, STORE), INTERFACE);
  const self = () => memberOf(friendsUi(), "self");
  const groups = () => groupsIn(memberOf(friendsUi(), GROUPS));
  const notices = noticesOver<void>((tell) =>
    NOTICES.flatMap((name) => registerWith(friendsUi(), name, () => tell()) ?? []),
  );
  return {
    friends: () => {
      const friends = list();
      return friends && Object.freeze(friends.map(friendOf));
    },
    self: () => {
      const raw = self();
      return memberOf(raw, "m_persona") === undefined ? undefined : friendOf(raw);
    },
    groups,
    subscribe: notices.subscribe,
    report: () => ({
      store: memberOf(global, STORE) !== undefined,
      list: list() !== undefined,
      self: memberOf(self(), "m_persona") !== undefined,
      groups: groups() !== undefined,
      notice: NOTICES.every((name) => offers(friendsUi(), name)),
      registered: notices.live() > 0,
    }),
  };
}
