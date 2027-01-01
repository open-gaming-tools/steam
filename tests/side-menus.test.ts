import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSideMenus } from "../src/index";
import { sideMenuDocuments } from "../src/side-menus";

// A window's document the shared tree draws into, and the portal record into it.
function menuWindow(title: string) {
  const page = document.implementation.createHTMLDocument(title);
  const container = page.createElement("div");
  page.body.appendChild(container);
  const view = { innerWidth: 400, innerHeight: 300 };
  Object.defineProperty(page, "defaultView", { value: view, writable: true });
  let hidden = true;
  Object.defineProperty(page, "visibilityState", { get: () => (hidden ? "hidden" : "visible") });
  const show = (shown: boolean) => {
    hidden = !shown;
    page.dispatchEvent(new Event("visibilitychange"));
  };
  return { page, view, portal: { stateNode: { containerInfo: container } }, show };
}

// The shared document with one root whose records hold a portal into each window given.
function sharedTree(...portals: object[]) {
  const shared = document.implementation.createHTMLDocument("shared");
  const host = shared.createElement("div");
  shared.body.appendChild(host);
  const root: Record<string, unknown> = { stateNode: null };
  let last = root;
  for (const portal of portals) {
    Object.assign(portal, { return: root });
    last.sibling = portal;
    last = portal as Record<string, unknown>;
  }
  root.child = root.sibling;
  delete root.sibling;
  Object.assign(host, { _root: { containerInfo: host, current: root } });
  return shared;
}

function client(open: unknown = 0) {
  const menus = { m_eOpenSideMenu: open };
  return {
    menus,
    global: {
      SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: { m_MenuStore: menus } } },
    },
  };
}

describe("the side menus", () => {
  it("tells which side menu is open by the client's number", () => {
    const { global, menus } = client();
    const side = createSideMenus({ global, document: sharedTree() });
    expect(side.open()).toBeNull();
    menus.m_eOpenSideMenu = 1;
    expect(side.open()).toBe("main-menu");
    expect(side.shown("main-menu")).toBe(true);
    menus.m_eOpenSideMenu = 2;
    expect([side.open(), side.shown("main-menu"), side.shown("quick-access")]).toEqual([
      "quick-access",
      false,
      true,
    ]);
    menus.m_eOpenSideMenu = 9;
    expect(side.open()).toBeNull();
  });

  it("answers nothing on a client without the menu store", () => {
    const side = createSideMenus({ global: {}, document: sharedTree() });
    expect(side.open()).toBeUndefined();
    expect(side.shown("quick-access")).toBeUndefined();
    expect(side.report()).toEqual({
      store: false,
      windows: [],
      listening: false,
      opensQuickAccess: false,
    });
  });

  it("finds each menu's window by the title the client gives it", () => {
    const main = menuWindow("MainMenu_uid7");
    const quick = menuWindow("QuickAccess_uid7");
    const toasts = menuWindow("notificationtoasts_uid7");
    const root = { child: toasts.portal };
    Object.assign(toasts.portal, { return: root, sibling: quick.portal });
    Object.assign(quick.portal, { return: root });
    const other = { child: main.portal };
    Object.assign(main.portal, { return: other });
    expect([...sideMenuDocuments([root]).keys()]).toEqual(["quick-access"]);
    const both = sideMenuDocuments([root, other]);
    expect(both.get("main-menu")).toBe(main.page);
    expect(both.size).toBe(2);
  });

  it("tells each showing and hiding while someone listens, and stops after", () => {
    const main = menuWindow("MainMenu_uid7");
    const quick = menuWindow("QuickAccess_uid7");
    const { global, menus } = client();
    const side = createSideMenus({ global, document: sharedTree(main.portal, quick.portal) });
    const heard: unknown[] = [];
    const leave = side.subscribe(() => heard.push(side.open()));
    expect(side.report()).toEqual({
      store: true,
      windows: ["main-menu", "quick-access"],
      listening: true,
      opensQuickAccess: false,
    });
    menus.m_eOpenSideMenu = 2;
    quick.show(true);
    menus.m_eOpenSideMenu = 1;
    quick.show(false);
    main.show(true);
    expect(heard).toEqual(["quick-access", "main-menu", "main-menu"]);
    leave();
    main.show(false);
    expect(heard).toHaveLength(3);
    expect(side.report().listening).toBe(false);
  });

  it("listens to nothing until the first listener, and to nothing once the last leaves", () => {
    const main = menuWindow("MainMenu_uid7");
    const added = vi.spyOn(main.page, "addEventListener");
    const removed = vi.spyOn(main.page, "removeEventListener");
    const side = createSideMenus({ global: client().global, document: sharedTree(main.portal) });
    side.open();
    side.report();
    expect(added).not.toHaveBeenCalled();
    const one = side.subscribe(() => {});
    const two = side.subscribe(() => {});
    expect(added).toHaveBeenCalledTimes(1);
    one();
    expect(removed).not.toHaveBeenCalled();
    two();
    two();
    expect(removed).toHaveBeenCalledTimes(1);
  });

  it("writes nothing to the client's menu store", () => {
    const { global, menus } = client(2);
    const side = createSideMenus({ global, document: sharedTree() });
    side.open();
    side.subscribe(() => {})();
    expect(menus).toEqual({ m_eOpenSideMenu: 2 });
  });
});

