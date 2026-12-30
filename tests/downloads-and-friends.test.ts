import { describe, expect, it, vi } from "vitest";
import { downloadItemOf, downloadProgressOf } from "../src/download-queue";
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
    expect(queue.report()).toEqual({ store: true, queue: true, overview: false, notice: false });
  });

  it("tells which item downloads, which is queued and which is done", () => {
    const here = [
      { appid: 620, active: true, paused: false, completed: false, queue_index: 0 },
      { appid: 7, active: false, paused: true, completed: false, queue_index: 1 },
      { appid: 8, active: false, completed: true, queue_index: -1, completed_time: 1765000000 },
    ];
    expect(createDownloadQueue({ global: downloads(here) }).items()).toEqual([
      { appId: 620, active: true, paused: false, completed: false, queueIndex: 0 },
      { appId: 7, active: false, paused: true, completed: false, queueIndex: 1 },
      { appId: 8, active: false, completed: true, completedAt: 1765000000 },
    ]);
    expect(downloadItemOf({ appid: 9, queue_index: 1.5, completed_time: 0 })).toEqual({
      appId: 9,
    });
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
    expect(createDownloadQueue({ global: {} }).report()).toEqual({
      store: false,
      queue: false,
      overview: false,
      notice: false,
    });
    const throwing = { downloadsStore: throwingOn({}, "m_DownloadItems") };
    expect(createDownloadQueue({ global: throwing }).report()).toMatchObject({
      store: true,
      queue: false,
    });
  });
});

const OVERVIEW = {
  update_appid: 620,
  overall_percent_complete: 42.5,
  overall_estimated_time_remaining_sec: 90,
  update_network_bytes_per_second: 1_000_000,
  paused: false,
};

describe("the current download", () => {
  it("gives the app, how far it is, the time left and the speed", () => {
    const global = { downloadsStore: { LocalDownloadOverview: OVERVIEW } };
    const queue = createDownloadQueue({ global });
    expect(queue.progress()).toEqual({
      appId: 620,
      percent: 42.5,
      secondsLeft: 90,
      bytesPerSecond: 1_000_000,
      paused: false,
    });
    expect(queue.report().overview).toBe(true);
  });

  it("leaves out what the client gives as none or out of range", () => {
    const idle = {
      update_appid: 0,
      overall_percent_complete: 0,
      overall_estimated_time_remaining_sec: -1,
    };
    expect(downloadProgressOf(idle)).toEqual({ percent: 0 });
    expect(downloadProgressOf({ overall_percent_complete: 101, paused: "no" })).toEqual({});
    for (const raw of [undefined, null, 5, "x"]) expect(downloadProgressOf(raw)).toBeUndefined();
    const failing = { downloadsStore: throwingOn({}, "LocalDownloadOverview") };
    expect(createDownloadQueue({ global: failing }).progress()).toBeUndefined();
  });
});

describe("the notice of the queue changing", () => {
  // The store's own callback list, whose registration hands back `Unregister`.
  function store() {
    const heard = new Set<() => void>();
    const downloadsStore = {
      RegisterForDownloadItemsUpdate: (listener: () => void) => {
        heard.add(listener);
        return { Unregister: () => heard.delete(listener) };
      },
    };
    const tell = () => {
      for (const one of heard) one();
    };
    return { global: { downloadsStore }, heard, tell };
  }

  it("registers with the first listener, tells each change and leaves with the last", () => {
    const { global, heard, tell } = store();
    const queue = createDownloadQueue({ global });
    expect(queue.report().notice).toBe(true);
    const first = vi.fn();
    const second = vi.fn(() => {
      throw new Error("mine");
    });
    const stopFirst = queue.subscribe(first);
    const stopSecond = queue.subscribe(second);
    expect(heard.size).toBe(1);
    tell();
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([1, 1]);
    stopFirst();
    stopSecond();
    expect(heard.size).toBe(0);
    tell();
    expect(first).toHaveBeenCalledTimes(1);
  });

  it("hears nothing from a client without the notice", () => {
    const queue = createDownloadQueue({ global: { downloadsStore: {} } });
    const stop = queue.subscribe(vi.fn());
    expect(queue.report().notice).toBe(false);
    stop();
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
