import { type AppLifecycle, type LifecycleNotice, lifecycleOver } from "./app-lifecycle";
import { type ClientPlaces, placesOver } from "./client-places";
import { type ClientSettings, settingsOver } from "./client-settings";
import { type ClientUi, type PluginRoot, readerOver } from "./client-ui";
import { type CompatibilityMark, compatibilityMarkOver } from "./compatibility-mark";
import type { OwnElement } from "./game-menu";
import { type QuickAccessSections, sectionsOver } from "./quick-access-sections";
import { contextScope, globalObject } from "./scope";

export type {
  AbsentReason,
  ClientUi,
  ClientUiMap,
  ClientUiReport,
  MemberReport,
  PluginRoot,
} from "./client-ui";
export type { ClientComponent, MemberProps } from "./member-types";
export type {
  CompatibilityMark,
  CompatibilityMarkProps,
  CompatibilityMarkReason,
  CompatibilityMarkReport,
} from "./compatibility-mark";
export type { ButtonCodes, ButtonName } from "./button-codes";
export type {
  ClientPlaces,
  ClientPlacesReport,
  GameMenu,
  PlaceName,
  PlaceReason,
  PlaceReport,
  QuickAccessBox,
  QuickAccessMeasure,
} from "./client-places";
export type {
  QuickAccessAnchor,
  QuickAccessAnchorPoint,
  QuickAccessNavigation,
  QuickAccessTabMiss,
  QuickAccessTabName,
  QuickAccessTabRows,
  QuickAccessTabs,
} from "./quick-access-tabs";
export type { QuickAccessSectionMiss, QuickAccessSections } from "./quick-access-sections";
export type { MenuList, OwnElement } from "./game-menu";
export type {
  AppLifecycle,
  AppLifecycleEvent,
  AppLifecycleKind,
  AppLifecycleReport,
  LifecycleNotice,
  RunningApp,
} from "./app-lifecycle";
export type {
  ClientSettings,
  ClientSettingsReport,
  IdleTimeouts,
  PowerSource,
  SettingsRefusal,
  SettingsWrite,
} from "./client-settings";

