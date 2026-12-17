import { describe, expect, it, vi } from "vitest";
import { createSideMenus } from "../src/index";
import { sideMenuDocuments } from "../src/side-menus";

// A window's document the shared tree draws into, and the portal record into it.
function menuWindow(title: string) {
  const page = document.implementation.createHTMLDocument(title);
  const container = page.createElement("div");
  page.body.appendChild(container);
  let hidden = true;
  Object.defineProperty(page, "visibilityState", { get: () => (hidden ? "hidden" : "visible") });
  const show = (shown: boolean) => {
    hidden = !shown;
    page.dispatchEvent(new Event("visibilitychange"));
  };
  return { page, portal: { stateNode: { containerInfo: container } }, show };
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
    expect(side.report()).toEqual({ store: false, windows: [], listening: false });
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
