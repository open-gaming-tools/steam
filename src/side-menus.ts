// Whether the client's side menus show: the main menu and the Quick Access, each a window of its
// own. Which one is open is read from the main window's menu store at each ask; the notice follows
// the visibility of the two windows' documents, which the shared tree draws into through portals,
// and only while someone listens. The same store opens the Quick Access when asked.
import { memberOf, numberOf, offers, quietly } from "./client-reads";
import { tell } from "./client-ui";
import { portalContainerOf } from "./portals";
import { type ClientScope, timerAfter } from "./scope";
import { rootContainersOf, walk } from "./tree";

/**
 * One of the client's side menus.
 * @since 0.4.0
 */
export type SideMenu = "main-menu" | "quick-access";

/**
 * Why the Quick Access was not opened: no main window; a window that does not offer it; another
 * side menu open; the Quick Access still closing; `refused`, the client threw; `not-opened`, the
 * client was asked and the menu did not open within a second.
 * @since 0.8.0
 */
export type QuickAccessOpeningRefusal =
  "no-window" | "not-offered" | "other-menu" | "closing" | "refused" | "not-opened";

/**
 * What opening the Quick Access answers: open now, and whether it was before, or why not.
 * @since 0.8.0
 */
export type QuickAccessOpening =
  | { readonly ok: true; readonly wasOpen: boolean }
  | { readonly ok: false; readonly reason: QuickAccessOpeningRefusal };

/**
 * What the client offers the side menus reader now.
 * @since 0.4.0
 */
export interface SideMenusReport {
  /** Whether the client's main window holds its menu store. */
  readonly store: boolean;
  /** The side menus whose window the reader found, to follow their showing and hiding. */
  readonly windows: readonly SideMenu[];
  /** Whether the reader listens to those windows now. */
  readonly listening: boolean;
  /** Whether the menu store opens the Quick Access. @since 0.8.0 */
  readonly opensQuickAccess: boolean;
}

/**
 * Tells whether the client's main menu or its Quick Access shows.
 * @since 0.4.0
 */
export interface SideMenus {
  /** The side menu open now; null with none, undefined when the client holds no menu store. */
  open(): SideMenu | null | undefined;
  /** Whether that side menu is open now; undefined when the client holds no menu store. */
  shown(menu: SideMenu): boolean | undefined;
  /**
   * Opens the Quick Access over any page of the main window, at the tab the client chooses, and
   * answers once it is open or is not going to be; never rejects. The menu has the controller once
   * it opens, so call it for something the user just asked for. One already open is left as it is,
   * and so is the focus. The client is asked once: a menu the user closes is not opened again, nor
   * one still closing. Calls made while one is opening share its answer.
   * @since 0.8.0
   */
  openQuickAccess(): Promise<QuickAccessOpening>;
  /**
   * Tells the listener when a side menu's window shows or hides; read {@link SideMenus.open}
   * again. The first listener finds the windows and listens to them, the last one to leave stops.
   * Answers the remover.
   */
  subscribe(listener: () => void): () => void;
  /** What the client offers now. */
  report(): SideMenusReport;
}

/**
 * What the side menus reader is made over.
 * @category Side menus
 */
export interface SideMenusDeps {
  /** The object the client keeps its window store on. */
  readonly global: object;
  /** The scope whose document holds the client's roots. */
  readonly scope: ClientScope;
  /** Calls `task` after `ms` milliseconds, and answers the call that cancels it; a timer if left
   *  out. */
  readonly after?: (ms: number, task: () => void) => () => void;
}

const INSTANCE = ["SteamUIStore", "WindowStore", "GamepadUIMainWindowInstance", "m_MenuStore"];
const OPEN = "m_eOpenSideMenu";
const OPEN_QUICK_ACCESS = "OpenQuickAccessMenu";
const OPENS_WITHIN = 1_000;
const LOOK_AGAIN = 50;
// The client's numbers for its side menus.
const NUMBERS: Readonly<Record<SideMenu, number>> = { "main-menu": 1, "quick-access": 2 };
// The client names each side menu's window, and its document's title, from these.
const TITLES: Readonly<Record<SideMenu, string>> = {
  "main-menu": "MainMenu_",
  "quick-access": "QuickAccess_",
};
const MENUS = Object.keys(NUMBERS) as SideMenu[];
const MENU_RECORDS_LIMIT = 20_000;

const storeOf = (global: object) =>
  INSTANCE.reduce<unknown>((holder, name) => memberOf(holder, name), global);

function openIn(store: unknown): SideMenu | null | undefined {
  if (store === undefined) return undefined;
  const open = numberOf(memberOf(store, OPEN));
  return MENUS.find((menu) => NUMBERS[menu] === open) ?? null;
}

const menuOf = (document: Document) =>
  MENUS.find((menu) => document.title.startsWith(TITLES[menu]));

/**
 * The side menus' windows' documents the shared tree draws into through portals, by menu.
 * @category Side menus
 */
