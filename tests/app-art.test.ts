import { describe, expect, it } from "vitest";
import { appArtOf, appArtOver } from "../src/app-art";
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

function following() {
  const overviews = new Map<number, AppOverview>([
    [620, overview],
    [440, { appId: 440 }],
  ]);
  const heard: (() => void)[] = [];
  const later: (() => void)[] = [];
  let stopped = 0;
  const reader = appArtOver({
    overview: (appId) => overviews.get(appId),
    assets: () => undefined,
    overviewChanges: (listener) => {
      heard.push(listener);
      return () => stopped++;
    },
    later: (task) => later.push(task),
  });
  const tell = () => {
    for (const listener of heard) listener();
  };
  return { reader, overviews, heard, later, tell, stopped: () => stopped };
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
    const { reader, overviews, tell } = following();
    let told = 0;
    reader.subscribe(620, () => told++);
    for (const next of [found, { ...found, customImagesTime: 101 }, overview]) {
      overviews.set(620, next);
      tell();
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
  it("tells only the listeners of the app whose art changed", () => {
    const { reader, overviews, tell } = following();
    const told: number[] = [];
    reader.subscribe(620, () => told.push(620));
    reader.subscribe(440, () => told.push(440));
    tell();
    expect(told).toEqual([]);
    overviews.set(620, { ...overview, customImages: 32, customImagesTime: 10 });
    tell();
    tell();
    expect(told).toEqual([620]);
  });

  it("sees a change the client applies after telling it", () => {
    const { reader, overviews, later, tell } = following();
    let told = 0;
    reader.subscribe(620, () => told++);
    tell();
    overviews.set(620, { ...overview, cacheVersion: "42" });
    for (const task of later.splice(0)) task();
    expect(told).toBe(1);
  });

  it("registers once, goes on past a listener's error, and stops with the last listener", () => {
    const { reader, overviews, heard, tell, stopped } = following();
    let told = 0;
    const first = reader.subscribe(620, () => {
      throw new Error("a listener's own");
    });
    const second = reader.subscribe(620, () => told++);
    const third = reader.subscribe(440, () => {});
    expect(heard).toHaveLength(1);
    overviews.set(620, { ...overview, storeArtTime: 1800 });
    tell();
    expect(told).toBe(1);
    first();
    second();
    second();
    expect(stopped()).toBe(0);
    third();
    expect(stopped()).toBe(1);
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
    const art = createAppArt({ global, later: () => {} });
    expect(art.art(620).hero.slice(0, 2)).toEqual([
      `${LOCAL}/customimages/620_hero.png?v=77`,
      "hero.jpg",
    ]);
    let told = 0;
    art.subscribe(620, () => told++);
    app.rt_custom_image_mtime = 78;
    heard[0]?.();
    expect(told).toBe(1);
  });

  it("gives only the store's art where the client holds nothing", () => {
    expect(createAppArt({ global: {} }).art(620).hero).toEqual([
      `${STORE}/620/library_hero.jpg`,
      "https://cdn.akamai.steamstatic.com/steam/apps/620/library_hero.jpg",
    ]);
  });
});
