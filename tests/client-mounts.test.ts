import * as React from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import { type ClientMount, clientMountsOver } from "../src/client-mounts";
import { mountRootAbove, routerIn } from "../src/client-router";
import { createClientMounts } from "../src/index";
import { Frame, clientWithRouter, harness, holdsSame } from "./client-router-stand-in";
import { mountClient } from "./stand-in";

const h = React.createElement;

const Probe = () => h("i", null, "probe here");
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
    let probe: ClientMount | undefined;
    made.act(() => {
      probe = mounts.mount("probe", Probe);
      mounts.mount("portals", Portals);
    });
    expect(probe?.state()).toBe("mounted");
    expect(probe?.name).toBe("probe");
    expect(client.text()).toContain("probe here");
    expect(client.text()).toContain("client /library 0");
    expect(target.textContent).toBe("carried");
    expect(mounts.report()).toEqual({
      root: true,
      mounts: [
        { name: "probe", state: "mounted" },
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
    const renders = vi.fn(() => h("i", null, "probe here"));
    made.act(() => mounts.mount("probe", renders));
    const count = renders.mock.calls.length;
    client.go("/settings");
    expect(client.text()).toContain("client /settings 0");
    expect(client.text()).toContain("probe here");
    expect(renders.mock.calls.length).toBe(count);
  });

  it("is mounted again as soon as the client makes the list anew", () => {
    const client = clientWithRouter();
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    let probe: ClientMount | undefined;
    made.act(() => {
      probe = mounts.mount("probe", Probe);
    });
    client.remake(1);
    expect(probe?.state()).toBe("waiting");
    expect(client.text()).not.toContain("probe here");
    made.flush();
    expect(probe?.state()).toBe("mounted");
    expect(client.text()).toContain("probe here");
  });

  it("waits for its place and is mounted once it is found", () => {
    mountClient(null);
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    let probe: ClientMount | undefined;
    made.act(() => {
      probe = mounts.mount("probe", Probe);
    });
    expect(probe?.state()).toBe("waiting");
    expect(mounts.report().root).toBe(false);
    clientWithRouter();
    made.elapse();
    expect(probe?.state()).toBe("mounted");
  });

  it("keeps a component that throws to itself", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const client = clientWithRouter();
    const made = harness();
    const mounts = clientMountsOver(made.deps);
    let broken: ClientMount | undefined;
    made.act(() => {
      broken = mounts.mount("broken", Boom);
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
      first = older.mount("probe", Probe);
    });
    made.act(() => {
      second = newer.mount("probe", Probe);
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
    let probe: ClientMount | undefined;
    made.act(() => {
      probe = mounts.mount("probe", Probe);
    });
    made.act(() => probe?.remove());
    made.act(() => probe?.remove());
    expect(holdsSame(rootNow()?.list ?? [], before)).toBe(true);
    expect(client.text()).not.toContain("probe here");
    expect(probe?.state()).toBe("waiting");
    expect(mounts.report().mounts).toEqual([]);
    expect(made.followed()).toBe(0);
  });

  it("throws nothing and fails what it cannot draw", () => {
    clientWithRouter();
    const made = harness();
    for (const react of [{}, null, 7]) {
      const mounts = clientMountsOver({ ...made.deps, react });
      expect(mounts.mount("probe", Probe).state()).toBe("failed");
    }
    const mounts = clientMountsOver(made.deps);
    expect(mounts.mount("probe", "none" as unknown as () => unknown).state()).toBe("failed");
    expect(mounts.mount(7 as unknown as string, Probe).state()).toBe("failed");
    expect(createClientMounts({ react: React, global: { document } }).report().root).toBe(true);
  });
});
