import React, { act, createContext, useContext, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientPlaces, ClientPlacesReport, PlaceReport } from "../src/client-places";
import { createQuickAccessSections } from "../src/index";
import {
  anchorPlaceOf,
  type QuickAccessAnchor,
  type QuickAccessTabName,
  type QuickAccessTabs,
  SECTION_MARK,
} from "../src/quick-access-tabs";
import { beside, neighborIn, takingOut } from "./neighbor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const Navigation = createContext<object | null>(null);
const Activity = createContext("none");

// A tab panel as the client draws it: an empty first child, then blocks of rows.
function tabPanel(blocks: number): HTMLElement {
  const holder = document.createElement("div");
  holder.setAttribute("role", "tabpanel");
  holder.append(document.createElement("div"));
  for (let i = 0; i < blocks; i++) {
    const block = document.createElement("div");
    block.textContent = `row ${i + 1}`;
    holder.append(block);
  }
  document.body.append(holder);
  return holder;
}

function levelBlock(holder: HTMLElement): void {
  const block = document.createElement("div");
  block.innerHTML = '<div><div role="slider"></div></div><div></div><div><button></button></div>';
  holder.append(block);
}

const showTab = (holder: HTMLElement, shown: boolean) =>
  Object.defineProperty(holder, "offsetHeight", { configurable: true, value: shown ? 300 : 0 });

interface World {
  readonly holders: Partial<Record<QuickAccessTabName, HTMLElement>>;
  strip: QuickAccessTabName[];
  activity: string;
  found: boolean;
  line: Partial<PlaceReport>;
}

interface Client extends World {
  readonly places: ClientPlaces;
}

const NAVIGATION = { children: [] };

function rowsIn(w: World, tab: QuickAccessTabName) {
  const holder = w.holders[tab];
  return holder ? { holder, rows: Array.from(holder.children) } : "not-mounted";
}

function anchorIn(w: World, tab: QuickAccessTabName, at: QuickAccessAnchor) {
  const read = w.strip.length === 0 ? "gone" : rowsIn(w, tab);
  if (typeof read === "string") return read;
  const point = anchorPlaceOf(read, at);
  const navigation = { context: Navigation, value: NAVIGATION };
  const contexts = [navigation, { context: Activity, value: w.activity }];
  return point ? { ...point, navigation, contexts } : "no-level-control";
}

function levelIn(w: World) {
  const read = rowsIn(w, "performance");
  if (typeof read === "string") return read;
  return read.holder.querySelector('[role="slider"]')?.parentElement ?? "no-level-control";
}

