import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { type ClientPlaces, PLACES_READ_ALONE, placesOver } from "../src/client-places";
import type { CriteriaRecord } from "../src/criteria";
import { validateCriteriaRecord } from "../src/criteria-validation";
import { GAME_MENU_RECORD, MENU_INITIAL_ITEM, menuPartsOf, topLevelListOf } from "../src/game-menu";
import { memoizedListOf, indexMounted } from "../src/mounted";
import { PANEL_ROOT_RECORD, panelChain, readPanel } from "../src/quick-access";
import { hookStates, rootContainersOf } from "../src/tree";
import {
  BUILD,
  agentOf,
  gameMenu,
  isPluginRoot,
  mountClient,
  notingScope,
  plainTree,
  pluginRoot,
  quickAccessPanel,
  recordsBelow,
  refusing,
  scopeOver,
  workOn,
} from "./stand-in";

const h = React.createElement;

const VERIFIED = [{ build: BUILD }];
const verified = (record: CriteriaRecord): CriteriaRecord => ({
  ...record,
  verified: VERIFIED,
  groups: record.groups.map((group) => ({ ...group, verified: VERIFIED })),
});
const RECORDS = { quickAccess: verified(PANEL_ROOT_RECORD), gameMenu: verified(GAME_MENU_RECORD) };

const reader = (deps: Partial<Parameters<typeof placesOver>[0]> = {}): ClientPlaces =>
  placesOver({ scope: scopeOver(), records: RECORDS, pluginRoot: isPluginRoot, ...deps });

const lineOf = (places: ClientPlaces, name: "quickAccess" | "gameMenu") => {
  const line = places.report().places.find((place) => place.name === name);
  if (!line) throw new Error(`no place ${name}`);
  return line;
};

const mainWidth = (width: number) =>
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });

const resize = (view: Window, width: number, height: number) =>
  Object.defineProperties(view, {
    innerWidth: { value: width, configurable: true },
    innerHeight: { value: height, configurable: true },
  });

