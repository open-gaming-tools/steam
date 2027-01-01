// Opening the client's own game menu for an app from an element of the main window, as the menu
// button of a card does: the class that draws the menu, given the app, in the menu manager that
// stands above the element. Anything in doubt is refused before the client is asked for a menu.
import { isAppId } from "./app-id";
import { drawingOf } from "./client-drawing";
import type { ClientPlaces } from "./client-places";
import { callOf, changesOver, memberOf, offers, quietly } from "./client-reads";
import type { GameMenuNotice } from "./game-menu-notice";
import { isElementNode } from "./inspect";
import { type MainWindow, mainWindowOver } from "./main-window";
import { focusNodeOf, nativeFocusOver } from "./native-focus";
import { isMenus } from "./quick-access";
import { contextsAbove } from "./quick-access-tabs";

/**
 * Why a game menu cannot be opened: `no-menu-yet`, the user has opened no game menu since the
 * client started, or none was read; `not-offered`, the client lacks something this needs;
 * `unknown-app`, the client knows no app with the id; the anchor is out of its document
 * (`detached`), out of the main window (`other-window`), not in sight (`hidden`) or without the
 * focus (`not-focused`); `side-menu-open`, the main menu or the Quick Access is open; `no-manager`,
 * nothing above the anchor opens the client's menus.
 * @since 0.8.0
 */
export type GameMenuMiss =
  | "no-menu-yet"
  | "not-offered"
  | "unknown-app"
  | "detached"
  | "other-window"
  | "side-menu-open"
  | "hidden"
  | "not-focused"
  | "no-manager";

/**
 * Why a game menu was not opened: it cannot be, and the client was asked for no menu; `refused`,
 * the client gave none, threw or hid it at once, or the React given threw.
 * @since 0.8.0
 */
export type GameMenuRefusal = GameMenuMiss | "refused";

/**
 * Whether the menu of an app can be opened now.
 * @since 0.8.0
 */
export type GameMenuCheck =
  { readonly ok: true } | { readonly ok: false; readonly reason: GameMenuMiss };

/**
 * What opening a game menu came to; `ok` says the client took the calls that show it.
 * @since 0.8.0
 */
export type GameMenuOpening =
  | {
      readonly ok: true;
      /** Closes the menu. With it closed, or another in its place, nothing happens. */
      readonly close: () => void;
    }
  | { readonly ok: false; readonly reason: GameMenuRefusal };

/**
 * Opens the client's own menu of an app's options.
 * @since 0.8.0
 */
export interface GameMenuOpener {
  /**
   * Whether menus can be opened: false until a game menu the user opened was read, and while the
   * client lacks something this needs. Draw your option only while it is true.
   */
  offered(): boolean;
  /** Whether the menu of the app can be opened from the anchor now; asks the client for no menu. */
  check(appId: number, anchor: Element): GameMenuCheck;
  /**
   * Opens the menu of the app with this id beside the anchor: the element of the main window that
   * has the focus. Call it for something the user just asked for. Never throws.
   * `onClosed` is called once, as the menu is hidden in any way; never for one that was refused.
   * Where the focus goes then is the client's choice: see that it is where you want it.
   */
  open(appId: number, anchor: Element, onClosed?: () => void): GameMenuOpening;
  /**
   * Tells the listener as `offered` changes with the first game menu. While someone listens and no
   * game menu was read yet, the places are read as the client shows one; nothing is followed
   * otherwise. Before the client has its main window there is nothing to follow, and a listener
   * from then is not told later: subscribe again once the window is there. Answers the remover.
   */
  subscribe(listener: () => void): () => void;
}

/**
 * What opening a game menu is made over.
 * @category Game menu
 */
export interface GameMenuOpenerDeps {
  /** The object the client keeps its stores on. */
  readonly global: object;
  /** The client's React, which makes the menu's element. */
  readonly react: unknown;
  /** The places reader whose game menu is opened. */
  readonly places: Pick<ClientPlaces, "gameMenu" | "read" | "subscribe">;
  /** Tells when a game menu may be showing. */
  readonly notice: Pick<GameMenuNotice, "subscribe">;
}

