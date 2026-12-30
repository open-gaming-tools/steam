import { describe, expect, it, vi } from "vitest";
import { clientTextOf } from "../src/client-texts";
import {
  createClientAddresses,
  createClientTexts,
  createRoamingStorage,
  createScreenshots,
  createSystemInfo,
} from "../src/index";
import { screenshotOf } from "../src/screenshots";
import { systemInfoOf } from "../src/system-info";
import { throwingOn } from "./throwing";

const scripting = (parts: Record<string, unknown>) => ({ SteamClient: parts });

const SHOTS = [
  { nAppID: 620, strUrl: "https://shots/1.jpg" },
  { nAppID: 0, strUrl: "https://shots/2.jpg" },
  { nAppID: 7, strUrl: "" },
];

describe("the screenshots reader", () => {
  it("counts them and gives a range, typed", async () => {
    const asked: unknown[] = [];
    const shots = createScreenshots({
      global: scripting({
        Screenshots: {
          GetAllAppsLocalScreenshotsCount: async () => 3,
          GetAllAppsLocalScreenshotsRange: async (...range: unknown[]) => {
            asked.push(range);
            return SHOTS;
          },
        },
      }),
    });
    expect(await shots.count()).toBe(3);
    const read = await shots.range(0, 3);
    expect(read).toEqual([{ appId: 620, path: "https://shots/1.jpg" }]);
    expect(Object.isFrozen(read)).toBe(true);
    expect(asked).toEqual([[0, 3]]);
    expect(shots.report()).toEqual({ count: true, range: true, last: false, notice: false });
  });

  it("gives the whole addresses of a picture and its thumbnail, under the client's page", async () => {
    const taken = {
      nAppID: 620,
      strUrl: "screenshots/12/screenshots/20251201_1.jpg",
      nCreated: 1765000000,
      nWidth: 1280,
      nHeight: 720,
    };
    const shots = createScreenshots({
      global: {
        location: { origin: "https://steamloopback.host" },
        ...scripting({
          Screenshots: {
            GetAllAppsLocalScreenshotsRange: async () => [taken],
            GetLastScreenshotTaken: async () => taken,
          },
        }),
      },
    });
    const read = {
      appId: 620,
      path: "screenshots/12/screenshots/20251201_1.jpg",
      address: "https://steamloopback.host/screenshots/12/screenshots/20251201_1.jpg",
      thumbnail: "https://steamloopback.host/screenshots/12/screenshots/thumbnails/20251201_1.jpg",
      takenAt: 1765000000,
      width: 1280,
      height: 720,
    };
    expect(await shots.range(0, 0)).toEqual([read]);
    expect(await shots.last()).toEqual(read);
    expect(shots.report()).toMatchObject({ last: true });
  });

  it("gives no whole address without a page it serves from, nor a thumbnail outside the folder", async () => {
    const raw = { nAppID: 620, strUrl: "pictures/1.jpg", nCreated: 0, nWidth: -1 };
    expect(screenshotOf(raw)).toEqual({ appId: 620, path: "pictures/1.jpg" });
    expect(screenshotOf(raw, "https://steamloopback.host/")).toEqual({
      appId: 620,
      path: "pictures/1.jpg",
      address: "https://steamloopback.host/pictures/1.jpg",
    });
    for (const origin of ["file://", undefined, 5]) {
      const global = {
        location: { origin },
        ...scripting({ Screenshots: { GetLastScreenshotTaken: async () => raw } }),
      };
      expect(await createScreenshots({ global }).last()).not.toHaveProperty("address");
    }
  });

  it("tells each screenshot taken, and leaves the client's notice with the last listener", () => {
    const heard = new Set<() => void>();
    const shots = createScreenshots({
      global: scripting({
        GameSessions: {
          RegisterForScreenshotNotification: (listener: () => void) => {
            heard.add(listener);
            return { unregister: () => heard.delete(listener) };
          },
        },
      }),
    });
    const taken = vi.fn();
    const stop = shots.subscribe(taken);
    for (const one of heard) one();
    expect(taken).toHaveBeenCalledTimes(1);
    expect(shots.report().notice).toBe(true);
    stop();
    expect(heard.size).toBe(0);
  });

  it("asks nothing for a range that is none", async () => {
    let asked = 0;
    const range = async () => void asked++;
    const shots = createScreenshots({
      global: scripting({ Screenshots: { GetAllAppsLocalScreenshotsRange: range } }),
    });
    for (const [start, end] of [
      [3, 1],
      [-1, 2],
      [0, 1.5],
      [Number.NaN, 1],
    ] as const)
      expect(await shots.range(start, end)).toBeUndefined();
    expect(asked).toBe(0);
  });

  it("settles to nothing when the client rejects, answers another kind or is missing", async () => {
    const failing = createScreenshots({
      global: scripting({
        Screenshots: {
          GetAllAppsLocalScreenshotsCount: () => Promise.reject(new Error("busy")),
          GetAllAppsLocalScreenshotsRange: async () => "none",
        },
      }),
    });
    expect(await failing.count()).toBeUndefined();
    expect(await failing.range(0, 1)).toBeUndefined();
    const odd = createScreenshots({
      global: scripting({ Screenshots: { GetAllAppsLocalScreenshotsCount: async () => -1 } }),
    });
    expect(await odd.count()).toBeUndefined();
    const none = createScreenshots({ global: {} });
    expect(await none.count()).toBeUndefined();
    expect(none.report()).toEqual({ count: false, range: false, last: false, notice: false });
    expect(await none.last()).toBeUndefined();
    expect(screenshotOf(throwingOn({ strUrl: "x" }, "nAppID"))).toBeUndefined();
  });
});

