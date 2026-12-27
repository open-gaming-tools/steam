import { act, useContext, useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type HomePlace, homeStopNear } from "../src/home-column";
import { type HomeSections, homeSectionsOver } from "../src/home-sections";
import { type HomeWorld, Navigation, homeWorld, settle } from "./home-stand-in";

const PLACES: readonly HomePlace[] = ["top", "before-recents", "after-recents", "end"];

const column = () => document.querySelector("#column") as HTMLElement;
const markOf = (element: Element) =>
  element.getAttribute("data-home-section") ?? (element.id || "gap");
const order = (holder: Element = column()) => Array.from(holder.children).map(markOf);
const placed = () => Array.from(document.querySelectorAll("[data-home-section]"));
const offers = (home: HomeSections) => PLACES.map((place) => home.offer(place));

function Section({ label, mounted }: { label: string; mounted?: (on: boolean) => void }) {
  const value = useContext(Navigation);
  useEffect(() => {
    mounted?.(true);
    return () => mounted?.(false);
  }, [mounted]);
  return <span data-nav={value ? "in" : "out"}>{label}</span>;
}

const made: HomeSections[] = [];
function sectionsOf(w: HomeWorld): HomeSections {
  const home = homeSectionsOver(w.deps);
  made.push(home);
  return home;
}

async function atHome(given?: Parameters<typeof homeWorld>[0]) {
  const w = homeWorld(given);
  await w.go("/library/home");
  return { w, home: sectionsOf(w) };
}

afterEach(async () => {
  await act(async () => {
    for (const home of made.splice(0)) home.stop();
  });
  vi.restoreAllMocks();
});

describe("the offers of the Home's places", () => {
  it("wait for the Home, then hold while another page shows", async () => {
    const w = homeWorld();
    const home = sectionsOf(w);
    expect(offers(home)).toEqual(["pending", "pending", "pending", "pending"]);
    await w.go("/library/home");
    expect(offers(home)).toEqual([true, true, true, true]);
    await w.go("/library");
    expect(offers(home)).toEqual([true, true, true, true]);
    expect(w.listeners()).toBe(0);
  });

  it("leave out the places beside the recent games when there are none", async () => {
    const { w, home } = await atHome({ recents: false });
    const told = vi.fn();
    home.subscribe(told);
    await settle();
    expect(home.offer("before-recents")).toBe("pending");
    await w.elapse(1_000);
    expect(offers(home)).toEqual([true, "not-found", "not-found", true]);
    expect(w.timers()).toBe(0);
    expect(told).toHaveBeenCalledTimes(2);
  });

  it("answer unsupported once the Home on screen shows no column", async () => {
    const { w, home } = await atHome({ navigation: false });
    const told = vi.fn();
    home.subscribe(told);
    await settle();
    for (let second = 0; second < 59; second++) await w.elapse(1_000);
    expect(home.offer("top")).toBe("pending");
    await w.elapse(1_000);
    expect(offers(home)).toEqual(PLACES.map(() => "unsupported"));
    expect(told).toHaveBeenCalledTimes(1);
    expect(w.timers()).toBe(0);
  });

  it("answer unsupported with a React that makes no elements, and hear nothing", async () => {
    const w = homeWorld();
    await w.go("/library/home");
    const home = homeSectionsOver({ ...w.deps, react: {} });
    home.draw("top", <Section label="one" />);
    await settle();
    expect(home.offer("top")).toBe("unsupported");
    expect(w.listeners()).toBe(0);
  });

  it("say a place is gone once its block stays away, and again when it is back", async () => {
    const { w, home } = await atHome();
    const answers: unknown[] = [];
    home.subscribe(() => answers.push(home.offer("after-recents")));
    home.draw("after-recents", <Section label="one" />);
    await settle();
    w.shape.recents = false;
    await w.redraw();
    expect(order()).toEqual(["gap", "after-recents", "tabs"]);
    await w.elapse(1_000);
    expect(order()).toEqual(["gap", "tabs"]);
    w.shape.recents = true;
    await w.redraw();
    expect(order()).toEqual(["gap", "recents", "after-recents", "tabs"]);
    expect(answers).toEqual([true, "not-found", true]);
  });

  it("keep a place whose block the client only draws anew", async () => {
    const { w, home } = await atHome();
    const told = vi.fn();
    home.subscribe(told);
    home.draw("before-recents", <Section label="one" />);
    await settle();
    w.shape.recents = false;
    await w.redraw();
    w.shape.recents = true;
    await w.redraw();
    await w.elapse(5_000);
    expect(told).toHaveBeenCalledTimes(1);
    expect(order()).toEqual(["gap", "before-recents", "recents", "tabs"]);
  });
});

