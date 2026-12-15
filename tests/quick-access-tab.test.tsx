import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { type ClientPlaces, placesOver } from "../src/client-places";
import type { CriteriaRecord } from "../src/criteria";
import { GAME_MENU_RECORD } from "../src/game-menu";
import { createQuickAccessTab } from "../src/index";
import { memoizedListOf } from "../src/mounted";
import { PANEL_LIST_INPUTS, PANEL_ROOT_RECORD, committedRoot } from "../src/quick-access";
import {
  QUICK_ACCESS_TAB_MARK,
  type QuickAccessTabDeps,
  followDocument,
  quickAccessTabOver,
  tabKeyFor,
  tabKeyOf,
  tabMarkOf,
  tabPlaceIn,
} from "../src/quick-access-tab";
import { QUICK_ACCESS_TABS_RECORD, panelRootOf } from "../src/quick-access-tabs";
import { hookStates } from "../src/tree";
import { BUILD, isPluginRoot, mountClient, quickAccessPanel, scopeOver } from "./stand-in";

const VERIFIED = [{ build: BUILD }];
const verified = (record: CriteriaRecord): CriteriaRecord => ({
  ...record,
  verified: VERIFIED,
  groups: record.groups.map((group) => ({ ...group, verified: VERIFIED })),
});
const RECORDS = {
  quickAccess: verified(PANEL_ROOT_RECORD),
  gameMenu: verified(GAME_MENU_RECORD),
  quickAccessTabs: verified(QUICK_ACCESS_TABS_RECORD),
};

// The client's six tabs in the Deck's order, and another party's last.
const STRIP = [0, 3, 4, 5, 7, 6, 2718];

const reader = (): ClientPlaces =>
  placesOver({ scope: scopeOver(), records: RECORDS, pluginRoot: isPluginRoot });

const content = (name: string) => ({
  icon: <i>{name}</i>,
  label: name,
  panel: <p>{name}</p>,
});

// The followers the tabs made, each called inside React's act as the panel's document changes.
function followers() {
  const made: { document: Document; changed: () => void; stopped: boolean }[] = [];
  const follow = (document: Document, changed: () => void) => {
    const one = { document, changed, stopped: false };
    made.push(one);
    return () => {
      one.stopped = true;
    };
  };
  const change = () =>
    React.act(() => {
      for (const one of made.filter((each) => !each.stopped)) one.changed();
    });
  return { made, follow, change };
}

async function panelWith(tabs = STRIP) {
  const panel = quickAccessPanel();
  const mounted = mountClient(panel.draw({ tabs }));
  const places = reader();
  await places.read();
  const strip = () =>
    Array.from(panel.panelDocument.querySelectorAll('[role="tablist"] button'), (button) =>
      Number(button.id.replace("quickaccess_tab_", "")),
    );
  return { panel, mounted, places, strip, ...followers() };
}

type Made = Awaited<ReturnType<typeof panelWith>>;

const tabIn = (made: Made, id: string, more: Partial<QuickAccessTabDeps> = {}) =>
  quickAccessTabOver({
    places: made.places,
    id,
    order: 0,
    arrival: 1,
    follow: made.follow,
    ...more,
  });

// Calls each inside React's act, so each render they ask for is drawn before the next line.
const act = (...calls: (() => unknown)[]) =>
  React.act(() => {
    for (const call of calls) call();
  });

