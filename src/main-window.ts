// The client's main window in its gamepad interface: the window itself, the page it shows, the
// side menu open and the notice of a page change, and the window's own moves between pages,
// closing of its side menus and moving the controller's focus to one of its elements. Read anew at
// each ask, since the client may make the window again.
import { isAppId } from "./app-id";
import {
  callOf,
  listenWith,
  memberOf,
  noticesOver,
  numberOf,
  offers,
  textOf,
} from "./client-reads";
import { isElementNode, isWindowLike } from "./inspect";
import { navigationNodeOf } from "./navigation-node";

/**
 * What the client offers the main window reader now.
 * @since 0.4.0
 */
export interface MainWindowReport {
  /** Whether the client holds its main window's instance. */
  readonly instance: boolean;
  /** Whether the instance holds a window with its document. */
  readonly view: boolean;
  /** Whether the instance offers the notice of a page change. */
  readonly history: boolean;
  /** Whether the instance holds its menus' state. */
  readonly menus: boolean;
  /** Whether the window opens a page. */
  readonly open: boolean;
  /** Whether the window goes back. */
  readonly back: boolean;
  /** Whether the window shows a page of Steam's sites in its web view. @since 0.7.0 */
  readonly openWeb: boolean;
  /** Whether the window's menus close the side menus. */
  readonly closeSideMenus: boolean;
  /** Whether the client's controller focus is there to move. */
  readonly focus: boolean;
}

/**
 * Why a move sent nothing to the client: no main window, a path that is no page of it, an element
 * the controller cannot move to, or a window that does not offer the move; `refused` when the
 * client threw or turned the move down.
 * @since 0.4.0
 */
export type WindowMoveRefusal =
  | "no-window"
  | "bad-path"
  | "not-focusable"
  | "not-offered"
  | "refused";

/**
 * What a move answers: whether the client took it.
 * @since 0.4.0
 */
export type WindowMove =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: WindowMoveRefusal };

/**
 * Reads the client's main window.
 * @since 0.4.0
 */
export interface MainWindow {
  /** The main window, once it is a window with its document. */
  view(): Window | undefined;
  /** The path of the page the window shows. */
  path(): string | undefined;
  /** The client's number for the side menu open; 0 when none is. */
  sideMenu(): number | undefined;
  /**
   * Tells each time the window shows another page. The first listener listens to the window's
   * history, the last one to leave stops; a window the client makes again is heard from the next
   * first listener.
   */
  subscribe(listener: () => void): () => void;
  /**
   * Shows the page at `path`, a path of the client's own pages that starts with `/`, as the
   * window does when the client moves; `back()` shows the page before it again.
   * @since 0.4.0
   */
  open(path: string): WindowMove;
  /**
   * Shows the page of the app with this id, a shortcut included, as the library does when a game
   * is chosen.
   * @since 0.4.0
   */
  openApp(appId: number): WindowMove;
  /**
   * Shows the library's page of the collection with this id, as the collections reader gives it.
   * @since 0.7.0
   */
  openCollection(id: string): WindowMove;
  /**
   * Shows a page of Steam's sites, an `https:` address, in the client's own web view, as the
   * client opens its store; `back()` leaves it.
   * @since 0.7.0
   */
  openWeb(address: string): WindowMove;
  /**
   * Shows the page the window showed before, as the client's own back does.
   * @since 0.4.0
   */
  back(): WindowMove;
  /**
   * Closes the side menu open, the main menu or the Quick Access; with none open nothing changes.
   * @since 0.4.0
   */
  closeSideMenus(): WindowMove;
  /**
   * Moves the controller's focus to an element of the main window, or to the nearest focusable
   * element around it, from wherever it is, the Quick Access included. The element must be drawn
   * inside the client's gamepad navigation, as the client's own rows and cards are.
   * @since 0.4.0
   */
  focusOn(element: Element): WindowMove;
  /** What the client offers now. */
  report(): MainWindowReport;
}

/**
 * What the reader of the client's main window is made over.
 * @category Main window
 */
export interface MainWindowDeps {
  /** The object the client keeps its UI store on. */
  readonly global: object;
}

const INSTANCE = ["SteamUIStore", "WindowStore", "GamepadUIMainWindowInstance"];
const OPEN = "Navigate";
const BACK = "NavigateBack";
const OPEN_WEB = "NavigateToSteamWeb";
const CLOSE_MENUS = "CloseSideMenus";
const FOCUS = "FocusNavController";
const FOCUS_ROOT = "FocusApplicationRoot";
const APP_PAGE = "/library/app/";
const COLLECTION_PAGE = "/library/collection/";

