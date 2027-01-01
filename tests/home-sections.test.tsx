import { act, useContext, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type HomePlace, homeStopNear } from "../src/home-column";
import { type HomeSections, homeSectionsOver } from "../src/home-sections";
import { ONE, SIZES, TWO, WIDE, cardsIn, itemOf, size } from "./home-cards-stand-in";
import { type HomeWorld, Moves, Navigation, homeWorld, settle } from "./home-stand-in";
import { type Neighbor, beside, neighborIn, takingOut } from "./neighbor";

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

// What a test calls to say the size of an element followed changed.
const sizes: (() => void)[] = [];
const sizedNow = new Set<Element>();
class Sizes {
  private readonly elements = new Set<Element>();
  constructor(heard: () => void) {
    sizes.push(heard);
  }
  observe(element: Element) {
    this.elements.add(element);
    sizedNow.add(element);
  }
  disconnect() {
    for (const element of this.elements) sizedNow.delete(element);
  }
}

// Puts the clock every copy reads ahead, and lets the timers of the stand-in run.
async function pass(w: HomeWorld, ms: number): Promise<void> {
  const from = Date.now() + ms;
  vi.spyOn(Date, "now").mockImplementation(() => from);
  await w.elapse(ms);
  await settle();
}
beforeEach(() => void vi.stubGlobal("ResizeObserver", Sizes));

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
  vi.unstubAllGlobals();
  sizes.length = 0;
  sizedNow.clear();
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
    const [, , tabs] = Array.from(column().children);
    Object.defineProperty(tabs, "scrollHeight", { value: 760 });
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

  it("is drawn inside the contexts around the column too", async () => {
    const { home } = await atHome();
    const Path = () => <b>{useContext(Moves)}</b>;
    home.draw("top", <Path />);
    await settle();
    expect(placed()[0]?.textContent).toBe("/library/home");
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

  it("has the order asked for again at each return", async () => {
    const { w, home } = await atHome();
    home.draw("top", <Section label="one" />);
    await settle();
    await w.go("/library");
    await w.elapse(1_000);
    const asked = vi.fn();
    w.node.EnsureChildrenSorted = asked;
    await w.go("/library/home");
    expect(asked).toHaveBeenCalled();
  });

  it("goes back into the tabs' block once taken out of it", async () => {
    const { home } = await atHome();
    const tabs = document.querySelector("#tabs") as HTMLElement;
    Object.defineProperty(tabs, "scrollHeight", { value: 760 });
    home.draw("end", <Section label="one" />);
    await settle();
    await act(async () => placed()[0].remove());
    await settle();
    expect(order(tabs).at(-1)).toBe("end");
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

describe("a section beside another party's element", () => {
  const recents = () => document.querySelector("#recents") as HTMLElement;
  const tabs = () => document.querySelector("#tabs") as HTMLElement;
  const spots: Record<HomePlace, () => Neighbor> = {
    top: () => neighborIn(column(), beside(column(), "beforebegin", column().firstElementChild)),
    "before-recents": () => neighborIn(column(), beside(column(), "beforebegin", recents())),
    "after-recents": () => neighborIn(column(), beside(column(), "afterend", recents())),
    end: () => neighborIn(tabs(), beside(tabs(), "last")),
  };

  it.each(PLACES)("shares %s with one that keeps to the same spot", async (place) => {
    const { home } = await atHome();
    Object.defineProperty(tabs(), "scrollHeight", { configurable: true, value: 760 });
    const neighbor = spots[place]();
    home.draw(place, <Section label="one" />);
    for (let turn = 0; turn < 20; turn++) await settle();
    expect(neighbor.moves()).toBeLessThan(3);
    expect(placed()).toHaveLength(1);
    neighbor.leave();
  });

  it("goes beside the recent games past the neighbor, and back once moved", async () => {
    const { w, home } = await atHome();
    const neighbor = spots["after-recents"]();
    home.draw("after-recents", <Section label="one" />);
    await settle();
    const names = order();
    expect(names.slice(0, 2)).toEqual(["gap", "recents"]);
    expect(names.slice(2, 4).sort()).toEqual(["after-recents", "neighbor"]);
    expect(names[4]).toBe("tabs");
    column().append(placed()[0]);
    w.shape.line = true;
    await w.redraw();
    expect(order().indexOf("after-recents")).toBeLessThan(order().indexOf("tabs"));
    neighbor.leave();
    await w.go("/library");
  });

  const putFirst = (element: HTMLElement): boolean => {
    const section = column().querySelector("[data-home-section]");
    if (!section || section === column().firstElementChild) return false;
    column().prepend(section);
    return element !== section;
  };

  it("waits where it is put again and again, and goes back in the calm", async () => {
    const { w, home } = await atHome();
    const neighbor = neighborIn(column(), putFirst);
    home.draw("after-recents", <Section label="one" />);
    for (let turn = 0; turn < 40; turn++) await settle();
    expect(neighbor.moves()).toBe(10);
    expect(home.offer("after-recents")).toBe(true);
    neighbor.leave();
    expect(order()[0]).toBe("after-recents");
    expect(w.timers()).toBe(1);
    await pass(w, 2_000);
    expect(order()).toEqual(["gap", "recents", "after-recents", "tabs"]);
    expect(w.timers()).toBe(0);
  });

  const pushOnce = async (): Promise<void> => {
    column().prepend(placed()[0]);
    await settle();
  };
  const isBack = () => order().join() === "gap,recents,after-recents,tabs";

  it("forgets the pushes once it had its calm, or the Home was left", async () => {
    const { w, home } = await atHome();
    home.draw("after-recents", <Section label="one" />);
    await settle();
    const pushes = async (count: number) => {
      for (let push = 0; push < count; push++) await pushOnce();
    };
    await pushes(9);
    await pass(w, 2_001);
    await pushes(9);
    expect(isBack()).toBe(true);
    await w.go("/library");
    await w.elapse(1_000);
    await w.go("/library/home");
    await pushes(9);
    expect(isBack()).toBe(true);
    await pushes(1);
    expect(isBack()).toBe(false);
  });

  it("does not chase the client's own block that sends it back each time", async () => {
    const { w, home } = await atHome();
    home.draw("after-recents", <Section label="one" />);
    await settle();
    for (let turn = 0; turn < 210; turn++) {
      await pass(w, 120);
      const section = placed()[0];
      if (isBack()) section.after(document.querySelector("#recents") as Element);
      await settle();
    }
    expect(isBack()).toBe(false);
  });

  it("tries less and less often against one that never stops", async () => {
    const { w, home } = await atHome();
    const neighbor = neighborIn(column(), putFirst);
    home.draw("after-recents", <Section label="one" />);
    for (let turn = 0; turn < 40; turn++) await settle();
    for (let second = 0; second < 60; second++) await pass(w, 1_000);
    expect(neighbor.moves()).toBeLessThanOrEqual(15);
    neighbor.leave();
  });

  it("ends what is taken out again and again, says so, and draws it anew in the calm", async () => {
    const { w, home } = await atHome();
    const answers: unknown[] = [];
    const mounted = vi.fn();
    home.subscribe(() => answers.push(home.offer("after-recents")));
    const neighbor = neighborIn(column(), takingOut(column(), "data-home-section"));
    home.draw("after-recents", <Section label="one" mounted={mounted} />);
    for (let turn = 0; turn < 40; turn++) await settle();
    expect(neighbor.moves()).toBe(10);
    expect(mounted.mock.calls).toEqual([[true], [false]]);
    expect(answers).toEqual([true, "not-found"]);
    neighbor.leave();
    await pass(w, 2_000);
    expect(order()).toEqual(["gap", "recents", "after-recents", "tabs"]);
    expect(mounted).toHaveBeenLastCalledWith(true);
    expect(answers).toEqual([true, "not-found", true]);
    expect(w.timers()).toBe(0);
  });

  it("follows the recent games however often the client makes them anew", async () => {
    const { w, home } = await atHome();
    home.draw("after-recents", <Section label="one" />);
    await settle();
    for (let time = 0; time < 30; time++) {
      w.shape.made++;
      await w.redraw();
      await pass(w, 1_000);
      expect(order()).toEqual(["gap", "recents", "after-recents", "tabs"]);
    }
  });

  it("takes a new order however often it changes", async () => {
    const { w, home } = await atHome();
    sectionsOf(w).draw("after-recents", <Section label="other" />);
    const firstWith = async (order: number) => {
      home.draw("after-recents", <Section label="one" />, { order });
      await settle();
      return placed()[0].textContent;
    };
    for (let time = 0; time < 30; time++) {
      expect(await firstWith(-1)).toBe("one");
      expect(await firstWith(1)).toBe("other");
    }
  });

  it("does not chase the client's own block for ever", async () => {
    const { home } = await atHome();
    const neighbor = neighborIn(column(), () => {
      const section = column().querySelector("[data-home-section]");
      if (!section || section.previousElementSibling !== recents()) return false;
      section.after(recents());
      return true;
    });
    home.draw("after-recents", <Section label="one" />);
    for (let turn = 0; turn < 400; turn++) await settle();
    expect(neighbor.moves()).toBeLessThanOrEqual(201);
    neighbor.leave();
  });

  it("keeps the focus it holds when it is moved", async () => {
    const { w, home } = await atHome();
    home.draw("after-recents", <button type="button">one</button>);
    await settle();
    const button = placed()[0].querySelector("button") as HTMLButtonElement;
    button.focus();
    w.shape.made++;
    await w.redraw();
    expect(order()).toEqual(["gap", "recents", "after-recents", "tabs"]);
    expect(document.activeElement).toBe(button);
  });

  it("never goes into another party's tabs, nor takes its row for the recent games", async () => {
    const { home } = await atHome();
    const other = document.createElement("div");
    other.innerHTML = '<div role="tablist"></div>';
    column().prepend(other);
    expect(home.blocks()).toEqual({ recents: recents(), tabs: tabs() });
  });

  it("goes after the tabs when another party hides them", async () => {
    const { home } = await atHome();
    Object.defineProperty(tabs(), "scrollHeight", { configurable: true, value: 0 });
    home.draw("end", <Section label="one" />);
    await settle();
    expect(order().slice(-2)).toEqual(["tabs", "end"]);
    const sized = sizes.at(-1);
    Object.defineProperty(tabs(), "scrollHeight", { configurable: true, value: 760 });
    await act(async () => sized?.());
    expect(order(tabs()).at(-1)).toBe("end");
  });

  it("follows what the tabs hold once the client makes it anew, and nothing at the end", async () => {
    const { w, home } = await atHome();
    home.draw("end", <Section label="one" />);
    await settle();
    const before = tabs().firstElementChild as Element;
    expect(Array.from(sizedNow)).toEqual([before]);
    w.shape.made++;
    await w.redraw();
    await settle();
    expect(Array.from(sizedNow)).toEqual([tabs().firstElementChild]);
    expect(sizedNow.has(before)).toBe(false);
    home.draw("end", null);
    await settle();
    expect(sizedNow.size).toBe(0);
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
    w.reopen();
    home.draw("top", <Section label="one" />);
    await settle();
    expect(home.offer("top")).toBe("pending");
    await w.setWindow(true);
    await w.elapse(2_000);
    expect(placed()).toHaveLength(1);
    await w.setWindow(false);
    expect([placed().length, w.listeners()]).toEqual([0, 0]);
    w.reopen();
    await w.setWindow(true);
    await w.elapse(2_000);
    expect(placed()).toHaveLength(1);
  });

  it("find the next window while the client still holds the one that closed", async () => {
    const { w, home } = await atHome();
    home.draw("top", <Section label="one" />);
    await settle();
    await act(async () => void window.dispatchEvent(new Event("pagehide")));
    expect([placed().length, w.listeners()]).toEqual([0, 0]);
    for (let turn = 0; turn < 5; turn++) await w.elapse(2_000);
    expect([placed().length, w.listeners(), w.timers()]).toEqual([0, 0, 1]);
    w.reopen();
    const read = vi.spyOn(document, "querySelectorAll");
    await w.elapse(2_000);
    expect(read).toHaveBeenCalledWith("*");
    expect(placed()).toHaveLength(1);
  });

  it("take a window that says it is closed for none", async () => {
    const { w, home } = await atHome();
    w.reopen(true);
    home.draw("top", <Section label="one" />);
    await settle();
    expect([placed().length, w.listeners(), w.timers()]).toEqual([0, 0, 1]);
    w.reopen();
    await w.elapse(2_000);
    expect(placed()).toHaveLength(1);
  });

  it("let go of the client's changes and of the window's closing", async () => {
    const { w, home } = await atHome();
    const following = new Set<unknown>();
    const { observe, disconnect } = MutationObserver.prototype;
    vi.spyOn(MutationObserver.prototype, "observe").mockImplementation(function (
      this: MutationObserver,
      ...args
    ) {
      following.add(this);
      observe.apply(this, args);
    });
    vi.spyOn(MutationObserver.prototype, "disconnect").mockImplementation(function (
      this: MutationObserver,
    ) {
      following.delete(this);
      disconnect.call(this);
    });
    const live = () => following.size;
    const closing = vi.spyOn(window, "addEventListener");
    const closed = vi.spyOn(window, "removeEventListener");
    const hides = (spy: typeof closing | typeof closed) =>
      spy.mock.calls.filter(([name]) => name === "pagehide").length;
    const unheard = home.subscribe(() => {});
    await settle();
    expect([live(), hides(closing), hides(closed)]).toEqual([0, 1, 0]);
    home.draw("top", <Section label="one" />);
    await settle();
    expect(live()).toBe(1);
    await w.go("/library");
    await w.elapse(1_000);
    expect(live()).toBe(0);
    home.draw("top", null);
    unheard();
    await settle();
    expect([live(), hides(closing), hides(closed)]).toEqual([0, 1, 1]);
  });

  it("keep the nodes while both blocks are away for a moment", async () => {
    const { w, home } = await atHome();
    const mounted = vi.fn();
    home.draw("top", <Section label="one" mounted={mounted} />);
    await settle();
    [w.shape.recents, w.shape.tabs] = [false, false];
    await w.redraw();
    [w.shape.recents, w.shape.tabs] = [true, true];
    await w.redraw();
    await w.elapse(1_000);
    expect(mounted.mock.calls).toEqual([[true]]);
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

  it("tell the recent games by the row's two props alone", async () => {
    const { home } = await atHome({ extra: true });
    expect(home.blocks().recents).toBeNull();
    expect(home.blocks().tabs).not.toBeNull();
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

describe("the sizes of the Home's cards", () => {
  const row = () => document.querySelector('[role="list"]') as HTMLElement;
  const fill = () => row().replaceChildren(itemOf(WIDE), itemOf(ONE), itemOf(TWO));
  const resize = () => {
    for (const heard of sizes) heard();
  };

  it("are read at each ask while nobody listens, and nothing is followed", async () => {
    const { w, home } = await atHome();
    expect(home.cardSizes()).toBeNull();
    fill();
    expect(home.cardSizes()).toEqual(SIZES);
    await w.go("/library");
    expect(home.cardSizes()).toBeNull();
    expect([w.listeners(), w.timers(), sizedNow.size]).toEqual([0, 0, 0]);
  });

  it("are told as the Home shows, with the row followed only meanwhile", async () => {
    const { w, home } = await atHome();
    fill();
    const told = vi.fn();
    const leave = home.subscribeCardSizes(told);
    await settle();
    expect(told.mock.calls).toEqual([[SIZES]]);
    expect(sizedNow.size).toBe(2);
    expect(w.timers()).toBe(0);
    await w.go("/library");
    expect(sizedNow.size).toBe(0);
    await w.go("/library/home");
    expect(sizedNow.size).toBe(2);
    expect(told.mock.calls).toEqual([[SIZES], [null], [SIZES]]);
    leave();
    await settle();
    expect([w.listeners(), w.timers(), sizedNow.size]).toEqual([0, 0, 0]);
  });

  it("are read from memory while the row is still, and again after it changed", async () => {
    const { w, home } = await atHome();
    fill();
    const told = vi.fn();
    home.subscribeCardSizes(told);
    await settle();
    const two = cardsIn(row())[2] as HTMLElement;
    const ask = vi.spyOn(two, "getBoundingClientRect");
    for (let asked = 0; asked < 5; asked++) expect(home.cardSizes()).toEqual(SIZES);
    await pass(w, 5_000);
    expect(ask).not.toHaveBeenCalled();
    size(two, { ...TWO, left: 102 });
    resize();
    await pass(w, 1_000);
    expect(told).toHaveBeenLastCalledWith({ ...SIZES, gap: 7 });
  });

  it("come with a row drawn late, and follow one the client draws anew", async () => {
    const { w, home } = await atHome({ recents: false });
    const told = vi.fn();
    home.subscribeCardSizes(told);
    await settle();
    w.shape.recents = true;
    await w.redraw();
    fill();
    await settle();
    await pass(w, 1_000);
    expect(told.mock.calls).toEqual([[SIZES]]);
    w.shape.made++;
    await w.redraw();
    resize();
    await pass(w, 1_000);
    expect(sizedNow.has(row())).toBe(true);
    expect(told).toHaveBeenLastCalledWith(null);
  });

  it.each([
    ["went away", (w: HomeWorld) => w.setWindow(false)],
    ["closed with its page still there", async (w: HomeWorld) => w.reopen(true)],
  ])("asked for before are not known to one who listens once the window %s", async (_, end) => {
    const { w, home } = await atHome();
    fill();
    expect(home.cardSizes()).toEqual(SIZES);
    await end(w);
    const told = vi.fn();
    home.subscribeCardSizes(told);
    expect(home.cardSizes()).toBeNull();
    await settle();
    expect(home.cardSizes()).toBeNull();
    expect(told).not.toHaveBeenCalled();
  });

  it("asked for before are not told again to one who listens", async () => {
    const { home } = await atHome();
    fill();
    expect(home.cardSizes()).toEqual(SIZES);
    const told = vi.fn();
    home.subscribeCardSizes(told);
    await settle();
    expect(home.cardSizes()).toEqual(SIZES);
    expect(told).not.toHaveBeenCalled();
  });

  it("are told to one who listens when they changed since asked for", async () => {
    const { home } = await atHome();
    fill();
    expect(home.cardSizes()).toEqual(SIZES);
    size(cardsIn(row())[2] as HTMLElement, { ...TWO, left: 102 });
    const told = vi.fn();
    home.subscribeCardSizes(told);
    await settle();
    expect(told.mock.calls).toEqual([[{ ...SIZES, gap: 7 }]]);
  });

  it("are not known once the window goes away", async () => {
    const { w, home } = await atHome();
    fill();
    const told = vi.fn();
    home.subscribeCardSizes(told);
    await settle();
    await w.setWindow(false);
    expect(told.mock.calls).toEqual([[SIZES], [null]]);
    expect(sizedNow.size).toBe(0);
  });

  it("end with the stop, and a section beside the row stays in place", async () => {
    const { home } = await atHome();
    fill();
    home.subscribeCardSizes(() => {});
    await act(async () => home.draw("after-recents", <Section label="mine" />));
    await settle();
    expect(placed()).toHaveLength(1);
    await act(async () => home.stop());
    expect(sizedNow.size).toBe(0);
    expect(home.cardSizes()).toBeNull();
  });
});
