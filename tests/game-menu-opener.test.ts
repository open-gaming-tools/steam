import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type GameMenuOpenerDeps, gameMenuOpenerOver } from "../src/engine";
import { type GameMenuOpener, createGameMenuOpener } from "../src/index";
import { gameMenu, mountClient } from "./stand-in";
import { throwingOn } from "./throwing";

const APP = 620;
const OTHER = 400;
const SHORTCUT = 3_000_000_001;

const Menus = React.createContext<object | null>(null);

// A menu of the client's: made hidden, it tells the one function it holds as it hides.
function clientMenu() {
  let told = () => {};
  const menu = {
    visible: false,
    SetOnHideCallback: vi.fn((hidden: () => void) => {
      told = hidden;
    }),
    Show: vi.fn(() => {
      menu.visible = true;
    }),
    Hide: vi.fn(() => {
      menu.visible = false;
      told();
    }),
  };
  return menu;
}

function manager() {
  const menus: ReturnType<typeof clientMenu>[] = [];
  return {
    menus,
    ActiveMenu: undefined,
    OnMenusChanged: { Register: () => ({ Unregister: () => {} }) },
    CreateContextMenuInstance: vi.fn((..._given: unknown[]): unknown => {
      menus.push(clientMenu());
      return menus.at(-1);
    }),
  };
}

// An element the controller moves to, with its node in a ref as the client keeps it.
function Card() {
  const node = React.useRef<Record<string, unknown>>({ m_Tree: {}, m_element: null });
  const keep = (element: Element | null) => {
    node.current.m_element = element;
  };
  return React.createElement("button", { ref: keep, type: "button" });
}

const provide = (value: object, child: React.ReactNode) =>
  React.createElement(Menus.Provider, { value }, child);

function boxOn(element: Element, box: DOMRect = new DOMRect(10, 10, 100, 150)) {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(box);
}

function drawCard(menus: object): HTMLElement {
  const { container } = mountClient(provide(menus, React.createElement(Card)));
  const card = container.querySelector("button") as HTMLElement;
  boxOn(card);
  card.focus();
  return card;
}

// The places as they are before any game menu shows; `read` finds it once one `shows`.
function placesOfMenu() {
  const listeners = new Set<() => void>();
  const { AppMenu } = gameMenu();
  const state = { shows: true, reads: 0 };
  const places = {
    gameMenu: null as { menu: unknown } | null,
    read: async () => {
      state.reads++;
      if (!state.shows) return;
      places.gameMenu = { menu: AppMenu };
      for (const listener of Array.from(listeners)) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  return { AppMenu, listeners, places, state };
}

function noticeOfMenus() {
  const heard = new Set<() => void>();
  const notice = {
    subscribe: (listener: () => void) => {
      heard.add(listener);
      return () => void heard.delete(listener);
    },
  };
  return { heard, notice, tell: () => Array.from(heard, (listener) => listener()) };
}

// A client whose user opened a game menu, with the focus on a card of the main window.
function client() {
  const near = manager();
  const card = drawCard(near);
  const overviews = new Map<number, unknown>(
    [APP, OTHER, SHORTCUT].map((appid) => [appid, { appid }]),
  );
  const store = { GetAppOverviewByAppID: vi.fn((id: number) => overviews.get(id)) };
  const navigator = {};
  const side = { m_eOpenSideMenu: 0 as unknown };
  const instance: Record<string, unknown> = {
    BrowserWindow: window,
    Navigator: navigator,
    m_MenuStore: side,
  };
  const global: Record<string, unknown> = {
    appStore: store,
    SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: instance } },
  };
  const found = placesOfMenu();
  found.places.gameMenu = { menu: found.AppMenu };
  const told = noticeOfMenus();
  return { near, card, overviews, store, navigator, side, instance, global, ...found, told };
}

type Client = ReturnType<typeof client>;

const openerOf = (c: Client, react: unknown = React): GameMenuOpener =>
  gameMenuOpenerOver({
    global: c.global,
    react,
    places: c.places as unknown as GameMenuOpenerDeps["places"],
    notice: c.told.notice,
  });

// Neither question makes a menu, and nobody is told one closed.
function expectMiss(
  c: Client,
  reason: string,
  { appId = APP, anchor = c.card as Element, react = React as unknown } = {},
) {
  const opener = openerOf(c, react);
  const closed = vi.fn();
  expect(opener.check(appId, anchor)).toEqual({ ok: false, reason });
  expect(opener.open(appId, anchor, closed)).toEqual({ ok: false, reason });
  expect(c.near.CreateContextMenuInstance).not.toHaveBeenCalled();
  expect(closed).not.toHaveBeenCalled();
}