describe("a tab of your own in the Quick Access strip", () => {
  it("shows right after the performance tab, at once", async () => {
    const made = await panelWith();
    const tab = tabIn(made, "my-plugin");
    let state: string | undefined;
    act(() => {
      state = tab.show(content("mine"));
    });
    expect(state).toBe("shown");
    expect(tab.key).toBe(tabKeyOf("my-plugin"));
    expect(made.strip()).toEqual([0, 3, 4, 5, tab.key, 7, 6, 2718]);
    expect(made.made.map((one) => one.document)).toEqual([made.panel.panelDocument]);
  });

  it("keeps its key for its id, above every key the client uses", () => {
    expect(tabKeyOf("my-plugin")).toBe(tabKeyOf("my-plugin"));
    expect(tabKeyOf("my-plugin")).not.toBe(tabKeyOf("my-plugin-2"));
    for (const id of ["", "a", "my-plugin", "ñ✓"]) {
      expect(tabKeyOf(id)).toBeGreaterThanOrEqual(10_000);
      expect(tabKeyOf(id)).toBeLessThan(2 ** 31);
    }
  });

  it("is put back in a list the client makes anew", async () => {
    const made = await panelWith();
    const tab = tabIn(made, "my-plugin");
    act(() => tab.show(content("mine")));
    made.mounted.render(made.panel.draw({ tabs: STRIP, generation: 1 }));
    expect(made.strip()).toEqual(STRIP);
    made.change();
    expect(made.strip()).toEqual([0, 3, 4, 5, tab.key, 7, 6, 2718]);
    expect(tab.state()).toBe("shown");
  });

  it("gives new content in place, and leaves nothing once taken off", async () => {
    const made = await panelWith();
    const tab = tabIn(made, "my-plugin");
    act(() => tab.show(content("first")));
    act(() => tab.show(content("second")));
    expect(made.strip()).toEqual([0, 3, 4, 5, tab.key, 7, 6, 2718]);
    expect(tabsListLabel(made)).toEqual(["second"]);
    act(() => tab.remove());
    expect(made.strip()).toEqual(STRIP);
    expect(tab.state()).toBe("off");
    expect(made.made.every((one) => one.stopped)).toBe(true);
    made.change();
    expect(made.strip()).toEqual(STRIP);
    act(() => tab.remove());
    expect(tab.state()).toBe("off");
  });

  it("keeps out of a list where an entry that is not its own has its key", async () => {
    const made = await panelWith([...STRIP, tabKeyOf("my-plugin")]);
    const tab = tabIn(made, "my-plugin");
    expect(tab.show(content("mine"))).toBe("key-taken");
    expect(made.strip()).toEqual([...STRIP, tab.key]);
  });

  it("orders the tabs of several plugins by order, then by when each was made", async () => {
    const made = await panelWith();
    const late = tabIn(made, "late", { order: 5, arrival: 1 });
    const first = tabIn(made, "first", { order: 0, arrival: 3 });
    const second = tabIn(made, "second", { order: 0, arrival: 4 });
    act(
      () => late.show(content("late")),
      () => second.show(content("second")),
      () => first.show(content("first")),
    );
    expect(made.strip()).toEqual([0, 3, 4, 5, first.key, second.key, late.key, 7, 6, 2718]);
  });

  it("keeps the tabs of two plugins in one block after performance, by order", async () => {
    const made = await panelWith();
    const lower = tabIn(made, "lower", { order: 10, arrival: 2 });
    const higher = tabIn(made, "higher", { order: 20, arrival: 1 });
    act(() => higher.show(content("higher")));
    act(() => lower.show(content("lower")));
    expect(made.strip()).toEqual([0, 3, 4, 5, lower.key, higher.key, 7, 6, 2718]);
    act(() => lower.remove());
    expect(made.strip()).toEqual([0, 3, 4, 5, higher.key, 7, 6, 2718]);
    act(() => lower.show(content("lower")));
    expect(made.strip()).toEqual([0, 3, 4, 5, lower.key, higher.key, 7, 6, 2718]);
  });

  it("stays behind an entry another party keeps right after performance", async () => {
    const made = await panelWith([0, 3, 4, 5, 1618, 7, 6, 2718]);
    const tab = tabIn(made, "my-plugin");
    act(() => tab.show(content("mine")));
    expect(made.strip()).toEqual([0, 3, 4, 5, 1618, tab.key, 7, 6, 2718]);
  });

  it("is not moved when another party puts an entry right after performance later", async () => {
    const made = await panelWith();
    const first = tabIn(made, "first", { order: 10 });
    const second = tabIn(made, "second", { order: 20 });
    act(() => first.show(content("first")));
    listOf(made).splice(4, 0, { key: 1618 });
    made.mounted.render(made.panel.draw({ tabs: STRIP, shown: false }));
    made.change();
    expect(made.strip()).toEqual([0, 3, 4, 5, 1618, first.key, 7, 6, 2718]);
    act(() => second.show(content("second")));
    expect(made.strip()).toEqual([0, 3, 4, 5, 1618, first.key, second.key, 7, 6, 2718]);
  });

  it("shares one tab between two copies with the same id: the one made later", async () => {
    const made = await panelWith();
    const older = tabIn(made, "my-plugin", { arrival: 1 });
    const newer = tabIn(made, "my-plugin", { arrival: 2 });
    act(() => older.show(content("old")));
    act(() => newer.show(content("new")));
    expect(made.strip()).toEqual([0, 3, 4, 5, newer.key, 7, 6, 2718]);
    made.change();
    expect(older.state()).toBe("newer-copy");
    expect(newer.state()).toBe("shown");
    expect(tabsListLabel(made)).toEqual(["new"]);
    act(() => older.show(content("old")));
    expect(older.state()).toBe("newer-copy");
    expect(tabsListLabel(made)).toEqual(["new"]);
  });

  it("is not found until the places reader finds the root, and asks it to read", async () => {
    const panel = quickAccessPanel();
    mountClient(panel.draw({ tabs: STRIP }));
    const places = reader();
    const { follow } = followers();
    const tab = quickAccessTabOver({ places, id: "my-plugin", order: 0, arrival: 1, follow });
    expect(tab.show(content("mine"))).toBe("not-found");
    await React.act(() => vi.waitFor(() => expect(tab.state()).toBe("shown")));
    const keys = Array.from(panel.panelDocument.querySelectorAll('[role="tablist"] button'), (b) =>
      Number(b.id.replace("quickaccess_tab_", "")),
    );
    expect(keys).toContain(tab.key);
  });

  it("returns once the panel's root mounts again", async () => {
    const made = await panelWith();
    const tab = tabIn(made, "my-plugin");
    act(() => tab.show(content("mine")));
    made.mounted.render(made.panel.draw({ tabs: STRIP, key: "again" }));
    expect(made.strip()).toEqual(STRIP);
    made.change();
    expect(tab.state()).toBe("not-found");
    await React.act(() => vi.waitFor(() => expect(tab.state()).toBe("shown")));
    expect(made.strip()).toEqual([0, 3, 4, 5, tab.key, 7, 6, 2718]);
  });

  it("is made with an order of 0 unless given a finite one", async () => {
    const made = await panelWith();
    const plain = createQuickAccessTab({ places: made.places, id: "plain", order: Number.NaN });
    const ahead = createQuickAccessTab({ places: made.places, id: "ahead", order: -1 });
    act(
      () => plain.show(content("plain")),
      () => ahead.show(content("ahead")),
    );
    expect(made.strip()).toEqual([0, 3, 4, 5, ahead.key, plain.key, 7, 6, 2718]);
    act(
      () => plain.remove(),
      () => ahead.remove(),
    );
    expect(made.strip()).toEqual(STRIP);
  });
});

