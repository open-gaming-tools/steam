import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { APP_ART_ORIGINS, appArtOf, appArtOver } from "../src/app-art";
import type { AppAssets } from "../src/app-details";
import type { AppOverview } from "../src/app-store";
import { createAppArt } from "../src/index";

const LOCAL = "https://steamloopback.host";
const STORE = "https://shared.steamstatic.com/store_item_assets/steam/apps";

const overview: AppOverview = {
  appId: 620,
  type: 1,
  cacheVersion: "41",
  storeArtTime: 1700,
  capsuleFile: "abc/library_capsule.jpg",
  iconHash: "ff00",
};

const assets: AppAssets = {
  header: "def/library_header.jpg",
  heroAddress: `${LOCAL}/clientassets/libraryhero/620/aa/library_hero.jpg`,
  logo: "bb/logo.png",
};

describe("an app's art", () => {
  it("lists the client's copies, then the store's at its art's time", () => {
    const art = appArtOf(620, overview, assets);
    expect(art.portrait.slice(0, 4)).toEqual([
      `${LOCAL}/assets/620/abc/library_capsule.jpg?c=41`,
      `${LOCAL}/assets/620/library_600x900.jpg?c=41`,
      `${STORE}/620/abc/library_capsule.jpg?t=1700`,
      `${STORE}/620/portrait.png?v=2`,
    ]);
    expect(art.hero[0]).toBe(assets.heroAddress);
    expect(art.header[0]).toBe(`${LOCAL}/assets/620/def/library_header.jpg?c=41`);
    expect(art.logo).toEqual([
      `${LOCAL}/assets/620/bb/logo.png?c=41`,
      `${LOCAL}/assets/620/logo.png?c=41`,
      `${STORE}/620/logo.png?t=1700`,
    ]);
    expect(art.icon[0]).toBe(`${LOCAL}/assets/620/ff00.jpg?c=41`);
    expect(Object.isFrozen(art) && Object.isFrozen(art.hero)).toBe(true);
  });

  it("puts first the user's own images the client found, at the time they changed", () => {
    // A PNG hero and header, and a JPEG portrait.
    const own = { ...overview, customImages: 0b1010_0001, customImagesTime: 99 };
    const art = appArtOf(620, own, assets);
    expect(art.hero[0]).toBe(`${LOCAL}/customimages/620_hero.png?v=99`);
    expect(art.header[0]).toBe(`${LOCAL}/customimages/620.png?v=99`);
    expect(art.portrait[0]).toBe(`${LOCAL}/customimages/620p.jpg?v=99`);
    expect(art.logo.some((address) => address.includes("customimages"))).toBe(false);
    expect(appArtOf(620, { ...own, customImagesTime: undefined }).hero[0]).not.toContain(
      "customimages",
    );
  });

  it("lists no copy of an app never fetched for, and no store address for a shortcut", () => {
    const fresh = appArtOf(620, { appId: 620 });
    expect(
      fresh.portrait.every((address) => address.startsWith(STORE) || address.includes("akamai")),
    ).toBe(true);
    expect(fresh.icon).toEqual([`${STORE}/620/icon.jpg`]);
    const shortcut = appArtOf(3000000000, {
      ...overview,
      appId: 3000000000,
      customImages: 1,
      customImagesTime: 5,
    });
    for (const kind of Object.values(shortcut))
      expect(kind.every((address) => address.startsWith(LOCAL))).toBe(true);
    expect(shortcut.portrait[0]).toBe(`${LOCAL}/customimages/3000000000p.jpg?v=5`);
    expect(appArtOf(7, { appId: 7, type: 0x40000000 }).hero).toEqual([]);
  });
});

