// Starting an app as the client's own play button does: the app's game id from its overview in the
// client's app store, handed to the scripting object's launch call.
import { isAppId } from "./app-id";
import { callOf, memberOf, textOf } from "./client-reads";

/**
 * Why a launch sent nothing to the client: an id that names no app the store holds, a client
 * without the launch call, or a call that threw.
 * @since 0.4.0
 */
export type AppLaunchRefusal = "unknown-app" | "not-offered" | "refused";

/**
 * What a launch answers: whether the client took it. The client then starts the app, or shows why
 * it cannot, on its own.
 * @since 0.4.0
 */
export type AppLaunch =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: AppLaunchRefusal };

const STORE = "appStore";
const OVERVIEW = "GetAppOverviewByAppID";
const GAME_ID = "GetGameID";
const APPS = ["SteamClient", "Apps"];
const LAUNCH = "RunGame";

// No launch options, and the two values a plain start passes.
const NO_OPTIONS = "";
const LAUNCH_FIELDS = [-1, 500] as const;

const TOOK: AppLaunch = Object.freeze({ ok: true });
const refusal = (reason: AppLaunchRefusal): AppLaunch => Object.freeze({ ok: false, reason });

const appsOf = (global: object): unknown =>
  APPS.reduce<unknown>((holder, name) => memberOf(holder, name), global);

/**
 * Whether the client offers the launch call.
 * @category App lifecycle
 */
export const offersLaunch = (global: object): boolean =>
  typeof memberOf(appsOf(global), LAUNCH) === "function";

// The game id the client launches an app by: the app's id as text for its own apps, a longer one
// for a shortcut.
function gameIdOf(global: object, appId: number): string | undefined {
  const overview = callOf(memberOf(global, STORE), OVERVIEW, appId);
  return textOf(callOf(overview, GAME_ID));
}

function start(apps: unknown, gameId: string): AppLaunch {
  const method = memberOf(apps, LAUNCH);
  if (typeof method !== "function") return refusal("not-offered");
  try {
    method.call(apps, gameId, NO_OPTIONS, ...LAUNCH_FIELDS);
    return TOOK;
  } catch {
    return refusal("refused");
  }
}

/**
 * Asks the client to start the app with this id, as its play button does.
 * @category App lifecycle
 */
export function launchApp(global: object, appId: number): AppLaunch {
  const gameId = isAppId(appId) ? gameIdOf(global, appId) : undefined;
  return gameId === undefined ? refusal("unknown-app") : start(appsOf(global), gameId);
}
