import { describe, expect, it, vi } from "vitest";
import { type AppLifecycleEvent, appIdOf, lifecycleOver, lifetimeOf } from "../src/app-lifecycle";
import { createAppLifecycle } from "../src/index";

type Heard = (value?: unknown) => void;

interface ClientOptions {
  // A registration hands back no handle.
  readonly handles?: boolean;
  // The activity registration calls back with this state before it returns.
  readonly answers?: number;
  // The objects that hold a pair of sleep registrations; the user's alone by default.
  readonly sleepPairs?: readonly ("User" | "System")[];
}

// A stand-in for the client's scripting object and UI store: each registration keeps its callback
// under the notice it is for, and hands back a handle that takes it off.
function standIn(options: ClientOptions = {}) {
  const heard = new Map<string, Heard>();
  const owners: string[] = [];
  const tasks: (() => void)[] = [];
  const clocks = { wall: 1_000_000, awake: 5_000 };
  const counts = { removed: 0, listReads: 0 };
  let listed: unknown[] = [];

  const handleOf = (notice: string) => ({
    unregister: () => {
      heard.delete(notice);
      counts.removed++;
    },
  });
  const registration = (notice: string, owner: string) => (callback: Heard) => {
    heard.set(notice, callback);
    owners.push(owner);
    return options.handles === false ? undefined : handleOf(notice);
  };
  const activity = (callback: Heard) => {
    const handle = registration("activity", "WebChat")(callback);
    if (options.answers !== undefined) callback(options.answers);
    return handle;
  };
  const sleepPairs = {
    User: {
      RegisterForPrepareForSystemSuspendProgress: registration("suspend", "User"),
      RegisterForResumeSuspendedGamesProgress: registration("resume", "User"),
    },
    System: {
      RegisterForOnSuspendRequest: registration("suspend", "System"),
      RegisterForOnResumeFromSuspend: registration("resume", "System"),
    },
  };
  const scripting: Record<string, object> = {
    GameSessions: {
      RegisterForAppLifetimeNotifications: registration("lifetime", "GameSessions"),
    },
    WebChat: { RegisterForComputerActiveStateChange: activity },
  };
  for (const owner of options.sleepPairs ?? ["User"]) scripting[owner] = sleepPairs[owner];
  const global = {
    SteamClient: scripting,
    SteamUIStore: {
      get RunningApps() {
        counts.listReads++;
        return listed;
      },
    },
  };

  return {
    global,
    scripting,
    clocks,
    counts,
    owners,
    list: (...apps: unknown[]) => {
      listed = apps;
    },
    fire: (notice: string, value?: unknown) => heard.get(notice)?.(value),
    registered: () => [...heard.keys()].sort(),
    runTasks: () => {
      for (const task of tasks.splice(0)) task();
    },
    lifecycle: () =>
      lifecycleOver({
        global,
        wall: () => clocks.wall,
        scope: { now: () => clocks.awake, later: (task) => void tasks.push(task) },
      }),
  };
}

function listen(client: ReturnType<typeof standIn>) {
  const heard: AppLifecycleEvent[] = [];
  const lifecycle = client.lifecycle();
  const off = lifecycle.subscribe((event) => heard.push(event));
  return { heard, lifecycle, off };
}

const kinds = (events: readonly AppLifecycleEvent[]) =>
  events.map((event) => [event.kind, event.appId, event.exact]);

const start = (appId: number) => ({ unAppID: appId, bRunning: true });
const stop = (appId: number) => ({ unAppID: appId, bRunning: false });

