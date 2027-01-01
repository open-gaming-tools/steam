import { act } from "react";
import { type Mock, afterEach, describe, expect, it, vi } from "vitest";
import { type HomeSections, homeSectionsOver } from "../src/home-sections";
import { type HomeShape, type HomeWorld, homeWorld, settle } from "./home-stand-in";

const find = (selector: string) => document.querySelector(selector) as HTMLElement;
const recents = () => find("#recents");
const tabs = () => find("#tabs");
const isOut = (block: HTMLElement) => block.style.display === "none";
const columnOrder = () =>
  Array.from(find("#column").children, (one) => one.getAttribute("data-home-section") ?? one.id);

const made: HomeSections[] = [];

async function atHome(given?: Partial<HomeShape>) {
  const w = homeWorld(given);
  await w.go("/library/home");
  const home = homeSectionsOver(w.deps);
  made.push(home);
  return { w, home };
}

async function hide(home: HomeSections, block: "recents" | "tabs" = "recents") {
  home.setHidden(block, true);
  await settle();
}

interface Stop {
  element: HTMLElement;
  taken: Mock<() => boolean>;
}

// Out of sight it has no size, and the document's focus stays where it was.
function stopIn(w: HomeWorld, holder: HTMLElement, top: number): Stop {
  const element = document.createElement("div");
  element.setAttribute("tabindex", "0");
  element.getBoundingClientRect = () =>
    element.closest('[style*="none"]') ? new DOMRect() : new DOMRect(0, top, 100, 50);
  holder.append(element);
  const taken = vi.fn(() => {
    for (const one of Array.from(document.querySelectorAll(".gpfocus")))
      one.classList.remove("gpfocus");
    element.classList.add("gpfocus");
    if (!element.closest('[style*="none"]')) element.focus();
    return true;
  });
  const node = { ...w.node, m_element: element, m_rgChildren: [], BTakeFocus: taken };
  w.node.m_rgChildren.push(node);
  nodes.set(element, node);
  return { element, taken };
}
const nodes = new Map<Element, object>();

vi.mock("../src/navigation-node", () => ({
  navigationNodeOf: (element: Element) => nodes.get(element) ?? null,
}));

afterEach(async () => {
  await act(async () => {
    for (const home of made.splice(0)) home.stop();
  });
  nodes.clear();
  vi.restoreAllMocks();
});

