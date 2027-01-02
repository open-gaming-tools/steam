import { describe, expect, it } from "vitest";
import { createScheduledUpdates } from "../src/index";
import { scheduledUpdatesOver } from "../src/scheduled-updates";
import { throwingOn } from "./throwing";

const SCHEDULED = {
  appid: 620,
  active: false,
  paused: false,
  completed: false,
  deferred_time: 1_800_000_000,
  queue_index: -1,
};
const DONE = { ...SCHEDULED, completed: true, deferred_time: 0 };

function testClock() {
  let now = 0;
  const tasks = new Set<{ at: number; task: () => void }>();
  const nextBy = (time: number) =>
    [...tasks].filter(({ at }) => at <= time).sort((a, b) => a.at - b.at)[0];
  return {
    tasks,
    after: (ms: number, task: () => void) => {
      const entry = { at: now + ms, task };
      tasks.add(entry);
      return () => void tasks.delete(entry);
    },
    advance: (ms: number) => {
      const end = now + ms;
      for (let next = nextBy(end); next; next = nextBy(end)) {
        tasks.delete(next);
        now = next.at;
        next.task();
      }
      now = end;
    },
  };
}

function client(items?: unknown, offersNotice = true, tellsAtOnce = true) {
  const queues = new Map<string, unknown>([["1", [{ ...SCHEDULED, appid: 9 }]]]);
  if (items !== undefined) queues.set("0", items);
  const heard = new Set<() => void>();
  let registered = 0;
  const notice = {
    RegisterForDownloadItems: (listener: () => void) => {
      registered++;
      heard.add(listener);
      if (tellsAtOnce) listener();
      return { unregister: () => heard.delete(listener) };
    },
  };
  const Downloads = {
    RegisterForDownloadOverview: () => {
      throw new Error("not for this");
    },
  };
  const global = {
    downloadsStore: { m_DownloadItems: queues },
    SteamClient: { Downloads: offersNotice ? { ...Downloads, ...notice } : Downloads },
  };
  const clock = testClock();
  return {
    updates: scheduledUpdatesOver({ global, after: clock.after }),
    clock,
    put: (now: unknown) => queues.set("0", now),
    notify: () => {
      for (const listener of heard) listener();
    },
    offerNotice: () => Object.assign(Downloads, notice),
    heard,
    registrations: () => registered,
  };
}

const answer = (item: object) => client([item]).updates.isScheduled(620);

describe("whether an app's update is scheduled", () => {
  it("is yes for one with a date and out of the queue", () => {
    expect(answer(SCHEDULED)).toBe(true);
    expect(answer({ ...SCHEDULED, paused: true })).toBe(true);
  });

  it("is yes for a date already past", () => {
    expect(answer({ ...SCHEDULED, deferred_time: 1 })).toBe(true);
  });

  it.each([
    ["done", DONE],
    ["done, with a date left", { ...SCHEDULED, completed: true }],
    ["done, with nothing else", { appid: 620, completed: true }],
    ["queued", { ...SCHEDULED, deferred_time: 0, queue_index: 1 }],
    ["downloading", { ...SCHEDULED, active: true, deferred_time: 0, queue_index: 0 }],
    ["paused", { ...SCHEDULED, paused: true, deferred_time: 0 }],
    ["neither dated nor queued", { ...SCHEDULED, deferred_time: 0 }],
    ["dated and queued", { ...SCHEDULED, queue_index: 2 }],
  ])("is no for one %s", (_name, item) => {
    expect(answer(item)).toBe(false);
  });

  it("is no for an app with no entry here, whatever another device has", () => {
    const { updates } = client([SCHEDULED]);
    expect(updates.isScheduled(7)).toBe(false);
    expect(updates.isScheduled(9)).toBe(false);
    expect(client([]).updates.isScheduled(620)).toBe(false);
  });

  it.each([
    ["completed", undefined],
    ["completed", "no"],
    ["deferred_time", undefined],
    ["deferred_time", "1800000000"],
    ["deferred_time", -5],
    ["deferred_time", Number.NaN],
    ["queue_index", undefined],
    ["queue_index", null],
    ["queue_index", -2],
    ["queue_index", 0.5],
  ])("is unknown while %s is %s", (field, value) => {
    const { updates } = client([{ ...SCHEDULED, [field]: value }]);
    expect(updates.isScheduled(620)).toBeUndefined();
    expect(updates.isScheduled(7)).toBe(false);
  });

  it("is unknown for the other apps while an open entry names no app", () => {
    for (const nameless of [null, {}, { ...SCHEDULED, appid: "7" }]) {
      const { updates } = client([SCHEDULED, nameless]);
      expect(updates.isScheduled(620)).toBe(true);
      expect(updates.isScheduled(7)).toBeUndefined();
    }
    expect(client([{ ...DONE, appid: 0 }]).updates.isScheduled(7)).toBe(false);
  });

  it("takes the open entry of an app that has a finished one too", () => {
    expect(client([DONE, SCHEDULED]).updates.isScheduled(620)).toBe(true);
    expect(client([DONE, { appid: 620 }]).updates.isScheduled(620)).toBeUndefined();
  });

  it("is unknown until this device's queue came, and when it cannot be read", () => {
    const failing = {
      values: () => {
        throw new Error("gone");
      },
    };
    for (const items of [undefined, null, 5, {}, failing])
      expect(client(items).updates.isScheduled(620)).toBeUndefined();
    const broken = { downloadsStore: throwingOn({}, "m_DownloadItems") };
    for (const global of [{}, { downloadsStore: {} }, broken])
      expect(createScheduledUpdates({ global }).isScheduled(620)).toBeUndefined();
  });

  it("is unknown for what is no app id", () => {
    for (const appId of [0, -1, 1.5, Number.NaN])
      expect(client([SCHEDULED]).updates.isScheduled(appId)).toBeUndefined();
  });
});