describe("the origins of an app's art", () => {
  const origins = [APP_ART_ORIGINS.client, ...APP_ART_ORIGINS.store];
  const own = { ...overview, customImages: 0b1111_1111, customImagesTime: 99 };
  const named = { ...assets, header2x: "def/library_header_2x.jpg", hero: "aa/library_hero.jpg" };
  const built = [
    appArtOf(620, own, named),
    appArtOf(620, { appId: 620 }),
    appArtOf(620),
    appArtOf(3000000000, { ...own, appId: 3000000000 }, named),
  ].flatMap((art) => Object.values(art).flat());
  const originOf = (address: string) => new URL(address).origin;

  it("hold the origin of every address built", () => {
    expect(built.length).toBeGreaterThan(60);
    expect(built.filter((address) => !origins.includes(originOf(address)))).toEqual([]);
  });

  it("each start an address built, and are frozen", () => {
    expect(
      origins.filter((origin) => !built.some((address) => originOf(address) === origin)),
    ).toEqual([]);
    expect(Object.isFrozen(APP_ART_ORIGINS) && Object.isFrozen(APP_ART_ORIGINS.store)).toBe(true);
  });
});

// A reader over invented overviews, with the client's notice, the tasks left for later and the
// clock all in the test's hands. As the client does, the notice tells once as it is registered.
function following() {
  const overviews = new Map<number, AppOverview>([
    [620, overview],
    [440, { appId: 440 }],
  ]);
  const heard: (() => void)[] = [];
  const later: (() => void)[] = [];
  const due = new Set<{ at: number; task: () => void }>();
  const counts = { stopped: 0, reads: 0 };
  let now = 0;
  const reader = appArtOver({
    overview: (appId) => {
      counts.reads++;
      return overviews.get(appId);
    },
    assets: () => undefined,
    overviewChanges: (listener, registered) => {
      heard.push(listener);
      registered();
      listener();
      return () => counts.stopped++;
    },
    later: (task) => later.push(task),
    after: (ms, task) => {
      const one = { at: now + ms, task };
      due.add(one);
      return () => void due.delete(one);
    },
  });
  const tell = () => {
    for (const listener of heard) listener();
  };
  const nextTask = () => {
    for (const task of later.splice(0)) task();
  };
  const dueBy = (end: number) =>
    [...due].filter((one) => one.at <= end).sort((a, b) => a.at - b.at)[0];
  const pass = (ms: number) => {
    const end = now + ms;
    for (let one = dueBy(end); one; one = dueBy(end)) {
      due.delete(one);
      now = one.at;
      one.task();
    }
    now = end;
  };
  // A notice, the task after it and all the time the fields take to settle.
  const settle = () => {
    tell();
    nextTask();
    pass(5000);
  };
  return { reader, overviews, heard, due, counts, tell, nextTask, pass, settle };
}

// The art of one app over a client that keeps its overview notice for good: it hands back nothing
// to take the notice off, and calls it when the test says.
function overKeptNotice() {
  const kept: (() => void)[] = [];
  const app = { appid: 620, local_cache_version: 41, custom_images_found: 32 };
  const global = {
    appStore: { m_mapApps: new Map([[0, app]]), GetAppOverviewByAppID: () => app },
    SteamClient: {
      Apps: {
        RegisterForAppOverviewChanges: (listener: () => void) => void kept.push(listener),
      },
    },
  };
  vi.useFakeTimers();
  onTestFinished(() => void vi.useRealTimers());
  const art = createAppArt({ global });
  let told = 0;
  return {
    kept,
    subscribe: () => art.subscribe(620, () => told++),
    change: () => Object.assign(app, { rt_custom_image_mtime: 78 }),
    tell: () => kept[0]?.(),
    // The tasks due now, then how often the art was told and the tasks left once they are over.
    settle: () => {
      const due = vi.getTimerCount();
      vi.advanceTimersByTime(5000);
      return { due, told, left: vi.getTimerCount() };
    },
  };
}

