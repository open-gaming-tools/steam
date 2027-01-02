import { describe, expect, it, vi } from "vitest";
import { achievementsOf, appOverviewOf } from "../src/app-store";
import { createAppStore } from "../src/index";

// An overview as the client keeps one, with a method of its own like the client's.
function overview(fields: Record<string, unknown> = {}) {
  return {
    appid: 620,
    display_name: "Portal 2",
    sort_as: "portal 2",
    app_type: 1,
    visible_in_game_list: true,
    installed: true,
    size_on_disk: "12884901888",
    minutes_playtime_forever: 754,
    minutes_playtime_last_two_weeks: 0,
    rt_last_time_played: 1765000000,
    steam_deck_compat_category: 3,
    steam_hw_compat_category_packed: 0b1111,
    icon_hash: "0123456789abcdef0123456789abcdef01234567",
    local_cache_version: 41,
    m_setStoreCategories: new Set([2, 22, "x"]),
    m_setContentDescriptors: new Set([5]),
    per_client_data: [
      {
        clientid: "0",
        installed: true,
        display_status: 11,
        is_available_on_current_platform: true,
      },
    ],
    GetStoreTags: () => [492, 1664],
    BIsBorrowed: () => false,
    ...fields,
  };
}

function standIn(apps: unknown[] = [overview()], scripting: Record<string, unknown> = {}) {
  const map = new Map(apps.map((app, at) => [at, app]));
  return {
    appStore: {
      m_mapApps: map,
      GetAppOverviewByAppID: (id: number) =>
        apps.find((app) => (app as { appid?: number }).appid === id) ?? null,
      GetLocalizationForStoreTag: (tag: number) => (tag === 492 ? "Indie" : ""),
    },
    SteamClient: { Apps: scripting },
  };
}

