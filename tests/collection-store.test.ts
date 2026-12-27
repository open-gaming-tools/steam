import { describe, expect, it } from "vitest";
import { collectionAppIdsOf, collectionOf } from "../src/collection-store";
import { createCollectionStore } from "../src/index";
import { throwingOn } from "./throwing";

// A collection as the client keeps one: its apps as overviews, with its own getters.
function collection(id: string, appIds: unknown[] = [620], fields: Record<string, unknown> = {}) {
  return {
    id,
    displayName: id.toUpperCase(),
    bIsDynamic: false,
    allApps: appIds.map((appid) => ({ appid })),
    visibleApps: appIds.slice(0, 1).map((appid) => ({ appid })),
    ...fields,
  };
}

type Listener = () => void;

function standIn(stored: unknown[] = [collection("favorite")], local = collection("local")) {
  let listeners: [string, Listener][] = [];
  const store = {
    allAppsCollection: { apps: new Map() } as unknown,
    allGamesCollection: undefined as unknown,
    m_mapCollectionsFromStorage: new Map(stored.map((one, at) => [String(at), one])),
    localGamesCollection: local as unknown,
    GetCollection: (id: string) => stored.find((one) => (one as { id?: string }).id === id) ?? null,
    BIsHidden: (appId: number) => appId === 7,
    on: (event: string, listener: Listener) => void listeners.push([event, listener]),
    off: (event: string, listener: Listener) => {
      listeners = listeners.filter(([e, l]) => e !== event || l !== listener);
    },
  };
  return { global: { collectionStore: store }, store, listeners: () => listeners };
}

describe("a collection", () => {
  it("gives its id, name, kind and apps, typed", () => {
    const read = collectionOf(collection("favorite", [620, 7]));
    expect(read).toEqual({
      id: "favorite",
      name: "FAVORITE",
      dynamic: false,
      appIds: [620, 7],
      visibleAppIds: [620],
    });
    expect(Object.isFrozen(read)).toBe(true);
    expect(collectionOf(collection("x", [], { bIsDynamic: 1 }))?.dynamic).toBe(false);
    expect(collectionOf(collection("x", [], { bIsDynamic: true }))?.dynamic).toBe(true);
  });

  it("takes an app or its id, once each, and only whole ids above zero", () => {
    const list = [620, { appid: 7 }, 620, { appid: "8" }, 0, -1, 1.5, null, { appid: 7 }, 9];
    expect(collectionAppIdsOf(list)).toEqual([620, 7, 9]);
    expect(collectionAppIdsOf(new Set([3, 4]))).toEqual([3, 4]);
    expect(collectionAppIdsOf("620")).toBeUndefined();
    expect(collectionAppIdsOf(undefined)).toBeUndefined();
  });

  it("leaves out what is missing, of another kind or throws, and needs a text id", () => {
    const odd = throwingOn(collection("x", [], { displayName: 3, visibleApps: 5 }), "allApps");
    expect(collectionOf(odd)).toEqual({ id: "x", dynamic: false });
    for (const raw of [null, 3, {}, { id: 4 }, { id: "" }, throwingOn({}, "id")])
      expect(collectionOf(raw)).toBeUndefined();
  });
});