describe("telling where a tab stands", () => {
  // The states a tab told one listener, in order.
  const heard = (tab: { subscribe(onState: (state: string) => void): () => void }) => {
    const states: string[] = [];
    const stop = tab.subscribe((state) => states.push(state));
    return { states, stop };
  };

  it("tells not-found, then shown once the places reader finds the root", async () => {
    const panel = quickAccessPanel();
    mountClient(panel.draw({ tabs: STRIP }));
    const { follow } = followers();
    const tab = quickAccessTabOver({
      places: reader(),
      id: "my-plugin",
      order: 0,
      arrival: 1,
      follow,
    });
    const { states } = heard(tab);
    tab.show(content("mine"));
    expect(states).toEqual(["not-found"]);
    await React.act(() => vi.waitFor(() => expect(states).toEqual(["not-found", "shown"])));
  });

  it("tells each change once, and not a state the tab already had", async () => {
    const made = await panelWith();
    const tab = tabIn(made, "my-plugin");
    const { states } = heard(tab);
    act(() => tab.show(content("first")));
    act(() => tab.show(content("second")));
    made.change();
    expect(states).toEqual(["shown"]);
  });

  it("tells shown, then newer-copy once a later copy shows", async () => {
    const made = await panelWith();
    const older = tabIn(made, "my-plugin", { arrival: 1 });
    const newer = tabIn(made, "my-plugin", { arrival: 2 });
    const { states } = heard(older);
    act(() => older.show(content("old")));
    act(() => newer.show(content("new")));
    made.change();
    expect(states).toEqual(["shown", "newer-copy"]);
  });

  it("tells off once taken off", async () => {
    const made = await panelWith();
    const tab = tabIn(made, "my-plugin");
    const { states } = heard(tab);
    act(() => tab.show(content("mine")));
    act(() => tab.remove());
    expect(states).toEqual(["shown", "off"]);
  });

  it("tells nothing more after the remover is called", async () => {
    const made = await panelWith();
    const tab = tabIn(made, "my-plugin");
    const { states, stop } = heard(tab);
    act(() => tab.show(content("mine")));
    stop();
    act(() => tab.remove());
    expect(states).toEqual(["shown"]);
  });

  it("tells every listener when one throws", async () => {
    const made = await panelWith();
    const tab = tabIn(made, "my-plugin");
    tab.subscribe(() => {
      throw new Error("a listener's own");
    });
    const { states } = heard(tab);
    act(() => tab.show(content("mine")));
    expect(states).toEqual(["shown"]);
    expect(tab.state()).toBe("shown");
  });

  it("tells no listener an older state after a newer one", async () => {
    const made = await panelWith();
    const tab = tabIn(made, "my-plugin");
    tab.subscribe((state) => {
      if (state === "shown") tab.remove();
    });
    const { states } = heard(tab);
    act(() => tab.show(content("mine")));
    expect(states).toEqual(["off"]);
    expect(made.strip()).toEqual(STRIP);
  });
});

