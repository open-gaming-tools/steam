import { describe, expect, it } from "vitest";
import { createNamedRoamingKeys, createRoamingKeys, isClientRoamingKey } from "../src/index";
import type { RoamingKeys } from "../src/index";
import { throwingOn } from "./throwing";

const KEY = "my-plugin.settings";
const ANA = "76561198000000001";
const RUI = "76561198000000002";
const NOT_FOUND = { result: 2, message: "Not found" };

// The account's keys as the client keeps them, with every call made on them.
function clientKeys(kept: Record<string, unknown> = {}) {
  const texts = new Map(Object.entries(kept));
  // Keys that differ only in case are one key to the client.
  const isKept = (key: string) => {
    if (!texts.has(key.toLowerCase())) throw NOT_FOUND;
  };
  const calls: unknown[][] = [];
  const storage: Record<string, unknown> = {
    async GetString(key: string) {
      calls.push(["GetString", key]);
      isKept(key);
      return texts.get(key.toLowerCase());
    },
    async SetString(key: string, text: string) {
      calls.push(["SetString", key, text]);
      texts.set(key.toLowerCase(), text);
    },
    async DeleteKey(key: string) {
      calls.push(["DeleteKey", key]);
      isKept(key);
      texts.delete(key.toLowerCase());
    },
  };
  const changes = () => calls.filter(([name]) => name !== "GetString");
  const user: { strSteamID?: string } = { strSteamID: ANA };
  const global = {
    App: { GetCurrentUser: () => user },
    SteamClient: { RoamingStorage: storage },
  };
  return { texts, calls, changes, storage, user, global };
}

const keysOver = (global: object, prefix = "my-plugin.") => createRoamingKeys({ global, prefix });

const refusing = (reason: unknown) => () => Promise.reject(reason);

