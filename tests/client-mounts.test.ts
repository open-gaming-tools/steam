import * as React from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import { type ClientMount, clientMountsOver } from "../src/client-mounts";
import { mountRootAbove, routerIn } from "../src/client-router";
import { createClientMounts } from "../src/index";
import {
  Frame,
  clientWithRouter,
  clientWithTwoLists,
  harness,
  holdsSame,
} from "./client-router-stand-in";
import { mountClient } from "./stand-in";

const h = React.createElement;

const Badge = () => h("i", null, "badge here");
function Boom(): never {
  throw new Error("boom");
}

// The mount root's list as the client's tree holds it now.
function rootNow() {
  const router = routerIn({ document, main: undefined });
  return router ? mountRootAbove(router) : null;
}

describe("components of your own in the client's tree", () => {
  it("finds the record above the router that draws its list of children", () => {
    clientWithRouter();
    const root = rootNow();
    expect((root?.record as { elementType?: unknown } | undefined)?.elementType).toBe(Frame);
  });

  it("keeps a component mounted, from where it carries a portal", () => {
    const client = clientWithRouter();
    const target = document.createElement("div");
    document.body.append(target);
    const Portals = () => createPortal(h("b", null, "carried"), target);
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    let badge: ClientMount | undefined;
    made.act(() => {
      badge = mounts.keep("badge", Badge);
      mounts.keep("portals", Portals);
    });
    expect(badge?.state()).toBe("mounted");
    expect(badge?.name).toBe("badge");
    expect(client.text()).toContain("badge here");
    expect(client.text()).toContain("client /library 0");
    expect(target.textContent).toBe("carried");
    expect(mounts.report()).toEqual({
      root: true,
      mounts: [
        { name: "badge", state: "mounted" },
        { name: "portals", state: "mounted" },
      ],
    });
    made.act(() => mounts.stop());
    expect(target.textContent).toBe("");
    target.remove();
  });

  it("stays mounted through the router's moves", () => {
    const client = clientWithRouter();
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    const renders = vi.fn(() => h("i", null, "badge here"));
    made.act(() => mounts.keep("badge", renders));
    const count = renders.mock.calls.length;
    client.go("/settings");
    expect(client.text()).toContain("client /settings 0");
    expect(client.text()).toContain("badge here");
    expect(renders.mock.calls.length).toBe(count);
  });

  it("is mounted again as soon as the client makes the list anew", () => {
    const client = clientWithRouter();
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    let badge: ClientMount | undefined;
    made.act(() => {
      badge = mounts.keep("badge", Badge);
    });
    client.remake(1);
    expect(badge?.state()).toBe("waiting");
    expect(client.text()).not.toContain("badge here");
    made.flush();
    expect(badge?.state()).toBe("mounted");
    expect(client.text()).toContain("badge here");
  });

  it("leaves a list the client keeps making anew for a nearer one, and stays there", () => {
    const client = clientWithTwoLists();
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    let mountings = 0;
    const Counted = () => {
      React.useEffect(() => void mountings++, []);
      return h("i", null, "badge here");
    };
    made.act(() => mounts.keep("badge", Counted));
    for (let generation = 1; generation <= 3; generation++) {
      client.remakeOuter();
      made.change();
      expect(client.text()).toContain(`outer ${generation}`);
      expect(client.text()).toContain("badge here");
    }
    expect(mountings).toBe(2);
    const outer = rootNow()?.list ?? [];
    expect(outer).toHaveLength(2);
    made.act(() => mounts.stop());
    expect(client.text()).not.toContain("badge here");
  });

  it("gives a name to the later copy wherever each of them sits", () => {
    const client = clientWithTwoLists();
    const made = harness();
    const older = clientMountsOver(made.deps);
    const newer = clientMountsOver({ ...made.deps, tie: 0.7 });
    let first: ClientMount | undefined;
    let second: ClientMount | undefined;
    made.act(() => {
      first = older.keep("badge", Badge);
    });
    client.remakeOuter();
    made.change();
    made.act(() => {
      second = newer.keep("badge", Badge);
    });
    made.change();
    expect([first?.state(), second?.state()]).toEqual(["taken", "mounted"]);
    made.act(() => second?.remove());
    made.change();
    expect(first?.state()).toBe("mounted");
  });

  it("waits for its place and is mounted once it is found", () => {
    mountClient(null);
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    let badge: ClientMount | undefined;
    made.act(() => {
      badge = mounts.keep("badge", Badge);
    });
    expect(badge?.state()).toBe("waiting");
    expect(mounts.report().root).toBe(false);
    clientWithRouter();
    made.elapse();
    expect(badge?.state()).toBe("mounted");
  });

  it("keeps a component that throws to itself", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = clientWithRouter();
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    let broken: ClientMount | undefined;
    made.act(() => {
      broken = mounts.keep("broken", Boom);
    });
    expect(broken?.state()).toBe("failed");
    expect(client.text()).toContain("client /library 0");
    errors.mockRestore();
  });

  it("gives a name to the copy that mounted it later, and back once that copy takes it off", () => {
    clientWithRouter();
    const made = harness();
    const older = clientMountsOver(made.deps);
    const newer = clientMountsOver({ ...made.deps, tie: 0.7 });
    let first: ClientMount | undefined;
    let second: ClientMount | undefined;
    made.act(() => {
      first = older.keep("badge", Badge);
    });
    made.act(() => {
      second = newer.keep("badge", Badge);
    });
    made.change();
    expect([first?.state(), second?.state()]).toEqual(["taken", "mounted"]);
    made.act(() => second?.remove());
    made.change();
    expect(first?.state()).toBe("mounted");
  });

  it("leaves the list as it was once taken off, and takes off twice safely", () => {
    const client = clientWithRouter();
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    const before = [...(rootNow()?.list ?? [])];
    let badge: ClientMount | undefined;
    made.act(() => {
      badge = mounts.keep("badge", Badge);
    });
    made.act(() => badge?.remove());
    made.act(() => badge?.remove());
    expect(holdsSame(rootNow()?.list ?? [], before)).toBe(true);
    expect(client.text()).not.toContain("badge here");
    expect(badge?.state()).toBe("waiting");
    expect(mounts.report().mounts).toEqual([]);
    expect(made.followed()).toBe(0);
  });

  it("throws nothing and fails what it cannot draw", () => {
    clientWithRouter();
    const made = harness();
    for (const react of [{}, null, 7]) {
      const mounts = clientMountsOver({ ...made.deps, react });
      expect(mounts.keep("badge", Badge).state()).toBe("failed");
    }
    const mounts = clientMountsOver(made.deps);
    expect(mounts.keep("badge", "none" as unknown as () => unknown).state()).toBe("failed");
    expect(mounts.keep(7 as unknown as string, Badge).state()).toBe("failed");
    expect(createClientMounts({ react: React, global: { document } }).report().root).toBe(true);
  });
});
