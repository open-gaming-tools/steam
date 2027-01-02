import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { clientMountsOver } from "../src/client-mounts";
import {
  type ClientPage,
  type ClientPageFrame,
  type ClientPagesDeps,
  clashes,
  clientPagesOver,
  isClientPath,
} from "../src/client-pages";
import { pathsOf, routerIn, slotsOf } from "../src/client-router";
import { createClientPages, ignoreStrayPress } from "../src/index";
import { WRITABLE_REACT, clientWithRouter, harness, holdsSame } from "./client-router-stand-in";
import { mountClient } from "./stand-in";

const h = React.createElement;

const Mine = () => h("b", null, "my page");
const Theirs = () => h("b", null, "their page");
function Boom(): never {
  throw new Error("boom");
}

// The router's list as the client's tree holds it now.
const listNow = () => routerIn({ document, main: undefined })?.list ?? [];

const prefixed =
  (text: string): ClientPageFrame =>
  (page) =>
    h(React.Fragment, null, text, page as string);

const quietErrors = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("the paths a page takes", () => {
  it("starts with one / and holds no space, ? or #", () => {
    for (const path of ["/", "/mine", "/mine/", "/my-plugin/page", "/library/:id"])
      expect(isClientPath(path), path).toBe(true);
    for (const path of ["", "mine", "//mine", "/mine//page", "/a b", "/mine?x", "/mine#x", 7])
      expect(isClientPath(path), String(path)).toBe(false);
  });

  it("clashes with a route whose path holds it, whole or at its start", () => {
    expect(clashes("/library", "/library")).toBe(true);
    expect(clashes("/LIBRARY", "/library")).toBe(true);
    expect(clashes("/library/app", "/library/app/:appid")).toBe(true);
    expect(clashes("/library/app/mine", "/library/app/:appid")).toBe(true);
    expect(clashes("/", "/settings")).toBe(true);
    expect(clashes("/settings/mine", "/settings")).toBe(false);
    expect(clashes("/mine", "/")).toBe(false);
    expect(clashes("/mine", "/library")).toBe(false);
  });
});