export function sideMenuDocuments(roots: readonly unknown[]): Map<SideMenu, Document> {
  const found = new Map<SideMenu, Document>();
  const visit = (record: unknown) => {
    const document = portalContainerOf(record)?.ownerDocument;
    const menu = document && menuOf(document);
    if (document && menu && !found.has(menu)) found.set(menu, document);
    return found.size === MENUS.length;
  };
  for (const root of roots) walk(root, visit, MENU_RECORDS_LIMIT);
  return found;
}

const rootsIn = (scope: ClientScope) =>
  scope.document ? rootContainersOf(scope.document).map((root) => root.record) : [];

function listenTo(documents: Map<SideMenu, Document>, changed: () => void): () => void {
  for (const document of documents.values()) document.addEventListener("visibilitychange", changed);
  return () => {
    for (const document of documents.values())
      quietly(() => document.removeEventListener("visibilitychange", changed));
  };
}

const refusal = (reason: QuickAccessOpeningRefusal): QuickAccessOpening =>
  Object.freeze({ ok: false, reason });
const opened = (wasOpen: boolean): QuickAccessOpening => Object.freeze({ ok: true, wasOpen });

const canOpen = (store: unknown): boolean =>
  numberOf(memberOf(store, OPEN)) !== undefined && offers(store, OPEN_QUICK_ACCESS);

// What answers without asking the client; undefined when it can be asked.
function answerBefore(store: unknown, isShown: () => boolean): QuickAccessOpening | undefined {
  const open = memberOf(store, OPEN);
  if (store === undefined) return refusal("no-window");
  if (open === NUMBERS["quick-access"]) return opened(true);
  if (!canOpen(store)) return refusal("not-offered");
  if (open !== 0) return refusal("other-menu");
  return isShown() ? refusal("closing") : undefined;
}

function ask(store: unknown): boolean {
  try {
    const answer = (memberOf(store, OPEN_QUICK_ACCESS) as () => unknown).call(store);
    void Promise.resolve(answer).catch(() => {});
    return true;
  } catch {
    return openIn(store) === "quick-access";
  }
}

// The client may open the menu after the call returns.
async function opens({ global, scope, after = timerAfter }: SideMenusDeps): Promise<boolean> {
  const until = scope.now() + OPENS_WITHIN;
  while (openIn(storeOf(global)) !== "quick-access") {
    if (scope.now() >= until) return false;
    await new Promise<void>((next) => void after(LOOK_AGAIN, next));
  }
  return true;
}

async function openQuickAccess(
  deps: SideMenusDeps,
  isShown: () => boolean,
): Promise<QuickAccessOpening> {
  const store = storeOf(deps.global);
  const answer = answerBefore(store, isShown);
  if (answer) return answer;
  if (!ask(store)) return refusal("refused");
  return (await opens(deps)) ? opened(false) : refusal("not-opened");
}

// The client may keep the document of a closed menu visible, in a window with no size.
function isInView(document: Document | undefined): boolean {
  try {
    const { innerWidth = 0, innerHeight = 0 } = document?.defaultView ?? {};
    return document?.visibilityState === "visible" && innerWidth > 1 && innerHeight > 1;
  } catch {
    return false;
  }
}

/**
 * The side menus reader, over the object and scope given rather than the global ones.
 * @category Side menus
 */
export function sideMenusOver(deps: SideMenusDeps): SideMenus {
  const listeners = new Set<() => void>();
  let followed: { documents: Map<SideMenu, Document>; stop: () => void } | null = null;
  const changed = () => tell(listeners);
  const leave = (listener: () => void) => {
    if (!listeners.delete(listener) || listeners.size > 0 || !followed) return;
    followed.stop();
    followed = null;
  };
  const documents = () => followed?.documents ?? sideMenuDocuments(rootsIn(deps.scope));
  // Found again each time, since the client may have made the window again.
  const isShown = () => isInView(sideMenuDocuments(rootsIn(deps.scope)).get("quick-access"));
  let opening: Promise<QuickAccessOpening> | null = null;
  return {
    open: () => openIn(storeOf(deps.global)),
    shown: (menu) => {
      const open = openIn(storeOf(deps.global));
      return open === undefined ? undefined : open === menu;
    },
    openQuickAccess: () => {
      opening ??= openQuickAccess(deps, isShown).finally(() => {
        opening = null;
      });
      return opening;
    },
    subscribe: (listener) => {
      if (!followed) {
        const found = sideMenuDocuments(rootsIn(deps.scope));
        followed = { documents: found, stop: listenTo(found, changed) };
      }
      listeners.add(listener);
      return () => leave(listener);
    },
    report: () => ({
      store: storeOf(deps.global) !== undefined,
      windows: Object.freeze([...documents().keys()]),
      listening: followed !== null && followed.documents.size > 0,
      opensQuickAccess: offers(storeOf(deps.global), OPEN_QUICK_ACCESS),
    }),
  };
}