describe("a block of the Home hidden", () => {
  it("goes out of sight and comes back as the client had it", async () => {
    const { w, home } = await atHome();
    expect(home.hiding("recents")).toBe("shown");
    const before = recents().outerHTML;
    const element = recents();
    await hide(home);
    expect([isOut(recents()), home.hiding("recents")]).toEqual([true, "hidden"]);
    expect([isOut(tabs()), home.hiding("tabs")]).toEqual([false, "shown"]);
    home.setHidden("recents", false);
    expect(recents()).toBe(element);
    expect(recents().outerHTML).toBe(before);
    await settle();
    expect([w.listeners(), w.timers()]).toEqual([0, 0]);
  });

  it("gives a display of the client's own back, on stop too", async () => {
    const { home } = await atHome();
    tabs().style.setProperty("display", "flex", "important");
    const before = tabs().outerHTML;
    await hide(home, "tabs");
    expect(isOut(tabs())).toBe(true);
    home.stop();
    expect(tabs().outerHTML).toBe(before);
    expect(home.hiding("tabs")).toBe("shown");
  });

  it("does nothing when asked for what holds", async () => {
    const { w, home } = await atHome();
    home.setHidden("recents", false);
    await settle();
    expect(w.listeners()).toBe(0);
    await hide(home);
    const told = vi.fn();
    home.subscribe(told);
    await settle();
    told.mockClear();
    await hide(home);
    expect(told).not.toHaveBeenCalled();
  });

  it("stays hidden when the client draws it or the Home anew", async () => {
    const { w, home } = await atHome();
    await hide(home);
    for (const remount of [false, true]) {
      w.shape.made++;
      const old = recents();
      await w.redraw(remount);
      expect(recents()).not.toBe(old);
      expect(isOut(recents())).toBe(true);
    }
    expect(home.hiding("recents")).toBe("hidden");
  });

  it("stays hidden across another page, with only the window's moves heard there", async () => {
    const { w, home } = await atHome();
    await hide(home);
    await w.go("/library");
    await w.elapse(1_000);
    expect([isOut(recents()), home.hiding("recents")]).toEqual([true, "hidden"]);
    expect([w.listeners(), w.timers()]).toEqual([1, 0]);
    await w.go("/settings");
    expect(recents()).toBeNull();
    await w.go("/library/home");
    expect(isOut(recents())).toBe(true);
  });

  it("keeps the places beside it", async () => {
    const { home } = await atHome();
    home.draw("before-recents", "one");
    home.draw("after-recents", "two");
    await hide(home);
    expect(home.offer("before-recents")).toBe(true);
    expect(home.offer("after-recents")).toBe(true);
    expect(columnOrder()).toEqual(["", "before-recents", "recents", "after-recents", "tabs"]);
  });

  it("goes as the node drawn in the same task comes, or soon without one", async () => {
    const { w, home } = await atHome();
    let draw = () => {};
    const element = { current: null as Element | null };
    const late = {
      ...w.deps,
      root: (holder: Element) => {
        element.current = holder;
        return { render: () => void (draw = () => void holder.append("mine")), unmount() {} };
      },
    };
    const other = homeSectionsOver(late);
    made.push(other);
    other.draw("after-recents", "mine");
    await hide(other);
    expect(element.current?.isConnected).toBe(true);
    expect([isOut(recents()), other.hiding("recents")]).toEqual([false, "pending"]);
    draw();
    await settle();
    expect(isOut(recents())).toBe(true);
    other.setHidden("recents", false);
    element.current?.replaceChildren();
    await hide(other);
    expect(isOut(recents())).toBe(false);
    await w.elapse(500);
    expect(isOut(recents())).toBe(true);
    expect(home.hiding("recents")).toBe("shown");
  });

  it("says when the column has no such block, and hides it once it comes", async () => {
    const { w, home } = await atHome({ recents: false });
    const states: string[] = [];
    home.subscribe(() => states.push(home.hiding("recents")));
    await hide(home);
    expect(home.hiding("recents")).toBe("pending");
    await w.elapse(1_000);
    expect(home.hiding("recents")).toBe("not-found");
    expect(w.timers()).toBe(0);
    w.shape.recents = true;
    await w.redraw();
    expect(isOut(recents())).toBe(true);
    expect(states.at(-1)).toBe("hidden");
  });

  it("goes out of sight as the client fills it", async () => {
    const { home } = await atHome();
    const strip = find('[role="tablist"]');
    const holder = strip.parentElement;
    strip.remove();
    await hide(home, "tabs");
    expect([isOut(tabs()), home.hiding("tabs")]).toEqual([false, "pending"]);
    holder?.append(strip);
    await settle();
    expect(isOut(tabs())).toBe(true);
  });

  it("moves what comes after the tabs out of their block", async () => {
    const { home } = await atHome();
    Object.defineProperty(tabs(), "scrollHeight", { get: () => (isOut(tabs()) ? 0 : 300) });
    home.draw("end", "mine");
    await settle();
    expect(columnOrder()).toEqual(["", "recents", "tabs"]);
    await hide(home, "tabs");
    expect(columnOrder()).toEqual(["", "recents", "tabs", "end"]);
  });

  it("stays hidden however often the user turns it off and on or the Home is drawn", async () => {
    const { w, home } = await atHome();
    for (let time = 0; time < 50; time++) {
      home.setHidden("recents", time % 2 === 0);
      await settle();
    }
    await hide(home);
    for (let time = 0; time < 50; time++) await w.redraw(true);
    expect([isOut(recents()), home.hiding("recents")]).toEqual([true, "hidden"]);
  });

  it("says when the Home on screen cannot be read", async () => {
    const { w, home } = await atHome({ navigation: false });
    await hide(home);
    for (let second = 0; second < 60; second++) await w.elapse(1_000);
    expect(home.hiding("recents")).toBe("unsupported");
    expect(isOut(recents())).toBe(false);
  });

  it("comes back once its column can no longer be read", async () => {
    const { w, home } = await atHome();
    const block = recents();
    const before = block.outerHTML;
    await hide(home);
    w.node.m_element = null;
    home.draw("top", "mine");
    await settle();
    for (let second = 0; second < 61; second++) await w.elapse(1_000);
    expect(home.hiding("recents")).toBe("unsupported");
    expect(recents()).toBe(block);
    expect(block.outerHTML).toBe(before);
  });

  it.each([0, 1_100, 60_000])("is left to another that shows it every %i ms", async (every) => {
    const { w, home } = await atHome();
    await hide(home);
    for (let time = 0; time <= 20; time++) {
      expect([isOut(recents()), home.hiding("recents")]).toEqual([true, "hidden"]);
      recents().style.removeProperty("display");
      await w.elapse(every);
    }
    expect([isOut(recents()), home.hiding("recents")]).toEqual([false, "not-found"]);
    await w.redraw(true);
    expect([isOut(recents()), home.hiding("recents")]).toEqual([true, "hidden"]);
  });
});