describe("the places reader", () => {
  it("reads nothing until asked and joins a request to the read under way", async () => {
    const panel = quickAccessPanel();
    const menu = gameMenu();
    mountClient([panel.draw(), menu.draw()]);
    const places = reader();
    expect(places.report().places.map((place) => place.reason)).toEqual([
      "not-read",
      "not-read",
      "not-read",
    ]);
    expect(places.quickAccess).toBeNull();

    const [one, two] = await Promise.all([places.read(), places.read()]);
    expect(one).toBe(two);
    expect(places.report().reads).toBe(1);
    await places.read();
    expect(places.report().reads).toBe(1);
  });

  it("writes nothing and leaves no global, listener or timer of its own", async () => {
    const panel = quickAccessPanel();
    const menu = gameMenu();
    mountClient([panel.draw(), menu.draw()]);
    const globals = Object.getOwnPropertyNames(globalThis).sort();
    const nodes = document.querySelectorAll("*").length;
    const prototype = Object.getOwnPropertyNames(menu.AppMenu.prototype).join();
    const listen = vi.spyOn(EventTarget.prototype, "addEventListener");
    const timer = vi.spyOn(globalThis, "setTimeout");
    const repeating = vi.spyOn(globalThis, "setInterval");
    const scope = scopeOver();

    const places = reader({ scope });
    await places.read();
    places.quickAccess?.measure();
    places.gameMenu?.topLevelOf(menu.listOf());

    expect(places.quickAccess).not.toBeNull();
    expect(places.gameMenu).not.toBeNull();
    expect(Object.getOwnPropertyNames(globalThis).sort()).toEqual(globals);
    expect(document.querySelectorAll("*").length).toBe(nodes);
    expect(Object.getOwnPropertyNames(menu.AppMenu.prototype).join()).toBe(prototype);
    expect(listen).not.toHaveBeenCalled();
    // Each timer is one of the scheduler it was given, and none is left once the read answers.
    expect(timer).toHaveBeenCalledTimes(scope.scheduled());
    expect(scope.outstanding()).toBe(0);
    expect(repeating).not.toHaveBeenCalled();
    for (const spy of [listen, timer, repeating]) spy.mockRestore();
  });

  it("leaves what a long read did not reach for the next, and reads no tree as none", async () => {
    mountClient([quickAccessPanel().draw(), gameMenu().draw()]);
    let clock = 0;
    const slow = reader({ scope: scopeOver(undefined, () => (clock += 1_500)) });
    await slow.read();
    expect(lineOf(slow, "gameMenu")).toMatchObject({ reason: "not-reached", readsLeft: 9 });

    const empty = document.implementation.createHTMLDocument("empty");
    const bare = reader({ scope: { ...scopeOver(), document: empty } });
    await bare.read();
    expect(bare.report().places.map((place) => place.reason)).toEqual([
      "no-tree",
      "no-tree",
      "no-tree",
    ]);
  });

  it("searches a place never verified alone, and hands out neither it nor its value", async () => {
    mountClient([quickAccessPanel().draw(), gameMenu().draw()]);
    const unverified = reader({
      records: {
        quickAccess: { ...PANEL_ROOT_RECORD, verified: [] },
        gameMenu: { ...GAME_MENU_RECORD, verified: [] },
      },
    });
    await unverified.read();
    expect(unverified.quickAccess).toBeNull();
    expect(unverified.gameMenu).toBeNull();
    expect(lineOf(unverified, "quickAccess")).toMatchObject({ reason: "unverified", readsLeft: 0 });
    expect(lineOf(unverified, "gameMenu")).toMatchObject({ reason: "unverified", readsLeft: 0 });

    // As published: both read alone on builds that run ES modules.
    const published = placesOver({ scope: scopeOver() });
    await published.read();
    expect(published.quickAccess).not.toBeNull();
    expect(published.gameMenu).not.toBeNull();
    expect(lineOf(published, "quickAccess").verifiedBuilds).toEqual([
      "1795048523",
      "1795567705",
      "1797808375",
      "1797911173",
      "1798075442",
    ]);
    expect(lineOf(published, "gameMenu").verifiedBuilds).toEqual(["1795567705", "1798075442"]);
    expect(PLACES_READ_ALONE.gameMenu).toEqual([{ build: "1795567705" }, { build: "1798075442" }]);
    expect(GAME_MENU_RECORD.verified).toEqual([{ build: "1795567705" }, { build: "1798075442" }]);
    expect(validateCriteriaRecord(PANEL_ROOT_RECORD)).toEqual([]);
    expect(validateCriteriaRecord(GAME_MENU_RECORD)).toEqual([]);
  });

  it("refuses a host's record that changed since it was verified, as the reader is made", async () => {
    mountClient([quickAccessPanel().draw(), gameMenu().draw()]);
    const stale = { ...RECORDS.gameMenu, fingerprint: "00000000" };
    const places = reader({ records: { ...RECORDS, gameMenu: stale } });

    expect(lineOf(places, "gameMenu")).toMatchObject({
      reason: "unverified",
      readsLeft: 0,
      detail: expect.stringContaining("changed since it was verified"),
    });
    await places.read();
    expect(places.gameMenu).toBeNull();
    expect(places.quickAccess).not.toBeNull();
    expect(lineOf(places, "gameMenu")).toMatchObject({ reason: "unverified", durationMs: 0 });
  });

  it("throws nothing at a proxy that throws, and finds the places once it is gone", async () => {
    mountClient([quickAccessPanel().draw(), gameMenu().draw()]);
    const parent = recordsBelow()[0] as ReturnType<typeof recordsBelow>[number];
    const child = parent.child;
    parent.child = refusing as typeof child;
    const places = reader();
    await places.read();
    parent.child = child;

    expect(places.quickAccess).toBeNull();
    expect(lineOf(places, "quickAccess").reason).toBe("not-read");
    await places.read();
    expect(places.quickAccess).not.toBeNull();
    expect(places.gameMenu).not.toBeNull();
  });

  it("finds a place once the client mounts it, while reads are left", async () => {
    const panel = quickAccessPanel();
    const menu = gameMenu();
    const mounted = mountClient(null);
    const scope = scopeOver();
    const places = reader({ scope });
    await places.read();
    expect(lineOf(places, "quickAccess")).toMatchObject({ reason: "not-found", readsLeft: 8 });

    mounted.render([panel.draw()]);
    await places.read();
    expect(places.quickAccess).not.toBeNull();
    for (let i = 0; i < 12; i++) await places.read();
    expect(lineOf(places, "gameMenu")).toMatchObject({ reason: "not-found", readsLeft: 0 });
    const before = scope.scheduled();
    mounted.render([panel.draw(), menu.draw()]);
    await places.read();
    expect(places.gameMenu).toBeNull();
    expect(scope.scheduled()).toBe(before);
  });

  it("finds the panel again however often the client makes it anew", async () => {
    const mounted = mountClient(quickAccessPanel().draw());
    const scope = scopeOver();
    const places = reader({ scope });
    await places.read();
    for (let turn = 0; turn < 12; turn++) {
      mounted.render(null);
      await places.read();
      expect(places.quickAccessTabs).toBeNull();
      mounted.render(quickAccessPanel().draw());
      const { reads } = places.report();
      await places.read();
      expect(places.quickAccess).not.toBeNull();
      expect(places.quickAccessTabs).not.toBeNull();
      expect(places.report().reads).toBe(reads + 1);
    }
    const before = scope.scheduled();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(scope.scheduled()).toBe(before);
  });

  it("still looks for a panel that stays away, later once no read is left", async () => {
    let now = 0;
    const waits: { ms: number; task: () => void }[] = [];
    const after = (ms: number, task: () => void) => {
      waits.push({ ms, task });
      return () => {};
    };
    const mounted = mountClient([quickAccessPanel().draw(), gameMenu().draw()]);
    const places = reader({ scope: scopeOver(undefined, () => now), after });
    await places.read();
    mounted.render(null);
    for (let asked = 0; asked < 9; asked++) await places.read();
    const { reads } = places.report();
    expect(lineOf(places, "quickAccess")).toMatchObject({ readsLeft: 0, canJoin: true });
    expect(waits).toEqual([]);

    // Back within the rest: the one ask made then is the one that finds it.
    now += 500;
    mounted.render(quickAccessPanel().draw());
    const asked = Array.from({ length: 50 }, () => places.read());
    expect(waits.map(({ ms }) => ms)).toEqual([1_500]);
    expect(places.report().reads).toBe(reads);
    now += 1_500;
    waits[0]?.task();
    await Promise.all(asked);
    expect(places.report().reads).toBe(reads + 1);
    expect(places.quickAccess).not.toBeNull();
    expect(places.quickAccessTabs).not.toBeNull();
  });

  it("says when a place can no longer join", async () => {
    mountClient(null);
    const places = reader();
    for (let asked = 0; asked < 9; asked++) await places.read();
    expect(lineOf(places, "quickAccess")).toMatchObject({ readsLeft: 0, canJoin: false });
    const { reads } = places.report();
    await places.read();
    expect(places.report().reads).toBe(reads);
  });

  it("reports counts and kinds on a named and an unnamed build", async () => {
    mountClient([
      quickAccessPanel().draw(),
      gameMenu().draw({ appId: 918_273_645, listApp: 546_372_819 }),
    ]);
    const named = reader();
    const text = JSON.stringify(await named.read());
    expect(named.report()).toMatchObject({ build: BUILD, unnamedBuild: false, reads: 1 });
    expect(named.report().records).toBeGreaterThan(60);
    for (const word of ["play", "properties", "manage", "tabs", "918273645", "546372819"])
      expect(text).not.toContain(word);

    const other = reader({ scope: scopeOver(agentOf("1")) });
    await other.read();
    expect(other.report()).toMatchObject({ build: "1", unnamedBuild: true });
    const none = reader({ scope: scopeOver(agentOf(null)) });
    await none.read();
    expect(none.report()).toMatchObject({ build: null, unnamedBuild: true });
  });

  it("tells each subscriber once per change, beside one that throws", async () => {
    const panel = quickAccessPanel();
    const mounted = mountClient(panel.draw());
    const places = reader();
    const told = vi.fn();
    places.subscribe(() => {
      throw new Error("a subscriber's own");
    });
    const remove = places.subscribe(told);
    await places.read();
    expect(told).toHaveBeenCalledTimes(1);
    await places.read();
    expect(told).toHaveBeenCalledTimes(1);
    mounted.render(null);
    await places.read();
    expect(told).toHaveBeenCalledTimes(2);
    remove();
    mounted.render(panel.draw());
    await places.read();
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("stays within its timer's limit in every task, counting none of the client's own work", async () => {
    const clock = { at: 0, advance: 0.0005 };
    const tree = plainTree(clock);
    const scope = notingScope(clock);
    const places = reader({ scope });
    await places.read();
    const taskTimes = scope.taskTimes();
    const work = taskTimes.reduce((total, time) => total + time, 0);
    expect(places.quickAccess?.element()).toBe(tree.box);
    expect(lineOf(places, "gameMenu")).toMatchObject({ reason: "not-found" });
    expect(Math.max(...taskTimes)).toBeLessThanOrEqual(8);
    // One more task before each of the three places, and no more than the work asks for.
    expect(taskTimes.length - 1).toBeLessThanOrEqual(3 + Math.floor(work / 6));

    clock.advance = 0;
    const still = notingScope(clock);
    const same = reader({ scope: still });
    await same.read();
    expect(still.taskTimes()).toHaveLength(4);
    expect(same.quickAccess?.element()).toBe(tree.box);
    expect(lineOf(same, "gameMenu")).toMatchObject({ reason: "not-found" });
  });

  it("keeps to its limit where the records are costly to judge", async () => {
    const clock = { at: 0, advance: 0.0005 };
    // Twenty hooks on each record: the panel root's record is judged by its hooks.
    const tree = plainTree(clock, 20);
    const scope = notingScope(clock);
    const places = reader({ scope });
    await places.read();
    expect(places.quickAccess?.element()).toBe(tree.box);
    expect(Math.max(...scope.taskTimes())).toBeLessThanOrEqual(8);
  });

  it("does not count what the asking task does once the call returns", async () => {
    const clock = { at: 0, advance: 0.0005 };
    // A first root container indexed in the asking task, then the tree that costs.
    mountClient(null);
    const tree = plainTree(clock);
    const taskTimesOf = async (afterAsking: () => void) => {
      const scope = notingScope(clock);
      const places = reader({ scope });
      const reading = places.read();
      // The asking task's share is over when the call returns.
      const first = scope.taskTimes()[0];
      afterAsking();
      await reading;
      expect(scope.taskTimes()[0]).toBe(first);
      expect(places.quickAccess?.element()).toBe(tree.box);
      // Each share is a whole number of the clock's ticks, so four decimals tell them apart.
      return scope.taskTimes().map((time) => time.toFixed(4));
    };
    const idle = await taskTimesOf(() => undefined);
    expect(await taskTimesOf(() => workOn(clock))).toEqual(idle);
  });

  it("moves to a new task before each part of a search once its timer is spent", async () => {
    mountClient(quickAccessPanel().draw(), 0);
    // Every look at the clock finds the timer spent.
    let clock = 0;
    const boxAtEachTask: boolean[] = [];
    const places = reader({
      scope: {
        ...scopeOver(undefined, () => (clock += 6)),
        later: (task) => {
          boxAtEachTask.push(places.quickAccess !== null);
          setTimeout(task, 0);
        },
      },
    });
    await places.read();

    // The index. The box: its search, the listing, the judging, the resolving, the confirming and
    // the walk to the box. The game menu, not found: its search, the listing, the judging, the
    // resolving and what its list fell short of. The tabs, never verified: the box's six, the last
    // one reading nothing.
    expect(boxAtEachTask).toHaveLength(1 + 6 + 5 + 6);
    // The box is there only from the task the walk to it runs in.
    expect(boxAtEachTask.indexOf(true)).toBe(1 + 6);
  });
});

describe("the Quick Access box", () => {
  it("tells the panel's root from a root whose tab list has other inputs", async () => {
    const one = quickAccessPanel();
    const mounted = mountClient(one.draw());
    const places = reader();
    await places.read();
    expect(places.quickAccess?.element()?.className).toBe("box");

    mounted.render(quickAccessPanel().draw({ inputs: 11 }));
    const eleven = reader();
    await eleven.read();
    expect(lineOf(eleven, "quickAccess")).toMatchObject({ reason: "not-found" });

    const two = quickAccessPanel();
    mounted.render([one.draw(), h(React.Fragment, { key: "second" }, two.draw())]);
    const both = reader();
    await both.read();
    expect(lineOf(both, "quickAccess")).toMatchObject({
      reason: "several-candidates",
      detail: "2 candidates",
    });
  });

  it("reads the box above the portal and refuses a root it cannot reach one from", async () => {
    const panel = quickAccessPanel();
    const mounted = mountClient(panel.draw({ portal: false }));
    const nowhere = reader();
    await nowhere.read();
    expect(lineOf(nowhere, "quickAccess")).toMatchObject({
      reason: "confirmation-failed",
      detail: "no portal above the panel's root",
    });

    mounted.render(panel.draw({ layer: false }));
    const bare = reader();
    await bare.read();
    expect(lineOf(bare, "quickAccess")).toMatchObject({ reason: "confirmation-failed" });

    mounted.render(panel.draw());
    const places = reader();
    await places.read();
    expect(places.quickAccess?.panelDocument()).toBe(panel.panelDocument);
  });

  it("measures the box narrow, then wide, shown or not, and nothing once it is gone", async () => {
    const panel = quickAccessPanel();
    const mounted = mountClient(panel.draw());
    mainWidth(1_280);
    const places = reader();
    await places.read();
    const box = places.quickAccess;
    const element = box?.element();
    if (!box || !element) throw new Error("no box");
    const panelWindow = panel.panelDocument.defaultView as Window;
    const size = { width: panelWindow.innerWidth, height: panelWindow.innerHeight };

    panel.place(element, 932);
    expect(box.measure()).toEqual({ shown: true, wide: false, narrow: 348, window: size });
    panel.place(element, 426);
    expect(box.measure()).toEqual({ shown: true, wide: true, narrow: null, window: size });
    mounted.render(panel.draw({ shown: false, visible: true }));
    expect(box.measure()?.shown).toBe(false);
    mounted.render(null);
    expect(box.element()).toBeNull();
    expect(box.measure()).toBeNull();
    expect(box.panelDocument()).toBeNull();
  });

  it("tells the panel shown by its root's active prop alone", async () => {
    const panel = quickAccessPanel();
    const mounted = mountClient(panel.draw());
    const places = reader();
    await places.read();
    const box = places.quickAccess;
    const element = box?.element();
    if (!box || !element) throw new Error("no box");
    panel.place(element, 932);

    const shownWith = (shown: boolean, visible: boolean) => {
      mounted.render(panel.draw({ shown, visible }));
      return box.measure()?.shown;
    };
    expect(shownWith(true, true)).toBe(true);
    expect(shownWith(true, false)).toBe(true);
    expect(shownWith(false, true)).toBe(false);
    expect(shownWith(false, false)).toBe(false);
  });

  it("measures a closed panel as neither wide nor narrow", async () => {
    const panel = quickAccessPanel();
    mountClient(panel.draw({ shown: false }));
    mainWidth(1_280);
    const places = reader();
    await places.read();
    const box = places.quickAccess;
    const element = box?.element();
    if (!box || !element) throw new Error("no box");
    const panelWindow = panel.panelDocument.defaultView as Window;
    const closed = { shown: false, wide: false, narrow: null };

    panel.hide(element);
    // The panel's window before its first opening, then from that opening on.
    resize(panelWindow, 1, 1);
    expect(box.measure()).toEqual({ ...closed, window: { width: 1, height: 1 } });
    resize(panelWindow, 854, 454);
    expect(box.measure()).toEqual({ ...closed, window: { width: 854, height: 454 } });
  });

  it("follows a remounted root to a new place", async () => {
    const panel = quickAccessPanel();
    const mounted = mountClient(panel.draw({ key: "first" }));
    const places = reader();
    const told = vi.fn();
    places.subscribe(told);
    await places.read();
    const first = places.quickAccess;

    mounted.render(panel.draw({ key: "second" }));
    expect(first?.element()).toBeNull();
    await places.read();
    expect(places.quickAccess).not.toBe(first);
    expect(places.quickAccess?.element()?.className).toBe("box");
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("reads the box the same when another party's function draws the root", async () => {
    const panel = quickAccessPanel();
    mountClient(panel.draw({ party: true }));
    const places = reader();
    await places.read();
    expect(places.quickAccess?.element()?.className).toBe("box");
  });

  it("gives a host's own read the same box and measure", async () => {
    const panel = quickAccessPanel();
    mountClient(panel.draw());
    mainWidth(1_280);
    const places = reader();
    await places.read();
    const roots = rootContainersOf(document).map((root) => root.record);
    const root = indexMounted(roots, 10_000).records.find(
      (record) => memoizedListOf(record, 12, { hookStates }) !== null,
    );
    const chain = panelChain(root, 0);
    if (typeof chain === "string" || !chain.host) throw new Error("no chain");
    expect(chain.host).toBe(places.quickAccess?.element());
    panel.place(chain.host, 932);
    expect(readPanel(chain.host, panel.panelDocument)).toMatchObject({ wide: false, narrow: 348 });
    expect(places.quickAccess?.measure()).toMatchObject({ wide: false, narrow: 348 });
  });
});

describe("the game menu", () => {
  it("finds the menu's parts only while one shows, never inside a plugin's root", async () => {
    const menu = gameMenu();
    const mounted = mountClient(pluginRoot(menu.draw()));
    const places = reader();
    await places.read();
    expect(lineOf(places, "gameMenu")).toMatchObject({ reason: "not-found" });

    mounted.render([menu.page(), menu.draw()]);
    await places.read();
    expect(places.gameMenu).toMatchObject({
      menu: menu.AppMenu,
      entry: menu.MenuEntry,
      submenu: menu.Submenu,
    });

    mounted.render([menu.draw({}, "one"), menu.draw({ appId: 9 }, "two")]);
    const one = reader();
    await one.read();
    expect(one.gameMenu?.menu).toBe(menu.AppMenu);

    class TwinMenu extends menu.AppMenu {}
    mounted.render([
      menu.draw(),
      h(TwinMenu, { key: "twin", overview: { appid: 9 }, list: menu.listOf({ appId: 9 }) }),
    ]);
    const two = reader();
    await two.read();
    expect(lineOf(two, "gameMenu")).toMatchObject({
      reason: "several-candidates",
      detail: "2 candidates",
    });
  });

  it("leaves out a list that names another app or gives no single entry and submenu", async () => {
    const menu = gameMenu();
    const mounted = mountClient(menu.draw({ listApp: 401 }));
    const cases: [Parameters<typeof menu.draw>[0], string][] = [
      [{ listApp: 401 }, "the list names another app"],
      [{ otherEntries: true }, "2 entry types and 1 submenu types"],
      [{ submenu: false }, "1 entry types and 0 submenu types"],
      [{ ownEntry: true }, "2 entry types and 1 submenu types"],
    ];
    for (const [options, detail] of cases) {
      mounted.render(menu.draw(options));
      const places = reader();
      await places.read();
      expect(lineOf(places, "gameMenu")).toMatchObject({ reason: "not-found" });
      expect(lineOf(places, "gameMenu").detail).toContain(detail);
    }
    mounted.render(menu.draw({ ownEntry: true }));
    const told = reader({ ownElement: menu.own });
    await told.read();
    expect(told.gameMenu?.entry).toBe(menu.MenuEntry);
  });

  it("gives the frozen props that make an item the one the focus starts on", async () => {
    const menu = gameMenu();
    mountClient(menu.draw());
    const places = reader();
    await places.read();
    expect(places.gameMenu?.initialItem).toEqual({ preferredFocus: true });
    expect(places.gameMenu?.initialItem).toBe(MENU_INITIAL_ITEM);
    expect(Object.isFrozen(MENU_INITIAL_ITEM)).toBe(true);
  });

  it("keeps the parts found after the menu closes", async () => {
    const menu = gameMenu();
    const mounted = mountClient(menu.draw());
    const places = reader();
    await places.read();
    const found = places.gameMenu;
    mounted.render(null);
    await places.read();
    expect(places.gameMenu).toBe(found);
    expect(lineOf(places, "gameMenu")).toMatchObject({ found: true, readsLeft: 0 });
  });
});

describe("the top-level list check", () => {
  const menu = gameMenu();
  const parts = { entry: menu.MenuEntry, submenu: menu.Submenu };
  const entries = (count: number) =>
    Array.from({ length: count }, (_, i) => h(menu.MenuEntry, { key: `pad${i}` }, "pad"));

  it("finds each list with its app, the caller's own elements left out", () => {
    const list = menu.listOf();
    expect(topLevelListOf(list, parts)).toEqual({ list, appId: 400, own: 0, others: 4 });
    const shortcut = menu.listOf({ appId: 4_241_608_999 });
    expect(topLevelListOf(shortcut, parts)?.appId).toBe(4_241_608_999);
    const withOwn = [
      ...menu.listOf(),
      h(menu.OwnEntry, { key: "own:entry", overview: { appid: 7 } }),
    ];
    expect(topLevelListOf(withOwn, parts)).toBeNull();
    expect(topLevelListOf(withOwn, parts, undefined, menu.own)?.appId).toBe(400);

    // Four own elements, so 60 and 61 more make 64 and 65.
    expect(topLevelListOf([...list, ...entries(60)], parts)).not.toBeNull();
    expect(topLevelListOf([...list, ...entries(61)], parts)).toBeNull();
    const ownPadding = entries(70).map((entry) => ({ ...entry, key: "own:entry" }));
    expect(topLevelListOf([...list, ...ownPadding], parts, undefined, menu.own)).not.toBeNull();
  });

  it("finds the list the same with an entry or a submenu marked as the initial item", () => {
    const [play, manage, ...rest] = menu.listOf() as React.ReactElement<object>[];
    const initial = (element: React.ReactElement<object>) =>
      React.cloneElement(element, MENU_INITIAL_ITEM);
    const counted = { appId: 400, own: 0, others: 4 };
    expect(topLevelListOf([play, initial(manage), ...rest], parts)).toMatchObject(counted);
    expect(topLevelListOf([initial(play), manage, ...rest], parts)).toMatchObject(counted);
  });

  it("counts the caller's own elements apart from the client's and other parties'", () => {
    const mine = h(menu.OwnEntry, { key: "own:entry", overview: { appid: 7 } });
    const own = [mine, mine];
    const list = [...menu.listOf(), ...entries(2)];
    const counts = (now: readonly unknown[]) => {
      const found = topLevelListOf(now, parts, undefined, menu.own);
      return [found?.own, found?.others];
    };
    expect(counts(list)).toEqual([0, 6]);
    expect(counts([...own, ...list])).toEqual([2, 6]);
    expect(counts([...own, ...list.slice(0, -1)])).toEqual([2, 5]);
  });

  it("names no app from two apps, none, or values that are no app id", () => {
    const carrier = (rgApps: unknown[]) => h(menu.AppList, { key: "carrier", rgApps });
    const base = [
      h(menu.MenuEntry, { key: "e" }, "e"),
      h(menu.Submenu, { key: "s", label: "s" }, []),
    ];
    expect(topLevelListOf([...base, carrier([{ appid: 1 }, { appid: 2 }])], parts)).toBeNull();
    expect(topLevelListOf(base, parts)).toBeNull();
    for (const appid of [0, 2 ** 32, 1.5, "400"])
      expect(topLevelListOf([...base, carrier([{ appid }])], parts)).toBeNull();
    const loose = [
      ...base,
      h(menu.AppList, { key: "id", rgApps: [], appid: 400, app: { appid: 400 } }),
    ];
    expect(topLevelListOf(loose, parts)).toBeNull();
    expect(
      topLevelListOf([...base, carrier([{ appid: 400 }]), carrier([{ appid: 9 }])], parts),
    ).toBeNull();
  });

  it("answers the first array that passes, through a body's container", () => {
    const list = menu.listOf();
    const body = h("div", null, [list, h("span", { key: "label" }), false]);
    expect(topLevelListOf(body, parts)?.list).toBe(list);
    expect(topLevelListOf([list], parts)?.list).toBe(list);
    const submenuList = [
      h(menu.MenuEntry, { key: "m1" }, "one"),
      h(menu.AppList, { key: "a", rgApps: [{ appid: 400 }] }),
    ];
    expect(topLevelListOf(submenuList, parts)).toBeNull();
    expect(topLevelListOf(list, { entry: menu.MenuEntry, submenu: menu.MenuEntry })).toBeNull();
  });

  it("answers a menu's list before a submenu's list that would pass alone", () => {
    // Another party's submenu may hold submenus of its own.
    const inner = [
      h(menu.MenuEntry, { key: "deep" }, "deep"),
      h(menu.Submenu, { key: "deeper", label: "deeper" }, []),
      h(menu.AppList, { key: "apps", rgApps: [{ appid: 400 }] }),
    ];
    expect(topLevelListOf(inner, parts)?.list).toBe(inner);
    const list = [h(menu.Submenu, { key: "party", label: "party" }, inner), ...menu.listOf()];
    expect(topLevelListOf(list, parts)?.list).toBe(list);
    expect(topLevelListOf(h("div", null, list), parts)?.list).toBe(list);
  });

  it("never throws, finishes on props that hold themselves and changes nothing", () => {
    const throwing = Object.defineProperty(
      { $$typeof: Symbol.for("react.transitional.element") },
      "type",
      {
        get() {
          throw new Error("read");
        },
      },
    );
    expect(topLevelListOf([...menu.listOf(), throwing], parts)).toBeNull();
    expect(menuPartsOf([throwing])).toBe("the list could not be read");

    const looping: unknown[] = [];
    looping.push(h("div", { key: "loop", items: looping }));
    expect(topLevelListOf(looping, parts)).toBeNull();

    const list = Object.freeze(menu.listOf());
    expect(topLevelListOf(list, parts)?.list).toBe(list);
    for (const value of [undefined, null, "text", 400, {}, [], [null, false]])
      expect(topLevelListOf(value, parts)).toBeNull();
  });
});
