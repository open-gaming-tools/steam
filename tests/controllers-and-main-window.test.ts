import { describe, expect, it } from "vitest";
import { createControllers, createMainWindow } from "../src/index";
import { focusAppRoot } from "../src/main-window";
import { throwingOn } from "./throwing";

type Listener = () => void;

function input() {
  const heard = { unbound: [] as Listener[], active: [] as Listener[] };
  let taken = 0;
  const register = (list: Listener[]) => (listener: Listener) => {
    list.push(listener);
    return { unregister: () => taken++ };
  };
  return {
    Input: {
      RegisterForUnboundControllerListChanges: register(heard.unbound),
      RegisterForActiveControllerChanges: register(heard.active),
    },
    heard,
    taken: () => taken,
  };
}

describe("the controllers reader", () => {
  it("counts the bound and unbound controllers, read anew at each ask", () => {
    const bound = [{}, {}];
    const store = { GetControllers: () => bound, GetUnboundControllers: () => new Set([{}]) };
    const controllers = createControllers({ global: { ControllerStore: store } });
    expect(controllers.counts()).toEqual({ bound: 2, unbound: 1 });
    bound.pop();
    expect(controllers.counts()).toEqual({ bound: 1, unbound: 1 });
    expect(Object.isFrozen(controllers.counts())).toBe(true);
  });

  it("leaves out the unbound ones, or answers nothing, when the client does not list them", () => {
    const fail = () => {
      throw new Error("starting");
    };
    const only = { ControllerStore: { GetControllers: () => [], GetUnboundControllers: fail } };
    expect(createControllers({ global: only }).counts()).toEqual({ bound: 0 });
    for (const store of [{}, { GetControllers: () => 2 }, { GetControllers: fail }])
      expect(createControllers({ global: { ControllerStore: store } }).counts()).toBeUndefined();
    const none = createControllers({ global: {} });
    expect(none.counts()).toBeUndefined();
    expect(none.report()).toEqual({
      store: false,
      bound: false,
      unbound: false,
      notices: 0,
      registered: 0,
    });
  });

  it("registers for both notices with the first listener and takes them off with the last", () => {
    const { Input, heard, taken } = input();
    const controllers = createControllers({ global: { SteamClient: { Input } } });
    let told = 0;
    const first = controllers.subscribe(() => told++);
    const second = controllers.subscribe(() => {});
    expect(controllers.report()).toMatchObject({ notices: 2, registered: 2 });
    heard.unbound[0]?.();
    heard.active[0]?.();
    expect(told).toBe(2);
    first();
    expect(taken()).toBe(0);
    second();
    expect(taken()).toBe(2);
    expect(controllers.report().registered).toBe(0);
  });

  it("registers what the client offers, and nothing on a client without input", () => {
    const { Input } = input();
    const one = { RegisterForActiveControllerChanges: Input.RegisterForActiveControllerChanges };
    const controllers = createControllers({ global: { SteamClient: { Input: one } } });
    controllers.subscribe(() => {});
    expect(controllers.report()).toMatchObject({ notices: 1, registered: 1 });
    const none = createControllers({ global: { SteamClient: throwingOn({}, "Input") } });
    none.subscribe(() => {})();
    expect(none.report()).toMatchObject({ notices: 0, registered: 0 });
  });
});

function mainWindow(path = "/library/home") {
  const listeners = new Set<Listener>();
  const history = {
    location: { pathname: path },
    listen(listener: Listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const instance: Record<string, unknown> = {
    BrowserWindow: window,
    m_history: history,
    m_MenuStore: { m_eOpenSideMenu: 0 },
  };
  const global = { SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: instance } } };
  return { global, instance, history, listeners };
}