describe("opening the Quick Access", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  // A client whose call opens the menu after `after` milliseconds, or at once.
  function opener(open: unknown = 0, after = 0, path = "/library/home") {
    const made = client(open);
    const show = () => void (made.menus.m_eOpenSideMenu = 2);
    const asked = vi.fn(function (this: unknown, ..._args: unknown[]) {
      expect(this).toBe(made.menus);
      if (after > 0) setTimeout(show, after);
      else show();
    });
    Object.assign(made.menus, { OpenQuickAccessMenu: asked });
    const instance = made.global.SteamUIStore.WindowStore.GamepadUIMainWindowInstance;
    Object.assign(instance, { m_history: { location: { pathname: path } } });
    const quick = menuWindow("QuickAccess_uid7");
    const side = createSideMenus({ global: made.global, document: sharedTree(quick.portal) });
    return { ...made, asked, quick, side };
  }

  it.each(["/library/home", "/a-page/of-its-own"])("opens it over the page %s", async (path) => {
    const { side, asked } = opener(0, 0, path);
    expect(side.report().opensQuickAccess).toBe(true);
    expect(await side.openQuickAccess()).toEqual({ ok: true, wasOpen: false });
    expect(asked.mock.calls).toEqual([[]]);
  });

  it("answers once it is open when the client opens it later", async () => {
    const { side, asked } = opener(0, 300);
    const first = side.openQuickAccess();
    const second = side.openQuickAccess();
    await vi.advanceTimersByTimeAsync(400);
    expect(await Promise.all([first, second])).toEqual(Array(2).fill({ ok: true, wasOpen: false }));
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it("leaves one already open as it is", async () => {
    const { side, asked } = opener(2);
    expect(await side.openQuickAccess()).toEqual({ ok: true, wasOpen: true });
    expect(asked).not.toHaveBeenCalled();
  });

  it("does not open over the main menu, nor one still closing", async () => {
    const main = opener(1);
    expect(await main.side.openQuickAccess()).toEqual({ ok: false, reason: "other-menu" });
    const closing = opener();
    closing.quick.show(true);
    expect(await closing.side.openQuickAccess()).toEqual({ ok: false, reason: "closing" });
    expect([main.asked, closing.asked].map((asked) => asked.mock.calls.length)).toEqual([0, 0]);
    closing.quick.show(false);
    expect(await closing.side.openQuickAccess()).toEqual({ ok: true, wasOpen: false });
  });

  it("opens it when the closed menu's document is visible in a window with no size", async () => {
    for (const [innerWidth, innerHeight] of [
      [0, 0],
      [1, 0],
      [1, 300],
      [400, 1],
    ]) {
      const { side, quick } = opener();
      quick.show(true);
      Object.assign(quick.view, { innerWidth, innerHeight });
      expect(await side.openQuickAccess()).toEqual({ ok: true, wasOpen: false });
    }
  });

  it("opens it when its document has no window, or cannot be read", async () => {
    const gone = opener();
    gone.quick.show(true);
    Object.assign(gone.quick.page, { defaultView: null });
    expect(await gone.side.openQuickAccess()).toEqual({ ok: true, wasOpen: false });
    const unread = opener();
    Object.defineProperty(unread.quick.view, "innerWidth", {
      get: () => {
        throw new Error("gone");
      },
    });
    expect(await unread.side.openQuickAccess()).toEqual({ ok: true, wasOpen: false });
  });

  it("says it is open when the client opens it and then throws", async () => {
    const { side, menus } = opener();
    const OpenQuickAccessMenu = () => {
      menus.m_eOpenSideMenu = 2;
      throw new Error("too late");
    };
    Object.assign(menus, { OpenQuickAccessMenu });
    expect(await side.openQuickAccess()).toEqual({ ok: true, wasOpen: false });
  });

  it("leaves no error behind when the client's answer is a promise that rejects", async () => {
    const { side, menus } = opener();
    const loose = vi.fn();
    process.on("unhandledRejection", loose);
    Object.assign(menus, { OpenQuickAccessMenu: () => Promise.reject(new Error("no")) });
    const answer = side.openQuickAccess();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await answer).toEqual({ ok: false, reason: "not-opened" });
    vi.useRealTimers();
    await new Promise((next) => setTimeout(next));
    process.off("unhandledRejection", loose);
    expect(loose).not.toHaveBeenCalled();
  });

  it("asks once, and not again for one the user closes", async () => {
    const { side, asked, menus } = opener();
    await side.openQuickAccess();
    menus.m_eOpenSideMenu = 0;
    await vi.advanceTimersByTimeAsync(5_000);
    expect([asked.mock.calls.length, side.open()]).toEqual([1, null]);
  });

  it("says when the client was asked and the menu did not open", async () => {
    const { side, asked } = opener(0, 60_000);
    const answer = side.openQuickAccess();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await answer).toEqual({ ok: false, reason: "not-opened" });
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it("answers why on a client that cannot, without throwing", async () => {
    const answerOf = (global: object) =>
      createSideMenus({ global, document: sharedTree() }).openQuickAccess();
    const OpenQuickAccessMenu = () => {
      throw new Error("not ready");
    };
    const throwing = client();
    Object.assign(throwing.menus, { OpenQuickAccessMenu });
    const unread = client("none");
    Object.assign(unread.menus, { OpenQuickAccessMenu });
    expect(
      await Promise.all([{}, client().global, unread.global, throwing.global].map(answerOf)),
    ).toEqual(
      ["no-window", "not-offered", "not-offered", "refused"].map((reason) => ({
        ok: false,
        reason,
      })),
    );
  });
});
