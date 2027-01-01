// Bringing the app that is running to the front of SteamOS's game mode, as the client's own resume
// button does: the main window goes to the running app's page, and the client is told which app
// that is. The button closes no menu, so the side menu open is closed after it, as the app's item
// in the main menu does. None of the client's calls checks that the app is running, so it is
// checked right before them, with nothing awaited in between.
import { isAppId } from "./app-id";
import { callOf, listIn, memberOf, numberOf, offers, quietly, wholeListOf } from "./client-reads";
import { type MainWindow, mainWindowOver } from "./main-window";
import { type ClientScope, timerAfter } from "./scope";

/**
 * Why an app cannot be brought to the front: the caller does not say it is SteamOS's game mode
 * (`not-game-mode`); the client lacks something this needs (`not-offered`); the client does not
 * list the app as running; other apps run too; the app is a shortcut; it is closing; the client
 * gives it any other state than running (`not-ready`); or it has more than one overlay window.
 * @since 0.8.0
 */
export type AppFrontMiss =
  | "not-game-mode"
  | "not-offered"
  | "not-running"
  | "several-running"
  | "shortcut"
  | "closing"
  | "not-ready"
  | "several-windows";

/**
 * Why an app was not brought to the front: it cannot be, and the client was asked nothing;
 * `refused`, the client threw; `not-in-front`, the client was asked and the app was not in front
 * within two seconds.
 * @since 0.8.0
 */
export type AppFrontRefusal = AppFrontMiss | "refused" | "not-in-front";

/**
 * Whether an app can be brought to the front now.
 * @since 0.8.0
 */
export type AppFrontCheck =
  { readonly ok: true } | { readonly ok: false; readonly reason: AppFrontMiss };

/**
 * What bringing an app to the front came to; `ok` once the client says it is in front.
 * @since 0.8.0
 */
export type AppFrontAnswer =
  { readonly ok: true } | { readonly ok: false; readonly reason: AppFrontRefusal };

/**
 * Brings the app that is running to the front of SteamOS's game mode.
 * @since 0.8.0
 */
export interface AppFront {
  /** Whether it is game mode, as the caller says, and the client has all this needs. */
  offered(): boolean;
  /** Whether the app with this id can be brought to the front now; asks the client for nothing. */
  check(appId: number): AppFrontCheck;
  /**
   * Brings the running app with this id to the front and closes the side menu open. An app only a
   * side menu covers has the menu closed, and one in front already is left as it is. Call it for
   * something the user just asked for. Never rejects; calls made meanwhile share its answer.
   */
  bring(appId: number): Promise<AppFrontAnswer>;
}

/**
 * What bringing an app to the front is made over.
 * @category App lifecycle
 */
export interface AppFrontDeps {
  /** The object the client keeps its scripting object and its UI store on. */
  readonly global: object;
  /** Whether the device is in SteamOS's game mode, and not in VR. */
  readonly isGameMode: () => boolean;
  /** The clock the two seconds are counted by. */
  readonly scope: Pick<ClientScope, "now">;
  /** Calls `task` after `ms` milliseconds, and answers the call that cancels it; a timer if left
   *  out. */
  readonly after?: (ms: number, task: () => void) => () => void;
}

const WINDOWS = ["SteamUIStore", "WindowStore"];
const INSTANCE = "GamepadUIMainWindowInstance";
const APPS = ["SteamClient", "Apps"];
const TO_RUNNING_APP = "NavigateToRunningApp";
const SET_RUNNING_APP = "SetRunningApp";
const OVERLAYS = "GetOverlayInstances";
const RAISE = "RaiseWindowForGame";
const FOCUSED_APP = ["m_CompositionStateStore", "m_currentlyFocusedAppid", "m_currentValue"];
const STATUS = ["local_per_client_data", "display_status"];
const RUNNING_PAGE = "/apprunning";

// The client's numbers for the state of an app.
const IS_RUNNING = 4;
const IS_CLOSING = 36;

// A shortcut's id is above every id of the store's.
const STORE_ID_MOST = 2_147_483_647;

const IN_FRONT_WITHIN = 2_000;
const LOOK_AGAIN = 50;

const OK = Object.freeze({ ok: true });
const miss = <T extends AppFrontRefusal>(reason: T) => Object.freeze({ ok: false, reason });

const at = (holder: unknown, path: readonly string[]): unknown => path.reduce(memberOf, holder);

interface Client {
  readonly ui: unknown;
  readonly windows: unknown;
  readonly instance: unknown;
  readonly apps: unknown;
  readonly main: MainWindow;
}

function clientOf(global: object): Client {
  const windows = at(global, WINDOWS);
  return {
    ui: memberOf(global, "SteamUIStore"),
    windows,
    instance: memberOf(windows, INSTANCE),
    apps: at(global, APPS),
    main: mainWindowOver({ global }),
  };
}

const focusedApp = (client: Client) => numberOf(at(client.instance, FOCUSED_APP));

const runningIn = (client: Client) => listIn(memberOf(client.ui, "RunningApps"));

const hasCalls = (client: Client): boolean =>
  offers(client.instance, TO_RUNNING_APP) &&
  offers(client.ui, SET_RUNNING_APP) &&
  offers(client.windows, OVERLAYS) &&
  offers(client.apps, RAISE) &&
  client.main.report().closeSideMenus;