function opened(c: Client, appId = APP, closed?: () => void) {
  const opening = openerOf(c).open(appId, c.card, closed);
  if (!opening.ok) throw new Error(opening.reason);
  return opening;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("opening the menu of an app", () => {
  it("makes it in the nearest manager and then shows it", () => {
    const c = client();
    expect(openerOf(c).check(APP, c.card)).toEqual({ ok: true });
    expect(c.near.CreateContextMenuInstance).not.toHaveBeenCalled();
    opened(c);
    const [element, ...rest] = c.near.CreateContextMenuInstance.mock.calls[0] ?? [];
    expect(rest).toEqual([c.card, undefined, undefined, {}]);
    expect(c.near.CreateContextMenuInstance.mock.contexts).toEqual([c.near]);
    expect(element).toMatchObject({
      type: c.AppMenu,
      props: {
        overview: c.overviews.get(APP),
        client: "mostavailable",
        launchSource: 1000,
        bInGamepadUI: true,
        ownerWindow: window,
        navigator: c.navigator,
        instance: c.instance,
      },
    });
    const menu = c.near.menus[0];
    expect(menu?.visible).toBe(true);
    expect(menu?.Show).toHaveBeenCalledExactlyOnceWith();
    expect(menu?.Show).toHaveBeenCalledAfter(menu?.SetOnHideCallback as never);
  });

  it("gives each menu its own app alone, one after another, a shortcut's too", () => {
    const c = client();
    for (const appId of [APP, OTHER, SHORTCUT, APP]) opened(c, appId).close();
    const given = c.near.CreateContextMenuInstance.mock.calls.map(([element]) => element);
    expect(given.map((one) => (one as React.ReactElement<object>).props)).toMatchObject(
      [APP, OTHER, SHORTCUT, APP].map((appid) => ({ overview: { appid } })),
    );
  });

  it("uses the manager nearest the anchor", () => {
    const c = client();
    const inner = manager();
    const Other = React.createContext<object | null>(null);
    const near = React.createElement(Other.Provider, { value: inner }, React.createElement(Card));
    const { container } = mountClient(provide(c.near, near));
    c.card = container.querySelector("button") as HTMLElement;
    boxOn(c.card);
    c.card.focus();
    opened(c);
    expect([inner.menus.length, c.near.menus.length]).toEqual([1, 0]);
  });
});

describe("the closing of the menu", () => {
  it("is told once when the client hides it, however often it says so", () => {
    const c = client();
    const closed = vi.fn();
    const menu = opened(c, APP, closed);
    expect(closed).not.toHaveBeenCalled();
    c.near.menus[0]?.Hide();
    c.near.menus[0]?.Hide();
    menu.close();
    expect(closed).toHaveBeenCalledOnce();
    expect(c.near.menus[0]?.Hide).toHaveBeenCalledTimes(2);
  });

  it("is told once when asked for, whether or not the client says so", () => {
    for (const silent of [false, true]) {
      const c = client();
      const closed = vi.fn();
      const { close } = opened(c, APP, closed);
      const menu = c.near.menus[0];
      if (silent)
        menu?.Hide.mockImplementation(() => {
          menu.visible = false;
        });
      close();
      close();
      expect(closed).toHaveBeenCalledOnce();
      expect(menu?.Hide).toHaveBeenCalledOnce();
    }
  });

  it("is not told while the client keeps the menu, and can be asked for again", () => {
    const c = client();
    const closed = vi.fn();
    const { close } = opened(c, APP, closed);
    c.near.menus[0]?.Hide.mockImplementationOnce(() => {
      throw new Error("not now");
    });
    close();
    expect(closed).not.toHaveBeenCalled();
    close();
    expect(closed).toHaveBeenCalledOnce();
  });

  it("keeps the error of the function told to itself, and needs none", () => {
    const c = client();
    const throws = () => {
      throw new Error("mine");
    };
    expect(() => opened(c, APP, throws).close()).not.toThrow();
    expect(() => opened(c).close()).not.toThrow();
  });
});

describe("an app in doubt", () => {
  it.each([7, 0, -1, 1.5, Number.NaN, "620" as never])("is refused: %s", (appId) => {
    expectMiss(client(), "unknown-app", { appId });
  });

  it("is refused when the client gives another app's data, or none", () => {
    const c = client();
    for (const given of [{ appid: OTHER }, {}, null]) {
      c.overviews.set(APP, given);
      expectMiss(c, "unknown-app");
    }
  });
});

describe("an anchor that will not do", () => {
  it("is refused out of its document, or when it is no element", () => {
    const c = client();
    expectMiss(c, "detached", { anchor: document.createElement("button") });
    expectMiss(c, "detached", { anchor: null as never });
    c.card.parentElement?.remove();
    expectMiss(c, "detached");
  });

  it("is refused in another window, as the Quick Access is", () => {
    const c = client();
    const frame = document.body.appendChild(document.createElement("iframe"));
    const page = frame.contentDocument as Document;
    const anchor = page.body.appendChild(page.createElement("button"));
    anchor.focus();
    expectMiss(c, "other-window", { anchor });
    c.side.m_eOpenSideMenu = 2;
    expectMiss(c, "other-window", { anchor });
  });

  it.each([1, 2])("is refused with the side menu %i open", (menu) => {
    const c = client();
    c.side.m_eOpenSideMenu = menu;
    expectMiss(c, "side-menu-open");
  });

  it.each([
    ["with no size", new DOMRect(10, 10, 0, 0)],
    ["above the window", new DOMRect(10, -200, 100, 150)],
    ["below it", new DOMRect(10, 5000, 100, 150)],
    ["at its left", new DOMRect(-200, 10, 100, 150)],
    ["at its right", new DOMRect(5000, 10, 100, 150)],
  ])("is refused %s", (_, box) => {
    const c = client();
    boxOn(c.card, box);
    expectMiss(c, "hidden");
  });

  it("is refused when its style hides it", () => {
    const c = client();
    c.card.style.visibility = "hidden";
    expectMiss(c, "hidden");
  });

  it("is refused without the focus, or with it on an element inside", () => {
    const c = client();
    const inside = c.card.appendChild(document.createElement("a"));
    inside.tabIndex = 0;
    inside.focus();
    expectMiss(c, "not-focused");
    c.card.focus();
    c.card.blur();
    expectMiss(c, "not-focused");
  });

  it("is refused when the controller has no node for it", () => {
    const c = client();
    const { container } = mountClient(provide(c.near, React.createElement("a", { href: "#" })));
    const anchor = container.querySelector("a") as HTMLElement;
    boxOn(anchor);
    anchor.focus();
    expectMiss(c, "not-focused", { anchor });
  });

  it("is refused with no manager above it, or one that makes no menu", () => {
    const c = client();
    c.card = drawCard({});
    expectMiss(c, "no-manager");
    c.card = drawCard({ ...manager(), CreateContextMenuInstance: undefined });
    expectMiss(c, "no-manager");
  });
});

const MISSING: [string, (c: Client) => void][] = [
  ["the main window", (c) => (c.instance.BrowserWindow = undefined)],
  ["the window's navigator", (c) => (c.instance.Navigator = undefined)],
  ["the window's menus", (c) => (c.instance.m_MenuStore = undefined)],
  ["the number of the side menu", (c) => (c.side.m_eOpenSideMenu = undefined)],
  ["the stores of its interface", (c) => (c.global.SteamUIStore = undefined)],
  ["the app store", (c) => (c.global.appStore = undefined)],
  ["the app's data", (c) => (c.global.appStore = {})],
  ["a store that can be read", (c) => (c.global.SteamUIStore = throwingOn({}, "WindowStore"))],
];

describe("a client without a part", () => {
  it.each(MISSING)("offers nothing without %s", (_, drop) => {
    const c = client();
    expect(openerOf(c).offered()).toBe(true);
    drop(c);
    expect(openerOf(c).offered()).toBe(false);
    expectMiss(c, "not-offered");
  });

  it.each([undefined, {}])("offers nothing with no React to draw with", (react) => {
    const c = client();
    expectMiss(c, "not-offered", { react: react ?? null });
  });

  it("offers nothing when reading the anchor throws", () => {
    const c = client();
    vi.spyOn(c.card, "getBoundingClientRect").mockImplementation(() => {
      throw new Error("gone");
    });
    expectMiss(c, "not-offered");
  });

  const refusals: [string, unknown][] = [
    ["nothing", undefined],
    ["a menu that does not show", { ...clientMenu(), Show: undefined }],
    ["a menu that does not hide", { ...clientMenu(), Hide: undefined }],
    ["a menu that does not tell", { ...clientMenu(), SetOnHideCallback: undefined }],
  ];
  it.each(refusals)("refuses when the manager gives %s", (_, menu) => {
    const c = client();
    c.near.CreateContextMenuInstance.mockReturnValue(menu);
    expect(openerOf(c).open(APP, c.card)).toEqual({ ok: false, reason: "refused" });
  });

  it("refuses when the manager throws", () => {
    const c = client();
    c.near.CreateContextMenuInstance.mockImplementation(() => {
      throw new Error("not now");
    });
    expect(openerOf(c).open(APP, c.card)).toEqual({ ok: false, reason: "refused" });
  });

  it("refuses when the React given throws", () => {
    const c = client();
    const createElement = () => {
      throw new Error("mine");
    };
    const opener = openerOf(c, { ...React, createElement });
    const closed = vi.fn();
    expect(opener.check(APP, c.card)).toEqual({ ok: true });
    expect(opener.open(APP, c.card, closed)).toEqual({ ok: false, reason: "refused" });
    expect(c.near.CreateContextMenuInstance).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });

  const fail = () => {
    throw new Error("not now");
  };
  it.each([
    ["showing throws, and hides it", { Show: fail }, 1],
    ["telling throws, and shows nothing", { SetOnHideCallback: fail }, 0],
  ])("refuses when %s", (_, broken, hides) => {
    const c = client();
    const menu = { ...clientMenu(), ...broken };
    c.near.CreateContextMenuInstance.mockReturnValue(menu);
    const closed = vi.fn();
    expect(openerOf(c).open(APP, c.card, closed)).toEqual({ ok: false, reason: "refused" });
    expect(menu.Hide).toHaveBeenCalledTimes(hides);
    expect(closed).not.toHaveBeenCalled();
  });

  it("refuses a menu the client hides as it shows", () => {
    const c = client();
    const menu = clientMenu();
    menu.Show.mockImplementation(() => menu.Hide());
    c.near.CreateContextMenuInstance.mockReturnValue(menu);
    const closed = vi.fn();
    expect(openerOf(c).open(APP, c.card, closed)).toEqual({ ok: false, reason: "refused" });
    expect(closed).not.toHaveBeenCalled();
  });
});

describe("what is offered before and after the first game menu", () => {
  const before = () => {
    const c = client();
    c.places.gameMenu = null;
    return c;
  };

  it("is nothing until the user opened one", () => {
    const c = before();
    expect(openerOf(c).offered()).toBe(false);
    expectMiss(c, "no-menu-yet");
    expect([c.state.reads, c.listeners.size, c.told.heard.size]).toEqual([0, 0, 0]);
  });

  it("is told once, and the menus are followed only until then", async () => {
    const c = before();
    const opener = openerOf(c);
    const changed = vi.fn(() => expect(opener.offered()).toBe(true));
    const stop = opener.subscribe(changed);
    expect([c.state.reads, c.told.heard.size]).toEqual([0, 1]);
    c.state.shows = false;
    c.told.tell();
    await Promise.resolve();
    expect([c.state.reads, c.told.heard.size, changed.mock.calls.length]).toEqual([1, 1, 0]);
    c.state.shows = true;
    c.told.tell();
    await Promise.resolve();
    expect([c.state.reads, c.told.heard.size]).toEqual([2, 0]);
    expect(changed).toHaveBeenCalledExactlyOnceWith();
    stop();
    expect(c.listeners.size).toBe(0);
  });

  it("is followed by nothing once the last listener left", () => {
    const c = before();
    const opener = openerOf(c);
    const leave = [opener.subscribe(() => {}), opener.subscribe(() => {})];
    expect([c.listeners.size, c.told.heard.size]).toEqual([1, 1]);
    for (const stop of leave) stop();
    expect([c.listeners.size, c.told.heard.size]).toEqual([0, 0]);
  });

  it("follows no menus when one was read already", () => {
    const c = client();
    const stop = openerOf(c).subscribe(() => {});
    expect(c.told.heard.size).toBe(0);
    stop();
  });
});

describe("the opener made from the package", () => {
  it("opens from the places, the React and the object given", () => {
    const c = client();
    const opener = createGameMenuOpener({
      global: c.global,
      places: c.places as never,
      react: React,
    });
    opener.subscribe(() => {})();
    expect(opener.offered()).toBe(true);
    expect(opener.open(APP, c.card).ok).toBe(true);
    expect(c.near.menus).toHaveLength(1);
  });
});