describe("the main window reader", () => {
  it("gives the window, its page and the side menu open", () => {
    const { global, instance } = mainWindow();
    const main = createMainWindow({ global });
    expect(main.view()).toBe(instance.BrowserWindow);
    expect(main.path()).toBe("/library/home");
    expect(main.sideMenu()).toBe(0);
    expect(main.report()).toEqual({
      instance: true,
      view: true,
      history: true,
      menus: true,
      open: false,
      back: false,
      openWeb: false,
      closeSideMenus: false,
      focus: false,
    });
  });

  it("reads the window anew at each ask, as the client may make it again", () => {
    const first = mainWindow();
    const main = createMainWindow({ global: first.global });
    first.history.location.pathname = "/settings";
    expect(main.path()).toBe("/settings");
    first.global.SteamUIStore.WindowStore.GamepadUIMainWindowInstance = mainWindow("/").instance;
    expect(main.path()).toBe("/");
  });

  it("leaves out what is missing, of another kind or throws", () => {
    const { global, instance } = mainWindow();
    instance.BrowserWindow = { document: {} };
    instance.m_MenuStore = { m_eOpenSideMenu: "1" };
    throwingOn(instance, "m_history");
    const main = createMainWindow({ global });
    expect(main.view()).toBeUndefined();
    expect(main.path()).toBeUndefined();
    expect(main.sideMenu()).toBeUndefined();
    expect(main.report()).toMatchObject({
      instance: true,
      view: false,
      history: false,
      menus: true,
    });
  });

  it("answers nothing on a client without the window", () => {
    const main = createMainWindow({ global: {} });
    expect(main.view()).toBeUndefined();
    expect(main.path()).toBeUndefined();
    main.subscribe(() => {})();
    expect(main.report()).toEqual({
      instance: false,
      view: false,
      history: false,
      menus: false,
      open: false,
      back: false,
      openWeb: false,
      closeSideMenus: false,
      focus: false,
    });
  });

  it("listens to the history with the first listener and stops with the last", () => {
    const { global, listeners } = mainWindow();
    const main = createMainWindow({ global });
    let told = 0;
    const first = main.subscribe(() => told++);
    const second = main.subscribe(() => {});
    expect(listeners.size).toBe(1);
    for (const listener of listeners) listener();
    expect(told).toBe(1);
    first();
    expect(listeners.size).toBe(1);
    second();
    expect(listeners.size).toBe(0);
  });

  it("subscribes on a history that hands back no way to stop", () => {
    const { global, history } = mainWindow();
    let calls = 0;
    history.listen = () => {
      calls += 1;
      return undefined as unknown as () => boolean;
    };
    const window = createMainWindow({ global });
    expect(() => window.subscribe(() => {})()).not.toThrow();
    window.subscribe(() => {});
    expect(calls).toBe(1);
    expect(window.report().history).toBe(true);
  });
});

// A window and side menus that note each move the reader hands them, and the object it was on.
function moving() {
  const made = mainWindow();
  const moves: string[] = [];
  const { instance } = made;
  instance.Navigate = function (this: unknown, path: string) {
    moves.push(`push ${path} ${this === instance}`);
  };
  instance.NavigateBack = function (this: unknown) {
    moves.push(`back ${this === instance}`);
  };
  const menus = made.instance.m_MenuStore as Record<string, unknown>;
  menus.CloseSideMenus = function (this: unknown) {
    moves.push(`close ${this === menus}`);
  };
  return { ...made, moves };
}

describe("the main window's moves", () => {
  it("opens a page, goes back and closes the side menus on the window's own objects", () => {
    const { global, moves } = moving();
    const main = createMainWindow({ global });
    expect(main.open("/library/app/10")).toEqual({ ok: true });
    expect(main.back()).toEqual({ ok: true });
    expect(main.closeSideMenus()).toEqual({ ok: true });
    expect(moves).toEqual(["push /library/app/10 true", "back true", "close true"]);
    expect(main.report()).toMatchObject({ open: true, back: true, closeSideMenus: true });
  });

  it("sends nothing for a path that is no page of the client's", () => {
    const { global, moves } = moving();
    const main = createMainWindow({ global });
    for (const path of [
      "",
      "library",
      "//elsewhere/x",
      "https://example.com/",
      7 as unknown as string,
    ])
      expect(main.open(path)).toEqual({ ok: false, reason: "bad-path" });
    expect(moves).toEqual([]);
  });

  it("opens a page of Steam's sites in the window's web view, and nothing but one", () => {
    const { global, instance, moves } = moving();
    instance.NavigateToSteamWeb = function (this: unknown, address: string) {
      moves.push(`web ${address} ${this === instance}`);
    };
    const main = createMainWindow({ global });
    expect(main.openWeb("https://store.example/specials/")).toEqual({ ok: true });
    for (const address of [
      "/library",
      "http://store.example/",
      "not an address",
      7 as unknown as string,
    ])
      expect(main.openWeb(address)).toEqual({ ok: false, reason: "bad-path" });
    expect(moves).toEqual(["web https://store.example/specials/ true"]);
    expect(main.report().openWeb).toBe(true);
    delete instance.NavigateToSteamWeb;
    expect(main.openWeb("https://store.example/")).toEqual({ ok: false, reason: "not-offered" });
  });

  it("says why a move was not taken", () => {
    const { global, instance } = moving();
    const main = createMainWindow({ global });
    instance.Navigate = () => {
      throw new Error("leaving");
    };
    instance.NavigateBack = "back";
    instance.m_MenuStore = {};
    expect(main.open("/library")).toEqual({ ok: false, reason: "refused" });
    expect(main.back()).toEqual({ ok: false, reason: "not-offered" });
    expect(main.closeSideMenus()).toEqual({ ok: false, reason: "not-offered" });
    const none = createMainWindow({ global: {} });
    expect([none.open("/"), none.back(), none.closeSideMenus()]).toEqual(
      Array(3).fill({ ok: false, reason: "no-window" }),
    );
  });

  it("focuses the app's root on the window's own instance, and nothing without it", () => {
    const { global, instance, moves } = moving();
    instance.FocusApplicationRoot = function (this: unknown) {
      moves.push(`root ${this === instance}`);
    };
    focusAppRoot(global);
    expect(moves).toEqual(["root true"]);
    expect(() => focusAppRoot({})).not.toThrow();
  });

  it("moves the window the client holds at each ask", () => {
    const first = moving();
    const main = createMainWindow({ global: first.global });
    const second = moving();
    first.global.SteamUIStore.WindowStore.GamepadUIMainWindowInstance = second.instance;
    main.closeSideMenus();
    expect(first.moves).toEqual([]);
    expect(second.moves).toEqual(["close true"]);
  });
});

