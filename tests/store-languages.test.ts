import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storeLanguageTableOf } from "../src/store-languages";
import { createStoreLanguages, type StoreLanguagesOptions } from "../src/index";

const row = (elanguage: number, flags: string, eadditionallanguage = -1) => ({
  elanguage,
  eadditionallanguage,
  supported: flags.includes("i"),
  full_audio: flags.includes("a"),
  subtitles: flags.includes("s"),
});
const ITEM = { m_rgSupportedLanguages: [row(0, "ias"), row(22, "is"), row(27, "s")] };
const range = (from: number, count: number) => Array.from({ length: count }, (_, at) => from + at);

// A client whose cache of store items answers what `answer` gives: a code, once it settles.
function client(answer: () => unknown = () => 1) {
  const groups: number[][] = [];
  const requests: unknown[] = [];
  const items = new Map<number, unknown>();
  let made = 0;
  class Cache {
    m_serviceTransport: unknown;
    #loaded = false;
    constructor() {
      made += 1;
    }
    SetServiceTransport(transport: unknown) {
      this.m_serviceTransport = transport;
    }
    async QueueMultipleAppRequests(appIds: number[], request: unknown) {
      groups.push(appIds);
      requests.push(request);
      const code = await answer();
      this.#loaded = code === 1;
      return code;
    }
    GetApp(appId: number) {
      return this.#loaded ? items.get(appId) : undefined;
    }
  }
  const shared = new Cache();
  shared.SetServiceTransport({ SendMsg: () => {} });
  const ofShared = vi.spyOn(shared, "QueueMultipleAppRequests");
  const global = { StoreItemCache: shared as unknown };
  const reader = (options: StoreLanguagesOptions = {}) =>
    createStoreLanguages({ global, ...options });
  return { global, shared, ofShared, groups, requests, items, reader, made: () => made };
}

beforeEach(() => void vi.useFakeTimers({ now: 1_700_000_000_000 }));
afterEach(() => void vi.useRealTimers());

const passing = async (ms: number) => void (await vi.advanceTimersByTimeAsync(ms));

describe("the table of a store item", () => {
  it("keeps the interface, the audio and the subtitles apart", () => {
    expect(storeLanguageTableOf(ITEM, 5)).toEqual({
      at: 5,
      complete: true,
      interface: ["en", "pt-BR"],
      audio: ["en"],
      subtitles: ["en", "pt-BR", "es-419"],
    });
  });

  it("names the languages only games come in, and keeps the number of one it cannot name", () => {
    const named = storeLanguageTableOf({ m_rgSupportedLanguages: [row(-1, "i", 10)] }, 5);
    expect(named).toMatchObject({ complete: true, interface: ["ca"] });
    const rows = [row(0, "i"), row(-1, "i", 56), row(40, "s")];
    expect(storeLanguageTableOf({ m_rgSupportedLanguages: rows }, 5)).toMatchObject({
      complete: false,
      interface: ["en", "und-x-steam-more-56"],
      subtitles: ["und-x-steam-40"],
    });
  });

  it("is not complete when a language could not be read whole", () => {
    const odd = [{ elanguage: 0, supported: true }, { ...row(0, "i"), elanguage: "0" }, null];
    for (const one of odd)
      expect(storeLanguageTableOf({ m_rgSupportedLanguages: [one] }, 5).complete).toBe(false);
    for (const item of [undefined, {}, { m_rgSupportedLanguages: [] }])
      expect(storeLanguageTableOf(item, 5)).toMatchObject({ complete: false, interface: [] });
  });
});