describe("the client texts reader", () => {
  const manager = {
    LocalizeString: (token: string) => (token === "#Known" ? "  Settings " : token),
    LocalizeStringFromFallback: (token: string) => (token === "#Known" ? "Settings" : ""),
  };

  it("gives a token's text trimmed, and none for a token the client does not know", () => {
    const texts = createClientTexts({ global: { LocalizationManager: manager } });
    expect(texts.text("#Known")).toBe("Settings");
    expect(texts.text("#Unknown")).toBeUndefined();
    expect(texts.fallbackText("#Known")).toBe("Settings");
    expect(texts.fallbackText("#Unknown")).toBeUndefined();
    expect(texts.text("")).toBeUndefined();
    expect(texts.report()).toEqual({ manager: true, text: true, fallback: true });
  });

  it("reads only a text answer", () => {
    for (const answer of [undefined, 3, "", "   ", "#Token"])
      expect(clientTextOf(answer)).toBeUndefined();
    expect(clientTextOf("Library")).toBe("Library");
  });

  it("answers nothing on a client without the manager or whose call throws", () => {
    const none = createClientTexts({ global: {} });
    expect(none.text("#Known")).toBeUndefined();
    expect(none.report()).toEqual({ manager: false, text: false, fallback: false });
    const throwing = {
      LocalizeString: () => {
        throw new Error("loading");
      },
    };
    expect(
      createClientTexts({ global: { LocalizationManager: throwing } }).text("#Known"),
    ).toBeUndefined();
  });
});

describe("the client addresses reader", () => {
  it("gives an address by name, read anew at each ask", () => {
    const urls: Record<string, unknown> = { StoreFrontPage: { url: "https://store/" } };
    const addresses = createClientAddresses({ global: { urlStore: { m_steamUrls: urls } } });
    expect(addresses.address("StoreFrontPage")).toBe("https://store/");
    expect(addresses.address("Community")).toBeUndefined();
    urls.Community = { url: "https://community/" };
    expect(addresses.address("Community")).toBe("https://community/");
    expect(addresses.report()).toEqual({ store: true, addresses: true });
  });

  it("answers nothing for a name of another kind, an address that is none, or no store", () => {
    const urls = throwingOn({ Odd: { url: 3 } }, "Broken");
    const addresses = createClientAddresses({ global: { urlStore: { m_steamUrls: urls } } });
    for (const name of ["Odd", "Broken", "__proto__", "", 4 as unknown as string])
      expect(addresses.address(name)).toBeUndefined();
    const none = createClientAddresses({ global: {} });
    expect(none.address("StoreFrontPage")).toBeUndefined();
    expect(none.report()).toEqual({ store: false, addresses: false });
  });
});

