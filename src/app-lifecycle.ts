// The app lifecycle: apps starting and stopping, the system going to sleep and waking, and the
// user going idle and coming back, from the notices of the client's scripting object. It registers
// with the client only while someone listens, and reads the client's running list when the first
// listener comes, after each wake and when asked for the running apps.
import { appIdOf } from "./app-id";
import { type AppLaunch, launchApp, offersLaunch } from "./app-launch";
import { readProperty } from "./inspect";
import type { ClientScope } from "./scope";

/** What an event tells. */
export type AppLifecycleKind = "app.start" | "app.stop" | "suspend" | "resume" | "active" | "idle";

/** One thing the lifecycle tells its listeners. */
export interface AppLifecycleEvent {
  /** What happened. */
  readonly kind: AppLifecycleKind;
  /** On an app's start and stop. */
  readonly appId?: number;
  /** On an app's start and stop, once the running list has named the app. */
  readonly name?: string;
  /** Wall time, in milliseconds. */
  readonly at: number;
  /** False when the reader inferred it: from the running list, or from the clocks for a sleep. */
  readonly exact: boolean;
}

/** An app the client lists as running. */
export interface RunningApp {
  /** The app's id. */
  readonly appId: number;
  /** The name the running list gives the app, when it gives one. */
  readonly name?: string;
  /** When its start was heard; absent for an app whose start no listener was there for. */
  readonly since?: number;
}

/** What the client tells of: an app's start or stop, a sleep, a wake, the user's activity. */
export type LifecycleNotice = "lifetime" | "suspend" | "resume" | "activity";

/** What the client offers the lifecycle now. */
export interface AppLifecycleReport {
  /** The notices the client offers a registration for; a kind whose notice it lacks never comes. */
  readonly notices: readonly LifecycleNotice[];
  /**
   * The notices whose registration stands now: registered, with a handle the client gave, from the
   * first listener until the last one leaves.
   * @since 0.2.0
   */
  readonly registered?: readonly LifecycleNotice[];
  /** Whether the client holds a running list. */
  readonly runningList: boolean;
  /**
   * Whether the client offers the launch call.
   * @since 0.4.0
   */
  readonly launch: boolean;
}

/** Tells when apps start and stop, the system sleeps and wakes, and the user goes idle. */
export interface AppLifecycle {
  /**
   * Tells `listener` each event; answers the remover. The first listener registers with the
   * client, and the last one to leave takes every registration off. The client keeps one listener
   * for the user's activity: once anything else registers for it, `active` and `idle` stop coming.
   */
  subscribe(listener: (event: AppLifecycleEvent) => void): () => void;
  /** The apps the client lists as running, less the ones whose stop was heard. */
  running(): readonly RunningApp[];
  /**
   * Asks the client to start the app with this id, as its play button does, a shortcut included.
   * The client then starts it, or tells the user why not, on its own; the start comes as an
   * `app.start` event.
   * @since 0.4.0
   */
  launch(appId: number): AppLaunch;
  /** What the client offers the lifecycle now, and what is registered. */
  report(): AppLifecycleReport;
}

export interface LifecycleDeps {
  // The object the client keeps its scripting object and its UI store on.
  readonly global: object;
  // `now` is a clock that stops while the device sleeps.
  readonly scope: Pick<ClientScope, "now" | "later">;
  readonly wall: () => number;
  // The notices to register for; all of them by default.
  readonly notices?: readonly LifecycleNotice[];
}

type Listener = (event: AppLifecycleEvent) => void;
type Members = Readonly<Record<string, unknown>>;

const SCRIPTING = "SteamClient";
const UI_STORE = "SteamUIStore";
const RUNNING_LIST = "RunningApps";

// Where each notice registers, under the scripting object: at the first place the client offers.
const REGISTRATIONS: Readonly<Record<LifecycleNotice, readonly (readonly [string, string])[]>> = {
  lifetime: [["GameSessions", "RegisterForAppLifetimeNotifications"]],
  suspend: [
    ["User", "RegisterForPrepareForSystemSuspendProgress"],
    ["System", "RegisterForOnSuspendRequest"],
  ],
  resume: [
    ["User", "RegisterForResumeSuspendedGamesProgress"],
    ["System", "RegisterForOnResumeFromSuspend"],
  ],
  activity: [["WebChat", "RegisterForComputerActiveStateChange"]],
};
const NOTICES = Object.keys(REGISTRATIONS) as LifecycleNotice[];