describe("the caller's own keys in the roaming storage", () => {
  it("writes a text, reads it back and removes it", async () => {
    const client = clientKeys();
    const keys = keysOver(client.global);
    await keys.write(KEY, '{"rows":3}');
    expect(await keys.read(KEY)).toBe('{"rows":3}');
    await keys.write(KEY, "");
    expect(await keys.read(KEY)).toBe("");
    await keys.remove?.(KEY);
    expect(client.texts.size).toBe(0);
    expect(client.changes()).toEqual([
      ["SetString", KEY, '{"rows":3}'],
      ["SetString", KEY, ""],
      ["DeleteKey", KEY],
    ]);
  });

  it.each([["Not found"], [new Error("Not found")], [NOT_FOUND]])(
    "gives nothing for a key the client does not have",
    async (reason) => {
      const client = clientKeys();
      client.storage.GetString = refusing(reason);
      expect(await keysOver(client.global).read(KEY)).toBeUndefined();
    },
  );

  it("removes a key that is not there", async () => {
    const client = clientKeys();
    await keysOver(client.global).remove?.(KEY);
    expect(client.changes()).toEqual([["DeleteKey", KEY]]);
  });

  it("rejects a removal of a key not found that still reads", async () => {
    const client = clientKeys({ [KEY]: "kept" });
    client.storage.DeleteKey = refusing(NOT_FOUND);
    const removed = keysOver(client.global).remove?.(KEY);
    await expect(removed).rejects.toMatchObject({ reason: "unconfirmed" });
  });

  it("rejects a read that failed with the client's reason", async () => {
    const client = clientKeys();
    const cause = new Error("No connection");
    client.storage.GetString = refusing(cause);
    await expect(keysOver(client.global).read(KEY)).rejects.toMatchObject({
      name: "RoamingKeysError",
      reason: "refused",
      message: "No connection",
      cause,
    });
    client.storage.GetString = refusing({ result: 2 });
    await expect(keysOver(client.global).read(KEY)).rejects.toMatchObject({
      reason: "refused",
      message: "the client gave no reason",
      cause: { result: 2 },
    });
  });

  it("rejects a read the client answers with no text", async () => {
    const keys = keysOver(clientKeys({ [KEY]: 3 }).global);
    await expect(keys.read(KEY)).rejects.toMatchObject({ reason: "unconfirmed" });
  });

  it("refuses every key outside the prefix before it calls the client", async () => {
    const client = clientKeys({ "other.settings": "theirs" });
    const keys = keysOver(client.global);
    const outside = ["other.settings", "my-plugin", "my-plugin.", " my-plugin.a", "", 7 as never];
    for (const key of outside) {
      await expect(keys.read(key)).rejects.toMatchObject({ reason: "bad-key" });
      await expect(keys.write(key, "mine")).rejects.toMatchObject({ reason: "bad-key" });
      await expect(keys.remove?.(key)).rejects.toMatchObject({ reason: "bad-key" });
    }
    expect(client.calls).toEqual([]);
  });

  it.each(["", "  ", undefined as never])("refuses every key under no prefix", async (prefix) => {
    const client = clientKeys();
    const keys = createRoamingKeys({ global: client.global, prefix });
    await expect(keys.write("  undefined.a", "mine")).rejects.toMatchObject({ reason: "bad-key" });
    await expect(keys.write("undefined.a", "mine")).rejects.toMatchObject({ reason: "bad-key" });
    expect(client.calls).toEqual([]);
  });

  it.each([
    "s",
    "showcases",
    "ShowCases",
    "LIBRARY.review.mine.",
    "showcases.mine.",
    "library.",
    "library.review.mine.",
    "spotlight",
  ])("refuses every key under %s, which reaches the client's own", async (prefix) => {
    const client = clientKeys();
    const keys = keysOver(client.global, prefix);
    const reason = { reason: "bad-key" };
    await expect(keys.write(`${prefix}.a`, "mine")).rejects.toMatchObject(reason);
    await expect(keys.remove?.(`${prefix}.a`)).rejects.toMatchObject(reason);
    expect(client.calls).toEqual([]);
  });

  it("refuses to write what is no text", async () => {
    const client = clientKeys();
    const written = keysOver(client.global).write(KEY, { rows: 3 } as never);
    await expect(written).rejects.toMatchObject({ reason: "bad-text" });
    expect(client.calls).toEqual([]);
  });

  it("rejects with the client's reason and asks it once", async () => {
    const client = clientKeys({ [KEY]: "kept" });
    let asked = 0;
    client.storage.SetString = () => {
      asked += 1;
      return Promise.reject("Quota exceeded");
    };
    client.storage.DeleteKey = () => {
      asked += 1;
      throw new Error("Not now");
    };
    const keys = keysOver(client.global);
    await expect(keys.write(KEY, "new")).rejects.toMatchObject({
      reason: "refused",
      message: "Quota exceeded",
    });
    await expect(keys.remove?.(KEY)).rejects.toMatchObject({
      reason: "refused",
      message: "Not now",
    });
    expect(asked).toBe(2);
    expect(client.calls).toEqual([]);
  });

  it("rejects a change the key does not show after", async () => {
    const client = clientKeys({ [KEY]: "kept" });
    client.storage.SetString = async () => 2;
    client.storage.DeleteKey = () => undefined;
    const keys = keysOver(client.global);
    await expect(keys.write(KEY, "new")).rejects.toMatchObject({ reason: "unconfirmed" });
    await expect(keys.remove?.(KEY)).rejects.toMatchObject({ reason: "unconfirmed" });
    client.storage.GetString = refusing("No connection");
    await expect(keys.write(KEY, "new")).rejects.toMatchObject({ reason: "unconfirmed" });
  });

  it("makes the changes in the order asked, past one that failed", async () => {
    const client = clientKeys();
    const keys = keysOver(client.global);
    const asked = [
      keys.write(KEY, "a"),
      keys.write("other.settings", "b"),
      keys.write(KEY, "c"),
      keys.remove?.(KEY),
    ];
    const settled = await Promise.allSettled(asked);
    expect(settled.map(({ status }) => status)).toEqual([
      "fulfilled",
      "rejected",
      "fulfilled",
      "fulfilled",
    ]);
    expect(client.changes()).toEqual([
      ["SetString", KEY, "a"],
      ["SetString", KEY, "c"],
      ["DeleteKey", KEY],
    ]);
  });
});

const NAMES = [KEY, "my-plugin", "Layout v2"];
const namedOver = (global: object, names: readonly string[] = NAMES) =>
  createNamedRoamingKeys({ global, names });

// Every call on the key is refused, and the client is asked nothing.
async function expectBadKey(client: ReturnType<typeof clientKeys>, keys: RoamingKeys, key: string) {
  const reason = { reason: "bad-key" };
  await expect(keys.read(key)).rejects.toMatchObject(reason);
  await expect(keys.write(key, "mine")).rejects.toMatchObject(reason);
  await expect(keys.remove?.(key)).rejects.toMatchObject(reason);
  expect(client.calls).toEqual([]);
}