const INSTANCE = ["SteamUIStore", "WindowStore", "GamepadUIMainWindowInstance"];
const NAVIGATOR = "Navigator";
const STORE = "appStore";
const OVERVIEW = "GetAppOverviewByAppID";
const CREATE = "CreateContextMenuInstance";
const ON_HIDE = "SetOnHideCallback";
const SHOW = "Show";
const HIDE = "Hide";
const VISIBLE = "visible";

// What a card of the library gives its menu: the app's data of the device that has it at hand, and
// the client's number for a launch from the library.
const AS_A_CARD = { client: "mostavailable", launchSource: 1000, bInGamepadUI: true } as const;

const OK = Object.freeze({ ok: true });
const miss = <T extends GameMenuRefusal>(reason: T) => Object.freeze({ ok: false, reason });

// What the menu of any app needs of the client.
interface Client {
  readonly main: MainWindow;
  readonly view: Window;
  readonly menu: unknown;
  readonly instance: unknown;
  readonly navigator: unknown;
  readonly makeElement: (type: unknown, props: object) => unknown;
}

function windowOf(global: object): Omit<Client, "menu" | "makeElement"> | undefined {
  const main = mainWindowOver({ global });
  const view = main.view();
  const instance = INSTANCE.reduce<unknown>(memberOf, global);
  const navigator = memberOf(instance, NAVIGATOR);
  if (!view || navigator == null || main.sideMenu() === undefined) return undefined;
  return { main, view, instance, navigator };
}

function clientOf({ global, react, places }: GameMenuOpenerDeps): Client | GameMenuMiss {
  const menu = places.gameMenu?.menu;
  if (menu == null) return "no-menu-yet";
  const makeElement = drawingOf(react)?.createElement;
  const window = windowOf(global);
  if (!makeElement || !window || !offers(memberOf(global, STORE), OVERVIEW)) return "not-offered";
  return { ...window, menu, makeElement };
}

// The app's data, once it says it is that app's.
function overviewOf(global: object, appId: number): unknown {
  if (!isAppId(appId)) return undefined;
  const overview = callOf(memberOf(global, STORE), OVERVIEW, appId);
  return memberOf(overview, "appid") === appId ? overview : undefined;
}

function isInSight(element: Element, view: Window): boolean {
  const box = element.getBoundingClientRect();
  const isInside =
    box.bottom > 0 && box.right > 0 && box.top < view.innerHeight && box.left < view.innerWidth;
  const hasSize = box.width > 0 && box.height > 0;
  return isInside && hasSize && view.getComputedStyle(element).visibility === "visible";
}

// The controller is on this very element, and not on one inside it.
const hasFocus = (global: object, element: Element): boolean =>
  element.ownerDocument.activeElement === element &&
  focusNodeOf(element) !== null &&
  nativeFocusOver({ global }).holds(element);

function missOfPlace(view: Window, anchor: unknown): GameMenuMiss | undefined {
  if (!isElementNode(anchor) || !anchor.isConnected) return "detached";
  return anchor.ownerDocument === view.document ? undefined : "other-window";
}

function missOfAnchor(global: object, client: Client, anchor: Element): GameMenuMiss | undefined {
  const misplaced = missOfPlace(client.view, anchor);
  if (misplaced) return misplaced;
  if (client.main.sideMenu() !== 0) return "side-menu-open";
  if (!isInSight(anchor, client.view)) return "hidden";
  return hasFocus(global, anchor) ? undefined : "not-focused";
}

// Another manager may stand further up: the nearest is the one the client's own cards use.
const managerAbove = (anchor: Element): unknown =>
  contextsAbove(anchor)
    .map(({ value }) => value)
    .find(isMenus);