describe("the notice of a scheduled update", () => {
  function follow(items?: unknown) {
    const made = client(items);
    const seen: (boolean | undefined)[] = [];
    const stop = made.updates.subscribe(() => seen.push(made.updates.isScheduled(620)));
    made.clock.advance(1_000);
    const change = (now: unknown) => {
      made.notify();
      made.put(now);
      made.clock.advance(1_000);
    };
    return { ...made, seen, stop, change };
  }

  it("comes as one is scheduled, begins to download and is dropped", () => {
    const { seen, change } = follow([]);
    expect(seen).toEqual([]);
    change([SCHEDULED]);
    change([{ ...SCHEDULED, active: true, deferred_time: 0, queue_index: 0 }]);
    change([SCHEDULED]);
    change([]);
    expect(seen).toEqual([true, false, true, false]);
  });

  it("comes as the queue does", () => {
    const { seen, change } = follow();
    change([]);
    expect(seen).toEqual([false]);
  });

  it("does not come for what changes no answer, however often the client tells", () => {
    const { seen, change, notify, clock } = follow([SCHEDULED]);
    change([SCHEDULED, { ...DONE, appid: 7 }]);
    change([{ ...SCHEDULED, appid: 8, deferred_time: 0, queue_index: 0 }, SCHEDULED]);
    expect(seen).toEqual([]);
    for (let times = 0; times < 5; times++) notify();
    expect(clock.tasks.size).toBe(1);
  });

  it("is registered once, and taken off with the last listener", () => {
    const { updates, stop, heard, registrations } = follow([]);
    const leave = updates.subscribe(() => {});
    expect(registrations()).toBe(1);
    stop();
    expect(heard.size).toBe(1);
    leave();
    expect(heard.size).toBe(0);
    updates.subscribe(() => {});
    expect(registrations()).toBe(2);
  });

  it("does not reach who left while it was on its way", () => {
    const { seen, stop, put, notify, clock } = follow([]);
    put([SCHEDULED]);
    notify();
    stop();
    clock.advance(1_000);
    expect(seen).toEqual([]);
  });

  it.each([
    [99, 5],
    [90, 30],
  ])("comes for a change after a second notice at %i ms, %i ms later", (second, later) => {
    const { seen, put, notify, clock } = follow([]);
    notify();
    clock.advance(second);
    notify();
    clock.advance(later);
    put([SCHEDULED]);
    clock.advance(1_000);
    expect(seen).toEqual([true]);
    expect(clock.tasks.size).toBe(0);
  });

  it("comes while the client does not stop telling", () => {
    const { seen, put, notify, clock } = follow([]);
    for (let time = 0; time < 1_000; time += 10) {
      if (time === 200) put([SCHEDULED]);
      if (time === 350) expect(seen).toEqual([true]);
      notify();
      clock.advance(10);
    }
    expect(seen).toEqual([true]);
  });

  it("comes for what changed before the client offered it, told of or not", () => {
    const { updates, put, offerNotice, clock } = client([], false, false);
    const seen: (boolean | undefined)[] = [];
    updates.subscribe(() => seen.push(updates.isScheduled(620)));
    put([SCHEDULED]);
    offerNotice();
    clock.advance(5_000);
    expect(seen).toEqual([true]);
  });

  it("does not come for an entry that repeats an app's answer", () => {
    const { seen, change } = follow([SCHEDULED]);
    change([SCHEDULED, SCHEDULED]);
    change([{ appid: 620 }, SCHEDULED]);
    change([SCHEDULED]);
    expect(seen).toEqual([]);
  });

  it("comes once the client offers it, looked for only while someone listens", () => {
    const { updates, put, offerNotice, clock, registrations } = client([], false);
    const seen: (boolean | undefined)[] = [];
    updates.subscribe(() => {})();
    expect(clock.tasks.size).toBe(0);
    const stop = updates.subscribe(() => seen.push(updates.isScheduled(620)));
    clock.advance(600_000);
    expect(clock.tasks.size).toBe(1);
    offerNotice();
    put([SCHEDULED]);
    clock.advance(61_000);
    expect(seen).toEqual([true]);
    expect(registrations()).toBe(1);
    expect(clock.tasks.size).toBe(0);
    stop();
  });

  it("is none on a client without it", () => {
    const stop = createScheduledUpdates({ global: {} }).subscribe(() => {});
    expect(stop).not.toThrow();
  });
});