// The fields a lifetime notice and an entry of the running list name an app by.
const LIFETIME = { appId: "unAppID", running: "bRunning" } as const;
const LISTED = { appId: "appid", name: "display_name" } as const;

// The wall clock at least SLEEP_MIN_MS ahead of the clock that stops in sleep shows a sleep. A
// wake with no suspend notice before it claims a sleep shown within SLEEP_CLAIM_MS before it.
const SLEEP_MIN_MS = 2_000;
const SLEEP_CLAIM_MS = 120_000;

// The most app names kept from the running list.
const NAMES_MOST = 128;

// The activity notice's values: 1 after an input, 2 once the user has gone idle.
const ACTIVITY: Readonly<Record<number, "active" | "idle">> = { 1: "active", 2: "idle" };

const asMembers = (value: unknown): Members | undefined =>
  value !== null && typeof value === "object" ? (value as Members) : undefined;

// A member of one of the client's objects; a read that throws answers nothing.
function memberOf(holder: unknown, name: string): unknown {
  const members = asMembers(holder);
  const read = members ? readProperty(members, name) : undefined;
  return read?.ok ? read.value : undefined;
}

const only = <T>(items: readonly T[]): T | undefined => (items.length === 1 ? items[0] : undefined);

interface Lifetime {
  readonly appId: number;
  readonly running: boolean;
}

const complete = (read: { appId: number | undefined; running: unknown }): Lifetime | undefined =>
  read.appId !== undefined && typeof read.running === "boolean"
    ? { appId: read.appId, running: read.running }
    : undefined;

// A notice whose fields were renamed still holds one app-like id and one flag.
function byShape(notice: Members) {
  const flags = Object.values(notice).filter((value) => typeof value === "boolean");
  const ids = Object.entries(notice)
    .filter(([key]) => /app/i.test(key))
    .map(([, value]) => appIdOf(value))
    .filter((id) => id !== undefined);
  return { appId: only(ids), running: only(flags) };
}

/**
 * An app's start or stop as a lifetime notice tells it; undefined when it tells neither.
 * @category App lifecycle
 */
export function lifetimeOf(notice: unknown): Lifetime | undefined {
  const members = asMembers(notice);
  if (!members) return undefined;
  const named = { appId: appIdOf(members[LIFETIME.appId]), running: members[LIFETIME.running] };
  return complete(named) ?? complete(byShape(members));
}

interface Listed {
  readonly appId: number;
  readonly name?: string;
}

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

// An entry names its app in its display name; one whose field was renamed, in its first name-like
// text.
function nameOf(entry: Members): string | undefined {
  const named = entry[LISTED.name];
  if (isText(named)) return named;
  return Object.entries(entry).find(([key, value]) => /name/i.test(key) && isText(value))?.[1] as
    | string
    | undefined;
}

function listedOf(item: unknown): Listed | undefined {
  const entry = asMembers(item);
  const appId = appIdOf(entry?.[LISTED.appId]);
  if (!entry || appId === undefined) return undefined;
  const name = nameOf(entry);
  return name === undefined ? { appId } : { appId, name };
}

function rawListOf(global: object): readonly unknown[] | undefined {
  const list = memberOf(memberOf(global, UI_STORE), RUNNING_LIST);
  return Array.isArray(list) ? list : undefined;
}

const runningListOf = (global: object): Listed[] | undefined =>
  rawListOf(global)
    ?.map(listedOf)
    .filter((entry) => entry !== undefined);

/** The app the client lists as running, when its list holds nothing else. */
export const runningAlone = (global: object): number | undefined =>
  listedOf(only(rawListOf(global) ?? []))?.appId;

function registrationOf(global: object, notice: LifecycleNotice) {
  const scripting = memberOf(global, SCRIPTING);
  for (const [owner, name] of REGISTRATIONS[notice]) {
    const holder = memberOf(scripting, owner);
    const register = memberOf(holder, name);
    if (typeof register === "function") return { holder, register };
  }
  return undefined;
}

function quietly(call: () => unknown): void {
  try {
    call();
  } catch {
    // A listener's error, or the client's as a registration is taken off, stays its own.
  }
}