describe("an app's overview", () => {
  it("gives what the client keeps of the art's own images and times", () => {
    const read = appOverviewOf(
      overview({ custom_images_found: 176, rt_custom_image_mtime: 9, rt_store_asset_mtime: 8 }),
    );
    expect(read).toMatchObject({ customImages: 176, customImagesTime: 9, storeArtTime: 8 });
  });

  it("gives the fields the client keeps, typed", () => {
    const read = appOverviewOf(overview());
    expect(read).toEqual({
      appId: 620,
      name: "Portal 2",
      sortAs: "portal 2",
      type: 1,
      visible: true,
      installed: true,
      installedHere: true,
      sizeOnDisk: 12884901888,
      minutesPlayed: 754,
      minutesPlayedTwoWeeks: 0,
      lastPlayed: 1765000000,
      deckCompatibility: 3,
      compatibilityPacked: 15,
      iconHash: "0123456789abcdef0123456789abcdef01234567",
      cacheVersion: "41",
      borrowed: false,
      storeCategories: [2, 22],
      storeTags: [492, 1664],
      contentDescriptors: [5],
      copies: [{ clientId: "0", installed: true, displayStatus: 11, availableHere: true }],
    });
    expect(Object.isFrozen(read)).toBe(true);
  });

  it("tells an app installed on this device from one installed on another", () => {
    const here = (...copies: unknown[]) =>
      appOverviewOf(overview({ per_client_data: copies }))?.installedHere;
    expect(here({ clientid: "71", installed: true })).toBe(false);
    expect(here({ clientid: "71", installed: true }, { clientid: "0", installed: false })).toBe(
      false,
    );
    expect(here({ clientid: "71", installed: false }, { clientid: "0", installed: true })).toBe(
      true,
    );
    expect(here()).toBe(false);
    const unlisted = appOverviewOf(overview({ per_client_data: undefined }));
    expect(unlisted?.installed).toBe(true);
    expect(unlisted).not.toHaveProperty("installedHere");
  });

  it("reads the fields asked for and nothing else of the client's", () => {
    const tags = vi.fn(() => [492]);
    const global = standIn([overview({ GetStoreTags: tags }), overview({ appid: 7 })]);
    const apps = createAppStore({ global });
    expect(apps.overview(620, ["name", "installedHere"])).toEqual({
      appId: 620,
      name: "Portal 2",
      installedHere: true,
    });
    expect(apps.overviews(["minutesPlayed"])).toEqual([
      { appId: 620, minutesPlayed: 754 },
      { appId: 7, minutesPlayed: 754 },
    ]);
    expect(apps.overviews([])).toEqual([{ appId: 620 }, { appId: 7 }]);
    expect(tags).not.toHaveBeenCalled();
    expect(apps.overview(620, ["storeTags", "toString" as "name"])).toEqual({
      appId: 620,
      storeTags: [492],
    });
  });

  it("gives the whole overview when a list hands its index over", () => {
    const apps = createAppStore({ global: standIn() });
    const [read] = [620].map(apps.overview as (id: number) => unknown);
    expect(read).toEqual(apps.overview(620));
  });

  it("leaves out what is missing or of another kind, and never throws", () => {
    const odd = overview({
      display_name: "",
      app_type: "1",
      minutes_playtime_forever: Number.NaN,
      installed: "yes",
      size_on_disk: "",
      m_setStoreCategories: undefined,
      GetStoreTags: () => {
        throw new Error("not yet");
      },
      BIsBorrowed: undefined,
      per_client_data: undefined,
    });
    Object.defineProperty(odd, "icon_hash", {
      get: () => {
        throw new Error("not yet");
      },
    });
    const read = appOverviewOf(odd);
    expect(read?.appId).toBe(620);
    for (const field of ["name", "type", "minutesPlayed", "installed", "sizeOnDisk", "iconHash"])
      expect(read).not.toHaveProperty(field);
    for (const field of ["storeCategories", "storeTags", "borrowed", "copies"])
      expect(read).not.toHaveProperty(field);
  });

  it("leaves out the store's lists the client gives as another kind or fails to give", () => {
    const failing = {
      *values() {
        yield 5;
        throw new Error("not yet");
      },
    };
    for (const list of ["19", 19, null, {}, failing]) {
      const raw = overview({
        GetStoreTags: () => list,
        m_setStoreCategories: list,
        m_setContentDescriptors: list,
      });
      const read = appOverviewOf(raw, [2]);
      for (const field of ["storeTags", "storeCategories", "contentDescriptors"])
        expect(read).not.toHaveProperty(field);
    }
  });

  it("gives the store's lists that are empty as empty", () => {
    const raw = overview({
      GetStoreTags: () => [],
      m_setStoreCategories: new Set(),
      m_setContentDescriptors: new Map(),
    });
    const empty = { storeTags: [], storeCategories: [], contentDescriptors: [] };
    expect(appOverviewOf(raw)).toMatchObject(empty);
  });

  it("gives none for an entry without an app id", () => {
    for (const raw of [null, undefined, 3, {}, { appid: 0 }, { appid: -1 }, { appid: 1.5 }])
      expect(appOverviewOf(raw)).toBeUndefined();
  });

  it("asks an overview that keeps no list for the categories given", () => {
    const asked: number[] = [];
    const raw = overview({
      m_setStoreCategories: undefined,
      BHasStoreCategory: (id: number) => {
        asked.push(id);
        return id === 9;
      },
    });
    expect(appOverviewOf(raw, [1, 9, 22])?.storeCategories).toEqual([9]);
    expect(asked).toEqual([1, 9, 22]);
    expect(appOverviewOf(raw)).not.toHaveProperty("storeCategories");
  });

  it("gives no categories when an overview refuses to tell one", () => {
    const raw = overview({
      m_setStoreCategories: undefined,
      BHasStoreCategory: (id: number) => {
        if (id === 9) throw new Error("not yet");
        return true;
      },
    });
    expect(appOverviewOf(raw, [1, 9])).not.toHaveProperty("storeCategories");
  });

  it("reads the app's own state across its copies", () => {
    const read = appOverviewOf(overview({ display_status: 6, status_percentage: 40 }));
    expect(read).toMatchObject({ displayStatus: 6, statusPercentage: 40 });
  });

  it("reads the copies on other devices and the cloud under any of its names", () => {
    const raw = overview({
      cloud_available: true,
      remote_per_client_data: [{ clientid: 77, display_status: 11, bytes_to_download: 5 }],
    });
    const read = appOverviewOf(raw);
    expect(read?.cloudAvailable).toBe(true);
    expect(read?.remoteCopies).toEqual([{ clientId: "77", displayStatus: 11, bytesToDownload: 5 }]);
  });
});