interface Target extends Client {
  readonly overview: unknown;
  readonly manager: unknown;
}

function find(deps: GameMenuOpenerDeps, appId: number, anchor: Element): Target | GameMenuMiss {
  const client = clientOf(deps);
  if (typeof client === "string") return client;
  const overview = overviewOf(deps.global, appId);
  if (!overview) return "unknown-app";
  const refused = missOfAnchor(deps.global, client, anchor);
  if (refused) return refused;
  const manager = managerAbove(anchor);
  return offers(manager, CREATE) ? { ...client, overview, manager } : "no-manager";
}

// A client that throws is one that does not offer this.
function safeFind(deps: GameMenuOpenerDeps, appId: number, anchor: Element): Target | GameMenuMiss {
  try {
    return find(deps, appId, anchor);
  } catch {
    return "not-offered";
  }
}

// The client's menu, made and not shown yet.
function made(target: Target, anchor: Element): unknown {
  const { menu, overview, instance, navigator, view, manager } = target;
  const props = { ...AS_A_CARD, overview, ownerWindow: view, navigator, instance };
  try {
    const element = target.makeElement(menu, props);
    // No position of a press: the menu opens beside the anchor.
    return callOf(manager, CREATE, element, anchor, undefined, undefined, {});
  } catch {
    return undefined;
  }
}

// Answers whether the client took the call.
function took(holder: unknown, name: string, ...args: unknown[]): boolean {
  try {
    (memberOf(holder, name) as (...given: unknown[]) => unknown).apply(holder, args);
    return true;
  } catch {
    return false;
  }
}

// Shows the menu; `onClosed` is told once, and only of a menu that opened.
function show(shown: unknown, onClosed: () => void): GameMenuOpening {
  const now = { open: false, hidden: false };
  const hidden = () => {
    now.hidden = true;
    if (!now.open) return;
    now.open = false;
    quietly(onClosed);
  };
  if (!took(shown, ON_HIDE, hidden)) return miss("refused");
  const isShown = took(shown, SHOW);
  if (!isShown) callOf(shown, HIDE);
  if (!isShown || now.hidden) return miss("refused");
  now.open = true;
  const close = () => {
    if (!now.open) return;
    callOf(shown, HIDE);
    if (memberOf(shown, VISIBLE) === false) hidden();
  };
  return Object.freeze({ ok: true, close });
}

function open(target: Target, anchor: Element, onClosed: () => void): GameMenuOpening {
  const shown = made(target, anchor);
  const isMenu = [ON_HIDE, SHOW, HIDE].every((name) => offers(shown, name));
  return isMenu ? show(shown, onClosed) : miss("refused");
}

/**
 * Opens the client's game menu, over the object and the readers given rather than the global ones.
 * @category Game menu
 */
export function gameMenuOpenerOver(deps: GameMenuOpenerDeps): GameMenuOpener {
  const { places, notice } = deps;
  const offered = () => typeof clientOf(deps) !== "string";
  // A game menu stays read, so the notice is let go once there is one.
  const follow = (check: () => void) => {
    let letGo = () => {};
    const stop = places.subscribe(() => {
      if (places.gameMenu) letGo();
      check();
    });
    if (!places.gameMenu) letGo = notice.subscribe(() => void places.read());
    const off = () => {
      letGo();
      stop();
    };
    return [{ removable: true, off }];
  };
  const changes = changesOver(offered, [follow]);
  return Object.freeze({
    offered,
    check: (appId: number, anchor: Element) => {
      const found = safeFind(deps, appId, anchor);
      return typeof found === "string" ? miss(found) : OK;
    },
    open: (appId: number, anchor: Element, onClosed: () => void = () => {}) => {
      const found = safeFind(deps, appId, anchor);
      return typeof found === "string" ? miss(found) : open(found, anchor, onClosed);
    },
    subscribe: (listener: () => void) => changes.subscribe(() => listener()),
  });
}