// The client's registration hands back an object whose `unregister` takes it off. One that hands
// back none, or throws, leaves nothing to take off.
function register(global: object, notice: LifecycleNotice, heard: (value: unknown) => void) {
  const found = registrationOf(global, notice);
  if (!found) return undefined;
  try {
    const handle: unknown = found.register.call(found.holder, heard);
    const unregister = memberOf(handle, "unregister");
    if (typeof unregister !== "function") return undefined;
    return () => quietly(() => unregister.call(handle));
  } catch {
    return undefined;
  }
}

interface State {
  readonly deps: LifecycleDeps;
  // The notices registered for, in the order the client is asked.
  readonly notices: readonly LifecycleNotice[];
  readonly listeners: Set<Listener>;
  // The apps believed running, each with when its start was heard.
  readonly believed: Map<number, number | undefined>;
  // The apps whose stop was heard: the running list may go on naming an app past its stop.
  readonly stopped: Set<number>;
  // The names the running list gave, kept only while someone listens.
  readonly names: Map<number, string>;
  readonly registered: Map<LifecycleNotice, () => void>;
  listening: boolean;
  // The last of a sleep's two events told.
  sleep: "suspend" | "resume" | undefined;
  activity: "active" | "idle" | undefined;
  // The clocks as last read, and the last sleep they showed: when it began and when it was seen.
  last: { wall: number; awake: number };
  slept: { at: number; seen: number } | undefined;
}

function tell(state: State, event: AppLifecycleEvent): void {
  for (const listener of [...state.listeners]) quietly(() => listener(event));
}

function appEvent(state: State, kind: "app.start" | "app.stop", appId: number, exact: boolean) {
  const name = state.names.get(appId);
  const event: AppLifecycleEvent = { kind, appId, at: state.deps.wall(), exact };
  return name === undefined ? event : { ...event, name };
}

function readClocks(state: State): void {
  const now = { wall: state.deps.wall(), awake: state.deps.scope.now() };
  const ahead = now.wall - state.last.wall - (now.awake - state.last.awake);
  state.last = now;
  if (ahead >= SLEEP_MIN_MS) state.slept = { at: Math.round(now.wall - ahead), seen: now.awake };
}

// The oldest name is let go once the names pass their limit.
function keepName(names: Map<number, string>, appId: number, name: string): void {
  names.delete(appId);
  names.set(appId, name);
  const [oldest] = names.keys();
  if (names.size > NAMES_MOST && oldest !== undefined) names.delete(oldest);
}

function learnNames(state: State, list: readonly Listed[]): void {
  if (!state.listening) return;
  for (const { appId, name } of list) if (name !== undefined) keepName(state.names, appId, name);
}

// A stopped app the list no longer names is let go.
function release(state: State, list: readonly Listed[]): void {
  const listed = new Set(list.map((entry) => entry.appId));
  for (const appId of state.stopped) if (!listed.has(appId)) state.stopped.delete(appId);
}

function readList(state: State): Listed[] | undefined {
  const list = runningListOf(state.deps.global);
  if (!list) return undefined;
  learnNames(state, list);
  release(state, list);
  return list;
}

// After a wake: a start for each app the list names that was not believed running, a stop for
// each believed one it lost.
function reconcile(state: State): void {
  const list = readList(state);
  if (!list) return;
  const listed = new Set(list.map((entry) => entry.appId));
  const started = list
    .map((entry) => entry.appId)
    .filter((appId) => !state.believed.has(appId) && !state.stopped.has(appId));
  const lost = [...state.believed.keys()].filter((appId) => !listed.has(appId));
  for (const appId of started) {
    state.believed.set(appId, undefined);
    tell(state, appEvent(state, "app.start", appId, false));
  }
  for (const appId of lost) {
    state.believed.delete(appId);
    tell(state, appEvent(state, "app.stop", appId, false));
  }
}

function believe(state: State, { appId, running }: Lifetime): void {
  if (running) {
    state.believed.set(appId, state.believed.get(appId) ?? state.deps.wall());
    state.stopped.delete(appId);
  } else {
    state.believed.delete(appId);
    state.stopped.add(appId);
  }
}