// The client's number for a focus moved by the controller.
const BY_CONTROLLER = 0;

const TOOK: WindowMove = Object.freeze({ ok: true });
const refusal = (reason: WindowMoveRefusal): WindowMove => Object.freeze({ ok: false, reason });

// A move hands the client one call on the object that holds it, and says what came of it.
function moveOn(holder: unknown, name: string, ...args: unknown[]): WindowMove {
  const method = memberOf(holder, name);
  if (typeof method !== "function") return refusal("not-offered");
  try {
    method.apply(holder, args);
    return TOOK;
  } catch {
    return refusal("refused");
  }
}

const isPagePath = (path: unknown): path is string =>
  typeof path === "string" && path.startsWith("/") && !path.startsWith("//");

function isWebAddress(address: unknown): address is string {
  if (typeof address !== "string") return false;
  try {
    return new URL(address).protocol === "https:";
  } catch {
    return false;
  }
}

// The client answers false to a focus it turns down. The node's tree then becomes the active one,
// so the controller leaves the window it was in.
function focusNode(node: object): WindowMove {
  try {
    if (
      (memberOf(node, "BTakeFocus") as (by: number) => unknown).call(node, BY_CONTROLLER) === false
    )
      return refusal("refused");
  } catch {
    return refusal("refused");
  }
  const tree = memberOf(node, "m_Tree");
  if (callOf(tree, "BIsActive") === false) callOf(tree, "Activate");
  return TOOK;
}

function focusIn(view: Window | undefined, element: unknown): WindowMove {
  if (!isElementNode(element) || element.ownerDocument !== view?.document)
    return refusal("not-focusable");
  const node = navigationNodeOf(element);
  return node ? focusNode(node) : refusal("not-focusable");
}

const instanceOf = (global: object) =>
  INSTANCE.reduce<unknown>((holder, name) => memberOf(holder, name), global);

/**
 * Gives the focus back to the main window's app, as the client does once a side menu closes.
 * @category Main window
 */
export function focusAppRoot(global: object): void {
  callOf(instanceOf(global), FOCUS_ROOT);
}

function viewOf(instance: unknown): Window | undefined {
  const view = memberOf(instance, "BrowserWindow");
  return isWindowLike(view) ? (view as unknown as Window) : undefined;
}

/**
 * The reader of the client's main window, over the object given rather than the global one.
 * @category Main window
 */
export function mainWindowOver(deps: MainWindowDeps): MainWindow {
  const { global } = deps;
  const instance = () => instanceOf(global);
  const history = () => memberOf(instance(), "m_history");
  const menus = () => memberOf(instance(), "m_MenuStore");
  const onWindow = (move: () => WindowMove): WindowMove =>
    instance() === undefined ? refusal("no-window") : move();
  const notices = noticesOver<void>((tell) => {
    const made = listenWith(history(), "listen", () => tell());
    return made ? [made] : [];
  });
  return {
    view: () => viewOf(instance()),
    path: () => textOf(memberOf(memberOf(history(), "location"), "pathname")),
    sideMenu: () => numberOf(memberOf(menus(), "m_eOpenSideMenu")),
    subscribe: notices.subscribe,
    open: (path) =>
      onWindow(() => (isPagePath(path) ? moveOn(instance(), OPEN, path) : refusal("bad-path"))),
    openApp: (appId) =>
      onWindow(() =>
        isAppId(appId) ? moveOn(instance(), OPEN, `${APP_PAGE}${appId}`) : refusal("bad-path"),
      ),
    openCollection: (id) =>
      onWindow(() => {
        const name = textOf(id);
        return name
          ? moveOn(instance(), OPEN, `${COLLECTION_PAGE}${encodeURIComponent(name)}`)
          : refusal("bad-path");
      }),
    openWeb: (address) =>
      onWindow(() =>
        isWebAddress(address) ? moveOn(instance(), OPEN_WEB, address) : refusal("bad-path"),
      ),
    back: () => onWindow(() => moveOn(instance(), BACK)),
    closeSideMenus: () => onWindow(() => moveOn(menus(), CLOSE_MENUS)),
    focusOn: (element) => onWindow(() => focusIn(viewOf(instance()), element)),
    report: () => ({
      instance: instance() !== undefined,
      view: viewOf(instance()) !== undefined,
      history: offers(history(), "listen"),
      menus: menus() !== undefined,
      open: offers(instance(), OPEN),
      back: offers(instance(), BACK),
      openWeb: offers(instance(), OPEN_WEB),
      closeSideMenus: offers(menus(), CLOSE_MENUS),
      focus: memberOf(global, FOCUS) !== undefined,
    }),
  };
}