describe("the app store reader", () => {
  it("reads one app by its id and every app the store lists", () => {
    const apps = createAppStore({ global: standIn([overview(), { appid: 7 }, { name: "x" }]) });
    expect(apps.overview(620)?.name).toBe("Portal 2");
    expect(apps.overview(9)).toBeUndefined();
    expect(apps.overview(Number.NaN)).toBeUndefined();
    expect(apps.overviews().map((app) => app.appId)).toEqual([620, 7]);
  });

  it("reads the store anew at each ask", () => {
    const global = standIn();
    const apps = createAppStore({ global });
    expect(apps.overviews()).toHaveLength(1);
    global.appStore.m_mapApps.set(1, { appid: 8 });
    expect(apps.overviews()).toHaveLength(2);
  });

  it("names a tag in the user's language, and none it does not know", () => {
    const apps = createAppStore({ global: standIn() });
    expect(apps.tagName(492)).toBe("Indie");
    expect(apps.tagName(1664)).toBeUndefined();
  });

  it("answers nothing on a client without the store", () => {
    const apps = createAppStore({ global: {} });
    expect(apps.overview(620)).toBeUndefined();
    expect(apps.overviews()).toEqual([]);
    expect(apps.tagName(492)).toBeUndefined();
    expect(apps.report()).toEqual({
      store: false,
      listed: 0,
      lookup: false,
      tagNames: false,
      notices: false,
      achievements: false,
      privateApps: false,
      unlockNotice: false,
    });
  });

  it("registers for the notice with the first listener and takes it off with the last", () => {
    const heard: (() => void)[] = [];
    let taken = 0;
    const global = standIn([overview()], {
      RegisterForAppOverviewChanges(listener: () => void) {
        heard.push(listener);
        return { unregister: () => taken++ };
      },
    });
    const apps = createAppStore({ global });
    let told = 0;
    const first = apps.subscribe(() => told++);
    const second = apps.subscribe(() => {
      throw new Error("a listener's own");
    });
    expect(heard).toHaveLength(1);
    heard[0]?.();
    expect(told).toBe(1);
    first();
    expect(taken).toBe(0);
    second();
    second();
    expect(taken).toBe(1);
  });

  it("keeps a registration the client gives no way to take off, and never makes it twice", () => {
    const heard: (() => void)[] = [];
    const global = standIn([overview()], {
      RegisterForAppOverviewChanges(listener: () => void) {
        heard.push(listener);
        return undefined;
      },
    });
    const apps = createAppStore({ global });
    let told = 0;
    apps.subscribe(() => told++)();
    apps.subscribe(() => told++);
    heard[0]?.();
    expect(heard).toHaveLength(1);
    expect(told).toBe(1);
  });

  describe("which apps are private", () => {
    // The client's list as it holds it: nothing until it came, then a set, told to its listeners.
    function privateList(listens = true) {
      const listeners = new Set<() => void>();
      const state = {
        data: undefined as unknown,
        marked: new Set<number>(),
        placeholder: false,
        listens,
      };
      const list = {
        getCurrentResult: () => ({ data: state.data, isPlaceholderData: state.placeholder }),
        hasListeners: () => state.listens,
        subscribe: (listener: () => void) => {
          listeners.add(listener);
          return () => void listeners.delete(listener);
        },
      };
      const global = standIn();
      Object.assign(global.appStore, {
        m_privateAppsObserver: list,
        BIsAppPrivate: (appId: number) => state.marked.has(appId),
      });
      const come = (...appIds: number[]) => {
        state.data = new Set(appIds);
        for (const listener of listeners) listener();
      };
      return { apps: createAppStore({ global }), state, listeners, come, global };
    }

    it("is not known before the client has the list", () => {
      const { apps, come } = privateList();
      expect(apps.isPrivate(620)).toBeUndefined();
      expect(apps.report().privateApps).toBe(false);
      come(400);
      expect(apps.isPrivate(620)).toBe(false);
      expect(apps.isPrivate(400)).toBe(true);
      expect(apps.report().privateApps).toBe(true);
    });

    it("is not known from a list of something else, or one that only stands for it", () => {
      const { apps, state, come } = privateList();
      for (const items of [["620"], [{ appid: 620 }], [400, null]]) {
        state.data = new Set<unknown>(items);
        expect(apps.isPrivate(620)).toBeUndefined();
        expect(apps.report().privateApps).toBe(false);
      }
      come(400);
      state.placeholder = true;
      expect(apps.isPrivate(620)).toBeUndefined();
      expect(apps.report().privateApps).toBe(false);
    });

    it("tells of the list to who listened before the client held or followed it", () => {
      const heard: (() => void)[] = [];
      const Apps = {
        RegisterForAppOverviewChanges: (listener: () => void) => void heard.push(listener),
      };
      const { global: whole, state, listeners, come } = privateList();
      const global: { appStore?: unknown; SteamClient: unknown } = { SteamClient: { Apps } };
      const apps = createAppStore({ global });
      const seen: unknown[] = [];
      const stop = apps.subscribe(() => seen.push(apps.isPrivate(400)));
      const overviewChanged = () => {
        for (const listener of heard) listener();
      };

      state.listens = false;
      global.appStore = whole.appStore;
      overviewChanged();
      expect(listeners.size).toBe(0);
      state.listens = true;
      overviewChanged();
      overviewChanged();
      expect(listeners.size).toBe(1);
      come(400);
      expect(seen).toEqual([undefined, undefined, undefined, true]);
      stop();
      expect(listeners.size).toBe(0);
    });

    it("says so when the client's list and its answer differ", () => {
      const { apps, state, come } = privateList();
      come();
      state.marked.add(620);
      expect(apps.isPrivate(620)).toBe(true);
    });

    it("is not known for an odd id, or where the client says nothing", () => {
      const { apps, come, global } = privateList();
      come(400);
      for (const appId of [0, -1, 1.5, Number.NaN]) expect(apps.isPrivate(appId)).toBeUndefined();
      Object.assign(global.appStore, { BIsAppPrivate: () => "no" });
      expect(apps.isPrivate(620)).toBeUndefined();
      expect(createAppStore({ global: {} }).isPrivate(620)).toBeUndefined();
    });

    it("tells when the list comes or changes, and not when it says the same", () => {
      const { apps, listeners, come } = privateList();
      let told = 0;
      const stop = apps.subscribe(() => told++);
      come();
      come();
      expect(told).toBe(1);
      come(620);
      expect(told).toBe(2);
      stop();
      expect(listeners.size).toBe(0);
    });

    it("listens to no list the client does not listen to itself", () => {
      const { apps, listeners } = privateList(false);
      apps.subscribe(() => {});
      expect(listeners.size).toBe(0);
    });
  });

  it("subscribes without a notice to register for", () => {
    const apps = createAppStore({ global: standIn() });
    const stop = apps.subscribe(() => {});
    expect(apps.report().notices).toBe(false);
    stop();
  });

  it("reads the user's achievements in an app", async () => {
    const asked: unknown[] = [];
    const global = standIn([overview()], {
      GetMyAchievementsForApp: async (appId: unknown) => {
        asked.push(appId);
        return {
          data: {
            rgAchievements: [
              { strID: "A", bAchieved: true },
              { strID: "B", bAchieved: 0 },
            ],
          },
        };
      },
    });
    const apps = createAppStore({ global });
    expect(await apps.achievements(620)).toEqual([
      { achieved: true, id: "A" },
      { achieved: false, id: "B" },
    ]);
    expect(asked).toEqual(["620"]);
    expect(apps.report()).toMatchObject({ achievements: true, lookup: true, listed: 1 });
  });

  it("reads each achievement's details where the client's answer holds them", () => {
    const answer = {
      data: {
        rgAchievements: [
          {
            bAchieved: true,
            strID: "ACH_WIN",
            strName: "Winner",
            strDescription: "Win once",
            strImage: "https://example.invalid/win.jpg",
            bHidden: false,
            rtUnlocked: 1734700000,
            flAchieved: 12.5,
            flMinProgress: 0,
            flMaxProgress: 0,
            flCurrentProgress: 0,
          },
          {
            bAchieved: false,
            strID: "ACH_COLLECT",
            bHidden: true,
            rtUnlocked: 0,
            flAchieved: 140,
            flMinProgress: 0,
            flMaxProgress: 50,
            flCurrentProgress: 12,
          },
          { bAchieved: false, strID: "ACH_BARE", strName: "", rtUnlocked: 1.5, flAchieved: "3" },
        ],
      },
    };
    expect(achievementsOf(answer)).toEqual([
      {
        achieved: true,
        id: "ACH_WIN",
        name: "Winner",
        description: "Win once",
        image: "https://example.invalid/win.jpg",
        hidden: false,
        unlockedAt: 1734700000,
        globalPercent: 12.5,
      },
      {
        achieved: false,
        id: "ACH_COLLECT",
        hidden: true,
        progress: { current: 12, min: 0, max: 50 },
      },
      { achieved: false, id: "ACH_BARE" },
    ]);
  });

  it("leaves out an achievement the client gives no id for", () => {
    const listed = [{ bAchieved: true, flAchieved: 9 }, null, 7, { strID: 3 }, { strID: "" }];
    const answer = { data: { rgAchievements: [...listed, { strID: "A", flAchieved: 0 }] } };
    expect(achievementsOf(answer)).toEqual([{ achieved: false, id: "A" }]);
    expect(achievementsOf({ data: { rgAchievements: listed } })).toEqual([]);
  });

  it("gives no share of players while the client gives every achievement of the app 0", () => {
    const unfetched = {
      data: {
        rgAchievements: [
          { strID: "A", bAchieved: true, flAchieved: 0 },
          { strID: "B", flAchieved: 0 },
        ],
      },
    };
    expect(achievementsOf(unfetched)).toEqual([
      { achieved: true, id: "A" },
      { achieved: false, id: "B" },
    ]);
    const fetched = {
      data: {
        rgAchievements: [
          { strID: "A", flAchieved: 0 },
          { strID: "B", flAchieved: 4.5 },
        ],
      },
    };
    expect(achievementsOf(fetched)?.map((one) => one.globalPercent)).toEqual([0, 4.5]);
  });

  it("answers no achievements when the client has none to give", async () => {
    const failing = standIn([overview()], {
      GetMyAchievementsForApp: () => Promise.reject(new Error("offline")),
    });
    expect(await createAppStore({ global: failing }).achievements(620)).toBeUndefined();
    expect(await createAppStore({ global: standIn() }).achievements(620)).toBeUndefined();
    expect(await createAppStore({ global: standIn() }).achievements(-1)).toBeUndefined();
    expect(achievementsOf({ data: {} })).toBeUndefined();
  });
});