describe("the user's own art as it changes", () => {
  const found = { ...overview, customImages: 0b0010_0000, customImagesTime: 100 };

  it("comes first while the client says it found it", () => {
    expect(appArtOf(620, found, assets).hero[0]).toBe(`${LOCAL}/customimages/620_hero.png?v=100`);
  });

  it("moves to a new address when the client's time for it changes", () => {
    const before = appArtOf(620, found, assets).hero[0];
    const after = appArtOf(620, { ...found, customImagesTime: 101 }, assets).hero[0];
    expect(after).toBe(`${LOCAL}/customimages/620_hero.png?v=101`);
    expect(after).not.toBe(before);
  });

  it("drops out once the user takes it off", () => {
    const off = { ...overview, customImages: undefined, customImagesTime: undefined };
    const hero = appArtOf(620, off, assets).hero;
    expect(hero.some((address) => address.includes("customimages"))).toBe(false);
    expect(hero[0]).toBe(assets.heroAddress);
  });

  it("is told to the app's listeners when it is set, changed or taken off", () => {
    const { reader, overviews, settle } = following();
    let told = 0;
    reader.subscribe(620, () => told++);
    for (const next of [found, { ...found, customImagesTime: 101 }, overview]) {
      overviews.set(620, next);
      settle();
    }
    expect(told).toBe(3);
    expect(reader.art(620).hero.some((address) => address.includes("customimages"))).toBe(false);
  });
});

describe("the header drawn large", () => {
  it("tries the store's file at twice the size first, then the header's list", () => {
    const large = { ...assets, header2x: "def/library_header_2x.jpg" };
    const art = appArtOf(620, overview, large);
    expect(art.header2x.slice(0, 3)).toEqual([
      `${STORE}/620/def/library_header_2x.jpg?t=1700`,
      `${LOCAL}/assets/620/def/library_header.jpg?c=41`,
      `${LOCAL}/assets/620/library_header.jpg?c=41`,
    ]);
    expect(art.header).toEqual(appArtOf(620, overview, assets).header);
    const own = appArtOf(
      620,
      { ...overview, customImages: 0b1000_0000, customImagesTime: 3 },
      large,
    );
    expect(own.header2x[0]).toBe(`${LOCAL}/customimages/620.png?v=3`);
    expect(appArtOf(620, overview, assets).header2x).toEqual(
      appArtOf(620, overview, assets).header,
    );
  });
});

