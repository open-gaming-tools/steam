import { describe, expect, it } from "vitest";
import { CLIENT_SCREEN_PAGES, createClientScreens } from "../src/index";

function client(options: { readonly web?: boolean; readonly addresses?: boolean } = {}) {
  const moves: unknown[] = [];
  const instance: Record<string, unknown> = {
    Navigate: (path: string) => void moves.push(["page", path]),
    NavigateBack: () => void moves.push(["back"]),
  };
  if (options.web !== false)
    instance.NavigateToSteamWeb = (address: string) => void moves.push(["web", address]);
  const urls = {
    StoreAppPage: { url: "https://store.example/app/%p1%/" },
    UserWishlist: { url: "https://community.example/id/someone/wishlist/" },
    StoreSpecials: { url: "https://store.example/specials/" },
  };
  const global = {
    SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: instance } },
    urlStore: options.addresses === false ? {} : { m_steamUrls: urls },
  };
  return { moves, screens: createClientScreens({ global }) };
}

describe("the client's screens", () => {
  it("offers every screen where the window opens pages and the store", () => {
    const { screens } = client();
    expect(screens.screens()).toEqual([
      "downloads",
      "friends",
      "screenshots",
      "storage",
      "power",
      "achievements",
      "store",
    ]);
    expect(screens.report()).toEqual({ pages: true, store: true });
  });

  it("opens each page of the main window by its path", () => {
    const { moves, screens } = client();
    for (const screen of ["downloads", "friends", "screenshots", "storage", "power"] as const)
      expect(screens.open({ screen })).toEqual({ ok: true });
    expect(screens.open({ screen: "achievements", appId: 620 })).toEqual({ ok: true });
    expect(moves).toEqual([
      ["page", "/library/downloads"],
      ["page", "/chat"],
      ["page", "/media"],
      ["page", "/settings/storage"],
      ["page", "/settings/power"],
      ["page", "/library/app/620/achievements"],
    ]);
    expect(Object.values(CLIENT_SCREEN_PAGES)).toHaveLength(5);
  });

  it("opens the store's pages in the client's web view", () => {
    const { moves, screens } = client();
    screens.open({ screen: "store", appId: 620 });
    screens.open({ screen: "store", list: "wishlist" });
    screens.open({ screen: "store", list: "specials" });
    expect(moves).toEqual([
      ["web", "https://store.example/app/620/"],
      ["web", "https://community.example/id/someone/wishlist/"],
      ["web", "https://store.example/specials/"],
    ]);
    expect(screens.addressOf({ screen: "store", list: "specials" })).toBe(
      "https://store.example/specials/",
    );
    expect(screens.addressOf({ screen: "achievements", appId: 7 })).toBe(
      "/library/app/7/achievements",
    );
  });

  it("refuses an id that is not an app's, and moves nothing", () => {
    const { moves, screens } = client();
    for (const appId of [0, -1, 1.5, Number.NaN]) {
      expect(screens.open({ screen: "achievements", appId })).toEqual({
        ok: false,
        reason: "bad-path",
      });
      expect(screens.open({ screen: "store", appId })).toEqual({ ok: false, reason: "bad-path" });
      expect(screens.addressOf({ screen: "store", appId })).toBeUndefined();
    }
    expect(moves).toEqual([]);
  });

  it("leaves the store out where the window has no web view or the client keeps no address", () => {
    for (const options of [{ web: false }, { addresses: false }]) {
      const { moves, screens } = client(options);
      expect(screens.screens()).not.toContain("store");
      expect(screens.report().store).toBe(false);
      expect(screens.open({ screen: "store", list: "wishlist" }).ok).toBe(false);
      expect(moves).toEqual([]);
    }
  });

  it("offers nothing without a main window", () => {
    const screens = createClientScreens({ global: {} });
    expect(screens.screens()).toEqual([]);
    expect(screens.open({ screen: "downloads" })).toEqual({ ok: false, reason: "no-window" });
    expect(screens.report()).toEqual({ pages: false, store: false });
  });
});
