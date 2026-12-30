import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gameMenuNoticeOver } from "../src/game-menu-notice";
import { createGameMenu } from "../src/index";
import { clientWithRouter } from "./client-router-stand-in";
import { mountClient } from "./stand-in";

const Menus = React.createContext<object | null>(null);

// A menu manager of the client's, which hands back an object that takes a listener off.
function manager() {
  const heard = new Set<() => void>();
  return {
    heard,
    ActiveMenu: undefined,
    OnMenusChanged: {
      Register(listener: () => void) {
        heard.add(listener);
        return { Unregister: () => void heard.delete(listener) };
      },
    },
    change: () => Array.from(heard, (listener) => listener()),
  };
}

const notice = () => gameMenuNoticeOver({ document, main: () => document });

// The client draws a menu, or takes the one it drew out of the page.
async function draws(menu: Element | null): Promise<void> {
  if (menu) document.body.append(menu);
  else document.querySelector("[role=menu]")?.remove();
  await Promise.resolve();
}

// A manager provided above the client's router, with a listener of its notice.
function listened() {
  const menus = manager();
  clientWithRouter(undefined, undefined, (router) =>
    React.createElement(Menus.Provider, { value: menus }, router),
  );
  const told = vi.fn();
  return { menus, told, stop: notice().subscribe(told) };
}

function menuElement(): Element {
  const menu = document.createElement("div");
  menu.setAttribute("role", "menu");
  return menu;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  vi.useRealTimers();
  for (const menu of document.querySelectorAll("[role=menu]")) menu.remove();
});

describe("the notice of a game menu", () => {
  it("registers once with the manager nearest the router, and leaves with the last listener", async () => {
    const outer = manager();
    const inner = manager();
    clientWithRouter(undefined, undefined, (router) =>
      React.createElement(
        Menus.Provider,
        { value: outer },
        React.createElement(Menus.Provider, { value: inner }, router),
      ),
    );
    const menus = notice();
    expect(menus.report()).toEqual({ manager: true, listening: false });
    const [one, two] = [vi.fn(), vi.fn()];
    const leave = [menus.subscribe(one), menus.subscribe(two)];
    expect([outer.heard.size, inner.heard.size]).toEqual([0, 1]);
    inner.change();
    await draws(menuElement());
    inner.change();
    await draws(null);
    expect([one, two].map((told) => told.mock.calls)).toEqual([
      [[], []],
      [[], []],
    ]);
    expect(menus.report().listening).toBe(true);
    for (const stop of leave) stop();
    expect(inner.heard.size).toBe(0);
    expect(menus.report().listening).toBe(false);
  });

  it("tells once the menu is in the page, and nothing after the last listener left", async () => {
    const { menus, told, stop } = listened();
    menus.change();
    document.body.append(document.createElement("p"));
    await Promise.resolve();
    expect(told).not.toHaveBeenCalled();
    await draws(menuElement());
    expect(told).toHaveBeenCalledOnce();
    menus.change();
    stop();
    await draws(null);
    expect(told).toHaveBeenCalledOnce();
  });

  it("tells at once of a menu already in the page, and not again until another", () => {
    const { menus, told, stop } = listened();
    document.body.append(menuElement());
    menus.change();
    expect(told).toHaveBeenCalledOnce();
    menus.change();
    expect(told).toHaveBeenCalledOnce();
    stop();
  });

  it("says nothing of a menu that was there before the first listener", () => {
    document.body.append(menuElement());
    const { menus, told, stop } = listened();
    menus.change();
    expect(told).not.toHaveBeenCalled();
    stop();
  });

  it("tells of a menu drawn between two notices of one task", async () => {
    const { menus, told, stop } = listened();
    menus.change();
    document.body.append(menuElement());
    menus.change();
    await Promise.resolve();
    expect(told).toHaveBeenCalledOnce();
    stop();
  });

  it("tells of a menu that takes another's place at once", async () => {
    const { menus, told, stop } = listened();
    const first = menuElement();
    menus.change();
    await draws(first);
    menus.change();
    first.replaceWith(menuElement());
    await Promise.resolve();
    expect(told).toHaveBeenCalledTimes(2);
    stop();
  });

  it("tells both changes when the new menu is drawn before the old one leaves", async () => {
    const { menus, told, stop } = listened();
    menus.change();
    await draws(menuElement());
    menus.change();
    await draws(menuElement());
    await draws(null);
    expect(told).toHaveBeenCalledTimes(3);
    stop();
  });

  it.each([
    ["with no menu drawn", 0],
    ["once a menu was told", 1],
  ])("lets the page go a second after the client's notice, %s", async (_, drawn) => {
    const { menus, told, stop } = listened();
    const read = vi.spyOn(document, "querySelectorAll");
    menus.change();
    if (drawn > 0) await draws(menuElement());
    expect(told).toHaveBeenCalledTimes(drawn);
    vi.advanceTimersByTime(1000);
    read.mockClear();
    await draws(menuElement());
    expect(read).not.toHaveBeenCalled();
    expect(told).toHaveBeenCalledTimes(drawn);
    read.mockRestore();
    stop();
  });

  it("lets the page go with the last listener, a listener that leaves as it is told too", async () => {
    const { menus, told, stop } = listened();
    told.mockImplementation(stop);
    document.body.append(menuElement());
    const read = vi.spyOn(document, "querySelectorAll");
    menus.change();
    read.mockClear();
    await draws(menuElement());
    expect(read).not.toHaveBeenCalled();
    expect(told).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    read.mockRestore();
  });

  it("registers nothing with no manager, or one that tells no changes", () => {
    mountClient(null);
    expect(notice().report()).toEqual({ manager: false, listening: false });
    clientWithRouter(undefined, undefined, (router) =>
      React.createElement(Menus.Provider, { value: { ActiveMenu: undefined } }, router),
    );
    const menus = createGameMenu({ document, global: {} });
    const told = vi.fn();
    menus.subscribe(told)();
    expect(menus.report()).toEqual({ manager: false, listening: false });
    expect(told).not.toHaveBeenCalled();
  });
});