describe("the collection reader", () => {
  it("is ready once the list of every app, or of every game without it, holds its apps", () => {
    const { global, store } = standIn();
    const collections = createCollectionStore({ global });
    expect(collections.ready()).toBe(true);
    store.allAppsCollection = {};
    expect(collections.ready()).toBe(false);
    store.allAppsCollection = undefined;
    store.allGamesCollection = { apps: [] };
    expect(collections.ready()).toBe(true);
    throwingOn(store.allGamesCollection as object, "apps");
    expect(collections.ready()).toBe(false);
    expect(createCollectionStore({ global: {} }).ready()).toBe(false);
  });

  it("lists the stored collections then the local one, each id once, in order", () => {
    const stored = [collection("b"), collection("a"), collection("b", [9]), { id: 3 }];
    const { global } = standIn(stored, collection("a"));
    const read = createCollectionStore({ global }).collections();
    expect(read.map((one) => one.id)).toEqual(["b", "a"]);
    expect(read[0]?.appIds).toEqual([620]);
    expect(Object.isFrozen(read)).toBe(true);
  });

  it("lists nothing before it is ready, and leaves out a collection that throws", () => {
    const { global, store } = standIn();
    const collections = createCollectionStore({ global });
    throwingOn(store, "localGamesCollection");
    expect(collections.collections().map((one) => one.id)).toEqual(["favorite"]);
    const other = standIn();
    throwingOn(other.store, "m_mapCollectionsFromStorage");
    const local = createCollectionStore(other).collections();
    expect(local.map((one) => one.id)).toEqual(["local"]);
    store.allAppsCollection = undefined;
    expect(collections.collections()).toEqual([]);
  });

  it("reads the store anew at each ask", () => {
    const { global, store } = standIn();
    const collections = createCollectionStore({ global });
    expect(collections.collections()).toHaveLength(2);
    store.m_mapCollectionsFromStorage.set("9", collection("new"));
    expect(collections.collections()).toHaveLength(3);
  });

  it("gives one collection by its id and whether an app is hidden", () => {
    const collections = createCollectionStore(standIn());
    expect(collections.collection("favorite")?.name).toBe("FAVORITE");
    expect(collections.collection("none")).toBeUndefined();
    expect(collections.collection("" as string)).toBeUndefined();
    expect(collections.hidden(7)).toBe(true);
    expect(collections.hidden(620)).toBe(false);
    expect(collections.hidden(0)).toBeUndefined();
  });

  it("answers nothing on a client without the store, and reports so", () => {
    const collections = createCollectionStore({ global: {} });
    expect(collections.collections()).toEqual([]);
    expect(collections.collection("favorite")).toBeUndefined();
    expect(collections.hidden(7)).toBeUndefined();
    expect(collections.report()).toEqual({
      store: false,
      stored: false,
      lookup: false,
      hidden: false,
      notices: false,
      registered: false,
    });
    expect(createCollectionStore(standIn()).report()).toEqual({
      store: true,
      stored: true,
      lookup: true,
      hidden: true,
      notices: true,
      registered: false,
    });
  });

  it("listens to the store with the first listener and stops with the last", () => {
    const { global, listeners } = standIn();
    const collections = createCollectionStore({ global });
    let told = 0;
    const first = collections.subscribe(() => told++);
    const second = collections.subscribe(() => {
      throw new Error("a listener's own");
    });
    expect(listeners().map(([event]) => event)).toEqual(["change"]);
    expect(collections.report().registered).toBe(true);
    listeners()[0]?.[1]();
    expect(told).toBe(1);
    first();
    expect(listeners()).toHaveLength(1);
    second();
    second();
    expect(listeners()).toHaveLength(0);
    expect(collections.report().registered).toBe(false);
  });

  it("reports a subscription to a store with no notice of a change as never told", () => {
    // The client's store as it is now: no `on` or `off`, only the client's own entry points.
    const client = {
      ...standIn().store,
      on: undefined,
      off: undefined,
      Register: () => {},
      OnCloudStorageChanged: () => {},
    };
    const collections = createCollectionStore({ global: { collectionStore: client } });
    let told = 0;
    const stop = collections.subscribe(() => told++);
    expect(collections.report()).toMatchObject({ notices: false, registered: false });
    expect(collections.collections()).toHaveLength(2);
    stop();
    expect(told).toBe(0);
  });

  it("tells each change of the client's own list, and stops listening with the last", () => {
    const { global, store } = standIn();
    Object.assign(store, { on: undefined, off: undefined });
    const heard = new Set<() => void>();
    Object.assign(store.m_mapCollectionsFromStorage, {
      observe_: (listener: () => void) => {
        heard.add(listener);
        return () => void heard.delete(listener);
      },
    });
    const collections = createCollectionStore({ global });
    expect(collections.report()).toMatchObject({ notices: true, registered: false });
    const seen: number[] = [];
    const stop = collections.subscribe(() => seen.push(collections.collections().length));
    const other = collections.subscribe(() => {
      throw new Error("a listener's own");
    });
    expect(heard.size).toBe(1);
    expect(collections.report().registered).toBe(true);

    store.m_mapCollectionsFromStorage.set("new", collection("uc-1"));
    for (const listener of heard) listener();
    expect(seen).toEqual([3]);
    stop();
    other();
    expect(heard.size).toBe(0);
  });

  it("subscribes on a store that cannot be listened to or stopped", () => {
    const { store } = standIn();
    const fail = () => {
      throw new Error("no");
    };
    const onlyOn = { collectionStore: { on: () => {} } };
    for (const odd of [{}, onlyOn, { collectionStore: { ...store, on: fail } }])
      createCollectionStore({ global: odd }).subscribe(() => {})();
    const stop = createCollectionStore({ global: { collectionStore: { ...store, off: fail } } });
    expect(() => stop.subscribe(() => {})()).not.toThrow();
    expect(createCollectionStore({ global: onlyOn }).report().notices).toBe(false);
  });
});
