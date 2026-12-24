import { describe, expect, it } from "vitest";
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
    icon_hash: "2e478fc6874d06ae5baf0d147f6f21203291aa02",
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
      sizeOnDisk: 12884901888,
      minutesPlayed: 754,
      minutesPlayedTwoWeeks: 0,
      lastPlayed: 1765000000,
      deckCompatibility: 3,
      compatibilityPacked: 15,
      iconHash: "2e478fc6874d06ae5baf0d147f6f21203291aa02",
      cacheVersion: "41",
      borrowed: false,
      storeCategories: [2, 22],
      storeTags: [492, 1664],
      contentDescriptors: [5],
      copies: [{ clientId: "0", installed: true, displayStatus: 11, availableHere: true }],
    });
    expect(Object.isFrozen(read)).toBe(true);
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
        return { data: { rgAchievements: [{ bAchieved: true }, { bAchieved: 0 }] } };
      },
    });
    const apps = createAppStore({ global });
    expect(await apps.achievements(620)).toEqual([{ achieved: true }, { achieved: false }]);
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
          { bAchieved: false, strName: "", rtUnlocked: 1.5, flAchieved: "3" },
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
      { achieved: false },
    ]);
  });

  it("gives no share of players while the client gives every achievement of the app 0", () => {
    const unfetched = {
      data: { rgAchievements: [{ bAchieved: true, flAchieved: 0 }, { flAchieved: 0 }] },
    };
    expect(achievementsOf(unfetched)).toEqual([{ achieved: true }, { achieved: false }]);
    const fetched = { data: { rgAchievements: [{ flAchieved: 0 }, { flAchieved: 4.5 }] } };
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
