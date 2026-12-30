// When a menu of the client's may show or hide over a page of the main window: told by the menu
// manager provided nearest above the client's router, which is the one the page's menus open in.
import { type Registration, madeOf, memberOf, noticesOver, registerWith } from "./client-reads";
import { routerIn } from "./client-router";
import { PANEL_MENUS, isMenus } from "./quick-access";
import { contextsAboveRecord } from "./quick-access-tabs";

/**
 * What the client offers the game menu's notice now.
 * @since 0.7.0
 */
export interface GameMenuNoticeReport {
  /** Whether the main window's menu manager was found and tells its changes. */
  readonly manager: boolean;
  /** Whether the reader is registered with it now. */
  readonly listening: boolean;
}

/**
 * Tells when a game menu may have shown or hidden.
 * @since 0.7.0
 */
export interface GameMenuNotice {
  /**
   * Tells the listener as the client says its menus change and, right after that, as one is drawn
   * over a page of the main window or taken away, a game's or any other: ask the places reader to
   * read then. A menu drawn or taken away later is told with the client's next change. The first
   * listener registers with the client, the last one to leave takes that off. With no menu manager
   * in the client yet nothing is registered: subscribe again once the main window is there. Answers
   * the remover.
   */
  subscribe(listener: () => void): () => void;
  /** What the client offers now. */
  report(): GameMenuNoticeReport;
}

/**
 * What the game menu's notice is made over.
 * @category Game menu
 */
export interface GameMenuNoticeDeps {
  /** The document whose React roots hold the router. */
  readonly document: Document | null;
  /** The main window's document, whose router ranks first; undefined while there is none. */
  readonly main: () => Document | undefined;
}

function managerOf(deps: GameMenuNoticeDeps): object | undefined {
  const router = routerIn({ document: deps.document, main: deps.main() });
  const provided = router ? contextsAboveRecord(router.record) : [];
  return provided.map(({ value }) => value).find(isMenus);
}

// How long after the client's last notice a menu may still be drawn or taken out, in milliseconds.
const DRAWN_WITHIN = 1000;

const menusIn = (page: Document | undefined): readonly Element[] =>
  Array.from(page?.querySelectorAll('[role="menu"]') ?? []);

const sameMenus = (some: readonly Element[], others: readonly Element[]): boolean =>
  some.length === others.length && some.every((menu) => others.includes(menu));

// Calls `changed` at each change of the page until the time is over; answers what ends it sooner.
function followBriefly(page: Document | undefined, changed: () => void): () => void {
  const view = page?.defaultView;
  if (!page || !view) return () => {};
  const changes = new view.MutationObserver(changed);
  changes.observe(page, { childList: true, subtree: true });
  const timer = view.setTimeout(() => changes.disconnect(), DRAWN_WITHIN);
  return () => {
    view.clearTimeout(timer);
    changes.disconnect();
  };
}

// The client may say a menu shows or hides before the page has it so, or after. `noticed` tells of
// menus other than the ones told last, at once and as they are drawn; `giveUp` lets the page go.
function drawnMenus(page: () => Document | undefined, tell: () => void) {
  let told = menusIn(page());
  let giveUp = () => {};
  const compare = () => {
    const now = menusIn(page());
    if (sameMenus(told, now)) return;
    told = now;
    tell();
  };
  const noticed = () => {
    giveUp();
    giveUp = followBriefly(page(), compare);
    compare();
  };
  return { noticed, giveUp: () => giveUp() };
}

/**
 * The game menu's notice, over the documents given rather than the global ones.
 * @category Game menu
 */
export function gameMenuNoticeOver(deps: GameMenuNoticeDeps): GameMenuNotice {
  const notices = noticesOver<void>((tell): Registration[] => {
    const menus = drawnMenus(deps.main, () => tell());
    const changes = memberOf(managerOf(deps), PANEL_MENUS.changed);
    const made = madeOf(registerWith(changes, PANEL_MENUS.register, menus.noticed));
    return [...made, ...made.slice(0, 1).map(() => ({ removable: true, off: menus.giveUp }))];
  });
  return {
    subscribe: (listener) => notices.subscribe(() => listener()),
    report: () => ({ manager: managerOf(deps) !== undefined, listening: notices.live() > 0 }),
  };
}
