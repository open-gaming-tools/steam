// The client's own screens a plugin may send the user to: pages of the main window by their paths,
// and the store's pages by the addresses the client keeps for them, opened in its web view.
import { isAppId } from "./app-id";
import { clientAddressesOver } from "./client-addresses";
import { type MainWindow, type WindowMove, mainWindowOver } from "./main-window";

/**
 * A screen of the client's: its downloads, its friends, the screenshots on the device, the storage
 * and power sections of its settings, an app's achievements, and the store.
 * @since 0.7.0
 */
export type ClientScreenName =
  | "downloads"
  | "friends"
  | "screenshots"
  | "storage"
  | "power"
  | "achievements"
  | "store";

/**
 * A screen to open: one of the client's own, one app's achievements or store page, or one of the
 * store's lists.
 * @since 0.7.0
 */
export type ClientScreen =
  | { readonly screen: "downloads" | "friends" | "screenshots" | "storage" | "power" }
  | { readonly screen: "achievements"; readonly appId: number }
  | { readonly screen: "store"; readonly appId: number }
  | { readonly screen: "store"; readonly list: "wishlist" | "specials" };

/**
 * What the client offers the screens reader now.
 * @since 0.7.0
 */
export interface ClientScreensReport {
  /** Whether the main window opens its pages. */
  readonly pages: boolean;
  /** Whether the main window opens the store, and the client keeps the store's addresses. */
  readonly store: boolean;
}

/**
 * Opens the client's own screens.
 * @since 0.7.0
 */
export interface ClientScreens {
  /** The screens the client offers to open now. */
  screens(): readonly ClientScreenName[];
  /**
   * The path of the main window's page for a screen, or the store's address for one of the store;
   * undefined for a screen the client keeps no address for, or an id that is not an app's.
   */
  addressOf(screen: ClientScreen): string | undefined;
  /**
   * Shows the screen as the client's own menus do, so the client's back returns to where the user
   * was. The answer says whether the client took the move.
   */
  open(screen: ClientScreen): WindowMove;
  /** What the client offers now. */
  report(): ClientScreensReport;
}

/**
 * What the reader of the client's screens is made over.
 * @category Client screens
 */
export interface ClientScreensDeps {
  /** The object the client keeps its main window and its address store on. */
  readonly global: object;
}

/**
 * The path of each screen that is a page of the main window.
 * @category Client screens
 */
export const CLIENT_SCREEN_PAGES = Object.freeze({
  downloads: "/library/downloads",
  friends: "/chat",
  screenshots: "/media",
  storage: "/settings/storage",
  power: "/settings/power",
});

const PAGE_SCREENS = Object.keys(CLIENT_SCREEN_PAGES) as (keyof typeof CLIENT_SCREEN_PAGES)[];

// The names the client keeps the store's addresses under; an app's page holds `%p1%` for its id.
const STORE_APP = "StoreAppPage";
const STORE_LISTS = { wishlist: "UserWishlist", specials: "StoreSpecials" } as const;
const APP_MARK = "%p1%";

const NO_SCREEN: WindowMove = Object.freeze({ ok: false, reason: "bad-path" });

type Address = (name: string) => string | undefined;
type StoreScreen = Extract<ClientScreen, { readonly screen: "store" }>;
type PageScreen = Exclude<ClientScreen, StoreScreen>;

function storeAddress(screen: StoreScreen, address: Address): string | undefined {
  if ("list" in screen) return address(STORE_LISTS[screen.list]);
  if (!isAppId(screen.appId)) return undefined;
  return address(STORE_APP)?.replace(APP_MARK, String(screen.appId));
}

function pageOf(screen: PageScreen): string | undefined {
  if (screen.screen !== "achievements") return CLIENT_SCREEN_PAGES[screen.screen];
  return isAppId(screen.appId) ? `/library/app/${screen.appId}/achievements` : undefined;
}

function openIn(main: MainWindow, screen: ClientScreen, address: Address): WindowMove {
  if (screen.screen === "store") {
    const web = storeAddress(screen, address);
    return web ? main.openWeb(web) : NO_SCREEN;
  }
  const page = pageOf(screen);
  return page ? main.open(page) : NO_SCREEN;
}

/**
 * The reader of the client's screens, over the object given rather than the global one.
 * @category Client screens
 */
export function clientScreensOver(deps: ClientScreensDeps): ClientScreens {
  const main = mainWindowOver(deps);
  const addresses = clientAddressesOver(deps);
  const address: Address = (name) => addresses.address(name);
  const pages = () => main.report().open;
  const store = () => main.report().openWeb && address(STORE_APP) !== undefined;
  return {
    screens: () => {
      const offered: ClientScreenName[] = pages() ? [...PAGE_SCREENS, "achievements"] : [];
      return Object.freeze(store() ? [...offered, "store"] : offered);
    },
    addressOf: (screen) =>
      screen.screen === "store" ? storeAddress(screen, address) : pageOf(screen),
    open: (screen) => openIn(main, screen, address),
    report: () => ({ pages: pages(), store: store() }),
  };
}
