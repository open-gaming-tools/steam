import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import {
  type ClientPage,
  type ClientPageFrame,
  clashes,
  clientPagesOver,
  isClientPath,
} from "../src/client-pages";
import { routerIn } from "../src/client-router";
import { createClientPages } from "../src/index";
import { clientWithRouter, harness, holdsSame } from "./client-router-stand-in";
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