describe("the system reader", () => {
  const INFO = {
    sOSVariantId: "steamdeck",
    sSteamUIVersion: "1796769581",
    nSteamVersion: 1765000000,
    sClientVersion: "",
  };

  it("gives the system's details, typed", async () => {
    const system = createSystemInfo({
      global: scripting({ System: { GetSystemInfo: async () => INFO } }),
    });
    expect(await system.info()).toEqual({
      osVariantId: "steamdeck",
      steamUiVersion: "1796769581",
      steamVersion: 1765000000,
    });
    // The client's current answer holds neither the interface's version nor the client's.
    const current = { sOSVariantId: "steamdeck", nSteamVersion: 1765000000 };
    expect(systemInfoOf(current)).toEqual({ osVariantId: "steamdeck", steamVersion: 1765000000 });
    expect(systemInfoOf({ nSteamVersion: "1" })).toEqual({});
    expect(systemInfoOf("steamdeck")).toBeUndefined();
  });

  it("settles to nothing when the client rejects or is missing", async () => {
    const failing = scripting({ System: { GetSystemInfo: () => Promise.reject(new Error("x")) } });
    expect(await createSystemInfo({ global: failing }).info()).toBeUndefined();
    const none = createSystemInfo({ global: {} });
    expect(await none.info()).toBeUndefined();
    expect(none.report()).toEqual({ info: false, displayNotice: false, displayRegistered: false });
  });

  it("registers for the display with the first listener and takes it off with the last", () => {
    const heard: (() => void)[] = [];
    let taken = 0;
    const DisplayManager = {
      RegisterForStateChanges(listener: () => void) {
        heard.push(listener);
        return { unregister: () => taken++ };
      },
    };
    const system = createSystemInfo({ global: scripting({ System: { DisplayManager } }) });
    let told = 0;
    const first = system.subscribeDisplay(() => told++);
    const second = system.subscribeDisplay(() => {
      throw new Error("a listener's own");
    });
    expect(heard).toHaveLength(1);
    expect(system.report()).toEqual({ info: false, displayNotice: true, displayRegistered: true });
    heard[0]?.();
    expect(told).toBe(1);
    first();
    second();
    second();
    expect(taken).toBe(1);
    expect(system.report().displayRegistered).toBe(false);
  });

  it("subscribes without a display notice to register for", () => {
    const system = createSystemInfo({ global: scripting({ System: {} }) });
    system.subscribeDisplay(() => {})();
    expect(system.report().displayRegistered).toBe(false);
  });
});

describe("the roaming storage reader", () => {
  it("gives the text kept under a key, as the client gives it", async () => {
    const kept: Record<string, unknown> = { plugin: '{"a":1}', empty: "", odd: 3 };
    const asked: unknown[] = [];
    const storage = createRoamingStorage({
      global: scripting({
        RoamingStorage: {
          GetString: async (key: string) => {
            asked.push(key);
            return kept[key];
          },
        },
      }),
    });
    expect(await storage.read("plugin")).toBe('{"a":1}');
    expect(await storage.read("empty")).toBe("");
    expect(await storage.read("odd")).toBeUndefined();
    expect(await storage.read("")).toBeUndefined();
    expect(asked).toEqual(["plugin", "empty", "odd"]);
    expect(storage.report()).toEqual({ read: true });
  });

  it("settles to nothing when the client rejects or is missing", async () => {
    const failing = scripting({
      RoamingStorage: { GetString: () => Promise.reject(new Error("x")) },
    });
    expect(await createRoamingStorage({ global: failing }).read("plugin")).toBeUndefined();
    const none = createRoamingStorage({ global: {} });
    expect(await none.read("plugin")).toBeUndefined();
    expect(none.report()).toEqual({ read: false });
  });
});
