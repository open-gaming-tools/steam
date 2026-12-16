import * as React from "react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import {
  type ClientPlaces,
  type QuickAccessBox,
  boxRootOf,
  placesOver,
} from "../src/client-places";
import type { CriteriaRecord } from "../src/criteria";
import { GAME_MENU_RECORD } from "../src/game-menu";
import { createQuickAccessSpace } from "../src/index";
import {
  PANEL_CONTAINER,
  PANEL_ROOT_RECORD,
  type RecordLike,
  panelChain,
  panelMenusOf,
  wideStateOf,
} from "../src/quick-access";
import { type QuickAccessSpaceDeps, followSpace, spaceOver } from "../src/quick-access-space";
import {
  BUILD,
  type Mounted,
  isPluginRoot,
  mountClient,
  quickAccessPanel,
  scopeOver,
} from "./stand-in";

const VERIFIED = [{ build: BUILD }];
const verified = (record: CriteriaRecord): CriteriaRecord => ({
  ...record,
  verified: VERIFIED,
  groups: record.groups.map((group) => ({ ...group, verified: VERIFIED })),
});
const RECORDS = { quickAccess: verified(PANEL_ROOT_RECORD), gameMenu: verified(GAME_MENU_RECORD) };

const NARROW = 932;
const WIDE = 426;

const sized = (view: Window, width: number, height: number) =>
  Object.defineProperties(view, {
    innerWidth: { value: width, configurable: true },
    innerHeight: { value: height, configurable: true },
  });