describe("the keys with the names given", () => {
  it.each(NAMES)("writes %s, reads it back and removes it", async (name) => {
    const client = clientKeys();
    const keys = namedOver(client.global);
    expect(await keys.read(name)).toBeUndefined();
    await keys.write(name, "mine");
    expect(await keys.read(name)).toBe("mine");
    await keys.remove?.(name);
    expect(client.changes()).toEqual([
      ["SetString", name, "mine"],
      ["DeleteKey", name],
    ]);
  });

  it.each([
    ["another name", "other.settings"],
    ["a name below one given", "my-plugin.other"],
    ["the beginning of one", "my-plugi"],
    ["another case", "My-Plugin"],
    ["a space before", " my-plugin"],
    ["a space after", "my-plugin "],
    ["a space less", "Layoutv2"],
    ["nothing", ""],
    ["no text", 7 as never],
  ])("refuses %s before it calls the client", async (_, key) => {
    const client = clientKeys({ [key]: "theirs" });
    await expectBadKey(client, namedOver(client.global), key);
  });

  it.each([
    "showcases",
    "ShowCases",
    "showcases.mine",
    "LIBRARY.review.620",
    "spotlight",
    "",
    "  ",
  ])("refuses %j even when given, and keeps the other names", async (name) => {
    const client = clientKeys();
    const keys = namedOver(client.global, [name, KEY]);
    await expectBadKey(client, keys, name);
    await keys.write(KEY, "mine");
    expect(client.texts.get(KEY)).toBe("mine");
  });

  it("takes no name that joins the list after, and none from what is no list", async () => {
    const client = clientKeys();
    const names = [KEY];
    const keys = namedOver(client.global, names);
    names.push("late");
    await expectBadKey(client, keys, "late");
    await expectBadKey(client, namedOver(client.global, []), KEY);
    await expectBadKey(client, namedOver(client.global, "my" as never), "m");
    await expectBadKey(client, namedOver(client.global, null as never), KEY);
  });

  it("tells a read that failed from a key that is not there", async () => {
    const client = clientKeys();
    client.storage.GetString = refusing("No connection");
    const read = namedOver(client.global).read(KEY);
    await expect(read).rejects.toMatchObject({ reason: "refused", message: "No connection" });
  });

  it("leaves a read the client has not answered unsettled", async () => {
    const client = clientKeys();
    client.storage.GetString = () => new Promise(() => {});
    const outcomes: unknown[] = [];
    void namedOver(client.global)
      .read(KEY)
      .then((text) => outcomes.push(text));
    await settled();
    expect(outcomes).toEqual([]);
  });

  it("rejects a change the key does not show after", async () => {
    const client = clientKeys({ [KEY]: "kept" });
    client.storage.SetString = async () => undefined;
    client.storage.DeleteKey = async () => undefined;
    const keys = namedOver(client.global);
    await expect(keys.write(KEY, "new")).rejects.toMatchObject({ reason: "unconfirmed" });
    await expect(keys.remove?.(KEY)).rejects.toMatchObject({ reason: "unconfirmed" });
  });

  it("refuses what is no text, a call not offered and another account", async () => {
    const client = clientKeys();
    const keys = namedOver(client.global);
    await expect(keys.write(KEY, 3 as never)).rejects.toMatchObject({ reason: "bad-text" });
    client.storage.SetString = undefined;
    await expect(keys.write(KEY, "a")).rejects.toMatchObject({ reason: "not-offered" });
    client.user.strSteamID = undefined;
    await expect(keys.read(KEY)).rejects.toMatchObject({ reason: "account-changed" });
    expect(client.calls).toEqual([]);
  });
});

describe("whether a name is the client's", () => {
  it.each(["showcases", "SHOWCASES.mine", "library.review.620", "Spotlight.Review.1", "library."])(
    "says so of %s, and a prefix of that name is refused",
    async (name) => {
      const client = clientKeys();
      expect(isClientRoamingKey(name)).toBe(true);
      await expectBadKey(client, keysOver(client.global, name), `${name}a`);
    },
  );

  it.each([KEY, "my-plugin", "my-showcases", "library-review"])("not of %s", (name) => {
    expect(isClientRoamingKey(name)).toBe(false);
  });
});

