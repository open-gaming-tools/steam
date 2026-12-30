// Whether the user asked for less motion: in the client's own settings, or in the system's, which
// the platform tells the client's main window.
import {
  callOf,
  changesOver,
  flagOf,
  held,
  listenWith,
  madeOf,
  memberOf,
  offers,
  type Registration,
} from "./client-reads";
import { type ClientReturnDeps, followReturn } from "./client-return";
import { mainWindowOver } from "./main-window";

/**
 * Who asks for less motion now, and what tells of a change.
 * @since 0.7.0
 */
export interface ReducedMotionReport {
  /** Whether the client's own setting asks; left out when the client holds no such setting. */
  readonly client?: boolean;
  /** Whether the system's preference asks; left out when the main window does not tell it. */
  readonly system?: boolean;
  /** Whether a change of the client's setting is told by the client. */
  readonly clientNotice: boolean;
  /** Whether a change of the system's preference is told by the main window. */
  readonly systemNotice: boolean;
  /** Whether the reader listens now. */
  readonly listening: boolean;
}

/**
 * Reads whether the user asked for less motion.
 * @since 0.7.0
 */
export interface ReducedMotion {
  /**
   * True when the client's setting or the system's preference asks for less motion, false when
   * neither does, undefined when neither can be read.
   */
  reduced(): boolean | undefined;
  /**
   * Tells the answer each time it changes. The first listener registers, the last one to leave
   * takes every registration off.
   */
  subscribe(listener: (reduced: boolean | undefined) => void): () => void;
  /** Who asks now, and what the client offers. */
  report(): ReducedMotionReport;
}

/**
 * What the reader of less motion is made over.
 * @category Less motion
 */
export interface ReducedMotionDeps extends ClientReturnDeps {}

const STORE = "settingsStore";
const SETTINGS = "clientSettings";
const SETTING = "accessibility_reduce_motion";
const QUERY = "(prefers-reduced-motion: reduce)";

// The client's settings store is a MobX object, which keeps each of its members in a box of its
// own under this symbol; the box of the settings tells once they change.
const BOXES = "mobx administration";
const SETTINGS_BOX = "m_ClientSettings";

function boxOf(store: unknown): unknown {
  if (typeof store !== "object" || store === null) return undefined;
  const key = Object.getOwnPropertySymbols(store).find((one) => one.description === BOXES);
  const boxes = key && (store as Record<symbol, unknown>)[key];
  return callOf(memberOf(boxes, "values_"), "get", SETTINGS_BOX);
}

const settingOf = (global: object) =>
  flagOf(memberOf(memberOf(memberOf(global, STORE), SETTINGS), SETTING));

const preferenceOf = (global: object) =>
  callOf(mainWindowOver({ global }).view(), "matchMedia", QUERY);

function followPreference(preference: unknown, check: () => void): Registration[] {
  if (!offers(preference, "addEventListener")) return [];
  callOf(preference, "addEventListener", "change", check);
  const off = () => void callOf(preference, "removeEventListener", "change", check);
  return [{ removable: true, off }];
}

const followSetting = (global: object, check: () => void) =>
  madeOf(listenWith(boxOf(memberOf(global, STORE)), "observe_", check));

/**
 * The reader of whether the user asked for less motion, over what it is given.
 * @category Less motion
 */
export function reducedMotionOver(deps: ReducedMotionDeps): ReducedMotion {
  const { global } = deps;
  const client = () => settingOf(global);
  const system = () => flagOf(memberOf(preferenceOf(global), "matches"));
  const reduced = () => {
    const asked = [client(), system()].filter((one) => one !== undefined);
    return asked.length > 0 ? asked.includes(true) : undefined;
  };
  // The store may tell nothing of its settings, so the user's return is followed beside it.
  const changes = changesOver(reduced, [
    (check) => followSetting(global, check),
    (check) => followPreference(preferenceOf(global), check),
    (check) => followReturn(deps, check),
  ]);
  return {
    reduced,
    subscribe: (listener) => changes.subscribe(listener),
    report: () =>
      held({
        client: client(),
        system: system(),
        clientNotice: offers(boxOf(memberOf(global, STORE)), "observe_"),
        systemNotice: offers(preferenceOf(global), "addEventListener"),
        listening: changes.live(),
      }),
  };
}