// The places reader as the sections see it, over a world each test changes.
function placesOver(w: World): ClientPlaces {
  const listeners = new Set<() => void>();
  const tabs: QuickAccessTabs = {
    inStrip: () => w.strip,
    rows: (tab) => rowsIn(w, tab),
    overlayLevel: () => levelIn(w),
    anchor: (tab, at) => anchorIn(w, tab, at),
  };
  const report = () =>
    ({
      places: [{ name: "quickAccessTabs", found: w.found, readsLeft: 3, canJoin: true, ...w.line }],
    }) as unknown as ClientPlacesReport;
  return {
    get quickAccess() {
      return { element: () => null, panelDocument: () => document, measure: () => null };
    },
    gameMenu: null,
    get quickAccessTabs() {
      return w.found ? tabs : null;
    },
    read: vi.fn(async () => report()),
    report,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

function client(): Client {
  const world: World = {
    holders: {},
    strip: ["notifications", "friends", "quick-settings", "performance"],
    activity: "asleep",
    found: true,
    line: {},
  };
  return Object.assign(world, { places: placesOver(world) });
}

let hidden = true;
const sized: (() => void)[] = [];

class Sizes {
  constructor(private readonly heard: () => void) {
    sized.push(() => this.heard());
  }
  observe() {}
  disconnect() {}
}

async function panel(open: boolean): Promise<void> {
  hidden = !open;
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
}

const settle = () => act(async () => {});

const placed = () => Array.from(document.querySelectorAll("[data-quick-access-section]"));

function Rows({ label, mounted }: { label: string; mounted?: (on: boolean) => void }) {
  const value = useContext(Navigation);
  useEffect(() => {
    mounted?.(true);
    return () => mounted?.(false);
  }, [mounted]);
  return <span data-nav={value ? "in" : "out"}>{label}</span>;
}

const sectionsOf = (c: Client) =>
  createQuickAccessSections({ places: c.places, react: React, root: createRoot });

beforeEach(() => {
  hidden = true;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  vi.stubGlobal("ResizeObserver", Sizes);
});

afterEach(() => {
  document.body.innerHTML = "";
  sized.length = 0;
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Reflect.deleteProperty(document, "hidden");
});

// The performance tab as the client's React draws it, with the level control in its first block.
async function drawnPanel(c: Client) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const draw = (made: number) =>
    root.render(
      <div role="tabpanel">
        <div />
        <div id="block">
          <div id="level" key={made}>
            <div role="slider" aria-valuenow={0} tabIndex={0} />
          </div>
          <div id="view">
            <button type="button" />
          </div>
        </div>
        <div id="last">row</div>
      </div>,
    );
  await act(async () => draw(0));
  const holder = container.firstElementChild as HTMLElement;
  showTab(holder, true);
  showTab(holder.querySelector("#block") as HTMLElement, true);
  c.holders.performance = holder;
  return { holder, remake: (made: number) => act(async () => draw(made)) };
}

const SPOTS = [
  ["top", "[role=tabpanel]", "beforebegin", "#block"],
  ["end", "[role=tabpanel]", "last", null],
  ["before-overlay-level", "#block", "beforebegin", "#level"],
  ["after-overlay-level", "#block", "afterend", "#level"],
] as const;

describe("a Quick Access section beside another party's element", () => {
  it.each(SPOTS)(
    "shares %s with one that keeps to the same spot",
    async (at, within, where, by) => {
      const c = client();
      const { holder } = await drawnPanel(c);
      const parent = (holder.closest(within) ?? holder.querySelector(within)) as Element;
      const neighbor = neighborIn(parent, beside(parent, where, by && holder.querySelector(by)));
      const sections = sectionsOf(c);
      sections.draw("performance", at, <Rows label="one" />);
      await panel(true);
      for (let turn = 0; turn < 20; turn++) await settle();
      expect(neighbor.moves()).toBeLessThan(3);
      expect(placed()).toHaveLength(1);
      neighbor.leave();
      await act(async () => sections.stop());
    },
  );

  it("shares the top with a row that wants to be the first", async () => {
    const c = client();
    const { holder } = await drawnPanel(c);
    const first = () => Array.from(holder.children).find((row) => row.childNodes.length > 0);
    const neighbor = neighborIn(holder, (element) => {
      element.textContent = "row";
      if (first() === element) return false;
      holder.insertBefore(element, first() ?? null);
      return true;
    });
    const sections = sectionsOf(c);
    sections.draw("performance", "top", <Rows label="one" />);
    await panel(true);
    for (let turn = 0; turn < 20; turn++) await settle();
    expect(neighbor.moves()).toBeLessThan(3);
    neighbor.leave();
    await act(async () => sections.stop());
  });

  const turns = async (count: number) => {
    for (let turn = 0; turn < count; turn++) await settle();
  };
  const pass = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

  it("waits where it is put again and again, and goes back in the calm", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const c = client();
    const { holder } = await drawnPanel(c);
    const neighbor = neighborIn(holder, (element) => {
      const section = holder.querySelector(`[${SECTION_MARK}]`);
      if (!section || section.nextElementSibling === element) return false;
      holder.append(section, element);
      return true;
    });
    const sections = sectionsOf(c);
    sections.draw("performance", "top", <Rows label="one" />);
    await panel(true);
    await turns(40);
    expect(neighbor.moves()).toBe(10);
    neighbor.leave();
    expect(holder.lastElementChild).toBe(placed()[0]);
    expect(vi.getTimerCount()).toBe(1);
    await pass(2_001);
    expect(holder.children[1]).toBe(placed()[0]);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => sections.stop());
  });

  it("ends what is taken out again and again, and says the anchor is lost", async () => {
    const c = client();
    const { holder } = await drawnPanel(c);
    const neighbor = neighborIn(holder, takingOut(holder, SECTION_MARK));
    const sections = sectionsOf(c);
    const mounted = vi.fn();
    const answers: unknown[] = [];
    sections.subscribe(() => answers.push(sections.offer("performance", "top")));
    sections.draw("performance", "top", <Rows label="one" mounted={mounted} />);
    await panel(true);
    await turns(40);
    expect(neighbor.moves()).toBe(10);
    expect(mounted.mock.calls).toEqual([[true], [false]]);
    expect(answers.at(-1)).toBe("lost");
    expect(placed()).toEqual([]);
    neighbor.leave();
    await panel(false);
    await panel(true);
    expect(placed()).toEqual([]);
    await act(async () => sections.stop());
  });

  it("draws nothing more at a lost anchor, even for one who draws at each notice", async () => {
    const c = client();
    const { holder } = await drawnPanel(c);
    const neighbor = neighborIn(holder, takingOut(holder, SECTION_MARK));
    const sections = sectionsOf(c);
    const draw = () => sections.draw("performance", "top", <Rows label="one" />);
    sections.subscribe(draw);
    await settle();
    await panel(true);
    await turns(80);
    expect(neighbor.moves()).toBe(10);
    neighbor.leave();
    draw();
    await settle();
    expect(placed()).toEqual([]);
    expect(sections.offer("performance", "top")).toBe("lost");
    await act(async () => sections.stop());
  });

  it("holds no timer for a pushed section once the panel closes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const c = client();
    const { holder } = await drawnPanel(c);
    const neighbor = neighborIn(holder, (element) => {
      const section = holder.querySelector(`[${SECTION_MARK}]`);
      if (!section || section.nextElementSibling === element) return false;
      holder.append(section, element);
      return true;
    });
    const sections = sectionsOf(c);
    sections.draw("performance", "top", <Rows label="one" />);
    await panel(true);
    await turns(40);
    expect(vi.getTimerCount()).toBe(1);
    await panel(false);
    expect([vi.getTimerCount(), placed().length]).toEqual([0, 0]);
    neighbor.leave();
    await act(async () => sections.stop());
  });

  const LEVEL = "after-overlay-level";
  const texts = (holder: Element) =>
    Array.from(holder.querySelectorAll("#block > *"), (row) => row.id || row.textContent);

  it("follows its row however often the client makes it anew, with its focus", async () => {
    const c = client();
    const { holder, remake } = await drawnPanel(c);
    const sections = sectionsOf(c);
    sections.draw("performance", LEVEL, <button type="button">one</button>);
    await panel(true);
    const button = placed()[0].querySelector("button");
    button?.focus();
    for (let made = 1; made <= 30; made++) {
      await remake(made);
      expect(texts(holder)).toEqual(["level", "one", "view"]);
    }
    expect(document.activeElement).toBe(button);
    await act(async () => sections.stop());
  });

  it("takes a new order however often it changes", async () => {
    const c = client();
    const { holder } = await drawnPanel(c);
    const [one, other] = [sectionsOf(c), sectionsOf(c)];
    other.draw("performance", LEVEL, "other", { order: 0.5 });
    await panel(true);
    const seen: unknown[] = [];
    for (let time = 0; time < 60; time++) {
      one.draw("performance", LEVEL, "one", { order: time % 2 });
      await settle();
      seen.push(texts(holder)[1]);
    }
    expect(seen).toEqual(seen.map((_, time) => (time % 2 ? "other" : "one")));
    await act(async () => [one, other].forEach((sections) => sections.stop()));
  });
});

