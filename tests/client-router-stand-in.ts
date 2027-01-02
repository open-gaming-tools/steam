// A stand-in for the client's router and the records above it, built from what the package reads
// and nothing of the client's: a class that draws the first route whose path holds the location it
// reads from a context, under a class that draws its list of children, under a class that keeps
// the location. A move renders the router alone; drawing the app again makes every list anew.
import * as React from "react";
import type { ClientPagesDeps } from "../src/client-pages";
import { mountClient } from "./stand-in";

const h = React.createElement;

const Location = React.createContext("/");

export function Route(props: { path?: unknown; children?: React.ReactNode }) {
  return h(React.Fragment, null, props.children);
}

type RouteElement = React.ReactElement<{ path?: unknown }> | null;

// The path itself or one below it, with any text for a parameter and none for one that ends in `?`.
const patternOf = (path: string): RegExp => {
  const segments = path.replace(/\/$/, "").replace(/\/:\w+\?/g, "(?:/[^/]+)?");
  return new RegExp(`^${segments.replace(/:\w+/g, "[^/]+")}(?:/|$)`);
};

const answers = (at: string, path: unknown): boolean =>
  typeof path === "string" && patternOf(path).test(at);

// Draws the route's own element, or a copy of it with `clones`, as some routers do.
export class Router extends React.Component<{ children?: unknown[]; clones?: boolean }> {
  static contextType = Location;
  render() {
    const at = this.context as string;
    const routes = (this.props.children ?? []).flat() as RouteElement[];
    const found = routes.find(
      (route) => route && [route.props.path].flat().some((path) => answers(at, path)),
    );
    return found && this.props.clones ? React.cloneElement(found) : (found ?? null);
  }
}

export class Frame extends React.Component<{ children?: React.ReactNode }> {
  render() {
    return this.props.children;
  }
}

class History extends React.Component<{ at: string; children?: React.ReactNode }, { at: string }> {
  constructor(props: { at: string; children?: React.ReactNode }) {
    super(props);
    this.state = { at: props.at };
  }
  go(at: string) {
    this.setState({ at });
  }
  render() {
    return h(Location.Provider, { value: this.state.at }, this.props.children);
  }
}

// An element whose props can be written, as those of the client's own build.
const writable = <T extends React.ReactElement<object>>(element: T): T => ({
  ...element,
  props: { ...element.props },
});

// React as the client's own build gives it: the props of its elements can be written.
export const WRITABLE_REACT: object = {
  ...React,
  createElement: (type: React.ElementType, props: object) => writable(h(type, props)),
};

export const PATHS = ["/library/app/:appid", "/library", "/settings", "/"];

// The client's app at `at`, with a route for each path, the router's list given through its
// props so it can be written, as in the client's own builds.
export function clientWithRouter(
  at = "/library",
  paths: readonly string[] = PATHS,
  around: (app: React.ReactElement) => React.ReactElement = (app) => app,
  { clones = false, frozen = false } = {},
) {
  const history = React.createRef<History>();
  const draw = (generation = 0) => {
    const routes = paths.map((path) =>
      h(Route, { key: path, path }, `client ${path} ${generation}`),
    );
    const children = frozen ? routes : routes.map(writable);
    const frame = h(Frame, {
      children: [
        h(Router, { key: "router", clones, children }),
        h("aside", { key: "aside" }, "aside"),
      ],
    });
    return h(History, { ref: history, at }, around(frame));
  };
  const mounted = mountClient(draw());
  return {
    container: mounted.container,
    text: () => mounted.container.textContent ?? "",
    remake: (generation: number) => mounted.render(draw(generation)),
    close: () => mounted.render(null),
    go: (to: string) => React.act(() => history.current?.go(to)),
  };
}

class Remade extends React.Component<{ draw: (generation: number) => React.ReactNode }> {
  generation = 0;
  again() {
    this.generation++;
    this.forceUpdate();
  }
  render() {
    return this.props.draw(this.generation);
  }
}

// The client's app with a list of children around the router and another around that one, where
// `remakeOuter` makes the far list anew and leaves the near one as it is.
export function clientWithTwoLists() {
  const remade = React.createRef<Remade>();
  const routes = PATHS.map((path) => h(Route, { key: path, path }, `client ${path}`));
  const near = h(Frame, {
    key: "near",
    children: [h(Router, { key: "router", children: routes }), h("aside", { key: "aside" })],
  });
  const draw = (generation: number) =>
    h(Frame, { children: [near, h("footer", { key: "footer" }, `outer ${generation}`)] });
  const mounted = mountClient(
    h(Location.Provider, { value: "/library" }, h(Remade, { ref: remade, draw })),
  );
  return {
    text: () => mounted.container.textContent ?? "",
    remakeOuter: () => React.act(() => remade.current?.again()),
  };
}

// The calls a reader is made over: tasks run when the test flushes them, timers when it lets time
// pass, and followers when it says the document changed, each inside React's act.
export function harness(more: Partial<ClientPagesDeps> = {}) {
  const tasks: (() => void)[] = [];
  const timers: (() => void)[] = [];
  const followers: { changed: () => void; stopped: boolean }[] = [];
  let time = 0;
  let clock = 0;
  const deps: ClientPagesDeps = {
    react: React,
    document,
    main: () => undefined,
    moves: () => () => {},
    follow: (_document, changed) => {
      const one = { changed, stopped: false };
      followers.push(one);
      return () => {
        one.stopped = true;
      };
    },
    after: (_ms, task) => {
      timers.push(task);
      return () => {
        const at = timers.indexOf(task);
        if (at >= 0) timers.splice(at, 1);
      };
    },
    later: (task) => void tasks.push(task),
    now: () => time,
    clock: () => ++clock,
    tie: 0.5,
    ...more,
  };
  const flush = () =>
    React.act(() => {
      for (let runs = 0; tasks.length > 0 && runs < 100; runs++) tasks.shift()?.();
    });
  const act = (call: () => unknown) => {
    React.act(() => {
      call();
    });
    flush();
  };
  return {
    deps,
    flush,
    act,
    change: () =>
      act(() => {
        for (const one of followers.filter((each) => !each.stopped)) one.changed();
      }),
    elapse: (ms = 1_000) => {
      time += ms;
      act(() => {
        for (const task of timers.splice(0)) task();
      });
    },
    followed: () => followers.filter((one) => !one.stopped).length,
    timers: () => timers.length,
  };
}

// Whether a list holds the very items it held before, in their order.
export const holdsSame = (list: readonly unknown[], before: readonly unknown[]): boolean =>
  list.length === before.length && list.every((item, at) => item === before[at]);