describe("pages of your own on the client's router", () => {
  it("adds a page at a path the client does not have, drawn at once", () => {
    const client = clientWithRouter("/mine");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    expect(client.text()).toContain("client / 0");
    let page: ClientPage | undefined;
    made.act(() => {
      page = pages.page("/mine", Mine);
    });
    expect(page?.state()).toBe("added");
    expect(page?.path).toBe("/mine");
    expect(client.text()).toContain("my page");
    expect(client.text()).not.toContain("client / 0");
    expect(pages.report()).toEqual({ router: true, pages: [{ path: "/mine", state: "added" }] });
  });

  it("is shown once the main window moves to it", () => {
    const client = clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    made.act(() => pages.page("/mine", Mine));
    expect(client.text()).toContain("client /library 0");
    client.go("/mine");
    expect(client.text()).toContain("my page");
    client.go("/settings");
    expect(client.text()).toContain("client /settings 0");
  });

  it("answers taken for a path the client has and bad-path for one it cannot hold", () => {
    clientWithRouter();
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const paths = ["/library", "/library/app", "/LIBRARY", "/settings/mine", "library", "//x", ""];
    let states: string[] = [];
    made.act(() => {
      states = paths.map((path) => pages.page(path, Mine).state());
    });
    expect(states).toEqual(["taken", "taken", "taken", "added", ...Array(3).fill("bad-path")]);
  });

  it("lets a page below another answer its own path, whichever came first", () => {
    const client = clientWithRouter("/mine/deeper");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const Deeper = () => h("b", null, "deeper page");
    made.act(() => pages.page("/mine/deeper", Deeper));
    made.act(() => pages.page("/mine", Mine));
    expect(client.text()).toContain("deeper page");
    client.go("/mine");
    expect(client.text()).toContain("my page");
  });

  it("is put back once the client makes its list of routes anew", () => {
    const client = clientWithRouter("/mine");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    let page: ClientPage | undefined;
    made.act(() => {
      page = pages.page("/mine", Mine);
    });
    client.remake(1);
    expect(client.text()).toContain("client / 1");
    made.change();
    expect(client.text()).toContain("my page");
    expect(page?.state()).toBe("added");
  });

  it("waits for the router and enters once it is found", () => {
    mountClient(null);
    const made = harness();
    const pages = clientPagesOver(made.deps);
    let page: ClientPage | undefined;
    made.act(() => {
      page = pages.page("/mine", Mine);
    });
    expect(page?.state()).toBe("waiting");
    expect(pages.report().router).toBe(false);
    const client = clientWithRouter("/mine");
    made.elapse(500);
    expect(page?.state()).toBe("waiting");
    made.elapse(500);
    expect(page?.state()).toBe("added");
    expect(client.text()).toContain("my page");
  });

  it("keeps a page that throws to itself", () => {
    const errors = quietErrors();
    const client = clientWithRouter("/mine");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    let page: ClientPage | undefined;
    made.act(() => {
      page = pages.page("/mine", Boom);
    });
    expect(page?.state()).toBe("failed");
    expect(client.text()).toContain("aside");
    errors.mockRestore();
  });

  it("leaves the list as it was once taken off, and takes off twice safely", () => {
    clientWithRouter("/mine");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const before = [...listNow()];
    let page: ClientPage | undefined;
    made.act(() => {
      page = pages.page("/mine", Mine);
    });
    expect(holdsSame(listNow(), before)).toBe(false);
    made.act(() => page?.remove());
    made.act(() => page?.remove());
    expect(holdsSame(listNow(), before)).toBe(true);
    expect(page?.state()).toBe("waiting");
    expect(pages.report().pages).toEqual([]);
    expect(made.followed()).toBe(0);
    expect(made.timers()).toBe(0);
  });

  it("gives a path to the copy that added it later, and back once that copy takes it off", () => {
    const client = clientWithRouter("/mine");
    const made = harness();
    const older = clientPagesOver(made.deps);
    const newer = clientPagesOver({ ...made.deps, tie: 0.7 });
    let first: ClientPage | undefined;
    let second: ClientPage | undefined;
    made.act(() => {
      first = older.page("/mine", Mine);
    });
    made.act(() => {
      second = newer.page("/mine", Theirs);
    });
    made.change();
    expect([first?.state(), second?.state()]).toEqual(["taken", "added"]);
    expect(client.text()).toContain("their page");
    made.act(() => second?.remove());
    made.change();
    expect(first?.state()).toBe("added");
    expect(client.text()).toContain("my page");
  });

  it("tells its listeners of each change, after the settling that made it", () => {
    clientWithRouter("/mine");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const heard = vi.fn(() => pages.report());
    const stop = pages.subscribe(heard);
    made.act(() => pages.page("/mine", Mine));
    expect(heard).toHaveBeenCalledTimes(1);
    made.change();
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    made.act(() => pages.stop());
    expect(heard).toHaveBeenCalledTimes(1);
  });
  it("tells its listeners once for the changes made in one task", () => {
    clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const heard = vi.fn(() => pages.report());
    pages.subscribe(heard);
    made.act(() => {
      const first = pages.page("/first", Mine);
      pages.page("/second", Mine);
      pages.frame("/library", prefixed("A "));
      first.remove();
    });
    expect(heard).toHaveBeenCalledTimes(1);
    made.act(() => {
      const gone = pages.page("/gone", Mine);
      gone.remove();
    });
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe("frames around the client's pages", () => {
  it("draws a page through each frame, the one made last outermost", () => {
    const client = clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const before = [...listNow()];
    let first: ClientPage | undefined;
    let second: ClientPage | undefined;
    made.act(() => {
      first = pages.frame("/library", prefixed("A "));
      second = pages.frame("/library", prefixed("B "));
    });
    expect([first?.state(), second?.state()]).toEqual(["added", "added"]);
    expect(client.text()).toContain("B A client /library 0");
    made.act(() => first?.remove());
    expect(client.text()).toContain("B client /library 0");
    made.act(() => second?.remove());
    expect(client.text()).toContain("client /library 0");
    expect(holdsSame(listNow(), before)).toBe(true);
  });

  it("hands the frame the page and its path, in one order for every copy", () => {
    const client = clientWithRouter("/library");
    const made = harness();
    const one = clientPagesOver(made.deps);
    const other = clientPagesOver({ ...made.deps, tie: 0.7 });
    const seen = vi.fn(prefixed("A "));
    made.act(() => one.frame("/library", seen));
    made.act(() => other.frame("/library", prefixed("B ")));
    expect(seen.mock.lastCall).toEqual(["client /library 0", "/library"]);
    expect(client.text()).toContain("B A client /library 0");
    client.remake(1);
    made.change();
    expect(client.text()).toContain("B A client /library 1");
  });

  it("waits for a route the client does not have", () => {
    clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    let frame: ClientPage | undefined;
    made.act(() => {
      frame = pages.frame("/nowhere", prefixed("A "));
    });
    expect(frame?.state()).toBe("waiting");
    expect(pages.frame("nowhere", prefixed("A ")).state()).toBe("bad-path");
  });

  it("takes a frame that throws off, and gives the route back", () => {
    const client = clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const before = [...listNow()];
    let frame: ClientPage | undefined;
    made.act(() => {
      frame = pages.frame("/library", () => {
        throw new Error("no");
      });
    });
    expect(frame?.state()).toBe("failed");
    expect(client.text()).toContain("client /library 0");
    expect(holdsSame(listNow(), before)).toBe(true);
  });

  it("leaves the page as it is for a frame that answers it or nothing", () => {
    const client = clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    let frames: ClientPage[] = [];
    made.act(() => {
      frames = [pages.frame("/library", (page) => page), pages.frame("/library", () => undefined)];
    });
    expect(frames.map((one) => one.state())).toEqual(["added", "added"]);
    expect(client.text()).toContain("client /library 0");
    made.change();
    expect(client.text()).toContain("client /library 0");
  });

  it("draws the page as it was when what a frame gave throws", () => {
    const errors = quietErrors();
    const client = clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const before = [...listNow()];
    let frame: ClientPage | undefined;
    made.act(() => {
      frame = pages.frame("/library", () => h(Boom));
    });
    expect(frame?.state()).toBe("failed");
    expect(client.text()).toContain("client /library 0");
    expect(holdsSame(listNow(), before)).toBe(true);
    errors.mockRestore();
  });

  it("stops every page and frame of the reader at once", () => {
    clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const before = [...listNow()];
    made.act(() => {
      pages.page("/mine", Mine);
      pages.frame("/library", prefixed("A "));
    });
    made.act(() => pages.stop());
    expect(holdsSame(listNow(), before)).toBe(true);
    expect(pages.report()).toEqual({ router: true, pages: [] });
    expect(made.followed()).toBe(0);
  });
});

// A route as another program finds it: by the text of its path, or in a list of paths too.
type Find = (path: unknown) => boolean;
const byText: Find = (path) => path === "/library";
const byList: Find = (path) => [path].flat().includes("/library");

type Put = (slot: { items: unknown[]; at: number; element: unknown }, page: unknown) => void;
const writes: Put = ({ element }, page) => {
  (element as { props: { children: unknown } }).props.children = page;
};
const replaces: Put = ({ items, at, element }, page) => {
  items[at] = React.cloneElement(
    element as React.ReactElement<object>,
    { children: page } as object,
  );
};

// Another program that draws the client's page between brackets, and asks the router to draw again
// each time it changes it.
function otherProgram(find: Find, put: Put) {
  const slot = () => {
    const found = (slotsOf(listNow()) ?? []).find(({ element }) =>
      find((element as React.ReactElement<{ path: unknown }>).props.path),
    );
    if (!found) throw new Error("no route");
    return found;
  };
  const pageOf = () => (slot().element as React.ReactElement<{ children: unknown }>).props.children;
  let clients: unknown;
  let mine: unknown;
  const change = (page: unknown) => {
    put(slot(), page);
    routerIn({ document, main: undefined })?.again();
  };
  const redo = () => {
    mine = h("i", null, "[", clients as string, "]");
    change(mine);
  };
  return {
    enter: () => {
      clients = pageOf();
      redo();
    },
    redo,
    keep: () => {
      if (pageOf() !== mine) redo();
    },
    leave: () => change(clients),
  };
}

describe.each([
  { name: "writes the route's page", find: byText, put: writes, clones: true },
  { name: "replaces the route", find: byText, put: replaces, clones: true },
  { name: "replaces the route, in a router that clones none", find: byText, put: replaces },
  { name: "writes to the first route with the path", find: byList, put: writes, clones: true },
  { name: "replaces the first route with the path", find: byList, put: replaces, clones: true },
  {
    name: "replaces the route, in a build that freezes its props",
    find: byList,
    put: replaces,
    frozen: true,
  },
])("a frame beside another program that $name", ({ find, put, clones = false, frozen = false }) => {
  function start() {
    const client = clientWithRouter("/library", undefined, undefined, { clones, frozen });
    const made = harness({ react: frozen ? React : WRITABLE_REACT });
    const pages = clientPagesOver(made.deps);
    const other = otherProgram(find, put);
    let frame: ClientPage | undefined;
    // A router that draws the route's own element draws nothing anew until a change is heard.
    const act = (call: () => unknown) => {
      made.act(call);
      if (!clones) made.change();
    };
    const steps = {
      frame: () => act(() => (frame = pages.frame("/library", prefixed("A ")))),
      unframe: () => act(() => frame?.remove()),
      enter: () => act(other.enter),
      redo: () => act(other.redo),
      leave: () => act(other.leave),
    };
    const shown = () => client.text().replace("aside", "");
    const after = (...names: (keyof typeof steps)[]) => {
      for (const name of names) steps[name]();
      return shown();
    };
    return { client, made, other, after, shown };
  }

  it("stays when the other, there first, makes its part anew", () => {
    const { after } = start();
    expect(after("enter", "frame")).toBe("A [client /library 0]");
    expect(after("redo")).toBe("A [client /library 0]");
    expect(after("redo", "redo")).toBe("A [client /library 0]");
  });

  it("brings nothing back of what the other took out", () => {
    const { after } = start();
    expect(after("enter", "frame", "leave")).toBe("A client /library 0");
    expect(after("unframe")).toBe("client /library 0");
    expect(listNow()).toHaveLength(4);
  });

  it("leaves the part of the other, there last, when it is taken off", () => {
    const { after } = start();
    expect(after("frame", "enter")).toBe("A [client /library 0]");
    expect(after("unframe")).toBe("[client /library 0]");
    expect(after("leave")).toBe("client /library 0");
  });

  it("leaves with the other gone before it, when it came first", () => {
    const { after } = start();
    expect(after("frame", "enter", "leave")).toBe("A client /library 0");
    expect(after("unframe")).toBe("client /library 0");
  });

  it("is taken off and put back with the other there", () => {
    const { after } = start();
    expect(after("enter", "frame", "unframe")).toBe("[client /library 0]");
    expect(after("frame")).toBe("A [client /library 0]");
    expect(after("redo")).toBe("A [client /library 0]");
  });

  it("settles beside one that puts its part back at each change", () => {
    const { client, made, other, after, shown } = start();
    after("enter", "frame");
    client.remake(1);
    for (let change = 0; change < 3; change++) {
      made.act(other.keep);
      made.change();
    }
    expect(shown()).toMatch(/^A \[client \/library [01]\]$/);
    const list = [...listNow()];
    made.act(other.keep);
    made.change();
    expect(holdsSame(listNow(), list)).toBe(true);
  });
});

describe("what a frame leaves to others and costs", () => {
  it("leaves the client's own element to be found by its path", () => {
    clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const find = () =>
      listNow().find(
        (one) => (one as React.ReactElement<{ path: unknown }>).props.path === "/library",
      );
    const before = find() as React.ReactElement<object>;
    const { type, props } = before;
    const was = { ...props };
    made.act(() => pages.frame("/library", prefixed("A ")));
    expect(find()).toBe(before);
    expect([before.type, before.props]).toEqual([type, was]);
    const first = listNow().find((one) => pathsOf(one).includes("/library"));
    expect((first as React.ReactElement<object>).props).toMatchObject({
      children: "client /library 0",
    });
  });

  it("follows the client's page while it changes inside", () => {
    const page = { ...h("b", null, "one") };
    const client = clientWithRouter("/library", undefined, undefined, { clones: true });
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const again = () => routerIn({ document, main: undefined })?.again();
    const slot = slotsOf(listNow())?.find((one) => pathsOf(one.element).includes("/library"));
    writes(slot as Parameters<Put>[0], page);
    made.act(() => pages.frame("/library", prefixed("A ")));
    expect(client.text()).toContain("A one");
    made.act(() => {
      Object.assign(page, { props: { children: "two" } });
      again();
    });
    expect(client.text()).toContain("A two");
  });

  it("draws at once what another program put in a page that was not shown", () => {
    const client = clientWithRouter("/settings", undefined, undefined, { clones: true });
    const made = harness({ react: WRITABLE_REACT });
    const pages = clientPagesOver(made.deps);
    const mounted = vi.fn();
    const Part = ({ text }: { text: string }) => {
      React.useEffect(() => mounted(text), [text]);
      return h("i", null, text);
    };
    const put = (find: Find, text: string) => {
      const slot = slotsOf(listNow())?.find(({ element }) =>
        find((element as React.ReactElement<{ path: unknown }>).props.path),
      );
      writes(slot as Parameters<Put>[0], h(Part, { key: text, text }));
    };
    made.act(() => pages.frame("/library", prefixed("A ")));
    for (const [find, text] of [
      [byText, "first"],
      [byList, "second"],
    ] as const) {
      put(find, text);
      client.go("/library");
      expect(client.text()).toContain(`A ${text}`);
      made.flush();
      made.change();
      expect(client.text()).toContain(`A ${text}`);
      client.go("/settings");
    }
    expect(mounted.mock.calls).toEqual([["first"], ["second"]]);
  });

  it("leaves with a route that left, and comes back with it", () => {
    const client = clientWithRouter("/library", undefined, undefined, { clones: true });
    const made = harness();
    const pages = clientPagesOver(made.deps);
    let frame: ClientPage | undefined;
    made.act(() => {
      frame = pages.frame("/library", prefixed("A "));
    });
    const list = listNow();
    const at = list.findIndex((one) => pathsOf(one).length === 1 && pathsOf(one)[0] === "/library");
    const [route] = list.splice(at, 1);
    made.act(() => routerIn({ document, main: undefined })?.again());
    expect(frame?.state()).toBe("waiting");
    expect(client.text()).toContain("client / 0");
    list.unshift(route);
    made.change();
    expect(frame?.state()).toBe("added");
    expect(client.text()).toContain("A client /library 0");
  });

  it("frames a route put before it, for the same path", () => {
    const client = clientWithRouter("/library", undefined, undefined, { clones: true });
    const made = harness();
    const pages = clientPagesOver(made.deps);
    made.act(() => pages.frame("/library", prefixed("A ")));
    const { type } = listNow().at(-1) as React.ReactElement;
    listNow().unshift(h(type, { key: "theirs", path: "/library" } as object, "their route"));
    made.change();
    expect(client.text()).toContain("A their route");
  });

  it("keeps the frames of two copies together as another program comes and goes", () => {
    const client = clientWithRouter("/library", undefined, undefined, { clones: true });
    const made = harness({ react: WRITABLE_REACT });
    const one = clientPagesOver(made.deps);
    const two = clientPagesOver({ ...made.deps, tie: 0.7 });
    const other = otherProgram(byList, writes);
    made.act(() => one.frame("/library", prefixed("A ")));
    made.act(() => two.frame("/library", prefixed("B ")));
    made.act(other.enter);
    expect(client.text()).toContain("B A [client /library 0]");
    made.act(() => two.stop());
    expect(client.text()).toContain("A [client /library 0]");
    made.act(other.leave);
    made.act(() => one.stop());
    expect(client.text()).toContain("client /library 0");
    expect(client.text()).not.toContain("A client");
  });

  it.each([
    ["/Library/", "/library", "client /library 0"],
    ["/library/app/:id", "/library/app/:appid", "client /library/app/:appid 0"],
    ["/LIBRARY/App/:AppId/", "/library/app/:appid", "client /library/app/:appid 0"],
  ])("matches %s in any case, with a / at its end or other parameters", (asked, at, text) => {
    const client = clientWithRouter(at);
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const seen = vi.fn(prefixed("A "));
    let frame: ClientPage | undefined;
    made.act(() => {
      frame = pages.frame(asked, seen);
    });
    expect(frame?.state()).toBe("added");
    expect(seen.mock.lastCall).toEqual([text, asked]);
    expect(client.text()).toContain(`A ${text}`);
  });

  it("frames the route as it is beside a frame of another copy further down", () => {
    const client = clientWithRouter("/library", undefined, undefined, { clones: true });
    const made = harness();
    const one = clientPagesOver(made.deps);
    const two = clientPagesOver({ ...made.deps, tie: 0.7 });
    made.act(() => one.frame("/library", prefixed("A ")));
    const list = listNow();
    const [theirs] = list.splice(
      list.findIndex((item) => pathsOf(item).length === 2),
      1,
    );
    list.push([theirs]);
    made.act(() => two.frame("/library", prefixed("B ")));
    made.change();
    expect(client.text()).toContain("B A client /library 0");
  });

  it("tells a parameter from a name, and a path from one below it", () => {
    clientWithRouter();
    const made = harness();
    const pages = clientPagesOver(made.deps);
    for (const path of ["/library/app/appid", "/:library", "/library/app"])
      expect(pages.frame(path, prefixed("A ")).state(), path).toBe("waiting");
  });

  it("frames two spellings of one path together", () => {
    const client = clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    made.act(() => {
      pages.frame("/library", prefixed("A "));
      pages.frame("/Library/", prefixed("B "));
    });
    expect(client.text()).toContain("B A client /library 0");
  });

  it("costs nothing without a frame, and keeps no timer with one", () => {
    clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    expect([made.followed(), made.timers()]).toEqual([0, 0]);
    made.act(() => pages.frame("/library", prefixed("A ")));
    expect(made.followed()).toBeGreaterThan(0);
    expect(made.timers()).toBe(0);
    const calls = vi.fn(prefixed("B "));
    made.act(() => pages.frame("/library", calls));
    calls.mockClear();
    for (let change = 0; change < 5; change++) made.change();
    expect(calls).not.toHaveBeenCalled();
    made.act(() => pages.stop());
    expect([made.followed(), made.timers()]).toEqual([0, 0]);
  });

  it("keeps a timer only until the router is found, and hears the moves from then on", () => {
    mountClient(null);
    const timers: number[] = [];
    const heard = vi.fn(() => () => {});
    const made = harness({ moves: heard });
    const after: typeof made.deps.after = (ms, task) => {
      timers.push(ms);
      return made.deps.after(ms, task);
    };
    const pages = clientPagesOver({ ...made.deps, after });
    made.act(() => pages.frame("/library", prefixed("A ")));
    for (let look = 0; look < 7; look++) made.elapse(60_000);
    expect(timers).toEqual([1_000, 2_000, 4_000, 5_000, 5_000, 5_000, 5_000, 5_000]);
    expect(heard).not.toHaveBeenCalled();
    clientWithRouter("/library");
    made.elapse(60_000);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(made.timers()).toBe(0);
  });
});

describe("a frame at a route that ends in a parameter it can do without", () => {
  const ROUTE = "/shelf/book/:bookid/:pageid?";
  const paths = [ROUTE, "/library", "/settings", "/"];
  const places = ["/shelf/book/7", "/shelf/book/7/3"];
  const plain = `client ${ROUTE} 0`;
  const isRoute: Find = (path) => path === ROUTE;
  const start = (at: string) => {
    const client = clientWithRouter(at, paths, undefined, { clones: true });
    const made = harness({ react: WRITABLE_REACT });
    const shown = () => client.text().replace("aside", "");
    return { client, made, pages: clientPagesOver(made.deps), shown };
  };

  it.each(places)("draws the page shown at %s, however the path is spelled", (at) => {
    const { client, made, pages, shown } = start(at);
    for (const path of [ROUTE, "/Shelf/BOOK/:id/:page?", "/shelf/book/:a/:b?/"]) {
      let frame: ClientPage | undefined;
      made.act(() => {
        frame = pages.frame(path, prefixed("A "));
      });
      expect(frame?.state(), path).toBe("added");
      expect(shown()).toBe(`A ${plain}`);
      made.act(() => frame?.remove());
      expect(shown()).toBe(plain);
    }
    made.act(() => pages.frame(ROUTE, prefixed("A ")));
    client.go(at === places[0] ? places[1] : places[0]);
    expect(shown()).toBe(`A ${plain}`);
  });

  it("draws two frames with other names for the parameters together", () => {
    const { made, pages, shown } = start(places[1]);
    const first = vi.fn(prefixed("A "));
    made.act(() => pages.frame("/shelf/book/:one/:two?", first));
    made.act(() => pages.frame("/shelf/book/:three/:four?", prefixed("B ")));
    expect(shown()).toBe(`B A ${plain}`);
    expect(first.mock.lastCall).toEqual([plain, "/shelf/book/:one/:two?"]);
  });

  it("does not take it for a route without the parameter, or that asks for it", () => {
    const { made, pages } = start(places[0]);
    made.act(() => {
      expect(pages.frame("/shelf/book/:bookid", prefixed("A ")).state()).toBe("waiting");
      expect(pages.frame("/shelf/book/:bookid/:pageid", prefixed("A ")).state()).toBe("waiting");
      expect(pages.frame("/library/:pageid?", prefixed("A ")).state()).toBe("waiting");
    });
  });

  it("refuses ? anywhere else, and in a path of a page", () => {
    const { made, pages } = start(places[0]);
    const paths = [
      "/shelf/:bookid?/:pageid",
      "/shelf/:bookid?/:pageid?",
      "/shelf/book/:pageid??",
      "/shelf/book?",
      "/shelf/book?/:pageid",
      "/shelf/book/:?",
      "/shelf/book/?",
      "/shelf?id=:pageid?",
      ":pageid?",
    ];
    made.act(() => {
      for (const path of paths)
        expect(pages.frame(path, prefixed("A ")).state(), path).toBe("bad-path");
      expect(pages.page("/mine/:id?", Mine).state()).toBe("bad-path");
    });
  });

  // F and O: the frame and the other program come in; f and o: they leave; r: the other makes its
  // part anew. Beside each order, whose part shows after each step.
  const orders = {
    FOr: ["F", "FO", "FO"],
    FOfo: ["F", "FO", "O", ""],
    FOof: ["F", "FO", "F", ""],
    OFr: ["O", "FO", "FO"],
    OFfo: ["O", "FO", "O", ""],
    OFof: ["O", "FO", "F", ""],
    OFfFr: ["O", "FO", "O", "FO", "FO"],
  };
  const texts: Record<string, string> = {
    "": plain,
    F: `A ${plain}`,
    O: `[${plain}]`,
    FO: `A [${plain}]`,
  };
  const cases = places.flatMap((at) =>
    Object.entries(orders).map(([order, parts]) => ({ at, order, parts })),
  );
  it.each(cases)("keeps both their parts at $at in the order $order", ({ at, order, parts }) => {
    const { made, pages, shown } = start(at);
    const other = otherProgram(isRoute, writes);
    let frame: ClientPage | undefined;
    const steps: Record<string, () => unknown> = {
      F: () => (frame = pages.frame("/shelf/book/:a/:b?", prefixed("A "))),
      f: () => frame?.remove(),
      O: other.enter,
      o: other.leave,
      r: other.redo,
    };
    const seen = Array.from(order, (step) => {
      made.act(steps[step]);
      return shown();
    });
    expect(seen).toEqual(parts.map((part) => texts[part]));
  });
});

describe("a frame that changes the frames as it is called", () => {
  const start = () => {
    const client = clientWithRouter("/library", undefined, undefined, { clones: true });
    const made = harness({ react: WRITABLE_REACT });
    return { client, made, pages: clientPagesOver(made.deps), before: [...listNow()] };
  };
  // Takes itself off once it gets a page that holds `text`.
  const leavesAt = (text: string, own: () => ClientPage | undefined) => {
    const draw = prefixed("A ");
    return vi.fn<ClientPageFrame>((page, path) => {
      if (String(page).includes(text)) own()?.remove();
      return draw(page, path);
    });
  };
  const write = (text: string) => {
    const slot = slotsOf(listNow())?.find(({ element }) =>
      byText((element as React.ReactElement<{ path: unknown }>).props.path),
    );
    writes(slot as Parameters<Put>[0], text);
    routerIn({ document, main: undefined })?.again();
  };

  it("leaves the page it was to draw once it takes itself off", () => {
    const { client, made, pages, before } = start();
    let frame: ClientPage | undefined;
    const call = leavesAt("new", () => frame);
    made.act(() => {
      frame = pages.frame("/library", call);
    });
    expect(client.text()).toContain("A client /library 0");
    made.act(() => write("new page"));
    expect(frame?.state()).toBe("waiting");
    expect(client.text()).toBe("new pageaside");
    expect(holdsSame(listNow(), before)).toBe(true);
    expect([pages.report().pages.length, made.followed(), made.timers()]).toEqual([0, 0, 0]);
  });

  it("leaves as another frame is added", () => {
    const { client, made, pages } = start();
    const frames: ClientPage[] = [];
    let leaves = false;
    const call = leavesAt("client", () => (leaves ? frames[0] : undefined));
    made.act(() => frames.push(pages.frame("/library", call)));
    leaves = true;
    made.act(() => frames.push(pages.frame("/library", prefixed("B "))));
    expect(frames.map((one) => one.state())).toEqual(["waiting", "added"]);
    expect(client.text()).toBe("B client /library 0aside");
  });

  it("leaves when a frame of another copy is what calls it", () => {
    const { client, made, pages } = start();
    const other = clientPagesOver({ ...made.deps, tie: 0.7 });
    let frame: ClientPage | undefined;
    const call = leavesAt("new", () => frame);
    made.act(() => {
      frame = pages.frame("/library", call);
    });
    made.act(() => other.frame("/library", prefixed("B ")));
    made.act(() => write("new page"));
    made.change();
    expect(frame?.state()).toBe("waiting");
    expect(client.text()).toBe("B new pageaside");
  });

  it("stops every frame, or adds one, after the call", () => {
    const { client, made, pages, before } = start();
    let added: ClientPage | undefined;
    made.act(() =>
      pages.frame("/library", (page, path) => {
        added ??= pages.frame("/library", prefixed("B "));
        if (String(page).includes("new")) pages.stop();
        return prefixed("A ")(page, path);
      }),
    );
    expect(added?.state()).toBe("added");
    expect(client.text()).toBe("B A client /library 0aside");
    made.act(() => write("new page"));
    expect(added?.state()).toBe("waiting");
    expect(client.text()).toBe("new pageaside");
    expect(holdsSame(listNow(), before)).toBe(true);
  });
});

describe("a router that comes late", () => {
  const enterers = {
    page: (deps: ClientPagesDeps) => clientPagesOver(deps).page("/mine", Mine),
    frame: (deps: ClientPagesDeps) => clientPagesOver(deps).frame("/library", prefixed("A ")),
    mount: (deps: ClientPagesDeps) => clientMountsOver(deps).keep("badge", Mine),
  };
  const cases = [3, 20, 65, 130].flatMap((second) =>
    Object.entries(enterers).map(([name, enter]) => ({ second, name, enter })),
  );

  it.each(cases)("gets a $name within 5 s of second $second", ({ second, enter }) => {
    mountClient(null);
    let time = 0;
    const due: { at: number; task: () => void }[] = [];
    const made = harness({
      now: () => time,
      after: (ms, task) => {
        const one = { at: time + ms, task };
        due.push(one);
        return () => void due.splice(0, due.length, ...due.filter((other) => other !== one));
      },
    });
    const until = (end: number) => {
      for (; time < end; time += 100) {
        const now = due.filter(({ at }) => at <= time);
        due.splice(0, due.length, ...due.filter((one) => !now.includes(one)));
        made.act(() => {
          for (const { task } of now) task();
        });
      }
    };
    let entered: ReturnType<typeof enter> | undefined;
    made.act(() => {
      entered = enter(made.deps);
    });
    until(second * 1_000);
    expect(entered?.state()).toBe("waiting");
    clientWithRouter("/library");
    until(second * 1_000 + 5_100);
    expect(entered?.state()).not.toBe("waiting");
    expect(due).toEqual([]);
  });
});

describe("a main window that closes", () => {
  it("has the frame back in the window made after it, with nothing else told", () => {
    const client = clientWithRouter("/library", undefined, undefined, { clones: true });
    const heard = vi.fn(() => () => {});
    const made = harness({ moves: heard });
    const pages = clientPagesOver(made.deps);
    made.act(() => pages.frame("/library", prefixed("A ")));
    expect([made.followed(), made.timers()]).toEqual([1, 0]);
    made.act(() => window.dispatchEvent(new Event("pagehide")));
    expect([made.followed(), made.timers()]).toEqual([0, 1]);
    client.close();
    const next = clientWithRouter("/library", undefined, undefined, { clones: true });
    made.elapse();
    expect(next.text()).toContain("A client /library 0");
    expect([made.followed(), made.timers(), heard.mock.calls.length]).toEqual([1, 0, 2]);
    made.act(() => pages.stop());
    made.act(() => window.dispatchEvent(new Event("pagehide")));
    expect([made.followed(), made.timers()]).toEqual([0, 0]);
  });

  it("has the frame back when the window went without a word", () => {
    const client = clientWithRouter("/library", undefined, undefined, { clones: true });
    const made = harness();
    const pages = clientPagesOver(made.deps);
    made.act(() => pages.frame("/library", prefixed("A ")));
    client.go("/settings");
    made.flush();
    expect(made.timers()).toBe(0);
    client.go("/library");
    client.close();
    made.flush();
    expect(made.timers()).toBe(1);
    const next = clientWithRouter("/library", undefined, undefined, { clones: true });
    made.elapse();
    expect(next.text()).toContain("A client /library 0");
    expect(made.timers()).toBe(0);
  });

  it("is not taken for the one that shows while its records stay", () => {
    clientWithRouter("/library");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    made.act(() => pages.frame("/library", prefixed("A ")));
    const closed = vi.spyOn(document, "defaultView", "get").mockReturnValue(null);
    made.change();
    expect(made.timers()).toBe(1);
    closed.mockRestore();
    made.elapse();
    expect(made.timers()).toBe(0);
  });
});

describe("the reader of the client's pages", () => {
  it("throws nothing and fails what it cannot draw", () => {
    clientWithRouter("/mine");
    const made = harness();
    const throwing = Object.defineProperty({}, "createElement", {
      get: () => {
        throw new Error("no");
      },
    });
    for (const react of [{}, null, throwing]) {
      const pages = clientPagesOver({ ...made.deps, react });
      expect(pages.page("/mine", Mine).state()).toBe("failed");
      expect(pages.frame("/library", prefixed("A ")).state()).toBe("failed");
    }
    const pages = clientPagesOver(made.deps);
    expect(pages.page("/other", "no page" as unknown as () => unknown).state()).toBe("failed");
  });

  it("reads the global object's document by default", () => {
    clientWithRouter("/mine");
    const pages = createClientPages({ react: React, global: { document } });
    expect(pages.report().router).toBe(true);
    expect(createClientPages({ react: React, global: {} }).report().router).toBe(true);
  });
});

describe("a page that takes the place of the one on screen", () => {
  let mounts = 0;
  const Counted = () => {
    React.useEffect(() => void mounts++, []);
    return h("b", null, "counted page");
  };

  // Whether an A as soon as now reaches the page.
  function hearsA() {
    const detail = { button: 1, is_repeat: false };
    const press = new CustomEvent("vgp_onbuttondown", { bubbles: true, cancelable: true, detail });
    return document.body.dispatchEvent(press);
  }

  it.each(["the same reader", "another reader"])("shows once that one failed, by %s", (by) => {
    quietErrors();
    const client = clientWithRouter("/mine");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    const next = by === "the same reader" ? pages : clientPagesOver(made.deps);
    for (const text of ["first", "second"]) {
      let failed: ClientPage | undefined;
      made.act(() => {
        failed = pages.page("/mine", Boom);
      });
      expect(failed?.state()).toBe("failed");
      let page: ClientPage | undefined;
      made.act(() => {
        failed?.remove();
        page = next.page("/mine", () => h("b", null, text));
      });
      expect([client.text().includes(text), page?.state()]).toEqual([true, "added"]);
      expect(hearsA()).toBe(true);
      made.act(() => page?.remove());
    }
  });

  it("keeps what is there when that one is well, also after it failed before", () => {
    quietErrors();
    const client = clientWithRouter("/mine");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    let fails = true;
    const Sometimes = () => (fails ? Boom() : h(Counted));
    let page = pages.page("/mine", Mine);
    made.act(() => {
      page.remove();
      page = pages.page("/mine", Sometimes);
    });
    expect(page.state()).toBe("failed");
    fails = false;
    client.go("/settings");
    client.go("/mine");
    made.flush();
    expect([page.state(), mounts]).toEqual(["added", 1]);
    made.act(() => {
      page.remove();
      page = pages.page("/mine", Sometimes);
    });
    expect([page.state(), mounts]).toEqual(["added", 1]);
  });
});

describe("the A that opened a page", () => {
  const A = 1;
  const DOWN = 10;
  const Pressed = () => h("button", { id: "first" }, "go");

  function pressOn(element: Element, button = A, isHeld = false) {
    const heard = vi.fn();
    element.addEventListener("vgp_onbuttondown", heard);
    const detail = { button, is_repeat: isHeld };
    element.dispatchEvent(
      new CustomEvent("vgp_onbuttondown", { bubbles: true, cancelable: true, detail }),
    );
    element.removeEventListener("vgp_onbuttondown", heard);
    return heard.mock.calls.length > 0;
  }

  const first = () => document.getElementById("first") as HTMLElement;

  // A page opened by a move of the main window, at a time the test sets.
  function shown(main: () => Document | undefined = () => document) {
    const client = clientWithRouter("/library");
    const time = { now: 1_000 };
    const made = harness({ clock: () => time.now, main });
    const pages = clientPagesOver(made.deps);
    made.act(() => pages.page("/mine", Pressed));
    client.go("/mine");
    return { client, made, pages, time };
  }

  it.each(["the main window", "the client's document"])("does nothing in it, in %s", (where) => {
    const { time } = shown(where === "the main window" ? undefined : () => undefined);
    time.now += 50;
    expect(pressOn(first())).toBe(false);
    expect(pressOn(first(), A, true)).toBe(false);
    expect(pressOn(first())).toBe(true);
    expect(pressOn(first(), A, true)).toBe(true);
  });

  it("is told from one made once the page was read", () => {
    const { time } = shown();
    time.now += 200;
    expect(pressOn(first())).toBe(true);
  });

  it("is told from one made after another button", () => {
    const { time } = shown();
    time.now += 50;
    expect(pressOn(first(), DOWN)).toBe(true);
    expect(pressOn(first())).toBe(true);
  });

  it("is heard for once, however many pages take the shown one's place", () => {
    const [added, removed] = [
      vi.spyOn(document, "addEventListener"),
      vi.spyOn(document, "removeEventListener"),
    ];
    const ofPress = (spy: typeof added | typeof removed) =>
      spy.mock.calls.filter(([name]) => name === "vgp_onbuttondown").length;
    const client = clientWithRouter("/mine");
    const made = harness();
    const pages = clientPagesOver(made.deps);
    let page = pages.page("/mine", Mine);
    made.flush();
    for (const _ of [1, 2, 3, 4, 5])
      made.act(() => {
        page.remove();
        page = pages.page("/mine", Pressed);
      });
    expect(client.text()).toContain("go");
    expect(ofPress(added) - ofPress(removed)).toBe(1);
    made.act(() => pages.stop());
    expect(ofPress(added)).toBe(ofPress(removed));
  });

  it("is used up each time the page opens, and only while it shows", () => {
    const { client, made } = shown();
    expect(pressOn(first())).toBe(false);
    client.go("/settings");
    made.flush();
    expect(pressOn(document.body)).toBe(true);
    client.go("/mine");
    expect(pressOn(first())).toBe(false);
  });

  it("is used up by nobody once the page is taken off or fails", () => {
    const { made, pages } = shown();
    made.act(() => pages.stop());
    expect(pressOn(document.body)).toBe(true);
    quietErrors();
    made.act(() => pages.page("/mine", Boom));
    expect(pressOn(document.body)).toBe(true);
  });

  it("is used up for a page drawn some other way until its remover is called", () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(1_000);
    const stop = ignoreStrayPress(document);
    expect(pressOn(document.body)).toBe(false);
    expect(pressOn(document.body)).toBe(true);
    stop();
    ignoreStrayPress(document)();
    expect(pressOn(document.body)).toBe(true);
    clock.mockRestore();
  });
});