function onLifetime(state: State, notice: unknown): void {
  readClocks(state);
  const read = lifetimeOf(notice);
  if (!read) return;
  const was = state.believed.has(read.appId);
  believe(state, read);
  if (was === read.running) return;
  tell(state, appEvent(state, read.running ? "app.start" : "app.stop", read.appId, true));
}

// One event a sleep, at its first notice: the client sends several as a suspend goes on.
function onSuspend(state: State): void {
  readClocks(state);
  if (state.sleep === "suspend") return;
  state.sleep = "suspend";
  state.slept = undefined;
  tell(state, { kind: "suspend", at: state.deps.wall(), exact: true });
}

const recentSleep = (state: State) =>
  state.slept !== undefined && state.last.awake - state.slept.seen <= SLEEP_CLAIM_MS
    ? state.slept
    : undefined;

// A wake with no suspend notice before it, after the clocks showed a sleep, dates that sleep.
function onResume(state: State): void {
  readClocks(state);
  const slept = recentSleep(state);
  if (state.sleep === "resume" && !slept) return;
  if (state.sleep !== "suspend" && slept)
    tell(state, { kind: "suspend", at: slept.at, exact: false });
  state.sleep = "resume";
  state.slept = undefined;
  tell(state, { kind: "resume", at: state.deps.wall(), exact: true });
  reconcile(state);
}

function onActivity(state: State, value: unknown): void {
  readClocks(state);
  const activity = typeof value === "number" ? ACTIVITY[value] : undefined;
  if (!activity || activity === state.activity) return;
  state.activity = activity;
  tell(state, { kind: activity, at: state.deps.wall(), exact: true });
}

const HEARD: Readonly<Record<LifecycleNotice, (state: State, value: unknown) => void>> = {
  lifetime: onLifetime,
  suspend: onSuspend,
  resume: onResume,
  activity: onActivity,
};

function start(state: State): void {
  state.listening = true;
  state.last = { wall: state.deps.wall(), awake: state.deps.scope.now() };
  state.slept = undefined;
  for (const { appId } of readList(state) ?? []) state.believed.set(appId, undefined);
  for (const notice of state.notices) {
    const off = register(state.deps.global, notice, (value) => HEARD[notice](state, value));
    if (off) state.registered.set(notice, off);
  }
}

function stop(state: State): void {
  for (const off of state.registered.values()) off();
  state.registered.clear();
  state.listening = false;
  state.believed.clear();
  state.stopped.clear();
  state.names.clear();
  state.sleep = undefined;
  state.activity = undefined;
}

// The client answers the activity registration with the state at once, so a listener that comes
// once it is known would never hear it: it is told from a task of its own, unless a change
// reached it first.
function greet(state: State, listener: Listener): void {
  const activity = state.activity;
  if (!activity) return;
  const at = state.deps.wall();
  state.deps.scope.later(() => {
    if (state.listeners.has(listener) && state.activity === activity)
      quietly(() => listener({ kind: activity, at, exact: true }));
  });
}

function runningOf(state: State, entry: Listed): RunningApp {
  const since = state.believed.get(entry.appId);
  return since === undefined ? entry : { ...entry, since };
}

export function lifecycleOver(deps: LifecycleDeps): AppLifecycle {
  const asked = deps.notices ?? NOTICES;
  const state: State = {
    deps,
    notices: NOTICES.filter((notice) => asked.includes(notice)),
    listeners: new Set(),
    believed: new Map(),
    stopped: new Set(),
    names: new Map(),
    registered: new Map(),
    listening: false,
    sleep: undefined,
    activity: undefined,
    last: { wall: 0, awake: 0 },
    slept: undefined,
  };
  return {
    subscribe(listener) {
      if (state.listeners.size === 0) start(state);
      greet(state, listener);
      state.listeners.add(listener);
      return () => {
        if (state.listeners.delete(listener) && state.listeners.size === 0) stop(state);
      };
    },
    running: () =>
      (readList(state) ?? [])
        .filter((entry) => !state.stopped.has(entry.appId))
        .map((entry) => runningOf(state, entry)),
    launch: (appId) => launchApp(deps.global, appId),
    report: () => ({
      notices: NOTICES.filter((notice) => registrationOf(deps.global, notice) !== undefined),
      registered: [...state.registered.keys()],
      runningList: runningListOf(deps.global) !== undefined,
      launch: offersLaunch(deps.global),
    }),
  };
}
