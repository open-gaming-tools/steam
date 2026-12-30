// A stand-in for the client's gamepad Home on its router, built from what the package reads and
// nothing of the client's: a page that leads to a column that scrolls and provides its navigation
// node, with the recent games' row in its first block and the tabs in one of no height.
import * as React from "react";
import { createRoot } from "react-dom/client";
import type { HomeSectionsDeps } from "../src/home-sections";
import { Frame, Route } from "./client-router-stand-in";
import { mountClient } from "./stand-in";

const h = React.createElement;

export const Navigation = React.createContext<object | null>(null);

interface NavigationNode {
  EnsureChildrenSorted: () => void;
  m_element: Element | null;
  m_rgChildren: NavigationNode[];
}

const Row = React.memo((_: { autoFocus: boolean; showBackground: boolean; extra?: boolean }) =>
  h("div", { role: "list" }, "games"),
);

export interface HomeShape {
  /** The client has recent games to show. */
  recents: boolean;
  /** The client draws the tabs below them. */
  tabs: boolean;
  /** The column stands for a node of the navigation. */
  navigation: boolean;
  /** The Home still loads. */
  loading: boolean;
  /** The client draws a line above the page. */
  line: boolean;
  /** The row of the recent games takes a prop more. */
  extra: boolean;
  /** Another number has the client make the recent games, and what the tabs hold, anew. */
  made: number;
}

function Column({ shape, node }: { shape: HomeShape; node: NavigationNode }) {
  const blocks = [
    h("div", { key: "gap" }),
    shape.recents &&
      h(
        "div",
        { key: `recents ${shape.made}`, id: "recents" },
        h(
          Frame,
          null,
          h(Row, {
            autoFocus: true,
            showBackground: true,
            ...(shape.extra ? { extra: true } : {}),
          }),
        ),
      ),
    shape.tabs &&
      h(
        "div",
        { key: "tabs", id: "tabs" },
        h("div", { key: shape.made }, h("div", { role: "tablist" })),
      ),
  ];
  const column = h(
    "div",
    {
      id: "column",
      style: { overflowY: "auto" },
      ref: (element: Element | null) => void (node.m_element = element),
    },
    blocks,
  );
  return shape.navigation ? h(Navigation.Provider, { value: node }, column) : column;
}

export const Moves = React.createContext("/");

class At extends React.Component<{ children?: React.ReactNode }, { at: string }> {
  state = { at: "/library" };
  render() {
    return h(Moves.Provider, { value: this.state.at }, this.props.children);
  }
}

// Draws the page at the location, in an element of its own, and keeps the one before beside it, as
// the client does for a while.
class HomeRouter extends React.Component<{ children?: unknown[] }> {
  static contextType = Moves;
  private at = "";
  private before = "";
  render() {
    const at = this.context as string;
    if (this.at !== at) [this.before, this.at] = [this.at, at];
    const routes = (this.props.children ?? []) as React.ReactElement<{ path: string }>[];
    return routes
      .filter(({ props }) => props.path === at || props.path === this.before)
      .map((route) => h("article", { key: route.key }, route));
  }
}

export interface HomeWorld {
  readonly shape: HomeShape;
  readonly node: NavigationNode;
  readonly deps: HomeSectionsDeps;
  /** Shows the page at a path, and tells the window's listeners. */
  go(path: string): Promise<void>;
  /** The client draws the Home with its shape as it is now, or mounts it anew. */
  redraw(remount?: boolean): Promise<void>;
  /** Lets time pass. */
  elapse(ms: number): Promise<void>;
  /** The window goes away, or is there again. */
  setWindow(there: boolean): Promise<void>;
  /** The client makes another window, with the same page. */
  reopen(closed?: boolean): void;
  listeners(): number;
  timers(): number;
}

export const settle = () => React.act(async () => {});

export function homeWorld(given: Partial<HomeShape> = {}): HomeWorld {
  const shape: HomeShape = {
    recents: true,
    tabs: true,
    navigation: true,
    loading: false,
    line: false,
    extra: false,
    made: 0,
    ...given,
  };
  const node: NavigationNode = {
    EnsureChildrenSorted: () => {},
    m_element: null,
    m_rgChildren: [],
  };
  const at = React.createRef<At>();
  let generation = 0;
  const Home = () =>
    shape.loading ? h("div", null, "loading") : h(Column, { shape: { ...shape }, node });
  const draw = () => {
    const routes = ["/library", "/library/home", "/settings", "/"].map((path) =>
      h(
        Route,
        { key: path, path },
        path === "/library/home"
          ? h(
              React.Fragment,
              null,
              shape.line && h("hr"),
              h("section", { key: generation }, h("div", null, h(Home))),
            )
          : h("p", null, ...Array.from({ length: 600 }, () => h("i", null, path))),
      ),
    );
    return h(At, { ref: at }, h(HomeRouter, { children: routes }));
  };
  const mounted = mountClient(draw());
  const moves = new Set<() => void>();
  const timers = new Set<{ due: number; task: () => void }>();
  let time = 0;
  let there = true;
  let shown: Window = window;
  let shows = "/library";
  const world: HomeWorld = {
    shape,
    node,
    deps: {
      react: React,
      root: createRoot,
      document,
      main: {
        view: () => (there ? shown : undefined),
        path: () => (there ? shows : undefined),
        subscribe: (listener) => {
          moves.add(listener);
          return () => void moves.delete(listener);
        },
      },
      after: (ms, task) => {
        const timer = { due: time + ms, task };
        timers.add(timer);
        return () => void timers.delete(timer);
      },
      now: () => time,
    },
    go: async (path) => {
      shows = path;
      await React.act(async () => {
        at.current?.setState({ at: path });
        for (const listener of Array.from(moves)) listener();
      });
      await settle();
    },
    redraw: async (remount = false) => {
      if (remount) generation++;
      mounted.render(draw());
      await settle();
    },
    elapse: (ms) =>
      React.act(async () => {
        time += ms;
        for (const timer of Array.from(timers).filter((one) => one.due <= time)) {
          timers.delete(timer);
          timer.task();
        }
      }),
    setWindow: (now) =>
      React.act(async () => {
        there = now;
        if (!now) shown.dispatchEvent(new Event("pagehide"));
      }),
    reopen: (closed = false) => {
      const page = new Proxy(document, {
        get: (target, name) => {
          const value = Reflect.get(target, name, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      shown = Object.assign(new EventTarget(), { document: page, closed }) as unknown as Window;
    },
    listeners: () => moves.size,
    timers: () => timers.size,
  };
  return world;
}