describe("a read under way when the account changes", () => {
  it.each([
    ["a text", () => "theirs"],
    ["no key", () => Promise.reject(NOT_FOUND)],
    ["a refusal", () => Promise.reject("No connection")],
  ])("is refused, whether the client answers %s", async (_, answered) => {
    const client = clientKeys();
    client.storage.GetString = async () => {
      client.user.strSteamID = RUI;
      return answered();
    };
    const read = keysOver(client.global).read(KEY);
    await expect(read).rejects.toMatchObject({ reason: "account-changed" });
  });

  it("asks nothing while nobody is signed in", async () => {
    const client = clientKeys({ [KEY]: "kept" });
    client.user.strSteamID = undefined;
    const read = keysOver(client.global).read(KEY);
    await expect(read).rejects.toMatchObject({ reason: "account-changed" });
    expect(client.calls).toEqual([]);
  });
});

// A client whose first write answers only when told to.
function slowClient() {
  const client = clientKeys();
  const write = client.storage.SetString as (key: string, text: string) => Promise<void>;
  let answer = () => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  let writes = 0;
  client.storage.SetString = async (key: string, text: string) => {
    writes += 1;
    if (writes === 1) await held;
    return write(key, text);
  };
  return { ...client, answer: () => answer(), writes: () => writes };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the changes that wait for one another", () => {
  it("are refused once another account is signed in", async () => {
    const client = slowClient();
    const keys = keysOver(client.global);
    const asked = [keys.write(KEY, "a"), keys.write(KEY, "b"), keys.remove?.(KEY)];
    const outcomes = Promise.allSettled(asked);
    await settled();
    client.user.strSteamID = RUI;
    client.answer();
    const changed = { status: "rejected", reason: { reason: "account-changed" } };
    expect(await outcomes).toMatchObject([changed, changed, changed]);
    expect(client.changes()).toEqual([["SetString", KEY, "a"]]);
    await keys.write(KEY, "c");
    expect(client.texts.get(KEY)).toBe("c");
  });

  it("are refused while nobody is signed in", async () => {
    const client = clientKeys();
    client.user.strSteamID = undefined;
    const keys = keysOver(client.global);
    await expect(keys.write(KEY, "a")).rejects.toMatchObject({ reason: "account-changed" });
    await expect(keys.remove?.(KEY)).rejects.toMatchObject({ reason: "account-changed" });
    expect(client.calls).toEqual([]);
  });

  it("stay held by one the client never answers, on that object alone", async () => {
    const client = slowClient();
    const keys = keysOver(client.global);
    const outcomes: string[] = [];
    void keys.write(KEY, "a").finally(() => outcomes.push("a"));
    void keys.write(KEY, "b").finally(() => outcomes.push("b"));
    await settled();
    expect(outcomes).toEqual([]);
    expect(client.writes()).toBe(1);
    await expect(keys.write("other.a", "c")).rejects.toMatchObject({ reason: "bad-key" });
    expect(await keys.read(KEY)).toBeUndefined();
    await keysOver(client.global).write("my-plugin.other", "d");
    expect(client.texts.get("my-plugin.other")).toBe("d");
  });
});

describe("what the client offers for the keys", () => {
  it("is told anew at each ask, and no key is touched for it", () => {
    const client = clientKeys();
    const keys = keysOver(client.global);
    expect(client.calls).toEqual([]);
    expect(keys.report()).toEqual({ read: true, write: true, remove: true });
    client.storage.DeleteKey = undefined;
    expect(keys.report()).toEqual({ read: true, write: true, remove: false });
    expect(keys.remove).toBeUndefined();
    expect(client.calls).toEqual([]);
  });

  it("holds no write and no removal without the read", async () => {
    const client = clientKeys();
    const keys = keysOver(client.global);
    const { remove } = keys;
    client.storage.GetString = undefined;
    expect(keys.report()).toEqual({ read: false, write: false, remove: false });
    await expect(keys.write(KEY, "new")).rejects.toMatchObject({ reason: "not-offered" });
    await expect(remove?.(KEY)).rejects.toMatchObject({ reason: "not-offered" });
    expect(client.calls).toEqual([]);
  });

  it("is nothing in a client with no storage, or one that throws when read", async () => {
    const nothing = { read: false, write: false, remove: false };
    for (const global of [{}, { SteamClient: throwingOn({}, "RoamingStorage") }]) {
      const keys = keysOver(global);
      expect(keys.report()).toEqual(nothing);
      await expect(keys.read(KEY)).rejects.toMatchObject({ reason: "not-offered" });
    }
  });
});