describe("the achievements of an app, told from none and from not read", () => {
  const features = (...ids: unknown[]) => ({ m_setStoreCategories: new Set(ids) });
  const failed = { result: 2, message: "failed" };
  const listing = (rgAchievements: unknown) => ({ result: 1, data: { rgAchievements } });

  const readOf = (answer: unknown, fields: Record<string, unknown>, appId = 620) => {
    const GetMyAchievementsForApp = async () => answer;
    const global = standIn([overview(fields)], { GetMyAchievementsForApp });
    return createAppStore({ global, storeCategories: [2] }).achievementsRead(appId);
  };

  it.each([
    ["a game", features(2, 22)],
    ["a game the store names none of", features(2)],
    ["a shortcut", { app_type: 0x40000000, ...features() }],
  ])("gives the list of %s", async (_name, fields) => {
    const read = await readOf(listing([{ strID: "A" }, null]), fields);
    expect(read).toEqual({ state: "read", achievements: [{ achieved: false, id: "A" }] });
    expect(Object.isFrozen(read)).toBe(true);
  });

  it("tells none for a game answered with an empty list whose features name none", async () => {
    expect(await readOf(listing([]), features(2, 9))).toEqual({ state: "none" });
  });

  it("gives the list of a game whose features name none, unread when it fails", async () => {
    const read = await readOf(
      listing([{ strID: "A" }, { strID: "B" }, { strID: "C" }]),
      features(9),
    );
    expect(read).toMatchObject({ state: "read", achievements: { length: 3 } });
    expect(await readOf(failed, features(9))).toEqual({ state: "unread" });
  });

  const keepsNone = {
    m_setStoreCategories: undefined,
    BHasStoreCategory: (id: number) => id === 2,
  };
  it.each<[string, unknown, Record<string, unknown>]>([
    ["a game whose features name them", listing([]), features(2, 22)],
    ["a game with no features read", listing([]), features()],
    ["a game that keeps no list of its features", listing([]), keepsNone],
    ["a shortcut", listing([]), { app_type: 0x40000000, ...features(2) }],
    ["an app of no known type", listing([]), { app_type: undefined, ...features(2) }],
    ["a game with a feature that cannot be read", listing([]), features(2, "22")],
    ["an empty list with no result", { data: { rgAchievements: [] } }, features(2)],
    ["an empty list that did not go well", { ...listing([]), result: 2 }, features(2)],
    ["an answer with no list", { result: 1, data: {} }, features(2)],
    ["a list of nothing that can be read", listing([null, 7, {}]), features(2)],
    ["something other than a list", listing(null), features(2)],
  ])("tells unread for %s", async (_name, answer, fields) => {
    expect(await readOf(answer, fields)).toEqual({ state: "unread" });
  });

  it("tells unread for an app the client does not know, or no app id", async () => {
    expect(await readOf(listing([]), features(2), 7)).toEqual({ state: "unread" });
    expect(await readOf(listing([]), features(2), -1)).toEqual({ state: "unread" });
  });

  it("tells unread with nothing of the client's there", async () => {
    expect(await createAppStore({ global: {} }).achievementsRead(620)).toEqual({ state: "unread" });
  });
});