describe("what a game has in a language", () => {
  it("is told for each of the three", async () => {
    const { items, reader } = client();
    items.set(620, ITEM);
    const languages = reader();
    await languages.requestOverNetwork([620]);
    expect(languages.support(620, "pt-BR")).toEqual({
      interface: "supported",
      audio: "unsupported",
      subtitles: "supported",
    });
    expect(languages.support(620, "pt-PT").interface).toBe("unsupported");
    expect(languages.support(620, "pt").interface).toBe("unknown");
    expect(languages.languages(620)?.at).toBe(1_700_000_000_000);
  });

  it("is unknown without a table, and where the store gave no languages", async () => {
    const { reader } = client();
    const languages = reader();
    const unknown = { interface: "unknown", audio: "unknown", subtitles: "unknown" };
    expect(languages.support(620, "en")).toEqual(unknown);
    await languages.requestOverNetwork([620]);
    expect(languages.languages(620)?.complete).toBe(false);
    expect(languages.support(620, "en")).toEqual(unknown);
  });
});

describe("a request over the network", () => {
  it("is the one call that asks the store", async () => {
    const { groups, reader, made } = client();
    const languages = reader();
    languages.subscribe(() => {})();
    languages.languages(620);
    languages.support(620, "en");
    languages.known();
    expect(languages.report()).toEqual({ request: true, known: 0, asking: 0 });
    await passing(60_000);
    expect(groups).toEqual([]);
    expect(made()).toBe(1);
  });

  it("asks through a cache of its own, never the client's", async () => {
    const { ofShared, requests, reader } = client();
    await reader().requestOverNetwork([620]);
    expect(requests).toEqual([{ include_supported_languages: true }]);
    expect(ofShared).not.toHaveBeenCalled();
  });

  it("asks 30 at a time, one group after another, a second apart", async () => {
    let answer: (code: number) => void = () => {};
    const { groups, reader } = client(() => new Promise((resolve) => (answer = resolve)));
    const done = vi.fn();
    const languages = reader();
    void languages.requestOverNetwork(range(1, 65)).then(done);
    await passing(5000);
    expect(groups).toEqual([range(1, 30)]);
    expect(languages.report().asking).toBe(65);
    answer(1);
    await passing(999);
    expect(groups).toHaveLength(1);
    await passing(1);
    expect(groups[1]).toEqual(range(31, 30));
    answer(1);
    await passing(1000);
    expect(groups[2]).toEqual(range(61, 5));
    expect(done).not.toHaveBeenCalled();
    answer(1);
    await passing(0);
    expect(done).toHaveBeenCalledTimes(1);
    expect(languages.report()).toMatchObject({ known: 65, asking: 0 });
  });

  it("keeps the second between two calls too", async () => {
    const { groups, reader } = client();
    const languages = reader();
    await languages.requestOverNetwork([1]);
    void languages.requestOverNetwork([2]);
    await passing(999);
    expect(groups).toEqual([[1]]);
    await passing(1);
    expect(groups).toEqual([[1], [2]]);
  });

  it("joins the calls and asks for no app twice", async () => {
    const { groups, reader } = client();
    const languages = reader();
    const both = [languages.requestOverNetwork([1, 2]), languages.requestOverNetwork([2, 3, 3])];
    await passing(0);
    void languages.requestOverNetwork([1, 3]);
    await Promise.all(both);
    await passing(5000);
    expect(groups).toEqual([[1, 2, 3]]);
  });

  it("does not ask again for an app under way", async () => {
    let answer: (code: number) => void = () => {};
    const { groups, reader } = client(() => new Promise((resolve) => (answer = resolve)));
    const languages = reader();
    const first = languages.requestOverNetwork([1]);
    await passing(0);
    const second = languages.requestOverNetwork([1]);
    answer(1);
    await Promise.all([first, second]);
    await passing(5000);
    expect(groups).toEqual([[1]]);
  });

  it("asks nothing for an id the store cannot know", async () => {
    const { groups, reader } = client();
    await reader().requestOverNetwork([0, -1, 1.5, Number.NaN, 0x8000_0000, 4_000_000_000]);
    await passing(0);
    expect(groups).toEqual([]);
  });

  it("asks again only for a table older than the time given", async () => {
    const { groups, reader } = client();
    const languages = reader();
    await languages.requestOverNetwork([1]);
    await passing(5000);
    await languages.requestOverNetwork([1], { olderThan: 1_700_000_000_000 });
    expect(groups).toHaveLength(1);
    await languages.requestOverNetwork([1], { olderThan: Date.now() });
    expect(groups).toEqual([[1], [1]]);
    expect(languages.languages(1)?.at).toBe(1_700_000_005_000);
  });
});