// The panel's list as the root holds it now.
function listOf(made: Made): unknown[] {
  const tabs = made.places.quickAccessTabs;
  const root = tabs && committedRoot(panelRootOf(tabs));
  return (root && memoizedListOf(root, PANEL_LIST_INPUTS, { hookStates })) ?? [];
}

// The labels of the package's entries in the panel's list now.
function tabsListLabel(made: Made): string[] {
  return listOf(made)
    .filter((entry) => tabMarkOf(entry))
    .map((entry) => (entry as { strTitle: string }).strTitle);
}

describe("a tab with a key of its caller's", () => {
  it("takes the key given in place of its id's", async () => {
    const made = await panelWith();
    const tab = createQuickAccessTab({ places: made.places, id: "my-plugin", key: 3170 });
    expect(tab.key).toBe(3170);
    act(() => tab.show(content("mine")));
    expect(tab.state()).toBe("shown");
    expect(made.strip()).toEqual([0, 3, 4, 5, 3170, 7, 6, 2718]);
  });

  it("keeps out of a list where another entry has that key, and takes no other", async () => {
    const made = await panelWith([0, 3, 4, 5, 3170, 7, 6, 2718]);
    const tab = createQuickAccessTab({ places: made.places, id: "my-plugin", key: 3170 });
    expect(tab.show(content("mine"))).toBe("key-taken");
    expect(tab.key).toBe(3170);
    expect(made.strip()).toEqual([0, 3, 4, 5, 3170, 7, 6, 2718]);
  });

  it("takes its id's key without one, or with one that is not a whole number", () => {
    expect(tabKeyFor("my-plugin")).toBe(tabKeyOf("my-plugin"));
    for (const key of [1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])
      expect(tabKeyFor("my-plugin", key)).toBe(tabKeyOf("my-plugin"));
    expect(tabKeyFor("my-plugin", 0)).toBe(0);
    expect(tabKeyFor("my-plugin", 3170)).toBe(3170);
  });
});

describe("the marks and places of the package's tabs", () => {
  const mark = (order: number, arrival: number, id = "x") => ({
    key: 1,
    [QUICK_ACCESS_TAB_MARK]: { id, order, arrival },
  });

  it("reads a mark only when it has its three fields", () => {
    expect(tabMarkOf(mark(0, 1))).toEqual({ id: "x", order: 0, arrival: 1 });
    for (const entry of [
      null,
      5,
      { key: 1 },
      { [QUICK_ACCESS_TAB_MARK]: { id: 1, order: 0, arrival: 0 } },
    ])
      expect(tabMarkOf(entry)).toBeUndefined();
  });

  it("places a tab after performance, or the client's last tab, and the marked before it", () => {
    const list = [{ key: 0 }, { key: 4 }, mark(0, 1), { key: 2718 }, mark(3, 0)];
    expect(tabPlaceIn(list, { id: "y", order: 0, arrival: 2 })).toBe(3);
    expect(tabPlaceIn(list, { id: "y", order: 0, arrival: 0 })).toBe(2);
    expect(tabPlaceIn(list, { id: "y", order: 9, arrival: 0 })).toBe(5);
    expect(tabPlaceIn([{ key: 2718 }], { id: "y", order: 0, arrival: 0 })).toBe(1);
    const withPerformance = [{ key: 0 }, { key: 5 }, mark(0, 1), { key: 3170 }, { key: 7 }];
    expect(tabPlaceIn(withPerformance, { id: "y", order: 0, arrival: 0 })).toBe(2);
    expect(tabPlaceIn(withPerformance, { id: "y", order: 0, arrival: 2 })).toBe(3);
    const withParty = [{ key: 5 }, { key: 1618 }, { key: 1619 }, { key: 7 }];
    expect(tabPlaceIn(withParty, { id: "y", order: 0, arrival: 0 })).toBe(3);
  });
});

describe("following the panel's document", () => {
  it("tells of each change in the document's tree until taken off", async () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const inner = frame.contentDocument as Document;
    let told = 0;
    const stop = followDocument(inner, () => told++);
    inner.body.append(inner.createElement("div"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(told).toBe(1);
    stop();
    inner.body.append(inner.createElement("div"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(told).toBe(1);
    frame.remove();
  });

  it("follows nothing in a document without a window", () => {
    const loose = document.implementation.createHTMLDocument("x");
    expect(() => followDocument(loose, () => {})()).not.toThrow();
  });
});