/** What `createClientUi` takes. */
export interface ClientUiOptions {
  /**
   * The React you draw with. It has to be the client's own, the one the client's plugins draw with:
   * with any other copy the map stays empty.
   */
  readonly react: unknown;
  /**
   * Tells the element your drawing hangs from, so your own components are never taken for the
   * client's. Without it every element counts as the client's.
   */
  readonly pluginRoot?: PluginRoot;
  /** The document of the client's shared context; the global one by default. */
  readonly document?: Document;
  /** A clock in milliseconds; `performance.now` by default. */
  readonly now?: () => number;
  /** Runs a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
}

/**
 * Makes a reader of the client's own UI components. Nothing is read until you call
 * {@link ClientUi.read}; then draw each member found in {@link ClientUi.map}, or your own piece
 * where it is absent.
 *
 * @example
 * ```tsx
 * const client = createClientUi({
 *   react: React,
 *   pluginRoot: (element) => element.hasAttribute("data-my-plugin"),
 * });
 * await client.read();
 * const Row = client.map.controls?.ToggleRow;
 * return Row ? <Row label="Enabled" checked={on} onChange={toggle} /> : <MyToggle />;
 * ```
 */
export function createClientUi(options: ClientUiOptions): ClientUi {
  return readerOver({
    react: options.react,
    scope: contextScope(options),
    pluginRoot: options.pluginRoot,
  });
}

/** What `createClientPlaces` takes; every option may be left out. */
export interface ClientPlacesOptions {
  /** The document of the client's shared context; the global one by default. */
  readonly document?: Document;
  /** A clock in milliseconds; `performance.now` by default. */
  readonly now?: () => number;
  /** Runs a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
  /** Tells the element your drawing hangs from, so nothing you draw is taken for the client's. */
  readonly pluginRoot?: PluginRoot;
  /** Tells the elements you put in a game menu's list yourself, so they are not counted. */
  readonly ownElement?: OwnElement;
}

/**
 * Makes a reader of where the client holds the Quick Access panel's window and its own tabs, and
 * the parts of its game menu. Nothing is read until you call {@link ClientPlaces.read}.
 */
export function createClientPlaces(options: ClientPlacesOptions = {}): ClientPlaces {
  return placesOver({
    scope: contextScope(options),
    pluginRoot: options.pluginRoot,
    ownElement: options.ownElement,
  });
}

/** What `createAppLifecycle` takes; every option may be left out. */
export interface AppLifecycleOptions {
  /** The object the client keeps its scripting object on; the global one by default. */
  readonly global?: object;
  /** The wall clock in milliseconds; `Date.now` by default. */
  readonly wall?: () => number;
  /** A clock in milliseconds that stops while the device sleeps; `performance.now` by default. */
  readonly now?: () => number;
  /** Runs a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
  /**
   * The notices the lifecycle registers for, all four by default. Leave `activity` out when you
   * have no use for `active` and `idle`: the client keeps one listener for the user's activity,
   * and a lifecycle without it never takes that listener from whoever holds it.
   * @since 0.2.0
   */
  readonly notices?: readonly LifecycleNotice[];
}

/**
 * Makes a reader of the apps' lifecycle: their starts and stops, the system's sleeps and wakes and
 * the user's activity. Nothing registers with the client until the first listener subscribes,
 * through {@link AppLifecycle.subscribe}.
 *
 * @example
 * ```ts
 * const lifecycle = createAppLifecycle({ notices: ["lifetime", "suspend", "resume"] });
 * const stop = lifecycle.subscribe((event) => {
 *   if (event.kind === "app.start") console.log(event.appId, event.name);
 * });
 * stop();
 * ```
 */
export function createAppLifecycle(options: AppLifecycleOptions = {}): AppLifecycle {
  return lifecycleOver({
    global: options.global ?? globalObject(),
    scope: contextScope(options),
    wall: options.wall ?? (() => Date.now()),
    notices: options.notices,
  });
}

/** What `createClientSettings` takes; every option may be left out. */
export interface ClientSettingsOptions {
  /**
   * The object the client keeps its settings store, scripting object and gamepad navigation on; the
   * global one by default.
   */
  readonly global?: object;
}

/**
 * Makes a reader of the client's idle timeouts: how long the client waits without input before its
 * own screensaver shows and before it suspends the device, plugged in and on battery. It also
 * tells whether the screensaver shows now. Nothing is read until you ask, and nothing is written
 * but what you send.
 *
 * @example
 * ```ts
 * const settings = createClientSettings();
 * const before = settings.screensaverTimeouts(); // { onPower: 300, onBattery: 120 }
 * const sent = settings.setScreensaverTimeouts({ onPower: 0, onBattery: 0 });
 * if (!sent.ok) console.log(sent.reason);
 * ```
 * @since 0.3.0
 */
export function createClientSettings(options: ClientSettingsOptions = {}): ClientSettings {
  return settingsOver({ global: options.global ?? globalObject() });
}

/** What `createQuickAccessSections` takes. */
export interface QuickAccessSectionsOptions {
  /** The places reader whose tabs place gives each anchor's point. */
  readonly places: ClientPlaces;
  /** The client's React: the nodes are drawn inside a provider of a tab's navigation. */
  readonly react: unknown;
  /** Makes a React root of the client's in an element: an object with `render` and `unmount`. */
  readonly root: (element: Element) => unknown;
}

/**
 * Places nodes of your own at the anchors of the client's Quick Access tabs: at the top of a tab's
 * rows, after its last row, or after the performance overlay's level control. A node shows only
 * while the open panel shows its tab, inside the tab's gamepad navigation, and nothing stays in the
 * client's tabs while the panel is closed. Nothing is read until the first call.
 *
 * @example
 * ```tsx
 * const sections = createQuickAccessSections({
 *   places: createClientPlaces(),
 *   react: React,
 *   root: (element) => ReactDOM.createRoot(element),
 * });
 * if (sections.offer("quick-settings", "top") === true)
 *   sections.draw("quick-settings", "top", <MyRows />);
 * sections.draw("quick-settings", "top", null);
 * ```
 * @since 0.4.0
 */
export function createQuickAccessSections(
  options: QuickAccessSectionsOptions,
): QuickAccessSections {
  return sectionsOver(options);
}

/** What `createCompatibilityMark` takes; every option may be left out. */
export interface CompatibilityMarkOptions {
  /** The document of the client's shared context; the global one by default. */
  readonly document?: Document;
  /** A clock in milliseconds; `performance.now` by default. */
  readonly now?: () => number;
  /** Runs a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
  /** Tells the element your drawing hangs from, so nothing you draw is taken for the client's. */
  readonly pluginRoot?: PluginRoot;
}

/**
 * Makes a reader of the client's own compatibility mark: the pill the client draws on a game's
 * art with the device's logo beside the verdict of how well the game runs on it. The client mounts
 * it only where it shows game art, so call {@link CompatibilityMark.read} while it does; once found
 * the component stays, and you draw it for any game with its verdict, or your own mark until then.
 *
 * @example
 * ```tsx
 * const marks = createCompatibilityMark({
 *   pluginRoot: (element) => element.hasAttribute("data-my-plugin"),
 * });
 * await marks.read();
 * const Mark = marks.component;
 * return Mark ? <Mark category={3} className="my-mark" /> : <MyMark verdict="verified" />;
 * ```
 * @since 0.4.0
 */
export function createCompatibilityMark(options: CompatibilityMarkOptions = {}): CompatibilityMark {
  return compatibilityMarkOver({ scope: contextScope(options), pluginRoot: options.pluginRoot });
}