describe("the focus beside a hidden block", () => {
  it("left inside goes to the first stop in sight", async () => {
    const { w, home } = await atHome();
    const below = stopIn(w, tabs(), 400);
    const first = stopIn(w, find("#column"), 300);
    find("#column").prepend(first.element);
    const row = stopIn(w, recents(), 100);
    row.taken();
    await hide(home);
    expect(first.taken).toHaveBeenCalledTimes(1);
    expect(below.taken).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(first.element);
  });

  it("on a node after the tabs stays there as their block goes", async () => {
    const { w, home } = await atHome();
    Object.defineProperty(tabs(), "scrollHeight", { get: () => (isOut(tabs()) ? 0 : 300) });
    const first = stopIn(w, recents(), 100);
    home.draw("end", "mine");
    await settle();
    const mine = stopIn(w, find('[data-home-section="end"]'), 400);
    mine.taken();
    await hide(home, "tabs");
    expect(first.taken).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(mine.element);
  });

  it("put on it passes to the other side, and stays with nothing there", async () => {
    const { w, home } = await atHome();
    const above = stopIn(w, recents(), 100);
    const hidden = stopIn(w, tabs(), 400);
    const below = stopIn(w, find("#column"), 500);
    const far = stopIn(w, find("#column"), 900);
    await hide(home, "tabs");
    above.taken();
    hidden.taken();
    await settle();
    expect(document.activeElement).toBe(below.element);
    hidden.taken();
    await settle();
    expect(document.activeElement).toBe(above.element);
    w.node.m_rgChildren.splice(2);
    above.taken.mockClear();
    hidden.taken();
    await settle();
    expect(above.taken).toHaveBeenCalledTimes(1);
    expect(far.taken).not.toHaveBeenCalled();
  });

  it("kept inside by the navigation alone moves out too", async () => {
    const { w, home } = await atHome();
    stopIn(w, recents(), 100);
    const below = stopIn(w, tabs(), 400);
    Object.assign(w.node.m_rgChildren[0] ?? {}, { BHasFocus: () => true });
    await hide(home);
    expect(below.taken).toHaveBeenCalledTimes(1);
  });

  it("is left alone while a side menu has the controller", async () => {
    const { w, home } = await atHome();
    const row = stopIn(w, recents(), 100);
    const below = stopIn(w, tabs(), 400);
    row.taken();
    const trees: object[] = [{ BIsActive: () => true }];
    const tree = { BIsActive: () => false, m_context: { m_rgGamepadNavigationTrees: trees } };
    Object.assign(w.node, { m_Tree: tree });
    await hide(home);
    expect(below.taken).not.toHaveBeenCalled();
    trees.pop();
    await w.elapse(250);
    expect(below.taken).toHaveBeenCalledTimes(1);
  });

  it("moves out once a stop is drawn, looked for only a while", async () => {
    const { w, home } = await atHome();
    const row = stopIn(w, recents(), 100);
    row.taken();
    await hide(home);
    expect(w.timers()).toBe(1);
    const late = stopIn(w, tabs(), 400);
    await w.elapse(250);
    expect(document.activeElement).toBe(late.element);
    expect(w.timers()).toBe(0);
    w.node.m_rgChildren.splice(1);
    late.element.remove();
    row.taken();
    await settle();
    for (let time = 0; time < 41; time++) await w.elapse(250);
    expect(w.timers()).toBe(0);
  });
});