describe("the Quick Access sections", () => {
  it("offer each anchor from the tabs place, and read nothing before the first call", () => {
    const c = client();
    const sections = sectionsOf(c);
    expect(c.places.read).not.toHaveBeenCalled();
    expect(sections.offer("quick-settings", "top")).toBe(true);
    expect(c.places.read).toHaveBeenCalledTimes(1);
    expect(sections.offer("notifications", "end")).toBe(true);
    expect(sections.offer("help", "top")).toBe("not-in-strip");
    expect(sections.offer("notifications", "after-overlay-level")).toBe("no-level-control");
    c.strip = [];
    expect(sections.offer("quick-settings", "top")).toBe("gone");
    c.found = false;
    expect(sections.offer("quick-settings", "top")).toBe("not-read");
    c.line = { reason: "unverified" };
    expect(sections.offer("quick-settings", "end")).toBe("unverified");
    c.line = { reason: "not-found", readsLeft: 0, canJoin: false };
    expect(sections.offer("quick-settings", "end")).toBe("not-found");
  });

  it("offer the place after the level control once found, also while the tab is not drawn", () => {
    const c = client();
    const sections = sectionsOf(c);
    expect(sections.offer("performance", "after-overlay-level")).toBe("not-mounted");
    const performance = tabPanel(1);
    c.holders.performance = performance;
    expect(sections.offer("performance", "after-overlay-level")).toBe("no-level-control");
    levelBlock(performance);
    expect(sections.offer("performance", "after-overlay-level")).toBe(true);
    c.holders.performance = undefined;
    expect(sections.offer("performance", "after-overlay-level")).toBe(true);
  });

  it("draw nothing and hear nothing but the panel's visibility while it is closed", async () => {
    const c = client();
    const observed = vi.spyOn(window, "MutationObserver");
    const heard = vi.spyOn(document, "addEventListener");
    const sections = sectionsOf(c);
    sections.offer("quick-settings", "top");
    await settle();
    expect(heard).not.toHaveBeenCalled();
    c.holders["quick-settings"] = tabPanel(2);
    sections.draw("quick-settings", "top", <Rows label="one" />);
    await settle();
    expect(placed()).toEqual([]);
    expect(observed).not.toHaveBeenCalled();
    expect(heard.mock.calls.map(([name]) => name)).toEqual(["visibilitychange"]);
    sections.stop();
  });

  it("place the node at the top of the shown tab inside its navigation, and take it out on close", async () => {
    const c = client();
    const holder = tabPanel(2);
    showTab(holder, true);
    c.holders["quick-settings"] = holder;
    const told = vi.fn();
    const sections = sectionsOf(c);
    sections.subscribe(told);
    const mounted = vi.fn();
    sections.draw("quick-settings", "top", <Rows label="one" mounted={mounted} />);
    await settle();
    await panel(true);
    expect(told).toHaveBeenCalled();
    const [element] = placed();
    expect(element?.parentElement).toBe(holder);
    expect(holder.children[1]).toBe(element);
    expect(element?.querySelector("[data-nav]")?.getAttribute("data-nav")).toBe("in");
    expect(mounted).toHaveBeenLastCalledWith(true);

    await panel(false);
    expect(placed()).toEqual([]);
    expect(mounted).toHaveBeenLastCalledWith(false);
    expect(holder.children).toHaveLength(3);
    sections.stop();
  });

  it("draw the node inside every context of the tab's rows, as each is when the focus moves", async () => {
    const c = client();
    const holder = tabPanel(2);
    showTab(holder, true);
    c.holders["quick-settings"] = holder;
    const mounted = vi.fn();
    const Told = () => {
      const activity = useContext(Activity);
      useEffect(() => mounted(), []);
      return <button type="button">{activity}</button>;
    };
    const sections = sectionsOf(c);
    sections.draw("quick-settings", "top", <Told />);
    await panel(true);
    const [element] = placed();
    expect(element?.textContent).toBe("asleep");
    c.activity = "active";
    await act(async () => element?.querySelector("button")?.focus());
    expect(element?.textContent).toBe("active");
    expect(mounted).toHaveBeenCalledOnce();
    sections.stop();
    c.activity = "asleep";
    await act(async () => holder.dispatchEvent(new Event("focusin", { bubbles: true })));
    expect(placed()).toEqual([]);
  });

  it("mount the node only while its tab shows, and anew at each showing", async () => {
    const c = client();
    const holder = tabPanel(2);
    showTab(holder, false);
    c.holders.notifications = holder;
    const mounted = vi.fn();
    const sections = sectionsOf(c);
    sections.draw("notifications", "end", <Rows label="two" mounted={mounted} />);
    await panel(true);
    expect(placed()).toEqual([]);

    showTab(holder, true);
    await act(async () => sized.forEach((heard) => heard()));
    expect(holder.lastElementChild).toBe(placed()[0]);
    showTab(holder, false);
    await act(async () => sized.forEach((heard) => heard()));
    expect(placed()).toEqual([]);
    showTab(holder, true);
    await act(async () => sized.forEach((heard) => heard()));
    expect(mounted.mock.calls).toEqual([[true], [false], [true]]);
    sections.stop();
  });

  it("put the node back where the anchor lies after the client draws the tab again", async () => {
    const c = client();
    const holder = tabPanel(1);
    showTab(holder, true);
    c.holders.notifications = holder;
    const sections = sectionsOf(c);
    sections.draw("notifications", "end", <Rows label="end" />);
    await panel(true);
    const [element] = placed();
    expect(holder.lastElementChild).toBe(element);

    const redrawn = document.createElement("div");
    redrawn.textContent = "the list again";
    await act(async () => {
      holder.children[1]?.remove();
      holder.append(redrawn);
    });
    await settle();
    expect(Array.from(holder.children).slice(-2)).toEqual([redrawn, element]);
    sections.stop();
  });

  it("replace the node in place, and take it out when drawn with null", async () => {
    const c = client();
    const holder = tabPanel(2);
    showTab(holder, true);
    c.holders["quick-settings"] = holder;
    const sections = sectionsOf(c);
    sections.draw("quick-settings", "top", <Rows label="one" />);
    await panel(true);
    const [element] = placed();
    sections.draw("quick-settings", "top", <Rows label="two" />);
    await settle();
    expect(placed()).toEqual([element]);
    expect(element?.textContent).toBe("two");
    sections.draw("quick-settings", "top", null);
    await settle();
    expect(placed()).toEqual([]);
    sections.stop();
  });

  it("lose an anchor its shown tab lacks for the life of the sections, and tell the listeners", async () => {
    const c = client();
    const performance = tabPanel(2);
    showTab(performance, true);
    c.holders.performance = performance;
    const sections = sectionsOf(c);
    const told = vi.fn();
    sections.subscribe(told);
    sections.draw("performance", "after-overlay-level", <Rows label="level" />);
    await panel(true);
    told.mockClear();
    await settle();
    expect(placed()).toEqual([]);
    expect(sections.offer("performance", "after-overlay-level")).toBe("lost");
    levelBlock(performance);
    expect(sections.offer("performance", "after-overlay-level")).toBe("lost");
    sections.stop();
  });

  it("keep the node after the level control while its tab shows, placed only once", async () => {
    const c = client();
    const performance = tabPanel(1);
    levelBlock(performance);
    const block = performance.lastElementChild as HTMLElement;
    showTab(performance, true);
    showTab(block, true);
    c.holders.performance = performance;
    const sections = sectionsOf(c);
    sections.subscribe(() => {});
    sections.draw("performance", "after-overlay-level", <Rows label="level" />);
    await panel(true);
    const [element] = placed();
    expect(element?.parentElement).toBe(block);
    expect(element?.previousElementSibling?.querySelector('[role="slider"]')).not.toBeNull();

    const sectionsIn = (nodes: NodeList) =>
      Array.from(nodes).filter((node) => (node as Element).hasAttribute?.(SECTION_MARK)).length;
    let comings = 0;
    let goings = 0;
    const counted = new MutationObserver((records) => {
      for (const record of records) {
        comings += sectionsIn(record.addedNodes);
        goings += sectionsIn(record.removedNodes);
      }
    });
    counted.observe(performance, { childList: true, subtree: true });
    for (let i = 0; i < 30; i++) {
      await act(async () => sized.forEach((heard) => heard()));
      await act(async () => void (performance.children[1] as Element).append("."));
    }
    await settle();
    counted.disconnect();
    expect([comings, goings]).toEqual([0, 0]);
    expect(placed()).toEqual([element]);
    expect(sections.offer("performance", "after-overlay-level")).toBe(true);
    sections.stop();
  });

  it("keep the node right before the level control, placed once", async () => {
    const c = client();
    const performance = tabPanel(1);
    levelBlock(performance);
    const block = performance.lastElementChild as HTMLElement;
    block.prepend(Object.assign(document.createElement("div"), { textContent: "battery" }));
    showTab(performance, true);
    showTab(block, true);
    c.holders.performance = performance;
    const sections = sectionsOf(c);
    expect(sections.offer("notifications", "before-overlay-level")).toBe("no-level-control");
    expect(sections.offer("performance", "before-overlay-level")).toBe(true);
    sections.draw("performance", "before-overlay-level", <Rows label="before" />);
    sections.draw("performance", "after-overlay-level", <Rows label="after" />);
    await panel(true);
    const level = block.querySelector('[role="slider"]')?.parentElement;
    expect(labels(block)).toEqual(["battery", "before", "", "after", "", ""]);
    expect(placed()[0]?.nextElementSibling).toBe(level);

    let moves = 0;
    const counted = new MutationObserver((records) => {
      for (const record of records) moves += record.addedNodes.length + record.removedNodes.length;
    });
    counted.observe(block, { childList: true });
    for (let i = 0; i < 30; i++) await act(async () => sized.forEach((heard) => heard()));
    await settle();
    counted.disconnect();
    expect(moves).toBe(0);
    expect(sections.offer("performance", "before-overlay-level")).toBe(true);
    sections.stop();
  });

  it("read the places again when the panel's root left the tree", async () => {
    const c = client();
    const holder = tabPanel(1);
    showTab(holder, true);
    c.holders["quick-settings"] = holder;
    const sections = sectionsOf(c);
    sections.draw("quick-settings", "top", <Rows label="one" />);
    await panel(true);
    expect(c.places.read).toHaveBeenCalledTimes(1);
    c.strip = [];
    await act(async () => void holder.append(document.createElement("div")));
    await settle();
    expect(placed()).toEqual([]);
    expect(c.places.read).toHaveBeenCalledTimes(2);
    sections.stop();
  });

  it("ask for a read at each opening while a listener waits and the tabs place is missing", async () => {
    const c = client();
    c.found = false;
    const sections = sectionsOf(c);
    const unsubscribe = sections.subscribe(() => {});
    await settle();
    expect(c.places.read).toHaveBeenCalledTimes(1);
    await panel(true);
    expect(c.places.read).toHaveBeenCalledTimes(2);
    await panel(false);
    c.found = true;
    c.strip = [];
    await panel(true);
    expect(c.places.read).toHaveBeenCalledTimes(3);
    await panel(false);
    unsubscribe();
    await settle();
    await panel(true);
    expect(c.places.read).toHaveBeenCalledTimes(3);
    sections.stop();
  });

  it("place nothing where the client gives no root, and stop hearing the panel at stop", async () => {
    const c = client();
    const holder = tabPanel(2);
    showTab(holder, true);
    c.holders["quick-settings"] = holder;
    const sections = createQuickAccessSections({
      places: c.places,
      react: React,
      root: () => {
        throw new Error("no root");
      },
    });
    sections.draw("quick-settings", "top", <Rows label="one" />);
    await panel(true);
    expect(placed()).toEqual([]);
    const unheard = vi.spyOn(document, "removeEventListener");
    sections.stop();
    expect(unheard.mock.calls.map(([name]) => name)).toEqual(["focusin", "visibilitychange"]);
  });
});

