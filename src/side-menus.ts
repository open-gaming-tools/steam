// Whether the client's side menus show: the main menu and the Quick Access, each a window of its
// own. Which one is open is read from the main window's menu store at each ask; the notice follows
// the visibility of the two windows' documents, which the shared tree draws into through portals,
// and only while someone listens.
import { memberOf, numberOf, quietly } from "./client-reads";
import { tell } from "./client-ui";
import { portalContainerOf } from "./portals";
import type { ClientScope } from "./scope";
import { rootContainersOf, walk } from "./tree";

/**
 * One of the client's side menus.
 * @since 0.4.0
 */
export type SideMenu = "main-menu" | "quick-access";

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
}

const INSTANCE = ["SteamUIStore", "WindowStore", "GamepadUIMainWindowInstance", "m_MenuStore"];
const OPEN = "m_eOpenSideMenu";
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
  return {
    open: () => openIn(storeOf(deps.global)),
    shown: (menu) => {
      const open = openIn(storeOf(deps.global));
      return open === undefined ? undefined : open === menu;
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
    }),
  };
}
