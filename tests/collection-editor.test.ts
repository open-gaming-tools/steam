import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type CollectionEditor, createCollectionEditor } from "../src/index";
import * as engine from "../src/engine";
import {
  type ClientOptions,
  CollectionStandIn as Collection,
  collectionClient,
} from "./collection-stand-in";
import { throwingOn } from "./throwing";

const BUILD = "1797911173";
const agent = (build: string, system = "Macintosh") =>
  `Mozilla/5.0 (${system}; Valve Steam Client/default/${build}) Safari`;

const flagged = (one: Collection, flags: Partial<Collection>) => Object.assign(one, flags);
const everyKind = () => [
  new Collection("uc-rain", "Rainy days", [10, 20, 30]),
  new Collection("uc-sun", "Sunny days", [40]),
  flagged(new Collection("uc-rules", "By rules", [10]), { bIsDynamic: true }),
  flagged(new Collection("uc-fixed", "Fixed", [10]), { bIsEditable: false }),
  flagged(new Collection("uc-kept", "Kept", [10]), { bIsDeletable: false }),
  new Collection("favorite", "Favorites", [10]),
  new Collection("recent-july", "July", [10]),
  new Collection("partner-x", "A partner's", [10]),
];
const APPS = Array.from({ length: 600 }, (_, at) => ({ appid: (at + 1) * 10 }));

const RECORD: readonly engine.CollectionEditorBuild[] = [{ build: BUILD, system: "macos" }];

function editing(
  options: ClientOptions = {},
  builds = RECORD,
  userAgent = agent(BUILD),
  dynamicBuilds = RECORD,
) {
  const client = collectionClient({ collections: everyKind(), apps: APPS, ...options });
  const editor = engine.collectionEditorOver({
    global: client.global,
    userAgent,
    builds,
    dynamicBuilds,
    now: () => Date.now(),
    after: (ms, task) => {
      const timer = setTimeout(task, ms);
      return () => clearTimeout(timer);
    },
  });
  const idsIn = (id: string) => [...(client.live.get(id)?.apps ?? [])];
  return { ...client, editor, idsIn };
}

// Every change, each on the collection given.
const changesOn = (editor: CollectionEditor, id: string) => ({
  rename: () => editor.rename(id, "Another name"),
  add: () => editor.add(id, [50]),
  remove: () => editor.remove(id, [10]),
  delete: () => editor.delete(id),
});

async function answered<T>(promise: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return promise;
}

