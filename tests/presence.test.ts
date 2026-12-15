import { describe, expect, it } from "vitest";
import { friendGroupOf, friendOf } from "../src/friend-store";
import { createFriendStore } from "../src/index";
import { throwingOn } from "./throwing";

const ANA = "76561190000000011";
const BRUNO = "76561190000000022";
const USER = "76561190000000033";

function player(steamid64: string, persona: object, extra: object = {}) {
  return { steamid64, m_persona: persona, ...extra };
}

const ana = player(ANA, {
  m_strPlayerName: "Ana",
  m_ePersonaState: 1,
  is_ingame: true,
  m_unGamePlayedAppID: 620,
  avatar_url_full: "https://avatars.example/ana_full.jpg",
  m_strAvatarHash: "a1",
});
const bruno = player(
  BRUNO,
  { m_strPlayerName: "Bruno", m_ePersonaState: 3, is_ingame: false },
  {
    nickname: "Bru",
  },
);

// The client's callback list: `Register` hands back a handle whose `Unregister` takes it off.
function callbacks() {
  const live = new Set<() => void>();
  return {
    live,
    add: (callback: () => void) => {
      live.add(callback);
      return { Unregister: () => live.delete(callback) };
    },
    tell: () => {
      for (const callback of Array.from(live)) callback();
    },
  };
}

function client(groups: unknown = [{ id: 4, name: "Raids", member_list_unsorted: [ana, bruno] }]) {
  const persona = callbacks();
  const games = callbacks();
  const friendsUi = {
    self: player(USER, { m_strPlayerName: "Me", m_ePersonaState: 7 }),
    FriendGroupStore: { user_groups: groups },
    AddPersonaStateChangedCallback: persona.add,
    AddPlayerGameChangedCallback: games.add,
  };
  const global = { friendStore: { allFriends: [ana, bruno], m_FriendsUIFriendStore: friendsUi } };
  return { global, friendsUi, persona, games };
}

describe("the presence of friends", () => {
  it("gives each friend's id, name, state, game and avatar, frozen", () => {
    const friends = createFriendStore({ global: client().global }).friends();
    expect(friends).toEqual([
      {
        steamId: ANA,
        name: "Ana",
        state: "online",
        inGame: true,
        avatarUrl: "https://avatars.example/ana_full.jpg",
        avatarHash: "a1",
        playingAppId: 620,
      },
      { steamId: BRUNO, name: "Bruno", nickname: "Bru", state: "away", inGame: false },
    ]);
    expect(Object.isFrozen(friends?.[0])).toBe(true);
  });

  it("names every state the client numbers, and leaves out one it does not", () => {
    const states = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(
      (state) => friendOf(player(ANA, { m_ePersonaState: state })).state,
    );
    expect(states).toEqual([
      "offline",
      "online",
      "busy",
      "away",
      "snooze",
      "looking-to-trade",
      "looking-to-play",
      "invisible",
      undefined,
    ]);
  });

  it("takes only the id the client gives, never one of its own making", () => {
    expect(friendOf({ steamid64: "1234", m_unAccountID: 77, m_persona: {} })).toEqual({});
    expect(friendOf({ steamid64: 76561190000000011n, m_persona: {} })).toEqual({});
    expect(friendOf(throwingOn({}, "steamid64", "m_persona"))).toEqual({});
  });

  it("gives the user's own presence, and nothing while the client holds none", () => {
    const { global, friendsUi } = client();
    const reader = createFriendStore({ global });
    expect(reader.self()).toEqual({ steamId: USER, name: "Me", state: "invisible" });
    Object.assign(friendsUi, { self: undefined });
    expect(reader.self()).toBeUndefined();
    expect(reader.report()).toMatchObject({ self: false });
  });
});

describe("the user's groups", () => {
  it("lists each group with its friends' ids, in the client's order", () => {
    const groups = createFriendStore({ global: client().global }).groups();
    expect(groups).toEqual([{ id: 4, name: "Raids", memberIds: [ANA, BRUNO] }]);
  });

  it("leaves out a group with no number, and a member with no id", () => {
    expect(friendGroupOf({ name: "x" })).toBeUndefined();
    expect(friendGroupOf({ id: 2, member_list_unsorted: [{}, ana] })).toEqual({
      id: 2,
      memberIds: [ANA],
    });
    expect(createFriendStore({ global: client([]).global }).groups()).toEqual([]);
  });

  it("answers nothing while the client holds no list of groups", () => {
    const reader = createFriendStore({ global: client(null).global });
    expect(reader.groups()).toBeUndefined();
    expect(reader.report()).toMatchObject({ groups: false });
  });
});

describe("the notice of a presence changing", () => {
  it("registers with both of the client's notices for the first listener only", () => {
    const { global, persona, games } = client();
    const reader = createFriendStore({ global });
    const heard: string[] = [];
    const leave = reader.subscribe(() => heard.push("a"));
    const other = reader.subscribe(() => heard.push("b"));
    expect([persona.live.size, games.live.size]).toEqual([1, 1]);
    persona.tell();
    games.tell();
    expect(heard).toEqual(["a", "b", "a", "b"]);
    expect(reader.report()).toMatchObject({ notice: true, registered: true });
    leave();
    expect(persona.live.size).toBe(1);
    other();
    expect([persona.live.size, games.live.size]).toEqual([0, 0]);
    expect(reader.report()).toMatchObject({ registered: false });
  });

  it("listens to nothing on a client without the notices", () => {
    const reader = createFriendStore({ global: { friendStore: { allFriends: [] } } });
    expect(() => reader.subscribe(() => {})()).not.toThrow();
    expect(reader.report()).toEqual({
      store: true,
      list: true,
      self: false,
      groups: false,
      notice: false,
      registered: false,
    });
  });

  it("changes nothing of the client's as it reads", () => {
    const { global } = client();
    const before = JSON.stringify(global);
    const reader = createFriendStore({ global });
    reader.friends();
    reader.self();
    reader.groups();
    reader.report();
    expect(JSON.stringify(global)).toBe(before);
  });
});