describe("the app lifecycle", () => {
  it("registers nothing until the first listener and takes all off with the last", () => {
    const client = standIn();
    const lifecycle = client.lifecycle();
    expect(client.registered()).toEqual([]);
    const first = lifecycle.subscribe(() => {});
    const second = lifecycle.subscribe(() => {});
    expect(client.registered()).toEqual(["activity", "lifetime", "resume", "suspend"]);
    first();
    first();
    expect(client.counts.removed).toBe(0);
    second();
    expect(client.counts.removed).toBe(4);
    expect(client.registered()).toEqual([]);
  });

  it("registers again for a listener that comes after the last one left", () => {
    const client = standIn();
    const { heard, lifecycle, off } = listen(client);
    off();
    client.fire("lifetime", start(620));
    lifecycle.subscribe((event) => heard.push(event));
    client.fire("lifetime", start(620));
    expect(kinds(heard)).toEqual([["app.start", 620, true]]);
  });

  it("registers the sleep notices with the user's object", () => {
    const client = standIn();
    listen(client);
    expect(client.owners).toEqual(["GameSessions", "User", "User", "WebChat"]);
  });

  it("takes the user's sleep notices over the system's when the client offers both", () => {
    const client = standIn({ sleepPairs: ["System", "User"] });
    const { heard } = listen(client);
    client.fire("suspend");
    client.fire("resume");
    expect(client.owners).toEqual(["GameSessions", "User", "User", "WebChat"]);
    expect(kinds(heard)).toEqual([
      ["suspend", undefined, true],
      ["resume", undefined, true],
    ]);
  });

  it("hears the sleep notices through the system's object when it holds the only pair", () => {
    const client = standIn({ sleepPairs: ["System"] });
    const { heard, lifecycle } = listen(client);
    client.fire("suspend");
    client.fire("resume");
    expect(client.owners).toEqual(["GameSessions", "System", "System", "WebChat"]);
    expect(kinds(heard)).toEqual([
      ["suspend", undefined, true],
      ["resume", undefined, true],
    ]);
    expect(lifecycle.report().notices).toEqual(["lifetime", "suspend", "resume", "activity"]);
  });

  it("leaves nothing in the client but its registrations, and sets no timer", () => {
    const client = standIn();
    const globals = Object.getOwnPropertyNames(globalThis).sort();
    const members = JSON.stringify(Object.keys(client.global.SteamClient));
    const listening = vi.spyOn(EventTarget.prototype, "addEventListener");
    const timer = vi.spyOn(globalThis, "setTimeout");
    const repeating = vi.spyOn(globalThis, "setInterval");

    const { lifecycle, off } = listen(client);
    client.fire("lifetime", start(620));
    client.fire("suspend");
    client.fire("resume");
    client.fire("activity", 2);
    lifecycle.running();
    lifecycle.report();
    off();

    expect(Object.getOwnPropertyNames(globalThis).sort()).toEqual(globals);
    expect(JSON.stringify(Object.keys(client.global.SteamClient))).toBe(members);
    expect(client.registered()).toEqual([]);
    for (const spy of [listening, timer, repeating]) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it("reads the running list at the first listener, after a wake and when asked", () => {
    const client = standIn();
    const { lifecycle } = listen(client);
    lifecycle.subscribe(() => {});
    expect(client.counts.listReads).toBe(1);
    client.fire("lifetime", start(620));
    client.fire("activity", 1);
    client.fire("suspend");
    expect(client.counts.listReads).toBe(1);
    client.fire("resume");
    client.fire("resume");
    expect(client.counts.listReads).toBe(2);
    lifecycle.running();
    lifecycle.report();
    expect(client.counts.listReads).toBe(4);
  });

  it("tells an app's start and stop once each, exact, with the time it heard them", () => {
    const client = standIn();
    const { heard } = listen(client);
    client.fire("lifetime", start(620));
    client.fire("lifetime", start(620));
    client.clocks.wall += 60_000;
    client.fire("lifetime", stop(620));
    client.fire("lifetime", stop(620));
    expect(heard).toEqual([
      { kind: "app.start", appId: 620, at: 1_000_000, exact: true },
      { kind: "app.stop", appId: 620, at: 1_060_000, exact: true },
    ]);
  });

  it("reads a lifetime notice whose fields were renamed by its shape", () => {
    expect(lifetimeOf({ nAppId: "3000000001", isRunning: true })).toEqual({
      appId: 3_000_000_001,
      running: true,
    });
    expect(lifetimeOf({ unAppID: 620, bRunning: false, nInstanceID: 7 })).toEqual({
      appId: 620,
      running: false,
    });
    expect(lifetimeOf({ appA: 1, appB: 2, running: true })).toBeUndefined();
    expect(lifetimeOf({ nAppId: 620, running: true, first: false })).toBeUndefined();
    expect(lifetimeOf({ unAppID: 620 })).toBeUndefined();
    expect(lifetimeOf("620")).toBeUndefined();
  });

  it("takes app ids as the client's unsigned 32-bit numbers only", () => {
    expect([1, "42", 4_294_967_295].map(appIdOf)).toEqual([1, 42, 4_294_967_295]);
    expect([0, 1.5, 4_294_967_296, "-3", "x", null].map(appIdOf)).toEqual(Array(6).fill(undefined));
  });

  it("names an app once the running list has named it", () => {
    const client = standIn();
    client.list({ appid: 620, display_name: "A Game" });
    const { heard, lifecycle } = listen(client);
    expect(lifecycle.running()).toEqual([{ appId: 620, name: "A Game" }]);
    client.fire("lifetime", stop(620));
    expect(heard).toEqual([
      { kind: "app.stop", appId: 620, name: "A Game", at: 1_000_000, exact: true },
    ]);
  });

  it("takes an entry's display name before any other name-like text", () => {
    const client = standIn();
    client.list(
      { library_capsule_filename: "capsule.jpg", appid: 620, display_name: "A Game" },
      { appid: 730, sort_name: "", app_name: "Another" },
      { appid: 440, display_name: 7 },
    );
    expect(client.lifecycle().running()).toEqual([
      { appId: 620, name: "A Game" },
      { appId: 730, name: "Another" },
      { appId: 440 },
    ]);
  });

  it("gives the running apps with when the start of each was first heard", () => {
    const client = standIn();
    client.list({ appid: 10 }, { appid: "bad" });
    const { lifecycle } = listen(client);
    client.clocks.wall += 5_000;
    client.fire("lifetime", start(20));
    client.clocks.wall += 5_000;
    client.fire("lifetime", start(20));
    client.list({ appid: 10 }, { appid: 20 });
    expect(lifecycle.running()).toEqual([{ appId: 10 }, { appId: 20, since: 1_005_000 }]);
  });

  it("leaves out an app whose stop was heard while the list still names it", () => {
    const client = standIn();
    client.list({ appid: 10 });
    const { lifecycle } = listen(client);
    client.fire("lifetime", stop(10));
    expect(lifecycle.running()).toEqual([]);
    client.list();
    lifecycle.running();
    client.list({ appid: 10 });
    expect(lifecycle.running()).toEqual([{ appId: 10 }]);
  });

  it("tells one suspend and one resume per sleep, however many notices come", () => {
    const client = standIn();
    const { heard } = listen(client);
    for (const notice of ["suspend", "suspend", "resume", "resume", "suspend", "resume"])
      client.fire(notice);
    expect(kinds(heard)).toEqual([
      ["suspend", undefined, true],
      ["resume", undefined, true],
      ["suspend", undefined, true],
      ["resume", undefined, true],
    ]);
  });

  it("dates a sleep the clocks show when a wake comes with no suspend notice", () => {
    const client = standIn();
    const { heard } = listen(client);
    client.fire("activity", 1);
    client.clocks.wall += 600_000;
    client.clocks.awake += 1_000;
    client.fire("resume");
    const [, ...sleep] = heard;
    expect(sleep).toEqual([
      { kind: "suspend", at: 1_001_000, exact: false },
      { kind: "resume", at: 1_600_000, exact: true },
    ]);
  });

  it("dates an inferred sleep in whole milliseconds", () => {
    const client = standIn();
    const { heard } = listen(client);
    client.clocks.wall += 70_000;
    client.clocks.awake += 734.7;
    client.fire("resume");
    expect(heard[0]).toEqual({ kind: "suspend", at: 1_000_735, exact: false });
  });

  it("dates at the wake notice a sleep that an earlier notice showed", () => {
    const client = standIn();
    client.list({ appid: 620 });
    const { heard } = listen(client);
    client.clocks.wall += 150_000;
    client.fire("lifetime", stop(620));
    client.clocks.wall += 1_000;
    client.clocks.awake += 1_000;
    client.fire("resume");
    expect(heard).toEqual([
      { kind: "app.stop", appId: 620, at: 1_150_000, exact: true },
      { kind: "suspend", at: 1_000_000, exact: false },
      { kind: "resume", at: 1_151_000, exact: true },
    ]);
  });

  it("does not claim a sleep the clocks showed long before the wake", () => {
    const client = standIn();
    const { heard } = listen(client);
    client.clocks.wall += 600_000;
    client.fire("activity", 1);
    client.clocks.wall += 200_000;
    client.clocks.awake += 200_000;
    client.fire("resume");
    expect(kinds(heard)).toEqual([
      ["active", undefined, true],
      ["resume", undefined, true],
    ]);
  });

  it("after a wake, tells the starts and stops the running list shows", () => {
    const client = standIn();
    client.list({ appid: 10 }, { appid: 30 });
    const { heard } = listen(client);
    client.fire("lifetime", stop(30));
    client.fire("suspend");
    client.list({ appid: 20 }, { appid: 30 });
    client.fire("resume");
    expect(kinds(heard)).toEqual([
      ["app.stop", 30, true],
      ["suspend", undefined, true],
      ["resume", undefined, true],
      ["app.start", 20, false],
      ["app.stop", 10, false],
    ]);
  });

  it("tells the activity as it changes, and its reading to a listener that joins later", () => {
    const client = standIn();
    const { heard, lifecycle } = listen(client);
    for (const value of [1, 1, 3, 2]) client.fire("activity", value);
    expect(kinds(heard)).toEqual([
      ["active", undefined, true],
      ["idle", undefined, true],
    ]);
    const later: AppLifecycleEvent[] = [];
    lifecycle.subscribe((event) => later.push(event));
    expect(later).toEqual([]);
    client.runTasks();
    expect(kinds(later)).toEqual([["idle", undefined, true]]);
  });

  it("tells the first listener a state the client answers as it registers", () => {
    const client = standIn({ answers: 1 });
    const { heard } = listen(client);
    expect(heard).toEqual([]);
    client.runTasks();
    expect(kinds(heard)).toEqual([["active", undefined, true]]);
  });

  it("tells a late listener no reading that a change or its leaving overtook", () => {
    const client = standIn();
    const { lifecycle } = listen(client);
    client.fire("activity", 1);
    const changed: AppLifecycleEvent[] = [];
    lifecycle.subscribe((event) => changed.push(event));
    client.fire("activity", 2);
    const gone: AppLifecycleEvent[] = [];
    lifecycle.subscribe((event) => gone.push(event))();
    client.runTasks();
    expect(kinds(changed)).toEqual([["idle", undefined, true]]);
    expect(gone).toEqual([]);
  });

  it("keeps telling the others when a listener throws", () => {
    const client = standIn();
    const lifecycle = client.lifecycle();
    lifecycle.subscribe(() => {
      throw new Error("listener");
    });
    const heard: AppLifecycleEvent[] = [];
    lifecycle.subscribe((event) => heard.push(event));
    client.fire("lifetime", start(620));
    expect(heard).toHaveLength(1);
  });

  it("reports the notices the client offers and works without the ones it lacks", () => {
    const client = standIn({ handles: false });
    Reflect.deleteProperty(client.scripting, "WebChat");
    const { heard, lifecycle, off } = listen(client);
    expect(lifecycle.report()).toEqual({
      notices: ["lifetime", "suspend", "resume"],
      runningList: true,
    });
    client.fire("lifetime", start(620));
    off();
    expect(heard).toHaveLength(1);
    expect(client.counts.removed).toBe(0);
  });

  it("reports nothing and never throws on a client without its objects", () => {
    const refusing = () => {
      throw new Error("refused");
    };
    const globals = [
      {},
      { SteamClient: 5, SteamUIStore: { RunningApps: "none" } },
      { SteamClient: { GameSessions: { RegisterForAppLifetimeNotifications: refusing } } },
      Object.defineProperties(
        {},
        { SteamClient: { get: refusing }, SteamUIStore: { get: refusing } },
      ),
    ];
    for (const global of globals) {
      const lifecycle = createAppLifecycle({ global });
      lifecycle.subscribe(() => {})();
      expect(lifecycle.running()).toEqual([]);
      expect(lifecycle.report().runningList).toBe(false);
    }
    expect(createAppLifecycle({ global: {} }).report()).toEqual({
      notices: [],
      runningList: false,
    });
  });

  it("reads the context's own global object and clocks unless given others", () => {
    const client = standIn();
    vi.stubGlobal("SteamClient", client.global.SteamClient);
    vi.stubGlobal("SteamUIStore", client.global.SteamUIStore);
    const heard: AppLifecycleEvent[] = [];
    const before = Date.now();
    const off = createAppLifecycle().subscribe((event) => heard.push(event));
    client.fire("lifetime", start(620));
    off();
    vi.unstubAllGlobals();
    expect(kinds(heard)).toEqual([["app.start", 620, true]]);
    expect(heard[0]?.at).toBeGreaterThanOrEqual(before);
  });
});