const hasSigns = (client: Client): boolean =>
  focusedApp(client) !== undefined &&
  client.main.path() !== undefined &&
  client.main.sideMenu() !== undefined &&
  runningIn(client) !== undefined;

const isOffered = (deps: AppFrontDeps, client: Client): boolean =>
  deps.isGameMode() === true && hasCalls(client) && hasSigns(client);

// What the client is asked with: the overview's long id goes as the client keeps it.
interface Target {
  readonly appId: number;
  readonly gameId: unknown;
  readonly overlays: readonly unknown[];
}

type Found = Target | AppFrontMiss;

function missOfStatus(overview: unknown): AppFrontMiss | undefined {
  const status = numberOf(at(overview, STATUS));
  if (status === IS_RUNNING) return undefined;
  if (status === undefined) return "not-offered";
  return status === IS_CLOSING ? "closing" : "not-ready";
}

function targetOf(client: Client, appId: number, overview: unknown): Found {
  const gameId = memberOf(overview, "gameid");
  const overlays = wholeListOf(callOf(client.windows, OVERLAYS, appId));
  if (gameId == null || !overlays) return "not-offered";
  if (overlays.length > 1) return "several-windows";
  return overlays.every((one) => offers(one, TO_RUNNING_APP))
    ? { appId, gameId, overlays }
    : "not-offered";
}

function missOfRun(running: unknown[] | undefined, appId: number): AppFrontMiss | undefined {
  if (running?.length !== 1) return "several-running";
  return appId > STORE_ID_MOST ? "shortcut" : undefined;
}

function targetIn(client: Client, appId: number): Found {
  const running = runningIn(client);
  const overview = running?.find((one) => memberOf(one, "appid") === appId);
  if (!isAppId(appId) || !overview) return "not-running";
  return missOfRun(running, appId) ?? missOfStatus(overview) ?? targetOf(client, appId, overview);
}

function find(deps: AppFrontDeps, client: Client, appId: number): Found {
  if (deps.isGameMode() !== true) return "not-game-mode";
  return isOffered(deps, client) ? targetIn(client, appId) : "not-offered";
}

// Answers whether the client took the call, which may answer with a promise.
function ask(holder: unknown, name: string, ...args: unknown[]): boolean {
  try {
    const answer = (memberOf(holder, name) as (...given: unknown[]) => unknown).apply(holder, args);
    void Promise.resolve(answer).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

// The page shows the first app of the client's list, so neither call does without the other.
const show = (client: Client, { appId, gameId, overlays }: Target): boolean =>
  ask(client.instance, TO_RUNNING_APP) &&
  ask(client.ui, SET_RUNNING_APP, appId) &&
  overlays.every((one) => ask(one, TO_RUNNING_APP) && ask(client.apps, RAISE, gameId));

const isMenuOpen = (client: Client): boolean => client.main.sideMenu() !== 0;

const isInFront = (client: Client, appId: number): boolean => focusedApp(client) === appId;

// A side menu over the running app's page is all that covers the first app of the client's list.
const isCovered = (client: Client, appId: number): boolean =>
  isMenuOpen(client) &&
  client.main.path() === RUNNING_PAGE &&
  memberOf(runningIn(client)?.[0], "appid") === appId;

function askFor(client: Client, target: Target): boolean {
  const isThere = isInFront(client, target.appId) || isCovered(client, target.appId);
  if (!isThere && !show(client, target)) return false;
  return !isMenuOpen(client) || client.main.closeSideMenus().ok;
}

// The client puts the app in front after the calls return.
async function comesToFront(
  { global, scope, after = timerAfter }: AppFrontDeps,
  appId: number,
): Promise<boolean> {
  const until = scope.now() + IN_FRONT_WITHIN;
  while (!isInFront(clientOf(global), appId)) {
    if (scope.now() >= until) return false;
    await new Promise<void>((next) => void after(LOOK_AGAIN, next));
  }
  return true;
}

async function bring(deps: AppFrontDeps, appId: number): Promise<AppFrontAnswer> {
  const client = clientOf(deps.global);
  const target = find(deps, client, appId);
  if (typeof target === "string") return miss(target);
  if (!askFor(client, target)) return miss("refused");
  return (await comesToFront(deps, appId)) ? OK : miss("not-in-front");
}

/**
 * Brings the running app to the front, over the object and scope given rather than the global ones.
 * @category App lifecycle
 */
export function appFrontOver(deps: AppFrontDeps): AppFront {
  const bringing = new Map<number, Promise<AppFrontAnswer>>();
  const isGameMode = () => {
    let isIt = false;
    quietly(() => {
      isIt = deps.isGameMode() === true;
    });
    return isIt;
  };
  const over = { ...deps, isGameMode };
  return Object.freeze({
    offered: () => isOffered(over, clientOf(deps.global)),
    check: (appId: number) => {
      const found = find(over, clientOf(deps.global), appId);
      return typeof found === "string" ? miss(found) : OK;
    },
    bring: (appId: number) => {
      const answer =
        bringing.get(appId) ?? bring(over, appId).finally(() => bringing.delete(appId));
      bringing.set(appId, answer);
      return answer;
    },
  });
}