describe("a request that is called off", () => {
  it("settles at once and drops the apps nobody else wants", async () => {
    const { groups, reader } = client();
    const languages = reader();
    const controller = new AbortController();
    const off = languages.requestOverNetwork(range(1, 60), { signal: controller.signal });
    const other = languages.requestOverNetwork([45]);
    await passing(0);
    controller.abort();
    await off;
    await passing(1000);
    await other;
    expect(groups).toEqual([range(1, 30), [45]]);
    expect(languages.report().asking).toBe(0);
  });

  it("asks nothing when it was off from the start, or before its turn", async () => {
    const { groups, reader } = client();
    const languages = reader();
    await languages.requestOverNetwork([1], { signal: AbortSignal.abort() });
    const controller = new AbortController();
    const off = languages.requestOverNetwork([1], { signal: controller.signal });
    controller.abort();
    await off;
    await passing(5000);
    expect(groups).toEqual([]);
    await languages.requestOverNetwork([2]);
    expect(groups).toEqual([[2]]);
  });
});

describe("the signal of a request that is over", () => {
  it("is left with no listener, however the request ended", async () => {
    const { signal } = new AbortController();
    const heard = new Set<unknown>();
    vi.spyOn(signal, "addEventListener").mockImplementation((_, one) => void heard.add(one));
    vi.spyOn(signal, "removeEventListener").mockImplementation((_, one) => void heard.delete(one));
    const done = client().reader().requestOverNetwork([1], { signal });
    expect(heard.size).toBe(1);
    await done;
    expect(heard.size).toBe(0);
  });
});

