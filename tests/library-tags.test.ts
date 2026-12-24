import { describe, expect, it } from "vitest";
import { createAppStore } from "../src/index";
import { throwingOn } from "./throwing";

const NAMES: Record<number, unknown> = { 9: "Strategy", 19: "Action", 492: "Indie" };

const app = (appid: unknown, tags: unknown, more: object = {}) => ({
  appid,
  GetStoreTags: () => tags,
  ...more,
});

const clientWith = (apps: unknown, names: Record<number, unknown> = NAMES) => ({
  appStore: { m_mapApps: apps, GetLocalizationForStoreTag: (tag: number) => names[tag] },
});

const tagsOf = (apps: unknown, names?: Record<number, unknown>) =>
  createAppStore({ global: clientWith(apps, names) }).libraryTags();

const refusing = () => {
  throw new Error("not yet");
};

function* failingAfter(tag: number) {
  yield tag;
  refusing();
}

describe("the library's tags", () => {
  it("lists each tag once by id, with how many apps carry it", () => {
    const apps = [app(1, [492, 19]), app(2, new Set([19, 9])), app(3, new Map([["a", 19]]))];
    const read = tagsOf(apps);
    expect(read).toEqual({
      tags: [
        { id: 9, name: "Strategy", apps: 1 },
        { id: 19, name: "Action", apps: 3 },
        { id: 492, name: "Indie", apps: 1 },
      ],
      apps: 3,
      tagged: 3,
      untagged: 0,
      unread: 0,
      unnamed: 0,
    });
    expect(tagsOf([...apps].reverse())).toEqual(read);
  });

  it("counts an app that lists a tag twice once, and leaves out what is no tag", () => {
    const read = tagsOf([app(1, [19, 19, 0, -3, 1.5, "492", null])]);
    expect(read?.tags).toEqual([{ id: 19, name: "Action", apps: 1 }]);
  });

  it("counts hidden apps and every kind, and no entry without an app id", () => {
    const hidden = app(1, [19], { visible_in_game_list: false });
    const read = tagsOf([hidden, app(2, [19], { app_type: 4 }), app(0, [9]), null]);
    expect(read).toMatchObject({ apps: 2, tags: [{ id: 19, apps: 2 }] });
  });

  it("answers a frozen copy", () => {
    const read = tagsOf([app(1, [19])]);
    for (const part of [read, read?.tags, read?.tags[0]]) expect(Object.isFrozen(part)).toBe(true);
  });

  it("tells an app with no tags from one whose list it could not read", () => {
    const unread = [
      { appid: 4 },
      { appid: 5, GetStoreTags: refusing },
      app(6, "19"),
      throwingOn({ appid: 7 }, "GetStoreTags"),
    ];
    const read = tagsOf([app(1, [19]), app(2, []), app(3, [0, "x"]), ...unread]);
    expect(read).toMatchObject({ apps: 7, tagged: 1, untagged: 2, unread: 4 });
    expect(tagsOf(unread)).toMatchObject({ tags: [], apps: 4, untagged: 0, unread: 4 });
  });

  it.each<[string, unknown]>([
    ["whose values throw when asked for", { values: refusing }],
    ["that fails at its first value", { values: () => ({ [Symbol.iterator]: refusing }) }],
    ["that fails halfway", { values: () => failingAfter(19) }],
    ["whose values are no list", { values: () => ({}) }],
    ["whose values are a text", { values: () => "19" }],
    ["kept as an array that fails halfway", throwingOn([19, 9], "1")],
  ])("counts an app as unread for a list %s", (_, tags) => {
    const read = tagsOf([app(1, [492]), app(2, tags)]);
    expect(read).toMatchObject({ apps: 2, tagged: 1, untagged: 0, unread: 1 });
    expect(read?.tags.map((tag) => tag.id)).toEqual([492]);
  });

  it("counts an app as untagged for a list that is empty, however it is kept", () => {
    const read = tagsOf([app(1, []), app(2, new Set()), app(3, new Map())]);
    expect(read).toMatchObject({ apps: 3, untagged: 3, unread: 0 });
  });

  it("answers nothing until the client lists an app", () => {
    expect(createAppStore({ global: {} }).libraryTags()).toBeUndefined();
    for (const none of [undefined, "apps", new Map(), [{ name: "x" }]])
      expect(tagsOf(none)).toBeUndefined();
    expect(tagsOf(new Map([[1, app(1, [])]]))).toMatchObject({ tags: [], apps: 1, untagged: 1 });
  });

  it("keeps a tag the client has no name for by its id alone", () => {
    const read = tagsOf([app(1, [1, 2, 3, 4])], { 1: "Action", 2: "", 3: 7, 4: "Action" });
    expect(read?.tags).toEqual([
      { id: 1, name: "Action", apps: 1 },
      { id: 2, apps: 1 },
      { id: 3, apps: 1 },
      { id: 4, name: "Action", apps: 1 },
    ]);
    expect(read?.unnamed).toBe(2);
  });

  it("gives every tag by its id on a store without the names", () => {
    const apps = [app(1, [9, 19])];
    const bare = createAppStore({ global: { appStore: { m_mapApps: apps } } });
    const failing = { appStore: { m_mapApps: apps, GetLocalizationForStoreTag: refusing } };
    for (const reader of [bare, createAppStore({ global: failing })])
      expect(reader.libraryTags()).toMatchObject({
        tags: [
          { id: 9, apps: 1 },
          { id: 19, apps: 1 },
        ],
        unnamed: 2,
      });
  });
});

// A client's object that writes down the members read of it and the calls made to it.
function noting<T extends object>(holder: T, label: string, notes: string[]): T {
  return new Proxy(holder, {
    get(target, name) {
      notes.push(`${label}.${String(name)}`);
      const value = Reflect.get(target, name);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        notes.push(`${label}.${String(name)}(${args})`);
        return Reflect.apply(value, target, args);
      };
    },
  });
}

describe("what asking for the library's tags does to the client", () => {
  it("asks each app and each tag once at every ask, and keeps nothing", () => {
    const notes: string[] = [];
    let names: Record<number, string> = { 9: "Strategy", 19: "Action" };
    const store = {
      m_mapApps: [app(1, [19, 9]), app(2, [19])].map((one, at) => noting(one, `app${at}`, notes)),
      GetLocalizationForStoreTag: (tag: number) => names[tag],
    };
    const global = {
      appStore: noting(store, "store", notes),
      SteamClient: noting({}, "scripting", notes),
    };
    const apps = createAppStore({ global });
    expect(notes).toEqual([]);

    const first = apps.libraryTags();
    const asked = notes.splice(0);
    expect(asked.filter((note) => note.endsWith(")"))).toEqual([
      "app0.GetStoreTags()",
      "app1.GetStoreTags()",
      "store.GetLocalizationForStoreTag(9)",
      "store.GetLocalizationForStoreTag(19)",
    ]);
    expect(new Set(asked.filter((note) => !note.endsWith(")")))).toEqual(
      new Set([
        "store.m_mapApps",
        "app0.appid",
        "app1.appid",
        "app0.GetStoreTags",
        "app1.GetStoreTags",
        "store.GetLocalizationForStoreTag",
      ]),
    );

    names = { 9: "Estratégia", 19: "Ação" };
    const second = apps.libraryTags();
    expect(notes).toEqual(asked);
    expect(second?.tags.map((tag) => tag.name)).toEqual(["Estratégia", "Ação"]);
    expect(second?.tags.map(({ id, apps }) => [id, apps])).toEqual(
      first?.tags.map(({ id, apps }) => [id, apps]),
    );
  });
});