// Two copies of the package in one page, as two plugins each bundling their own.
async function twoCopies() {
  vi.resetModules();
  const one = await import("../src/index");
  vi.resetModules();
  const other = await import("../src/index");
  return [one, other].map(
    (copy) => (c: Client) =>
      copy.createQuickAccessSections({ places: c.places, react: React, root: createRoot }),
  );
}

const labels = (holder: Element) => Array.from(holder.children, (child) => child.textContent);

async function drawnAt(time: number, draw: () => void): Promise<void> {
  vi.setSystemTime(time);
  draw();
  await settle();
}

describe("sections of several copies at one anchor", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());

  it("go in the order they were drawn, whichever copy places first", async () => {
    const [first, second] = await twoCopies();
    const cases = [
      ["top", "early", ["", "early", "late", "row 1"]],
      ["top", "late", ["", "early", "late", "row 1"]],
      ["end", "early", ["", "row 1", "early", "late"]],
      ["end", "late", ["", "row 1", "early", "late"]],
    ] as const;
    for (const [anchor, placesFirst, expected] of cases) {
      const c = client();
      const holder = tabPanel(1);
      showTab(holder, true);
      c.holders["quick-settings"] = holder;
      const early = first!(c);
      const late = second!(c);
      (placesFirst === "early" ? early : late).subscribe(() => {});
      await drawnAt(1_000, () => early.draw("quick-settings", anchor, <Rows label="early" />));
      await drawnAt(2_000, () => late.draw("quick-settings", anchor, <Rows label="late" />));
      await panel(true);
      expect(labels(holder), `${anchor}, ${placesFirst} first`).toEqual(expected);
      early.stop();
      late.stop();
      document.body.innerHTML = "";
    }
  });

  it("put a lower order first, an order left out counting as 0", async () => {
    const [one, other] = await twoCopies();
    const c = client();
    const holder = tabPanel(1);
    showTab(holder, true);
    c.holders.notifications = holder;
    const [a, b, d] = [one!(c), other!(c), one!(c)];
    await drawnAt(1_000, () => a.draw("notifications", "end", <Rows label="a" />, { order: 5 }));
    await drawnAt(2_000, () => b.draw("notifications", "end", <Rows label="b" />, { order: -1 }));
    await drawnAt(3_000, () => d.draw("notifications", "end", <Rows label="d" />, { order: NaN }));
    await panel(true);
    expect(labels(holder)).toEqual(["", "row 1", "b", "d", "a"]);
    b.draw("notifications", "end", <Rows label="b again" />, { order: 9 });
    await settle();
    expect(labels(holder)).toEqual(["", "row 1", "d", "a", "b again"]);
    for (const sections of [a, b, d]) sections.stop();
  });

  it("keep their order across showings, a copy leaving and a new row of the client's", async () => {
    const [one, other] = await twoCopies();
    const c = client();
    const holder = tabPanel(1);
    showTab(holder, true);
    c.holders.notifications = holder;
    const early = one!(c);
    const late = other!(c);
    await drawnAt(2_000, () => late.draw("notifications", "end", <Rows label="late" />));
    await drawnAt(1_000, () => early.draw("notifications", "end", <Rows label="early" />));
    await panel(true);
    expect(labels(holder)).toEqual(["", "row 1", "early", "late"]);
    await panel(false);
    await panel(true);
    expect(labels(holder)).toEqual(["", "row 1", "early", "late"]);

    const redrawn = document.createElement("div");
    redrawn.textContent = "row 2";
    await act(async () => void holder.append(redrawn));
    await settle();
    expect(labels(holder)).toEqual(["", "row 1", "row 2", "early", "late"]);

    early.draw("notifications", "end", null);
    await settle();
    expect(labels(holder)).toEqual(["", "row 1", "row 2", "late"]);
    await drawnAt(3_000, () => early.draw("notifications", "end", <Rows label="back" />));
    expect(labels(holder)).toEqual(["", "row 1", "row 2", "late", "back"]);
    early.stop();
    late.stop();
  });

  it("tell apart two drawn in the same millisecond the same way at every showing", async () => {
    const [one, other] = await twoCopies();
    const c = client();
    const holder = tabPanel(1);
    showTab(holder, true);
    c.holders["quick-settings"] = holder;
    const a = one!(c);
    const b = other!(c);
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0.7).mockReturnValueOnce(0.2);
    await drawnAt(1_000, () => a.draw("quick-settings", "top", <Rows label="a" />));
    await drawnAt(1_000, () => b.draw("quick-settings", "top", <Rows label="b" />));
    random.mockRestore();
    for (const open of [true, false, true]) await panel(open);
    expect(labels(holder)).toEqual(["", "b", "a", "row 1"]);
    a.stop();
    b.stop();
  });
});