describe("the notice that an app's art changed", () => {
  const header = { ...overview, customImages: 0b1000_0000, customImagesTime: 10 };

  it("tells only the listeners of the app whose art changed", () => {
    const { reader, overviews, settle } = following();
    const told: number[] = [];
    reader.subscribe(620, () => told.push(620));
    reader.subscribe(440, () => told.push(440));
    settle();
    expect(told).toEqual([]);
    overviews.set(620, header);
    settle();
    settle();
    expect(told).toEqual([620]);
  });

  it("takes the client's call at the registration as the art to start from, with no reads after it", () => {
    const { reader, overviews, counts, due, nextTask, settle } = following();
    let told = 0;
    overviews.set(620, header);
    reader.subscribe(620, () => told++);
    nextTask();
    expect([counts.reads, due.size, told]).toEqual([2, 0, 0]);
    overviews.set(620, overview);
    settle();
    expect(told).toBe(1);
  });

  it("takes the client's call at a registration made again as the art to start from too", () => {
    const { reader, due, nextTask } = following();
    let told = 0;
    reader.subscribe(620, () => told++)();
    reader.subscribe(620, () => told++);
    nextTask();
    expect([due.size, told]).toEqual([0, 0]);
  });

  it("tells a change the overview holds at the notice right after the notice's task", () => {
    const { reader, overviews, tell, nextTask } = following();
    let told = 0;
    reader.subscribe(620, () => told++);
    overviews.set(620, { ...overview, cacheVersion: "42" });
    tell();
    expect(told).toBe(0);
    nextTask();
    expect(told).toBe(1);
  });

  it("tells once, with the new art, fields the client writes after its notice", () => {
    const { reader, overviews, due, tell, nextTask, pass } = following();
    const told: string[] = [];
    reader.subscribe(620, () => told.push(String(reader.art(620).header[0])));
    tell();
    nextTask();
    overviews.set(620, header);
    pass(50);
    expect(told).toEqual([]);
    pass(50);
    expect(told).toEqual([`${LOCAL}/customimages/620.png?v=10`]);
    pass(5000);
    expect(told).toHaveLength(1);
    expect(due.size).toBe(0);
  });

  it("tells once a change the client applies in the notice's own task", () => {
    const { reader, overviews, tell, nextTask, pass } = following();
    let told = 0;
    reader.subscribe(620, () => told++);
    tell();
    overviews.set(620, { ...overview, cacheVersion: "42" });
    nextTask();
    expect(told).toBe(0);
    pass(5000);
    expect(told).toBe(1);
  });

  it("tells nobody while the fields stay as they were, and then reads no more", () => {
    const { reader, due, counts, settle, pass } = following();
    let told = 0;
    reader.subscribe(620, () => told++);
    settle();
    const reads = counts.reads;
    pass(5000);
    expect([told, due.size, counts.reads]).toEqual([0, 0, reads]);
  });

  it("tells nobody of fields that change and change back", () => {
    const { reader, overviews, tell, pass } = following();
    let told = 0;
    reader.subscribe(620, () => told++);
    tell();
    overviews.set(620, header);
    pass(50);
    overviews.set(620, overview);
    pass(5000);
    expect(told).toBe(0);
  });

  it("tells each of two images set one right after the other, once", () => {
    const { reader, overviews, tell, pass } = following();
    const told: string[] = [];
    reader.subscribe(620, () => told.push(String(reader.art(620).header[0])));
    tell();
    overviews.set(620, header);
    pass(50);
    tell();
    overviews.set(620, { ...header, customImagesTime: 11 });
    pass(5000);
    expect(told).toEqual([
      `${LOCAL}/customimages/620.png?v=10`,
      `${LOCAL}/customimages/620.png?v=11`,
    ]);
  });

  it("tells fields the client writes in two parts once, when both are there", () => {
    const { reader, overviews, tell, pass } = following();
    const told: string[] = [];
    reader.subscribe(620, () => told.push(String(reader.art(620).header[0])));
    tell();
    overviews.set(620, { ...overview, customImages: 0b1000_0000 });
    pass(50);
    overviews.set(620, header);
    pass(5000);
    expect(told).toEqual([`${LOCAL}/customimages/620.png?v=10`]);
  });

  it("leaves fields that never settle to the next notice", () => {
    const { reader, overviews, due, tell, pass, settle } = following();
    let told = 0;
    reader.subscribe(620, () => told++);
    tell();
    for (let time = 1; time <= 50; time++) {
      overviews.set(620, { ...header, customImagesTime: time });
      pass(50);
    }
    expect([told, due.size]).toEqual([0, 0]);
    settle();
    expect(told).toBe(1);
  });

  it("tells nobody who left before the fields settled", () => {
    const { reader, overviews, tell, pass } = following();
    const told: string[] = [];
    const first = reader.subscribe(620, () => told.push("first"));
    reader.subscribe(620, () => told.push("second"));
    tell();
    overviews.set(620, header);
    pass(50);
    first();
    pass(5000);
    expect(told).toEqual(["second"]);
  });

  it("leaves no read due once the last listener leaves", () => {
    const { reader, overviews, due, counts, tell, pass } = following();
    let told = 0;
    const leave = reader.subscribe(620, () => told++);
    tell();
    overviews.set(620, header);
    pass(50);
    leave();
    expect([counts.stopped, due.size]).toEqual([1, 0]);
    pass(5000);
    expect(told).toBe(0);
  });

  it("leaves no read due when the last listener leaves as it is told", () => {
    const { reader, overviews, due, settle } = following();
    const leave = reader.subscribe(620, () => leave());
    overviews.set(620, header);
    settle();
    expect(due.size).toBe(0);
  });

  it("registers once, goes on past a listener's error, and stops with the last listener", () => {
    const { reader, overviews, heard, counts, settle } = following();
    let told = 0;
    const first = reader.subscribe(620, () => {
      throw new Error("a listener's own");
    });
    const second = reader.subscribe(620, () => told++);
    const third = reader.subscribe(440, () => {});
    expect(heard).toHaveLength(1);
    overviews.set(620, { ...overview, storeArtTime: 1800 });
    settle();
    expect(told).toBe(1);
    first();
    second();
    second();
    expect(counts.stopped).toBe(0);
    third();
    expect(counts.stopped).toBe(1);
    reader.subscribe(440, () => {});
    expect(heard).toHaveLength(2);
  });
});