const done = (id: string) => ({ ok: true, result: "done", id });
const unchanged = (id: string) => ({ ok: true, result: "no-effect", id });
const left = (id: string, ...appIds: number[]) => ({
  ok: true,
  result: "partial",
  id,
  left: appIds,
});
const no = (reason: string) => ({ ok: false, reason });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("the collection editor", () => {
  it("calls nothing until asked, then one change after the other", async () => {
    const { editor, calls, manner } = editing();
    manner.keptAfter = 100;
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls).toEqual([]);

    const first = editor.add("uc-rain", [50]);
    const second = editor.rename("uc-rain", "Storms");
    await vi.advanceTimersByTimeAsync(60);
    expect(calls).toEqual([["add", "uc-rain", 50]]);
    expect(await answered(first)).toEqual(done("uc-rain"));
    expect(await answered(second)).toEqual(done("uc-rain"));
    expect(calls).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("changes nothing on a build the package has no record of", async () => {
    const { editor, calls } = editing({}, [{ build: "1", system: "macos" }]);
    const changes = [
      ...Object.values(changesOn(editor, "uc-rain")),
      () => editor.create("New", [10]),
    ];
    for (const change of changes) expect(await answered(change())).toEqual(no("unconfirmed-build"));
    expect(calls).toEqual([]);
    expect(editor.report().confirmed).toBe(false);
  });

  it("reads the build from the system when the user agent names none", async () => {
    const { global, calls } = collectionClient({ collections: everyKind(), apps: APPS });
    global.SteamClient = {
      System: { GetSystemInfo: async () => ({ nSteamVersion: Number(BUILD) }) },
    };
    const editor = engine.collectionEditorOver({
      global,
      userAgent: "Macintosh Valve Steam Client Safari",
      builds: RECORD,
      dynamicBuilds: [],
      now: () => Date.now(),
      after: () => () => undefined,
    });
    expect(editor.report()).not.toHaveProperty("confirmed");
    expect(await answered(editor.delete("uc-rain"))).toEqual(done("uc-rain"));
    expect(editor.report().confirmed).toBe(true);
    expect(calls).toEqual([["delete", "uc-rain"]]);
  });

  it("changes nothing where no client tells its build", async () => {
    const { global, calls } = collectionClient({ collections: everyKind(), apps: APPS });
    const editor = createCollectionEditor({ global });
    expect(await answered(editor.delete("uc-rain"))).toEqual(no("unconfirmed-build"));
    expect(calls).toEqual([]);
  });

  it("changes collections through the package's entry on a recorded build alone", async () => {
    expect(engine.COLLECTION_EDITOR_BUILDS).toEqual([{ build: BUILD, system: "macos" }]);
    expect(engine.DYNAMIC_COLLECTION_BUILDS).toEqual([{ build: BUILD, system: "macos" }]);
    const answerOn = async (userAgent: string) => {
      vi.stubGlobal("navigator", { userAgent });
      const { global } = collectionClient({ collections: everyKind(), apps: APPS });
      const editor = createCollectionEditor({ global });
      const answers = [
        await answered(editor.add("uc-rain", [50])),
        await answered(editor.createDynamic("New", { tags: { all: [19] } })),
      ];
      vi.unstubAllGlobals();
      return answers;
    };
    const none = [no("unconfirmed-build"), no("unconfirmed-build")];
    expect(await answerOn(agent(BUILD))).toEqual([done("uc-rain"), done("uc-new1")]);
    expect(await answerOn(agent("1"))).toEqual(none);
    expect(await answerOn(agent(BUILD, "X11"))).toEqual(none);
  });

  it("offers its pieces from the engine entry", () => {
    expect(engine.collectionEditorOver).toBeTypeOf("function");
    expect(Object.isFrozen(engine.COLLECTION_EDITOR_BUILDS)).toBe(true);
    const { store } = collectionClient({ collections: everyKind() });
    const kinds = ["uc-rain", "uc-rules", "favorite", "partner-x", "uc-nobody"].map((id) =>
      engine.collectionKindOf(store, id),
    );
    expect(kinds).toEqual(["static", "dynamic", "clients", "partners", undefined]);
  });
});

describe("a collection it refuses", () => {
  it.each([
    ["uc-nobody", "not-found"],
    ["Rainy days", "not-found"],
    ["", "not-found"],
    ["favorite", "clients"],
    ["recent-july", "clients"],
    ["partner-x", "partners"],
    ["uc-rules", "dynamic"],
  ])("%j is %s", async (id, reason) => {
    const { editor, calls } = editing();
    for (const change of Object.values(changesOn(editor, id)))
      expect(await answered(change())).toEqual(no(reason));
    expect(calls).toEqual([]);
  });

  it("is one the client says cannot be edited, or deleted", async () => {
    const { editor, calls } = editing();
    const { delete: _, ...edits } = changesOn(editor, "uc-fixed");
    for (const change of Object.values(edits))
      expect(await answered(change())).toEqual(no("not-editable"));
    expect(await answered(editor.delete("uc-kept"))).toEqual(no("not-editable"));
    expect(calls).toEqual([]);
    expect(await answered(editor.add("uc-kept", [50]))).toEqual(done("uc-kept"));
  });

  it("is any one the store tells another id for, or does not tell all of", async () => {
    const other = editing();
    other.store.GetCollection = () => other.live.get("uc-sun");
    expect(await answered(other.editor.delete("uc-rain"))).toEqual(no("not-found"));
    const untold = [
      ["bIsDynamic", "dynamic"],
      ["bIsEditable", "not-editable"],
    ] as const;
    for (const [flag, reason] of untold) {
      const { editor, live, calls } = editing();
      flagged(live.get("uc-rain") as Collection, { [flag]: undefined });
      expect(await answered(editor.add("uc-rain", [50]))).toEqual(no(reason));
      expect(calls).toEqual([]);
    }
    const { editor, store, calls } = editing();
    store.BIsPartnerCollectionId = () => undefined;
    expect(await answered(editor.delete("uc-rain"))).toEqual(no("partners"));
    expect([...other.calls, ...calls]).toEqual([]);
  });

  it("is any one the store does not say is not its own", async () => {
    const { editor, store, calls } = editing();
    store.BIsSystemCollectionId = () => undefined;
    expect(await answered(editor.delete("uc-rain"))).toEqual(no("clients"));
    expect(calls).toEqual([]);
  });

  it("is every one until the store has loaded", async () => {
    const { editor, store, calls } = editing();
    store.allAppsCollection = undefined;
    for (const change of Object.values(changesOn(editor, "uc-rain")))
      expect(await answered(change())).toEqual(no("not-ready"));
    expect(await answered(editor.create("New"))).toEqual(no("not-ready"));
    expect(calls).toEqual([]);
  });
});

describe("a collection's name", () => {
  it("is trimmed as the collection is made, and its id answered", async () => {
    const { editor, live, idsIn } = editing();
    expect(await answered(editor.create("  Night  ", [10, 20]))).toEqual(done("uc-new1"));
    expect(live.get("uc-new1")?.displayName).toBe("Night");
    expect(idsIn("uc-new1")).toEqual([10, 20]);
    expect(await answered(editor.create("Empty"))).toEqual(done("uc-new2"));
  });

  it("is refused when empty or when another collection or the client has it", async () => {
    const { editor, calls, live } = editing();
    const names = ["sunny DAYS", " Sunny days ", "by rules", "favorites", "Hidden"];
    for (const name of names) {
      expect(await answered(editor.create(name))).toEqual(no("name-taken"));
      expect(await answered(editor.rename("uc-rain", name))).toEqual(no("name-taken"));
    }
    expect(await answered(editor.create("  "))).toEqual(no("bad-name"));
    expect(await answered(editor.rename("uc-rain", ""))).toEqual(no("bad-name"));
    expect(calls).toEqual([]);
    expect(live.size).toBe(everyKind().length);
  });

  it("may change by its case alone, and has no effect when it is the same", async () => {
    const { editor, calls, live } = editing();
    expect(await answered(editor.rename("uc-rain", " Rainy days "))).toEqual(unchanged("uc-rain"));
    expect(calls).toEqual([]);
    expect(await answered(editor.rename("uc-rain", "RAINY days"))).toEqual(done("uc-rain"));
    expect(live.get("uc-rain")?.displayName).toBe("RAINY days");
  });
});

describe("a collection's apps", () => {
  it("go in and out in one call for the whole list", async () => {
    const { editor, calls, idsIn } = editing();
    const many = APPS.slice(3, 503).map((app) => app.appid);
    expect(await answered(editor.add("uc-rain", [50]))).toEqual(done("uc-rain"));
    expect(await answered(editor.add("uc-rain", many))).toEqual(done("uc-rain"));
    expect(idsIn("uc-rain")).toHaveLength(503);
    expect(await answered(editor.remove("uc-rain", [10, 20, 30, ...many]))).toEqual(
      done("uc-rain"),
    );
    expect(idsIn("uc-rain")).toEqual([]);
    expect(calls).toHaveLength(3);
  });

  it("are asked for only when they are not as asked already", async () => {
    const { editor, calls } = editing();
    expect(await answered(editor.add("uc-rain", [10, 20]))).toEqual(unchanged("uc-rain"));
    expect(await answered(editor.remove("uc-rain", [50]))).toEqual(unchanged("uc-rain"));
    expect(calls).toEqual([]);
    expect(await answered(editor.add("uc-rain", [10, 50, 50]))).toEqual(done("uc-rain"));
    expect(calls).toEqual([["add", "uc-rain", 50]]);
  });

  it("are refused as a list that is empty or holds what is no app id", async () => {
    const { editor, calls } = editing();
    const bad = [[], [10, 0], [10, "20"], [1.5], undefined] as unknown as number[][];
    for (const list of bad) {
      expect(await answered(editor.add("uc-rain", list))).toEqual(no("bad-apps"));
      expect(await answered(editor.remove("uc-rain", list))).toEqual(no("bad-apps"));
    }
    expect(await answered(editor.create("New", [0]))).toEqual(no("bad-apps"));
    expect(calls).toEqual([]);
  });

  it("are left out when the client does not know them", async () => {
    const { editor, calls } = editing();
    expect(await answered(editor.add("uc-rain", [50, 7]))).toEqual(left("uc-rain", 7));
    expect(await answered(editor.create("New", [7, 10]))).toEqual(left("uc-new1", 7));
    expect(await answered(editor.create("Other", [7]))).toEqual(no("failed"));
    expect(calls).toEqual([
      ["add", "uc-rain", 50],
      ["save", "uc-new1", "New"],
    ]);
    expect(await answered(editor.add("uc-rain", [10, 7]))).toEqual(left("uc-rain", 7));
    expect(await answered(editor.add("uc-rain", [7]))).toEqual(no("failed"));
    expect(calls).toHaveLength(2);
  });

  it("count when this device keeps them apart from the account", async () => {
    const { editor, kept } = editing({ apps: [{ appid: 10 }, { appid: 90, shortcut: true }] });
    expect(await answered(editor.add("uc-sun", [90]))).toEqual(done("uc-sun"));
    expect(await answered(editor.create("New", [10, 90]))).toEqual(done("uc-new1"));
    expect(JSON.parse(kept.get("uc-new1") ?? "").added).toEqual([10]);
  });

  it("stay the user's as the collection is deleted", async () => {
    const { editor, live, kept, apps } = editing();
    expect(await answered(editor.delete("uc-rain"))).toEqual(done("uc-rain"));
    expect(live.has("uc-rain") || kept.has("uc-rain")).toBe(false);
    expect(apps.size).toBe(APPS.length);
  });
});

describe("the answer", () => {
  it("comes once the account keeps the change", async () => {
    const { editor, manner } = editing();
    manner.keptAfter = 500;
    let answer: unknown;
    void editor.add("uc-rain", [50]).then((given) => {
      answer = given;
    });
    await vi.advanceTimersByTimeAsync(400);
    expect(answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(answer).toEqual(done("uc-rain"));
    expect(await answered(editor.delete("uc-rain"))).toEqual(done("uc-rain"));
  });

  it("lists the apps the client did not take", async () => {
    const { editor, manner } = editing();
    manner.takes = (appIds) => appIds.slice(0, 2);
    expect(await answered(editor.add("uc-rain", [50, 60, 70]))).toEqual(left("uc-rain", 70));
    expect(await answered(editor.create("New", [50, 60, 70]))).toEqual(left("uc-new1", 70));
  });

  it("is a failure when nothing is kept within two seconds", async () => {
    const { editor, manner } = editing();
    manner.keptAfter = 5000;
    let answer: unknown;
    void editor.rename("uc-rain", "Storms").then((given) => {
      answer = given;
    });
    await vi.advanceTimersByTimeAsync(1900);
    expect(answer).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(answer).toEqual(no("failed"));
  });

  it.each(["throws", "rejects", "unsaved", "ignores"] as const)(
    "is a failure when the client keeps nothing: %s",
    async (fails) => {
      const { editor, manner } = editing();
      manner.fails = fails;
      const { rename, ...others } = changesOn(editor, "uc-rain");
      for (const change of [...Object.values(others), rename, () => editor.create("New", [10])])
        expect(await answered(change())).toEqual(no("failed"));
    },
  );

  it("leaves every other collection, and what another hand added, as they were", async () => {
    const { editor, live, manner } = editing();
    const forms = () =>
      [...live.values()]
        .filter((one) => one.id !== "uc-rain" && !one.id.startsWith("uc-new"))
        .map((one) => JSON.stringify(one.ToStorageFormat()));
    const before = forms();
    manner.takes = (appIds) => {
      live.get("uc-rain")?.apps.add(70);
      return appIds;
    };
    expect(await answered(editor.add("uc-rain", [50]))).toEqual(done("uc-rain"));
    expect(await answered(editor.remove("uc-rain", [10]))).toEqual(done("uc-rain"));
    expect([...(live.get("uc-rain")?.apps ?? [])]).toEqual([20, 30, 70, 50]);
    expect(await answered(editor.rename("uc-rain", "Storms"))).toEqual(done("uc-rain"));
    expect(await answered(editor.create("New", [10]))).toEqual(done("uc-new1"));
    expect(await answered(editor.delete("uc-rain"))).toEqual(done("uc-rain"));
    expect(forms()).toEqual(before);
  });
});

describe("a name the client would take for another's", () => {
  const named = (name: string) => ({ collections: [new Collection("uc-old", name, [10])] });

  it.each([
    ["KIRMIZI", "kırmızı", "tr"],
    ["KIRMIZI", "kırmızı", "az"],
    ["İstanbul", "istanbul", "tr"],
    ["J\u0300azz", "j\u0307\u0300azz", "lt"],
    ["Rainy", "RAINY", "en"],
  ])("is refused: %s and %s, in %s", async (old, name, language) => {
    for (const lowering of [language, "en"]) {
      const { editor, manner, live, calls } = editing(named(old));
      manner.language = lowering;
      expect(await answered(editor.create(name))).toEqual(no("name-taken"));
      expect(live.has("uc-old")).toBe(true);
      expect(calls).toEqual([]);
    }
  });

  it("is refused when only the client's own search finds the other", async () => {
    const { editor, store, live, calls } = editing();
    store.GetUserCollectionsByName = () => [live.get("uc-sun")];
    expect(await answered(editor.create("New"))).toEqual(no("name-taken"));
    expect(await answered(editor.rename("uc-rain", "New"))).toEqual(no("name-taken"));
    expect(calls).toEqual([]);
  });
});

describe("collections that cannot all be read", () => {
  // A list that gives its first member and then throws.
  const broken = (first: unknown) => ({
    values: function* () {
      yield first;
      throw new Error("not yet");
    },
  });

  it("leave nothing made, renamed or changed", async () => {
    const { editor, store, live, calls } = editing();
    store.m_mapCollectionsFromStorage = broken(live.get("uc-rain"));
    const changes = Object.values(changesOn(editor, "uc-rain"));
    for (const change of [...changes, () => editor.create("Sunny days")])
      expect(await answered(change())).toEqual(no("not-ready"));
    expect(editor.report().ready).toBe(false);
    store.m_mapCollectionsFromStorage = undefined;
    expect(await answered(editor.create("Sunny days"))).toEqual(no("not-ready"));
    expect(calls).toEqual([]);
  });

  it("hold back a name when one has no name to read, or a search does not answer", async () => {
    const withNo = (change: (client: ReturnType<typeof editing>) => void) => {
      const client = editing();
      change(client);
      return client;
    };
    const clients = [
      withNo(({ live }) => flagged(live.get("uc-sun") as Collection, { displayName: undefined })),
      withNo(({ store }) => Object.assign(store, { GetUserCollectionsByName: () => undefined })),
      withNo(({ store }) => Object.assign(store, { BIsSystemCollectionName: () => undefined })),
    ];
    for (const { editor, calls } of clients) {
      expect(await answered(editor.create("New"))).toEqual(no("not-ready"));
      expect(await answered(editor.rename("uc-rain", "New"))).toEqual(no("not-ready"));
      expect(calls).toEqual([]);
    }
  });
});

describe("a collection the client makes", () => {
  type Make = (...args: unknown[]) => Collection;
  const making = (change: (one: Collection) => unknown) => {
    const client = editing();
    const make = client.store.NewUnsavedCollection as Make;
    client.store.NewUnsavedCollection = (...args: unknown[]) => change(make(...args));
    return client;
  };

  it.each<[string, (one: Collection) => unknown]>([
    ["another's name", (one) => flagged(one, { displayName: "Sunny days" })],
    ["a filter", (one) => flagged(one, { bIsDynamic: true })],
    ["no kind told", (one) => flagged(one, { bIsDynamic: undefined })],
    ["no editing", (one) => flagged(one, { bIsEditable: false })],
    ["another's id", (one) => new Collection("uc-sun", one.displayName)],
    ["the client's id", (one) => new Collection("favorite-2", one.displayName)],
    ["a partner's id", (one) => new Collection("partner-y", one.displayName)],
    ["no id", (one) => new Collection("", one.displayName)],
    ["nothing", () => undefined],
  ])("is not saved with %s", async (_, change) => {
    const { editor, store, live, calls } = making(change);
    store.BIsSystemCollectionId = (id: string) => id.startsWith("favorite");
    store.BIsPartnerCollectionId = (id: string) => id.startsWith("partner");
    expect(await answered(editor.create("New", [10]))).toEqual(no("failed"));
    expect(calls).toEqual([]);
    expect(live.has("uc-sun")).toBe(true);
  });
});

describe("a change the client shows and did not keep", () => {
  const changes = {
    add: [(editor: CollectionEditor) => editor.add("uc-rain", [50]), [10, 20, 30, 50]],
    remove: [(editor: CollectionEditor) => editor.remove("uc-rain", [10]), [20, 30]],
    rename: [(editor: CollectionEditor) => editor.rename("uc-rain", "Storms"), [10, 20, 30]],
  } as const;
  const failing = (["throws", "rejects", "unsaved"] as const).flatMap((fails) =>
    (["add", "remove", "rename"] as const).map((change) => [change, fails] as const),
  );

  it.each(failing)("is asked again, not taken as made: %s, %s", async (name, fails) => {
    const [change, apps] = changes[name];
    const { editor, manner, kept } = editing();
    manner.fails = fails;
    expect(await answered(change(editor))).toEqual(no("failed"));
    expect(await answered(change(editor))).toEqual(no("failed"));
    manner.fails = undefined;
    expect(await answered(change(editor))).toEqual(done("uc-rain"));
    expect(await answered(change(editor))).toEqual(unchanged("uc-rain"));
    expect(JSON.parse(kept.get("uc-rain") ?? "").added).toEqual(apps);
  });

  it("does not leave a name behind for the next change to save", async () => {
    const { editor, manner, live, kept } = editing();
    manner.fails = "throws";
    expect(await answered(editor.rename("uc-rain", "Storms"))).toEqual(no("failed"));
    expect(live.get("uc-rain")?.displayName).toBe("Rainy days");
    manner.fails = undefined;
    expect(await answered(editor.add("uc-rain", [50]))).toEqual(done("uc-rain"));
    expect(JSON.parse(kept.get("uc-rain") ?? "").name).toBe("Rainy days");
  });

  it("is told as made when the client did it and then threw", async () => {
    const { editor, store, live, kept } = editing();
    store.DeleteCollection = (id: string) => {
      live.delete(id);
      kept.delete(id);
      throw new Error("the client threw");
    };
    expect(await answered(editor.delete("uc-rain"))).toEqual(done("uc-rain"));
  });

  it("is a failure for a collection gone from the screen and still kept", async () => {
    const { editor, store, live } = editing();
    store.DeleteCollection = (id: string) => void live.delete(id);
    expect(await answered(editor.delete("uc-rain"))).toEqual(no("failed"));
  });

  it("is told by what is kept, whatever form it takes meanwhile", async () => {
    const { editor, store, kept } = editing();
    const add = store.AddOrRemoveApp as (...args: unknown[]) => unknown;
    store.AddOrRemoveApp = (...args: unknown[]) => {
      add(...args);
      const form = JSON.parse(kept.get("uc-rain") ?? "");
      kept.set("uc-rain", JSON.stringify({ added: [...form.added, 7], name: form.name }));
    };
    expect(await answered(editor.add("uc-rain", [50]))).toEqual(done("uc-rain"));
  });
});

describe("apps the client does not know", () => {
  it("are as asked when already in, or already out", async () => {
    const collections = [new Collection("uc-rain", "Rainy days", [10, 7])];
    const { editor, calls } = editing({ collections });
    expect(await answered(editor.add("uc-rain", [7]))).toEqual(unchanged("uc-rain"));
    expect(await answered(editor.remove("uc-rain", [9]))).toEqual(unchanged("uc-rain"));
    expect(calls).toEqual([]);
    expect(await answered(editor.add("uc-rain", [7, 50]))).toEqual(done("uc-rain"));
    expect(await answered(editor.remove("uc-rain", [9, 50]))).toEqual(done("uc-rain"));
    expect(await answered(editor.remove("uc-rain", [7, 10]))).toEqual(left("uc-rain", 7));
  });
});

describe("a non-Steam game", () => {
  const apps = [{ appid: 10 }, { appid: 90, shortcut: true }];

  it("is in once this device keeps it", async () => {
    const { editor, manner, local } = editing({ apps });
    manner.fails = "unsaved";
    expect(await answered(editor.add("uc-sun", [90]))).toEqual(no("failed"));
    manner.fails = undefined;
    manner.keptAfter = 300;
    expect(await answered(editor.add("uc-sun", [90]))).toEqual(done("uc-sun"));
    expect(local["uc-sun"]).toMatchObject({ added: [90] });
    expect(await answered(editor.remove("uc-sun", [90]))).toEqual(done("uc-sun"));
  });
});

describe("the client build", () => {
  it("counts only on the system it is recorded for", async () => {
    const deck = agent(BUILD, "X11; Linux x86_64) [Steam Deck Stable] (");
    const cases: [string, readonly engine.CollectionEditorBuild[], boolean][] = [
      [agent(BUILD), RECORD, true],
      [agent(BUILD, "Windows NT 10.0"), RECORD, false],
      [deck, RECORD, false],
      [deck, [{ build: BUILD, system: "deck" }], true],
      [agent(BUILD), [{ build: BUILD, system: "deck" }], false],
    ];
    for (const [userAgent, builds, confirmed] of cases) {
      const { editor } = editing({}, builds, userAgent);
      await answered(editor.delete("uc-nobody"));
      expect(editor.report().confirmed, userAgent).toBe(confirmed);
    }
  });

  it("is given up on when the client does not tell it", async () => {
    const { editor, global, calls } = editing({}, RECORD, "Macintosh Valve Steam Client");
    global.SteamClient = { System: { GetSystemInfo: () => new Promise(() => {}) } };
    const asked = [editor.delete("uc-rain"), editor.delete("uc-sun")];
    for (const change of asked) expect(await answered(change)).toEqual(no("unconfirmed-build"));
    expect(calls).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("a dynamic collection", () => {
  const filter = { features: { all: ["deck-verified"] }, tags: { any: [19, 492, 19] } } as const;

  it("is made with the filter asked, and kept", async () => {
    const { editor, live, kept, calls, manner } = editing();
    manner.keptAfter = 100;
    expect(await answered(editor.createDynamic(" Deck ", filter))).toEqual(done("uc-new1"));
    expect(live.get("uc-new1")).toMatchObject({ displayName: "Deck", bIsDynamic: true });
    const { filterSpec } = JSON.parse(kept.get("uc-new1") ?? "");
    expect(filterSpec.filterGroups[2]).toEqual({ rgOptions: [12], bAcceptUnion: false });
    expect(filterSpec.filterGroups[4]).toEqual({ rgOptions: [19, 492], bAcceptUnion: true });
    expect(calls).toEqual([["save", "uc-new1", "Deck"]]);
    expect(await answered(editor.delete("uc-new1"))).toEqual(no("dynamic"));
  });

  it("has the filter as it was when asked for", async () => {
    const { editor, kept } = editing();
    const tags = [19];
    const asked: Record<string, unknown> = { tags: { all: tags } };
    void editor.add("uc-rain", [50]);
    const made = editor.createDynamic("New", asked);
    tags.push(492);
    asked.states = { all: ["installed"] };
    expect(await answered(made)).toEqual(done("uc-new1"));
    const { filterGroups } = JSON.parse(kept.get("uc-new1") ?? "").filterSpec;
    expect(filterGroups[4].rgOptions).toEqual([19]);
    expect(filterGroups[1].rgOptions).toEqual([]);
  });

  it("is refused, not thrown, when its filter cannot be read", async () => {
    const { editor } = editing();
    const unread = throwingOn({}, "tags");
    Object.defineProperty(unread, "tags", { enumerable: true });
    expect(await answered(editor.createDynamic("New", unread))).toEqual(no("bad-filter"));
  });

  it("is not done when it is kept with a text or suggestions besides", async () => {
    for (const extra of [{ strSearchText: "a" }, { setSuggestions: { 620: true } }]) {
      const { editor, store } = editing();
      const make = store.NewUnsavedCollection as (...args: unknown[]) => Collection;
      store.NewUnsavedCollection = (...args: unknown[]) => {
        const one = make(...args);
        return flagged(one, { filterSpec: { ...(one.filterSpec as object), ...extra } });
      };
      expect(await answered(editor.createDynamic("New", filter))).toEqual(no("failed"));
    }
  });

  it("is refused by its filter, its name or the client build", async () => {
    const { editor, calls } = editing();
    const vr = { features: { all: ["vr"] } } as never;
    expect(await answered(editor.createDynamic("New", vr))).toEqual(no("not-exact"));
    expect(await answered(editor.createDynamic("New", {}))).toEqual(no("bad-filter"));
    expect(await answered(editor.createDynamic("by RULES", filter))).toEqual(no("name-taken"));
    const other = editing({}, RECORD, agent(BUILD), []);
    expect(await answered(other.editor.createDynamic("New", filter))).toEqual(
      no("unconfirmed-build"),
    );
    expect(await answered(other.editor.create("New"))).toEqual(done("uc-new1"));
    expect(calls).toEqual([]);
  });

  it("is not saved when the client would make a static one, or keeps another filter", async () => {
    const { editor, store, calls } = editing();
    const make = store.NewUnsavedCollection as (...args: unknown[]) => Collection;
    store.NewUnsavedCollection = (...args: unknown[]) =>
      flagged(make(...args), { bIsDynamic: false });
    expect(await answered(editor.createDynamic("New", filter))).toEqual(no("failed"));
    expect(calls).toEqual([]);
    store.NewUnsavedCollection = (...args: unknown[]) =>
      flagged(make(...args), { filterSpec: { filterGroups: [] } });
    expect(await answered(editor.createDynamic("New", filter))).toEqual(no("failed"));
  });
});

describe("the account", () => {
  it("that changes meanwhile ends the change and the ones after it", async () => {
    const { editor, calls, manner, user } = editing();
    manner.keptAfter = 1000;
    const asked = [
      editor.add("uc-rain", [50]),
      editor.rename("uc-rain", "Storms"),
      editor.delete("uc-sun"),
    ];
    await vi.advanceTimersByTimeAsync(100);
    user.strSteamID = "76561198000000002";
    for (const change of asked) expect(await answered(change)).toEqual(no("account-changed"));
    expect(calls).toEqual([["add", "uc-rain", 50]]);
    manner.keptAfter = 0;
    expect(await answered(editor.delete("uc-sun"))).toEqual(done("uc-sun"));
  });

  it("must be signed in", async () => {
    const { editor, calls, user } = editing();
    user.strSteamID = "0";
    expect(await answered(editor.create("New"))).toEqual(no("account-changed"));
    expect(calls).toEqual([]);
  });
});

describe("the report", () => {
  it("says which changes the client offers", async () => {
    const { editor, store, global, calls } = editing();
    const all = {
      create: true,
      createDynamic: true,
      rename: true,
      add: true,
      remove: true,
      delete: true,
    };
    const known = { store: true, ready: true, confirmed: true, confirmedDynamic: true };
    expect(editor.report()).toEqual({ ...known, ...all });

    const page = global.uiStore;
    global.uiStore = undefined;
    expect(editor.report()).toMatchObject({ ...all, createDynamic: false });
    const filter = { tags: { all: [19] } };
    expect(await answered(editor.createDynamic("New", filter))).toEqual(no("not-offered"));
    global.uiStore = page;

    const lacking = (holder: Record<string, unknown>, name: string) => {
      const was = holder[name];
      holder[name] = undefined;
      const { add, create } = editor.report();
      holder[name] = was;
      return { add, create };
    };
    const none = { add: false, create: false };
    for (const name of ["GetCollection", "BIsSystemCollectionId", "BIsPartnerCollectionId"])
      expect(lacking(store, name), name).toEqual(none);
    expect(lacking(store, "m_cloudStorageMap")).toEqual(none);
    expect(lacking(global, "appStore")).toEqual(none);
    for (const name of ["SaveCollection", "GetUserCollectionsByName", "BIsSystemCollectionName"])
      expect(lacking(store, name), name).toEqual({ add: true, create: false });

    store.NewUnsavedCollection = undefined;
    expect(editor.report()).toMatchObject({ ...all, create: false, createDynamic: false });
    expect(await answered(editor.create("New"))).toEqual(no("not-offered"));
    store.AddOrRemoveApp = undefined;
    expect(editor.report()).toMatchObject({ rename: true, add: false, remove: false });

    global.collectionStore = undefined;
    expect(editor.report()).toMatchObject({ store: false, ready: false, delete: false });
    expect(await answered(editor.delete("uc-rain"))).toEqual(no("not-offered"));
    expect(calls).toEqual([]);
  });
});