describe("a request that fails", () => {
  it.each([
    ["with another code", () => 3],
    ["by throwing", () => Promise.reject(new Error("offline"))],
  ])("%s leaves the apps unknown and ends every call", async (_how, answer) => {
    const { groups, reader } = client(answer);
    const languages = reader();
    await languages.requestOverNetwork(range(1, 90));
    expect(groups).toHaveLength(1);
    expect(languages.support(1, "en").interface).toBe("unknown");
    expect(languages.report()).toMatchObject({ known: 0, asking: 0 });
  });

  it("is given up on after 15 seconds, and may be made again", async () => {
    const answers = [new Promise(() => {}), 1];
    const { items, reader } = client(() => answers.shift());
    items.set(620, ITEM);
    const languages = reader();
    const heard = vi.fn();
    void languages.requestOverNetwork([620]).then(heard);
    await passing(14_999);
    expect(heard).not.toHaveBeenCalled();
    await passing(1);
    expect(heard).toHaveBeenCalled();
    void languages.requestOverNetwork([620]);
    await passing(1000);
    expect(languages.support(620, "en").audio).toBe("supported");
  });

  it("keeps the table it had when a newer one does not come", async () => {
    const answers = [1, 3];
    const { items, reader } = client(() => answers.shift());
    items.set(620, ITEM);
    const languages = reader();
    await languages.requestOverNetwork([620]);
    await passing(1000);
    await languages.requestOverNetwork([620], { olderThan: Date.now() });
    expect(languages.support(620, "en").audio).toBe("supported");
  });

  it("keeps the table it had when the store gives nothing, and does not insist", async () => {
    const { groups, items, reader } = client();
    items.set(620, ITEM);
    const languages = reader();
    await languages.requestOverNetwork([620]);
    const table = languages.languages(620);
    const heard = vi.fn();
    languages.subscribe(heard);
    items.clear();
    await passing(1000);
    const olderThan = Date.now();
    await languages.requestOverNetwork([620], { olderThan });
    await languages.requestOverNetwork([620], { olderThan });
    expect(languages.languages(620)).toBe(table);
    expect(heard).not.toHaveBeenCalled();
    expect(groups).toHaveLength(2);
  });

  it("leaves no timer once the answer came", async () => {
    const languages = client().reader();
    await languages.requestOverNetwork([620]);
    await passing(1000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("asks nothing of a client without a way to ask", async () => {
    const { shared } = client();
    const single = { m_serviceTransport: {}, QueueMultipleAppRequests: vi.fn() };
    function One() {
      return single;
    }
    const onlyOne = Object.assign(single, { constructor: One });
    const failing = {
      m_serviceTransport: {},
      QueueMultipleAppRequests: vi.fn(),
      constructor: class {
        constructor() {
          throw new Error("not this way");
        }
      },
    };
    const asked = vi.fn();
    // Takes no transport, and would ask through one of its own.
    class Deaf {
      SetServiceTransport() {}
      QueueMultipleAppRequests = asked;
    }
    const deaf = Object.assign(new Deaf(), { m_serviceTransport: {} });
    shared.m_serviceTransport = undefined;
    for (const cache of [undefined, {}, shared, onlyOne, failing, deaf]) {
      const languages = createStoreLanguages({ global: { StoreItemCache: cache } });
      await languages.requestOverNetwork([620]);
      expect(languages.languages(620)).toBeUndefined();
    }
    expect(single.QueueMultipleAppRequests).not.toHaveBeenCalled();
    expect(failing.QueueMultipleAppRequests).not.toHaveBeenCalled();
    expect(asked).not.toHaveBeenCalled();
    expect(createStoreLanguages({ global: {} }).report().request).toBe(false);
  });
});

describe("the tables a reader knows", () => {
  it("go through JSON to the next reader, which asks for none of them", async () => {
    const { groups, items, reader } = client();
    items.set(620, ITEM);
    const first = reader();
    await first.requestOverNetwork([620, 400]);
    const saved: unknown = JSON.parse(JSON.stringify(first.known()));
    const next = reader({ known: saved });
    expect(next.known()).toEqual(first.known());
    expect(next.support(620, "pt-BR").subtitles).toBe("supported");
    await next.requestOverNetwork([620, 400]);
    expect(groups).toHaveLength(1);
  });

  it("are left out when they have another form", () => {
    const { reader } = client();
    const table = { at: 5, complete: true, interface: ["en"], audio: [], subtitles: [] };
    const apps = {
      10: table,
      20: { ...table, at: "5" },
      30: { ...table, audio: [1] },
      40: { ...table, complete: undefined },
      50: null,
      x: table,
      0: table,
    };
    expect(Object.keys(reader({ known: { version: 1, apps } }).known().apps)).toEqual(["10"]);
    for (const known of [{ version: 2, apps }, { version: 1 }, "x", null, []])
      expect(reader({ known }).known()).toEqual({ version: 1, apps: {} });
  });

  it.each([
    ["no language", []],
    ["a language the package has no tag for", ["en", "xx-later"]],
  ])("are not complete with %s, whatever was kept says", (_what, listed) => {
    const table = { at: 5, complete: true, interface: listed, audio: [], subtitles: [] };
    const languages = client().reader({ known: { version: 1, apps: { 10: table } } });
    expect(languages.languages(10)).toEqual({ ...table, complete: false });
    expect(languages.support(10, "pt-BR").interface).toBe("unknown");
  });

  it("are asked for again when their time is still to come", async () => {
    const { groups, reader } = client();
    const at = Date.now() + 60_000;
    const table = { at, complete: true, interface: ["en"], audio: [], subtitles: [] };
    const languages = reader({ known: { version: 1, apps: { 10: table } } });
    await languages.requestOverNetwork([10]);
    expect(groups).toEqual([]);
    await languages.requestOverNetwork([10], { olderThan: 5 });
    expect(groups).toEqual([[10]]);
  });

  it("tell their listeners as they come, until they leave", async () => {
    const { reader } = client();
    const languages = reader();
    const heard = vi.fn();
    const stop = languages.subscribe(heard);
    await languages.requestOverNetwork([1, 2]);
    expect(heard.mock.calls).toEqual([[[1, 2]]]);
    stop();
    void languages.requestOverNetwork([3]);
    await passing(1000);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
