import { describe, expect, it, vi } from "vitest";
import { appIdOf } from "../src/app-id";
import {
  type AppLifecycleEvent,
  type LifecycleNotice,
  lifecycleOver,
  lifetimeOf,
} from "../src/app-lifecycle";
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
    lifecycle: (notices?: readonly LifecycleNotice[]) =>
      lifecycleOver({
        global,
        wall: () => clocks.wall,
        scope: { now: () => clocks.awake, later: (task) => void tasks.push(task) },
        notices,
      }),
  };
}

function listen(client: ReturnType<typeof standIn>, notices?: readonly LifecycleNotice[]) {
  const heard: AppLifecycleEvent[] = [];
  const lifecycle = client.lifecycle(notices);
  const off = lifecycle.subscribe((event) => heard.push(event));
  return { heard, lifecycle, off };
}

const kinds = (events: readonly AppLifecycleEvent[]) =>
  events.map((event) => [event.kind, event.appId, event.exact]);

// A client that keeps every registration of a lifetime notice, and one for the user's activity:
// the last made.
function sharedClient() {
  const lifetime = new Set<Heard>();
  let activity: Heard | undefined;
  const global = {
    SteamClient: {
      GameSessions: {
        RegisterForAppLifetimeNotifications: (callback: Heard) => {
          lifetime.add(callback);
          return { unregister: () => lifetime.delete(callback) };
        },
      },
      WebChat: {
        RegisterForComputerActiveStateChange: (callback: Heard) => {
          activity = callback;
          return { unregister: () => undefined };
        },
      },
    },
  };
  const lifecycle = (notices?: readonly LifecycleNotice[]) =>
    lifecycleOver({ global, wall: () => 0, scope: { now: () => 0, later: () => {} }, notices });
  return {
    lifecycle,
    started: (appId: number) => {
      for (const callback of lifetime) callback(start(appId));
    },
    active: (value: number) => activity?.(value),
  };
}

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
    const joined: AppLifecycleEvent[] = [];
    lifecycle.subscribe((event) => joined.push(event));
    expect(joined).toEqual([]);
    client.runTasks();
    expect(kinds(joined)).toEqual([["idle", undefined, true]]);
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

  it("registers only the notices it is given, all of them by default", () => {
    const all = standIn();
    const { heard } = listen(all);
    expect(all.registered()).toEqual(["activity", "lifetime", "resume", "suspend"]);
    all.fire("lifetime", start(620));
    expect(heard).toHaveLength(1);

    const none = standIn();
    const quiet = listen(none, []);
    for (const notice of ["lifetime", "suspend", "resume", "activity"]) none.fire(notice, 1);
    expect(none.registered()).toEqual([]);
    expect(quiet.heard).toEqual([]);
    expect(quiet.lifecycle.report()).toMatchObject({
      notices: ["lifetime", "suspend", "resume", "activity"],
      registered: [],
    });

    const apps = standIn();
    const only = listen(apps, ["lifetime"]);
    apps.fire("suspend");
    apps.fire("lifetime", start(620));
    expect(apps.registered()).toEqual(["lifetime"]);
    expect(kinds(only.heard)).toEqual([["app.start", 620, true]]);
  });

  it("changes nothing when a listener's remover is called again", () => {
    const client = standIn();
    const lifecycle = client.lifecycle();
    const off = lifecycle.subscribe(() => {});
    const heard: AppLifecycleEvent[] = [];
    const second = lifecycle.subscribe((event) => heard.push(event));
    off();
    off();
    client.fire("lifetime", start(620));
    expect(heard).toHaveLength(1);
    expect(client.counts.removed).toBe(0);
    second();
    second();
    expect(client.counts.removed).toBe(4);
  });

  it("registers the other notices when one registration throws and one gives no handle", () => {
    const client = standIn();
    const refusing = () => {
      throw new Error("refused");
    };
    Object.assign(client.scripting, {
      WebChat: { RegisterForComputerActiveStateChange: refusing },
      User: {
        RegisterForPrepareForSystemSuspendProgress: () => ({ unregister: () => undefined }),
        RegisterForResumeSuspendedGamesProgress: () => undefined,
      },
    });
    const { lifecycle, off } = listen(client);
    expect(lifecycle.report()).toEqual({
      notices: ["lifetime", "suspend", "resume", "activity"],
      registered: ["lifetime", "suspend"],
      runningList: true,
      launch: false,
    });
    off();
    expect(lifecycle.report().registered).toEqual([]);
  });

  it("leaves the user's activity to the lifecycle that registered last, or to the one that asks for it", () => {
    const both = sharedClient();
    const told = { first: [] as AppLifecycleEvent[], second: [] as AppLifecycleEvent[] };
    both.lifecycle().subscribe((event) => told.first.push(event));
    both.lifecycle().subscribe((event) => told.second.push(event));
    both.active(1);
    expect(kinds(told.first)).toEqual([]);
    expect(kinds(told.second)).toEqual([["active", undefined, true]]);

    const one = sharedClient();
    const apps: AppLifecycleEvent[] = [];
    const everything: AppLifecycleEvent[] = [];
    one.lifecycle().subscribe((event) => everything.push(event));
    one.lifecycle(["lifetime", "suspend", "resume"]).subscribe((event) => apps.push(event));
    one.active(2);
    one.started(620);
    expect(kinds(everything)).toEqual([
      ["idle", undefined, true],
      ["app.start", 620, true],
    ]);
    expect(kinds(apps)).toEqual([["app.start", 620, true]]);
  });

  it("lets the apps' names go when the last listener leaves, and keeps a bounded number", () => {
    const client = standIn();
    client.list({ appid: 620, display_name: "Portal" });
    const { heard, lifecycle, off } = listen(client);
    off();
    client.list();
    lifecycle.subscribe((event) => heard.push(event));
    client.fire("lifetime", start(620));
    expect(heard).toEqual([{ kind: "app.start", appId: 620, at: 1_000_000, exact: true }]);

    const many = standIn();
    many.list(
      ...Array.from({ length: 200 }, (_, at) => ({ appid: at + 1, display_name: `App ${at + 1}` })),
    );
    const named = listen(many);
    many.fire("lifetime", stop(1));
    many.fire("lifetime", stop(200));
    expect(named.heard.map((event) => event.name)).toEqual([undefined, "App 200"]);
  });

  it("keeps telling the others when a listener throws at every kind of event", () => {
    const client = standIn();
    const lifecycle = client.lifecycle();
    lifecycle.subscribe(() => {
      throw new Error("listener");
    });
    const heard: AppLifecycleEvent[] = [];
    lifecycle.subscribe((event) => heard.push(event));
    client.fire("lifetime", start(620));
    client.fire("lifetime", stop(620));
    client.fire("suspend");
    client.fire("resume");
    client.clocks.wall += 600_000;
    client.fire("resume");
    client.fire("activity", 1);
    client.fire("activity", 2);
    expect(kinds(heard)).toEqual([
      ["app.start", 620, true],
      ["app.stop", 620, true],
      ["suspend", undefined, true],
      ["resume", undefined, true],
      ["suspend", undefined, false],
      ["resume", undefined, true],
      ["active", undefined, true],
      ["idle", undefined, true],
    ]);
  });

  it("claims no sleep for a wall clock set back, nor for one set ahead before any wake", () => {
    const client = standIn();
    client.list({ appid: 620 });
    const { heard } = listen(client);
    client.clocks.wall -= 3_600_000;
    client.fire("lifetime", stop(620));
    client.clocks.wall += 7_200_000;
    client.fire("activity", 1);
    expect(kinds(heard)).toEqual([
      ["app.stop", 620, true],
      ["active", undefined, true],
    ]);
  });

  it("tells a wake with no suspend notice and no sleep on the clocks as a wake alone", () => {
    const client = standIn();
    const { heard } = listen(client);
    client.clocks.wall += 5_000;
    client.clocks.awake += 5_000;
    client.fire("resume");
    expect(kinds(heard)).toEqual([["resume", undefined, true]]);
  });

  it("reports the notices the client offers and works without the ones it lacks", () => {
    const client = standIn({ handles: false });
    Reflect.deleteProperty(client.scripting, "WebChat");
    const { heard, lifecycle, off } = listen(client);
    expect(lifecycle.report()).toEqual({
      notices: ["lifetime", "suspend", "resume"],
      registered: [],
      runningList: true,
      launch: false,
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
      registered: [],
      runningList: false,
      launch: false,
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

describe("launching an app", () => {
  // A client whose store knows one app of its own and one shortcut, and whose launch call keeps
  // what it was given.
  function launcher(answer: (...args: unknown[]) => unknown = () => undefined) {
    const calls: unknown[][] = [];
    const overviews = new Map<number, object>([
      [620, { GetGameID: () => "620" }],
      [3_000_000_001, { GetGameID: () => "12885622613180137472" }],
    ]);
    const global = {
      appStore: { GetAppOverviewByAppID: (id: number) => overviews.get(id) ?? null },
      SteamClient: {
        Apps: {
          RunGame(...args: unknown[]) {
            calls.push(args);
            return answer(...args);
          },
        },
      },
    };
    return { lifecycle: createAppLifecycle({ global }), calls };
  }

  it("hands the client the app's game id as its play button does", () => {
    const { lifecycle, calls } = launcher();
    expect(lifecycle.launch(620)).toEqual({ ok: true });
    expect(lifecycle.launch(3_000_000_001)).toEqual({ ok: true });
    expect(calls).toEqual([
      ["620", "", -1, 500],
      ["12885622613180137472", "", -1, 500],
    ]);
    expect(lifecycle.report().launch).toBe(true);
  });

  it("refuses an id the store does not know, and sends nothing", () => {
    const { lifecycle, calls } = launcher();
    for (const id of [440, 0, -3, 1.5, Number.NaN])
      expect(lifecycle.launch(id)).toEqual({ ok: false, reason: "unknown-app" });
    expect(calls).toEqual([]);
  });

  it("says when the client lacks the call or throws in it", () => {
    const throwing = launcher(() => {
      throw new Error("refused");
    });
    expect(throwing.lifecycle.launch(620)).toEqual({ ok: false, reason: "refused" });
    const global = { appStore: { GetAppOverviewByAppID: () => ({ GetGameID: () => "620" }) } };
    const without = createAppLifecycle({ global });
    expect(without.launch(620)).toEqual({ ok: false, reason: "not-offered" });
    expect(without.report().launch).toBe(false);
  });
});