describe("the art reader", () => {
  it("reads the client's overview and loaded details, and its overview notice", () => {
    const heard: (() => void)[] = [];
    const app = {
      appid: 620,
      local_cache_version: 41,
      custom_images_found: 32,
      rt_custom_image_mtime: 77,
    };
    const global = {
      appStore: { m_mapApps: new Map([[0, app]]), GetAppOverviewByAppID: () => app },
      appDetailsStore: {
        m_mapAppData: new Map([[620, { details: { libraryAssets: { strHeroURL: "hero.jpg" } } }]]),
      },
      SteamClient: {
        Apps: {
          RegisterForAppOverviewChanges: (listener: () => void) => {
            heard.push(listener);
            return { unregister: () => {} };
          },
        },
      },
    };
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const art = createAppArt({ global });
    expect(art.art(620).hero.slice(0, 2)).toEqual([
      `${LOCAL}/customimages/620_hero.png?v=77`,
      "hero.jpg",
    ]);
    let told = 0;
    art.subscribe(620, () => told++);
    // The client's call as the notice is registered, then the change.
    heard[0]?.();
    vi.advanceTimersByTime(5000);
    expect(vi.getTimerCount()).toBe(0);
    heard[0]?.();
    app.rt_custom_image_mtime = 78;
    vi.advanceTimersByTime(100);
    expect(told).toBe(1);
    vi.advanceTimersByTime(5000);
    expect([told, vi.getTimerCount()]).toEqual([1, 0]);
  });

  it("leaves the client a notice that holds no reader, list or listener once the last one left", async () => {
    setFlagsFromString("--expose-gc");
    const collect = runInNewContext("gc") as () => void;
    const kept: (() => void)[] = [];
    const app = { appid: 620, local_cache_version: 41 };
    let global: object | undefined = {
      appStore: { m_mapApps: new Map([[0, app]]), GetAppOverviewByAppID: () => app },
      SteamClient: {
        Apps: {
          RegisterForAppOverviewChanges: (listener: () => void) => void kept.push(listener),
        },
      },
    };
    let listener: (() => void) | undefined = () => {};
    let art: ReturnType<typeof createAppArt> | undefined = createAppArt({ global });
    const refs = [new WeakRef(global), new WeakRef(listener), new WeakRef(art)];
    let stop: (() => void) | undefined = art.subscribe(620, listener);
    kept[0]?.();
    stop();
    [global, listener, art, stop] = [undefined, undefined, undefined, undefined];
    await new Promise((resolve) => setTimeout(resolve, 0));
    collect();
    expect(refs.map((ref) => ref.deref())).toEqual([undefined, undefined, undefined]);
    expect(kept).toHaveLength(1);
    expect(() => kept[0]?.()).not.toThrow();
  });

  it("takes the notice after a registration the client kept as a change, with its reads", () => {
    const { kept, subscribe, change, tell, settle } = overKeptNotice();
    const stop = subscribe();
    tell();
    stop();
    subscribe();
    change();
    tell();
    // The task after the notice and the first read are due.
    expect(settle()).toEqual({ due: 2, told: 1, left: 0 });
    expect(kept).toHaveLength(1);
  });

  it("takes the notice as a change when nobody stayed for the client's first call", () => {
    const { subscribe, change, tell, settle } = overKeptNotice();
    subscribe()();
    tell();
    subscribe();
    change();
    tell();
    expect(settle()).toEqual({ due: 2, told: 1, left: 0 });
  });

  it("tells nobody of the client's first call when it comes after a listener came back", () => {
    const { subscribe, tell, settle } = overKeptNotice();
    subscribe()();
    subscribe();
    tell();
    expect(settle()).toMatchObject({ told: 0, left: 0 });
  });

  it("tells a change made before the client's first call, with its reads", () => {
    const { subscribe, change, tell, settle } = overKeptNotice();
    subscribe();
    change();
    tell();
    expect(settle()).toEqual({ due: 2, told: 1, left: 0 });
  });

  it("gives only the store's art where the client holds nothing", () => {
    expect(createAppArt({ global: {} }).art(620).hero).toEqual([
      `${STORE}/620/library_hero.jpg`,
      "https://cdn.akamai.steamstatic.com/steam/apps/620/library_hero.jpg",
    ]);
  });
});