describe("a node at a place of the Home", () => {
  it("goes in each place, inside the column's navigation, and moves no block", async () => {
    const { home } = await atHome();
    const blocks = Array.from(column().children);
    for (const place of PLACES) home.draw(place, <Section label={place} />);
    await settle();
    expect(order()).toEqual(["top", "gap", "before-recents", "recents", "after-recents", "tabs"]);
    expect(order(blocks[2]).at(-1)).toBe("end");
    expect(placed().map((one) => one.querySelector("span")?.dataset.nav)).toEqual(
      PLACES.map(() => "in"),
    );
    for (const place of PLACES) home.draw(place, null);
    await settle();
    expect(Array.from(column().children)).toEqual(blocks);
    expect(placed()).toEqual([]);
  });

  it("goes after the tabs in the column when their block has a height", async () => {
    const { home } = await atHome();
    const tabs = document.querySelector("#tabs") as HTMLElement;
    Object.defineProperty(tabs, "offsetHeight", { value: 300 });
    home.draw("end", <Section label="one" />);
    await settle();
    expect(order().slice(-2)).toEqual(["tabs", "end"]);
  });

  it("mounts once for each showing of the Home and leaves with it", async () => {
    const { w, home } = await atHome();
    const mounted = vi.fn();
    home.draw("after-recents", <Section label="one" mounted={mounted} />);
    await settle();
    await w.redraw();
    expect(mounted.mock.calls).toEqual([[true]]);
    await w.go("/library");
    await w.elapse(1_000);
    expect(mounted.mock.calls).toEqual([[true], [false]]);
    await w.go("/library/home");
    expect(order()).toEqual(["gap", "recents", "after-recents", "tabs"]);
    expect(mounted).toHaveBeenCalledTimes(3);
  });

  it("comes back when the client mounts the Home anew on the same page", async () => {
    const { w, home } = await atHome();
    home.draw("top", <Section label="one" />);
    await settle();
    const before = column();
    await w.redraw(true);
    expect(column()).not.toBe(before);
    expect(order()[0]).toBe("top");
    expect(placed()).toHaveLength(1);
  });

  it("stays when the client draws a line above the page", async () => {
    const { w, home } = await atHome();
    const mounted = vi.fn();
    home.draw("top", <Section label="one" mounted={mounted} />);
    await settle();
    w.shape.line = true;
    await w.redraw();
    expect(home.blocks().recents).not.toBeNull();
    expect(mounted.mock.calls).toEqual([[true]]);
    expect(sectionsOf(w).offer("top")).toBe(true);
  });

  it("enters a Home that finishes loading", async () => {
    const { w, home } = await atHome({ loading: true });
    home.draw("top", <Section label="one" />);
    await settle();
    expect(placed()).toEqual([]);
    w.shape.loading = false;
    await w.redraw();
    expect(order()[0]).toBe("top");
    expect(home.offer("top")).toBe(true);
  });

  it("has its stops put in the page's order once it is drawn", async () => {
    const { w, home } = await atHome();
    const drawn: number[] = [];
    w.node.EnsureChildrenSorted = () =>
      void drawn.push(document.querySelectorAll("[data-nav]").length);
    home.draw("top", <Section label="one" />);
    await settle();
    expect(drawn.at(-1)).toBe(1);
  });

  it("is replaced in place by another node", async () => {
    const { home } = await atHome();
    home.draw("top", <Section label="one" />);
    await settle();
    const [element] = placed();
    home.draw("top", <Section label="two" />);
    await settle();
    expect(placed()).toEqual([element]);
    expect(element.textContent).toBe("two");
  });

  it("shares its place with other copies in one order", async () => {
    let draws = 0;
    vi.spyOn(Math, "random").mockImplementation(() => ++draws / 10);
    const { w, home } = await atHome();
    const other = sectionsOf(w);
    const third = sectionsOf(w);
    home.draw("after-recents", <Section label="first" />);
    other.draw("after-recents", <Section label="second" />);
    third.draw("after-recents", <Section label="ahead" />, { order: -1 });
    await settle();
    const labels = () => placed().map((one) => one.textContent);
    expect(labels()).toEqual(["ahead", "first", "second"]);
    await w.go("/library");
    await w.elapse(1_000);
    expect(labels()).toEqual([]);
    await w.go("/library/home");
    expect(labels()).toEqual(["ahead", "first", "second"]);
    await act(async () => home.stop());
    expect(labels()).toEqual(["ahead", "second"]);
  });
});