describe("the notice of an achievement unlocked", () => {
  it("registers with the first listener, tells each unlock and leaves with the last", () => {
    const heard = new Set<() => void>();
    const apps = createAppStore({
      global: {
        SteamClient: {
          GameSessions: {
            RegisterForAchievementNotification: (listener: () => void) => {
              heard.add(listener);
              return { unregister: () => heard.delete(listener) };
            },
          },
        },
      },
    });
    expect(apps.report().unlockNotice).toBe(true);
    const unlocked = vi.fn();
    const stop = apps.subscribeUnlocks(unlocked);
    for (const one of heard) one();
    expect(unlocked).toHaveBeenCalledTimes(1);
    stop();
    expect(heard.size).toBe(0);
  });

  it.each([
    ["the one running", [{ appid: 620 }], 620],
    ["none with none running", [], undefined],
    ["none with several running", [{ appid: 620 }, { appid: 440 }], undefined],
    ["none with one more that cannot be read", [{ appid: 620 }, {}], undefined],
    ["none with one that cannot be read", [{}], undefined],
    ["none with no list", undefined, undefined],
  ])("gives the app: %s", (_name, running, appId) => {
    let heard = () => {};
    const RegisterForAchievementNotification = (listener: () => void) => {
      heard = listener;
      return { unregister: () => {} };
    };
    const apps = createAppStore({
      global: {
        SteamClient: { GameSessions: { RegisterForAchievementNotification } },
        SteamUIStore: { RunningApps: running },
      },
    });
    const unlocked = vi.fn();
    const stop = apps.subscribeUnlocks(unlocked);
    heard();
    stop();
    expect(unlocked.mock.calls).toEqual([[appId]]);
  });
});