// The followers the space made, each told inside React's act.
function followers() {
  const made: { changed: () => void; stopped: boolean }[] = [];
  const follow: QuickAccessSpaceDeps["follow"] = (_box, _panel, changed) => {
    const one = { changed, stopped: false };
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

interface World {
  readonly panel: ReturnType<typeof quickAccessPanel>;
  readonly mounted: Mounted;
  readonly places: ClientPlaces;
  readonly box: QuickAccessBox;
  readonly element: Element;
  readonly redraw: (options?: Parameters<ReturnType<typeof quickAccessPanel>["draw"]>[0]) => void;
}

async function world(options: { container?: boolean } = {}): Promise<World> {
  const panel = quickAccessPanel();
  const base = { selected: 5 };
  const drawn = options.container === false ? panel.draw : panel.drawContained;
  const mounted = mountClient(drawn(base));
  sized(window, 1_280, 800);
  sized(panel.panelDocument.defaultView as Window, 854, 454);
  const places = placesOver({ scope: scopeOver(), records: RECORDS, pluginRoot: isPluginRoot });
  await places.read();
  const box = places.quickAccess;
  const element = box?.element();
  if (!box || !element) throw new Error("no box");
  panel.place(element, NARROW);
  const redraw = (more = {}) => mounted.render(drawn({ ...base, ...more }));
  return { panel, mounted, places, box, element, redraw };
}

const wideNow = (box: QuickAccessBox) => {
  const state = wideStateOf(boxRootOf(box));
  return typeof state === "string" ? state : state.wide;
};

// The client turning the panel wide or narrow by itself.
const setWide = (box: QuickAccessBox, wide: boolean) =>
  React.act(() => {
    const state = wideStateOf(boxRootOf(box));
    if (typeof state !== "string") state.set(wide);
  });

// The container's hook that holds the wide state, whose queue a test may replace.
function wideHook(w: World): { queue: object } {
  const chain = panelChain(boxRootOf(w.box), PANEL_CONTAINER.links);
  if (typeof chain === "string") throw new Error(chain);
  const container = chain.links[PANEL_CONTAINER.links - 1] as RecordLike;
  return (container.memoizedState as { next: { next: { queue: object } } }).next.next;
}

const spaceIn = (w: World, minWidth = 300) => {
  const f = followers();
  const focusMain = vi.fn();
  const space = spaceOver({ places: w.places, minWidth, follow: f.follow, focusMain });
  return { space, focusMain, ...f };
};

const mainFocused = (focused: boolean) => {
  const spied = vi.spyOn(document, "hasFocus").mockReturnValue(focused);
  onTestFinished(() => spied.mockRestore());
};

// The panel's window as the client leaves it once the panel closed.
const panelHides = (w: World) => {
  Object.defineProperty(w.panel.panelDocument, "visibilityState", {
    configurable: true,
    value: "hidden",
  });
  w.panel.panelDocument.dispatchEvent(new Event("visibilitychange"));
};

// The space open and wide, with a menu of the panel's own shown over it.
async function menuOver(w: World) {
  const opening = spaceIn(w);
  await opened(opening.space);
  w.panel.place(w.element, WIDE);
  await opening.change();
  await React.act(() => w.panel.menus.show());
  return opening;
}

// The panel closing: the client hides the menu before the space hears the box leave.
async function closeOver(w: World) {
  w.redraw({ shown: false });
  w.panel.hide(w.element);
  await React.act(() => w.panel.menus.hide());
  w.redraw({ shown: false });
}

const opened = (space: ReturnType<typeof spaceOver>) =>
  React.act(() => {
    const answer = space.open();
    if (!answer.ok) throw new Error(answer.reason);
    return answer;
  });

describe("the space beside the panel", () => {
  it("asks for the wide state and shows its area once the panel turns wide", async () => {
    const w = await world();
    const { space, change, made } = spaceIn(w);
    const heard = vi.fn();
    space.subscribe(heard);
    expect(made).toHaveLength(0);

    await opened(space);
    expect(wideNow(w.box)).toBe(true);
    expect(space.state()).toBe("opening");
    expect(space.area()).toBeNull();

    w.panel.place(w.element, WIDE);
    await change();
    expect(space.state()).toBe("open");
    expect(space.area()).toEqual({
      document: w.panel.panelDocument,
      left: 348,
      width: 506,
      height: 454,
    });
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("gives the wide state back once on undo, and nothing on the second", async () => {
    const w = await world();
    const { space, change, made } = spaceIn(w);
    const answer = await opened(space);
    w.panel.place(w.element, WIDE);
    await change();

    await React.act(() => answer.undo());
    expect(wideNow(w.box)).toBe(false);
    expect(space.state()).toBe("closed");
    expect(made[0]?.stopped).toBe(true);

    await setWide(w.box, true);
    await React.act(() => answer.undo());
    expect(wideNow(w.box)).toBe(true);
  });

  it("does not open on a panel the client holds wide, and leaves it wide", async () => {
    const w = await world();
    const { space, made } = spaceIn(w);
    await setWide(w.box, true);
    expect(space.open()).toEqual({ ok: false, reason: "taken" });

    w.panel.place(w.element, WIDE);
    expect(space.open()).toEqual({ ok: false, reason: "taken" });
    expect(space.state()).toBe("closed");
    expect(made).toHaveLength(0);
    expect(wideNow(w.box)).toBe(true);
  });

  it("answers the same opening while it is open", async () => {
    const w = await world();
    const { space } = spaceIn(w);
    const first = await opened(space);
    expect(space.open()).toBe(first);
  });

  it("ends and gives the wide state back when the panel closes", async () => {
    const w = await world();
    const { space, change } = spaceIn(w);
    await opened(space);
    w.panel.place(w.element, WIDE);
    await change();
    const heard = vi.fn();
    space.subscribe(heard);

    w.redraw({ shown: false });
    w.panel.hide(w.element);
    await change();
    expect(space.state()).toBe("closed");
    expect(space.area()).toBeNull();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(wideNow(w.box)).toBe(false);
  });

  it("ends when another tab is selected, and gives the wide state back", async () => {
    const w = await world();
    const { space, change } = spaceIn(w);
    await opened(space);
    w.panel.place(w.element, WIDE);
    await change();

    w.redraw({ selected: 3 });
    await change();
    expect(space.state()).toBe("closed");
    expect(wideNow(w.box)).toBe(false);
  });

  it("stays open and wide while a menu of the panel's own shows and hides", async () => {
    const w = await world();
    const { space, change } = spaceIn(w);
    await opened(space);
    w.panel.place(w.element, WIDE);
    await change();
    const heard = vi.fn();
    space.subscribe(heard);

    // Each change is read once the tree is drawn again from its top.
    await React.act(() => w.panel.menus.show());
    w.redraw();
    expect(wideNow(w.box)).toBe(true);
    await React.act(() => w.panel.menus.hide());
    w.redraw();
    expect(wideNow(w.box)).toBe(true);
    await change();
    expect(space.state()).toBe("open");
    expect(heard).not.toHaveBeenCalled();
  });

  it("leaves the wide state to the client for a menu hidden as the panel closes", async () => {
    const w = await world();
    const { space, change } = spaceIn(w);
    await opened(space);
    w.panel.place(w.element, WIDE);
    await change();
    await React.act(() => w.panel.menus.show());

    w.redraw({ shown: false });
    w.panel.hide(w.element);
    await React.act(() => w.panel.menus.hide());
    w.redraw({ shown: false });
    expect(wideNow(w.box)).toBe(false);
    await change();
    expect(space.state()).toBe("closed");
  });

  it("gives the focus back to the main window once the panel hides after its menu", async () => {
    const w = await world();
    const { space, focusMain, change } = await menuOver(w);
    mainFocused(false);

    await closeOver(w);
    await change();
    expect(space.state()).toBe("closed");
    w.panel.panelDocument.dispatchEvent(new Event("visibilitychange"));
    expect(focusMain).not.toHaveBeenCalled();
    panelHides(w);
    panelHides(w);
    expect(focusMain).toHaveBeenCalledOnce();
  });

  it("hears the panel's document once though the menus tell the close twice", async () => {
    const w = await world();
    const { focusMain } = await menuOver(w);
    mainFocused(false);

    await closeOver(w);
    await React.act(() => w.panel.menus.hide());
    panelHides(w);
    expect(focusMain).toHaveBeenCalledOnce();
  });

  it("gives the focus back at once when the panel hid before its menu", async () => {
    const w = await world();
    const { space, focusMain } = await menuOver(w);
    const states: string[] = [];
    focusMain.mockImplementation(() => states.push(space.state()));
    mainFocused(false);
    panelHides(w);

    await closeOver(w);
    expect(states).toEqual(["open"]);
  });

  it("leaves the focus alone where the main window has it", async () => {
    const w = await world();
    const { focusMain } = await menuOver(w);
    mainFocused(true);

    await closeOver(w);
    panelHides(w);
    expect(focusMain).not.toHaveBeenCalled();
  });

  it("ends by the measure when the container listens again after it", async () => {
    const w = await world();
    const { space, change, focusMain } = await menuOver(w);
    w.panel.menus.listenAgain();

    await React.act(() => w.panel.menus.hide());
    w.redraw();
    expect(wideNow(w.box)).toBe(false);
    w.panel.place(w.element, NARROW);
    await change();
    expect(space.state()).toBe("closed");
    expect(focusMain).not.toHaveBeenCalled();
  });

  it("listens to the panel's menus only while it is open", async () => {
    const w = await world();
    const { space } = spaceIn(w);
    expect(panelMenusOf(boxRootOf(w.box))).toBe(w.panel.menus.manager);
    expect(w.panel.menus.listeners()).toBe(1);

    const answer = await opened(space);
    expect(w.panel.menus.listeners()).toBe(2);
    await React.act(() => answer.undo());
    expect(w.panel.menus.listeners()).toBe(1);
    await React.act(() => w.panel.menus.show());
    await React.act(() => w.panel.menus.hide());
    w.redraw();
    expect(wideNow(w.box)).toBe(false);
  });

  it("reads no menus without the side menus' container", () => {
    expect(panelMenusOf(null)).toBeNull();
  });

  it("ends when the client turns the panel narrow, and undo then changes nothing", async () => {
    const w = await world();
    const { space, change } = spaceIn(w);
    const answer = await opened(space);
    w.panel.place(w.element, WIDE);
    await change();

    await setWide(w.box, false);
    w.panel.place(w.element, NARROW);
    await change();
    expect(space.state()).toBe("closed");
    // A wide state the client takes again later is the client's.
    await setWide(w.box, true);
    await React.act(() => answer.undo());
    expect(wideNow(w.box)).toBe(true);
  });

  it("follows the panel window's size and ends once the room is too narrow", async () => {
    const w = await world();
    const { space, change } = spaceIn(w);
    await opened(space);
    w.panel.place(w.element, WIDE);
    await change();
    const view = w.panel.panelDocument.defaultView as Window;

    sized(view, 960, 500);
    await change();
    expect(space.area()).toMatchObject({ left: 348, width: 612, height: 500 });
    sized(view, 600, 500);
    await change();
    expect(space.state()).toBe("closed");
  });

  // The main window, the panel's window and the narrow panel, in CSS pixels.
  it.each([
    {
      screen: "a handheld the wide panel covers",
      main: [854, 534],
      panel: [854, 454],
      narrow: 348,
    },
    {
      screen: "a monitor the wide panel leaves part of",
      main: [1280, 800],
      panel: [854, 454],
      narrow: 348,
    },
    { screen: "a larger monitor", main: [1920, 1080], panel: [1281, 681], narrow: 522 },
    { screen: "the handheld at a larger scale", main: [569, 356], panel: [569, 303], narrow: 232 },
  ])("measures the room on $screen", async ({ main, panel, narrow }) => {
    const w = await world();
    const [mainWidth, mainHeight] = main as [number, number];
    const [panelWidth, panelHeight] = panel as [number, number];
    sized(window, mainWidth, mainHeight);
    sized(w.panel.panelDocument.defaultView as Window, panelWidth, panelHeight);
    const lay = (left: number) =>
      Object.defineProperty(w.element, "getBoundingClientRect", {
        configurable: true,
        value: () => ({ left, right: left + panelWidth, width: panelWidth, height: panelHeight }),
      });
    lay(mainWidth - narrow);
    const { space, change } = spaceIn(w);
    await opened(space);

    lay(mainWidth - panelWidth);
    await change();
    expect(space.area()).toMatchObject({
      left: narrow,
      width: panelWidth - narrow,
      height: panelHeight,
    });
  });

  it("says why it does not open, and asks nothing then", async () => {
    const w = await world();
    const unread = placesOver({ scope: scopeOver(), records: RECORDS, pluginRoot: isPluginRoot });
    const follow = vi.fn(() => () => {});
    const never = spaceOver({ places: unread, minWidth: 300, follow, focusMain: vi.fn() });
    expect(never.open()).toEqual({ ok: false, reason: "not-found" });
    expect(spaceIn(w, 600).space.open()).toEqual({ ok: false, reason: "too-narrow" });

    w.redraw({ shown: false });
    expect(spaceIn(w).space.open()).toEqual({ ok: false, reason: "closed" });
    expect(follow).not.toHaveBeenCalled();
    expect(wideNow(w.box)).toBe(false);
  });

  it("refuses without the side menus' container", async () => {
    const bare = await world({ container: false });
    expect(spaceIn(bare).space.open()).toEqual({ ok: false, reason: "no-writer" });
  });

  it("refuses when the container's setter throws", async () => {
    const w = await world();
    const third = wideHook(w);
    third.queue = {
      dispatch: () => {
        throw new Error("refused");
      },
    };
    const { space } = spaceIn(w);
    expect(space.open()).toEqual({ ok: false, reason: "refused" });
    expect(space.state()).toBe("closed");
  });

  it("refuses and asks the panel narrow again when following throws", async () => {
    const w = await world();
    const third = wideHook(w);
    const asked: boolean[] = [];
    third.queue = { dispatch: (wide: boolean) => asked.push(wide) };
    const follow = () => {
      throw new Error("no observers");
    };
    const space = spaceOver({ places: w.places, minWidth: 300, follow, focusMain: vi.fn() });
    const heard = vi.fn();
    space.subscribe(heard);
    expect(space.open()).toEqual({ ok: false, reason: "refused" });
    expect(asked).toEqual([true, false]);
    expect(space.state()).toBe("closed");
    expect(heard).not.toHaveBeenCalled();
  });

  it("stops following when reading the panel's menus throws", async () => {
    const w = await world();
    let hook = wideHook(w) as unknown as { next: unknown };
    while (hook.next) hook = hook.next as { next: unknown };
    let following = false;
    Object.defineProperty(hook, "next", {
      configurable: true,
      get: () => {
        if (following) throw new Error("gone");
        return null;
      },
    });
    const stop = vi.fn();
    const follow = () => {
      following = true;
      return stop;
    };
    const space = spaceOver({ places: w.places, minWidth: 300, follow, focusMain: vi.fn() });
    expect(space.open()).toEqual({ ok: false, reason: "refused" });
    expect(stop).toHaveBeenCalledOnce();
  });

  it("tells every listener though one throws, and stops one removed", async () => {
    const w = await world();
    const { space } = spaceIn(w);
    const other = vi.fn();
    space.subscribe(() => {
      throw new Error("listener");
    });
    const removed = vi.fn();
    space.subscribe(removed)();
    space.subscribe(other);
    await opened(space);
    expect(other).toHaveBeenCalledTimes(1);
    expect(removed).not.toHaveBeenCalled();
  });

  it("is made over the places reader by the package entry", async () => {
    const w = await world();
    const space = createQuickAccessSpace({ places: w.places });
    await opened(space);
    expect(space.state()).toBe("opening");
    expect(createQuickAccessSpace({ places: w.places, minWidth: 900 }).open()).toMatchObject({
      reason: "too-narrow",
    });
  });
});

describe("following the space", () => {
  it("tells a selected tab and a resized window, and nothing once removed", async () => {
    const w = await world();
    const changed = vi.fn();
    const stop = followSpace(w.element, w.panel.panelDocument, changed);
    const view = w.panel.panelDocument.defaultView as Window & typeof globalThis;

    w.redraw({ selected: 0 });
    await Promise.resolve();
    expect(changed).toHaveBeenCalled();
    changed.mockClear();
    view.dispatchEvent(new view.Event("resize"));
    expect(changed).toHaveBeenCalledTimes(1);

    stop();
    view.dispatchEvent(new view.Event("resize"));
    w.redraw({ selected: 5 });
    await Promise.resolve();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("follows the window's size where the panel's window offers no mutation observer", async () => {
    const w = await world();
    const view = w.panel.panelDocument.defaultView as Window & typeof globalThis;
    const own = Object.getOwnPropertyDescriptor(view, "MutationObserver");
    Object.defineProperty(view, "MutationObserver", { value: undefined, configurable: true });
    try {
      const changed = vi.fn();
      const stop = followSpace(w.element, w.panel.panelDocument, changed);
      view.dispatchEvent(new view.Event("resize"));
      expect(changed).toHaveBeenCalledTimes(1);
      stop();
      view.dispatchEvent(new view.Event("resize"));
      expect(changed).toHaveBeenCalledTimes(1);
    } finally {
      if (own) Object.defineProperty(view, "MutationObserver", own);
      else Reflect.deleteProperty(view, "MutationObserver");
    }
  });

  it("observes the box's place and size where the window offers it", async () => {
    const w = await world();
    const seen: { kind: string; options?: unknown; disconnected: boolean }[] = [];
    const observer = (kind: string) =>
      class {
        readonly one: (typeof seen)[number];
        constructor(_tell: () => void, options?: unknown) {
          this.one = { kind, options, disconnected: false };
          seen.push(this.one);
        }
        observe() {}
        disconnect() {
          this.one.disconnected = true;
        }
      };
    const view = window as unknown as Record<string, unknown>;
    view.IntersectionObserver = observer("place");
    view.ResizeObserver = observer("size");
    try {
      const stop = followSpace(w.element, w.panel.panelDocument, () => {});
      expect(seen.map((one) => one.kind)).toEqual(["place", "size"]);
      expect(seen[0]?.options).toEqual({ threshold: [0, 0.25, 0.5, 0.75, 1] });
      stop();
      expect(seen.every((one) => one.disconnected)).toBe(true);
    } finally {
      Reflect.deleteProperty(view, "IntersectionObserver");
      Reflect.deleteProperty(view, "ResizeObserver");
    }
  });
});