describe("opening an app's page", () => {
  it("shows the app's page, a shortcut's included", () => {
    const { global, moves } = moving();
    const main = createMainWindow({ global });
    expect(main.openApp(620)).toEqual({ ok: true });
    expect(main.openApp(3_000_000_001)).toEqual({ ok: true });
    expect(moves).toEqual(["push /library/app/620 true", "push /library/app/3000000001 true"]);
  });

  it("shows a collection's page, whatever its id holds", () => {
    const { global, moves } = moving();
    const main = createMainWindow({ global });
    expect(main.openCollection("favorite")).toEqual({ ok: true });
    expect(main.openCollection("uc-a/b+c=")).toEqual({ ok: true });
    expect(moves).toEqual([
      "push /library/collection/favorite true",
      "push /library/collection/uc-a%2Fb%2Bc%3D true",
    ]);
    for (const id of ["", 7 as unknown as string])
      expect(main.openCollection(id)).toEqual({ ok: false, reason: "bad-path" });
    expect(moves).toHaveLength(2);
  });

  it("sends nothing for what is no app id", () => {
    const { global, moves } = moving();
    const main = createMainWindow({ global });
    for (const id of [0, -1, 2.5, Number.NaN, "620" as unknown as number])
      expect(main.openApp(id)).toEqual({ ok: false, reason: "bad-path" });
    expect(moves).toEqual([]);
    expect(createMainWindow({ global: {} }).openApp(620)).toEqual({
      ok: false,
      reason: "no-window",
    });
  });
});

// A focusable element of the main window as the client draws one: a provider above its record
// gives the navigation node that holds it, in a tree of the client's.
function focusable(answer: unknown = true) {
  const taken: unknown[] = [];
  const tree = {
    active: false,
    BIsActive: () => tree.active,
    Activate: () => (tree.active = true),
  };
  const element = document.createElement("div");
  const node = {
    m_element: element,
    m_rgChildren: [],
    m_Tree: tree,
    BTakeFocus(by: unknown) {
      taken.push(by);
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
  const provider = {
    type: { $$typeof: Symbol.for("react.provider") },
    memoizedProps: { value: node },
    return: null,
  };
  const host = { stateNode: element, return: { type: () => null, return: provider } };
  Object.defineProperty(element, "__record", { value: host });
  document.body.append(element);
  return { element, node, tree, taken };
}

describe("moving the controller's focus", () => {
  it("moves it to the element's node and makes its tree the active one", () => {
    const { global } = mainWindow();
    Object.assign(global, { FocusNavController: {} });
    const { element, tree, taken } = focusable();
    const main = createMainWindow({ global });
    expect(main.focusOn(element)).toEqual({ ok: true });
    expect(taken).toEqual([0]);
    expect(tree.active).toBe(true);
    expect(main.report().focus).toBe(true);
    element.remove();
  });

  it("refuses an element outside the window's navigation", () => {
    const { global } = mainWindow();
    const main = createMainWindow({ global });
    const loose = document.createElement("div");
    const elsewhere = document.implementation.createHTMLDocument("x").createElement("div");
    for (const element of [loose, elsewhere, {} as Element])
      expect(main.focusOn(element)).toEqual({ ok: false, reason: "not-focusable" });
    expect(createMainWindow({ global: {} }).focusOn(loose)).toEqual({
      ok: false,
      reason: "no-window",
    });
  });

  it("says when the client turns the focus down or throws", () => {
    const { global } = mainWindow();
    const main = createMainWindow({ global });
    for (const answer of [false, new Error("refused")]) {
      const { element, tree } = focusable(answer);
      expect(main.focusOn(element)).toEqual({ ok: false, reason: "refused" });
      expect(tree.active).toBe(false);
      element.remove();
    }
  });
});
