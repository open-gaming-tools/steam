// The client's main window in its gamepad interface: the window itself, the page it shows, the
// side menu open and the notice of a page change. Read anew at each ask, since the client may make
// the window again.
import { listenWith, memberOf, noticesOver, numberOf, offers, textOf } from "./client-reads";
import { isWindowLike } from "./inspect";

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
}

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

const instanceOf = (global: object) =>
  INSTANCE.reduce<unknown>((holder, name) => memberOf(holder, name), global);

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
  const notices = noticesOver<void>((tell) => {
    const made = listenWith(history(), "listen", () => tell());
    return made ? [made] : [];
  });
  return {
    view: () => viewOf(instance()),
    path: () => textOf(memberOf(memberOf(history(), "location"), "pathname")),
    sideMenu: () => numberOf(memberOf(memberOf(instance(), "m_MenuStore"), "m_eOpenSideMenu")),
    subscribe: notices.subscribe,
    report: () => ({
      instance: instance() !== undefined,
      view: viewOf(instance()) !== undefined,
      history: offers(history(), "listen"),
      menus: memberOf(instance(), "m_MenuStore") !== undefined,
    }),
  };
}