describe("the Home's sections at rest", () => {
  it("hear only the window's moves while another page shows", async () => {
    const { w, home } = await atHome();
    home.draw("top", <Section label="one" />);
    await settle();
    await w.go("/library");
    await w.elapse(1_000);
    const heard = vi.spyOn(window, "MutationObserver");
    await w.go("/settings");
    expect(heard).not.toHaveBeenCalled();
    expect([w.listeners(), w.timers()]).toEqual([1, 0]);
  });

  it("hold nothing once the last node and the last listener are gone", async () => {
    const { w, home } = await atHome();
    const unheard = home.subscribe(() => {});
    home.draw("top", <Section label="one" />);
    await settle();
    expect(w.listeners()).toBe(1);
    home.draw("top", null);
    unheard();
    await settle();
    expect([w.listeners(), w.timers(), placed().length]).toEqual([0, 0, 0]);
  });

  it("keep a node while the Home fades away, and not in a Home the client only keeps", async () => {
    const { w, home } = await atHome();
    home.draw("top", <Section label="one" />);
    await settle();
    const kept = column();
    await w.go("/library");
    expect(placed()).toHaveLength(1);
    await w.elapse(1_000);
    expect(kept.isConnected).toBe(true);
    expect([placed().length, w.timers()]).toEqual([0, 0]);
    await w.go("/library/home");
    expect(column()).toBe(kept);
    expect(placed()).toHaveLength(1);
  });

  it("keep a node through a page left at once", async () => {
    const { w, home } = await atHome();
    const mounted = vi.fn();
    home.draw("top", <Section label="one" mounted={mounted} />);
    await settle();
    await w.go("/library");
    await w.go("/library/home");
    await w.elapse(5_000);
    expect(mounted.mock.calls).toEqual([[true]]);
  });

  it("wait for a main window that is not there, and for the next one", async () => {
    const { w, home } = await atHome();
    await w.setWindow(false);
    home.draw("top", <Section label="one" />);
    await settle();
    expect(home.offer("top")).toBe("pending");
    await w.setWindow(true);
    await w.elapse(2_000);
    expect(placed()).toHaveLength(1);
    await w.setWindow(false);
    expect([placed().length, w.listeners()]).toEqual([0, 0]);
    await w.setWindow(true);
    await w.elapse(2_000);
    expect(placed()).toHaveLength(1);
  });

  it("stop for good, twice without a word", async () => {
    const { w, home } = await atHome();
    home.draw("top", <Section label="one" />);
    await settle();
    home.stop();
    home.stop();
    await settle();
    home.draw("top", <Section label="two" />);
    await settle();
    expect([w.listeners(), w.timers(), placed().length]).toEqual([0, 0, 0]);
  });

  it("place nothing when the caller's root cannot be made", async () => {
    const w = homeWorld();
    await w.go("/library/home");
    const root = () => {
      throw new Error("no roots here");
    };
    const home = homeSectionsOver({ ...w.deps, root });
    made.push(home);
    home.draw("top", <Section label="one" />);
    await settle();
    expect(placed()).toEqual([]);
    expect(home.offer("top")).toBe(true);
  });
});

describe("the Home's blocks and stops", () => {
  it("are told while the Home is on screen", async () => {
    const { w, home } = await atHome();
    expect(home.blocks()).toEqual({
      recents: document.querySelector("#recents"),
      tabs: document.querySelector("#tabs"),
    });
    await w.go("/library");
    expect(home.blocks()).toEqual({ recents: null, tabs: null });
    expect(home.stopNear(document.body, "above")).toBeNull();
  });

  it("name the nearest stop above and below an element", async () => {
    const { w, home } = await atHome();
    const stop = (block: string, box: [number, number, number, number], tabbable = true) => {
      const element = document.createElement("div");
      if (tabbable) element.setAttribute("tabindex", "0");
      const [x, y, width, height] = box;
      element.getBoundingClientRect = () => new DOMRect(x, y, width, height);
      document.querySelector(block)?.append(element);
      w.node.m_rgChildren.push({ ...w.node, m_element: element, m_rgChildren: [] });
      return element;
    };
    home.draw("after-recents", <Section label="one" />);
    await settle();
    const [section] = placed();
    section.getBoundingClientRect = () => new DOMRect(0, 200, 800, 100);
    stop("#recents", [-300, 100, 100, 90]);
    const near = stop("#recents", [20, 100, 100, 90]);
    stop("#recents", [140, 100, 100, 90]);
    stop("#recents", [0, 190, 100, 10], false);
    stop("[data-home-section]", [0, 210, 100, 50]);
    stop("#tabs", [0, 600, 100, 50]);
    const below = stop("#tabs", [40, 310, 100, 50]);
    expect(home.stopNear(section, "above")).toBe(near);
    expect(home.stopNear(section, "below")).toBe(below);
    const empty = { column: column(), navigation: { context: Navigation, value: {} } };
    expect(homeStopNear(empty, section, "above")).toBeNull();
  });
});
