import { describe, expect, it } from "vitest";
import { downloadItemOf } from "../src/download-queue";
import { friendOf } from "../src/friend-store";
import { createDownloadQueue, createFriendStore } from "../src/index";
import { throwingOn } from "./throwing";

function downloads(
  here: unknown = [{ appid: 620, completed: false }, { name: "x" }, { appid: 7 }],
) {
  return {
    downloadsStore: {
      m_DownloadItems: new Map([
        ["0", here],
        ["1", [{ appid: 9 }]],
      ]),
    },
  };
}

describe("the download queue reader", () => {
  it("lists this device's queue, typed and in order", () => {
    const queue = createDownloadQueue({ global: downloads() });
    const items = queue.items();
    expect(items).toEqual([{ appId: 620, completed: false }, { appId: 7 }]);
    expect(Object.isFrozen(items)).toBe(true);
    expect(queue.report()).toEqual({ store: true, queue: true });
  });

  it("leaves out an entry with no app id, and a field of another kind", () => {
    expect(downloadItemOf({ appid: 620, completed: "yes" })).toEqual({ appId: 620 });
    for (const raw of [null, {}, { appid: "620" }, throwingOn({}, "appid")])
      expect(downloadItemOf(raw)).toBeUndefined();
  });

  it("reads the queue anew at each ask", () => {
    const list: unknown[] = [];
    const queue = createDownloadQueue({ global: downloads(list) });
    expect(queue.items()).toEqual([]);
    list.push({ appid: 8, completed: true });
    expect(queue.items()).toEqual([{ appId: 8, completed: true }]);
  });

  it("answers an empty queue on a client without the store or this device's queue", () => {
    const missing = [{}, { downloadsStore: {} }, downloads(null), downloads(5)];
    for (const global of missing) expect(createDownloadQueue({ global }).items()).toEqual([]);
    expect(createDownloadQueue({ global: {} }).report()).toEqual({ store: false, queue: false });
    const throwing = { downloadsStore: throwingOn({}, "m_DownloadItems") };
    expect(createDownloadQueue({ global: throwing }).report()).toEqual({
      store: true,
      queue: false,
    });
  });
});

// The client keeps when it saw the friend stop playing as a `Date`.
const STOPPED = 1765000000000;
const FRIEND = {
  m_persona: { m_strAvatarHash: "abc", m_unGamePlayedAppID: 620 },
  m_nAppIDLastSeenPlaying: 7,
  m_dtLastSeenPlaying: new Date(STOPPED),
};

describe("the friend reader", () => {
  it("gives what each friend plays, typed", () => {
    const friends = createFriendStore({ global: { friendStore: { allFriends: [FRIEND] } } });
    const read = friends.friends();
    expect(read).toEqual([
      {
        avatarHash: "abc",
        playingAppId: 620,
        lastSeenPlayingAppId: 7,
        lastSeenPlayingAt: STOPPED,
      },
    ]);
    expect(Object.isFrozen(read)).toBe(true);
    expect(Object.isFrozen(read?.[0])).toBe(true);
  });

  it("leaves out an app or a time that is zero, of another kind or throws", () => {
    const idle = { m_persona: { m_unGamePlayedAppID: 0 }, m_nAppIDLastSeenPlaying: 0 };
    expect(friendOf(idle)).toEqual({});
    for (const time of [undefined, 1765000000, "2026-12-14", new Date(Number.NaN), new Date(0)])
      expect(friendOf({ m_dtLastSeenPlaying: time })).toEqual({});
    expect(friendOf(throwingOn({ m_nAppIDLastSeenPlaying: "7" }, "m_persona"))).toEqual({});
    expect(friendOf(null)).toEqual({});
  });

  it("gives no list until the client made it, and reads it anew at each ask", () => {
    const store: { allFriends?: unknown } = {};
    const friends = createFriendStore({ global: { friendStore: store } });
    expect(friends.friends()).toBeUndefined();
    expect(friends.report()).toMatchObject({ store: true, list: false });
    store.allFriends = 3;
    expect(friends.friends()).toBeUndefined();
    store.allFriends = new Set([FRIEND, {}]);
    expect(friends.friends()).toHaveLength(2);
    expect(friends.report()).toMatchObject({ store: true, list: true });
  });

  it("answers nothing on a client without the store, or whose list throws", () => {
    const none = createFriendStore({ global: {} });
    expect(none.friends()).toBeUndefined();
    expect(none.report()).toEqual({
      store: false,
      list: false,
      self: false,
      groups: false,
      notice: false,
      registered: false,
    });
    const global = { friendStore: throwingOn({}, "allFriends") };
    expect(createFriendStore({ global }).friends()).toBeUndefined();
  });
});
