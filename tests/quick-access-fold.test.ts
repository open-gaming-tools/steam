import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RECORDED_CODES } from "../src/button-codes";
import { boxRootOf, placesOver } from "../src/client-places";
import type { CriteriaRecord } from "../src/criteria";
import { GAME_MENU_RECORD } from "../src/game-menu";
import { createQuickAccessFold } from "../src/index";
import type { NativeFocus } from "../src/native-focus";
import { PANEL_ROOT, PANEL_ROOT_RECORD, wideStateOf } from "../src/quick-access";
import { foldOver } from "../src/quick-access-fold";
import { BUILD, isPluginRoot, mountClient, quickAccessPanel, scopeOver } from "./stand-in";

const aside = vi.hoisted(() => ({ isOn: false, isOnlyTab: false }));
vi.mock("../src/native-focus", async (original) => ({
  ...(await original<typeof import("../src/native-focus")>()),
  isAside: (node: object | null) => aside.isOn || (aside.isOnlyTab && node === TAB_NODE),
  focusNodeOf: (element: Element) => (element.matches('[role="tab"]') ? TAB_NODE : null),
}));

const TAB_NODE = {};

const VERIFIED = [{ build: BUILD }];
const verified = (record: CriteriaRecord): CriteriaRecord => ({
  ...record,
  verified: VERIFIED,
  groups: record.groups.map((group) => ({ ...group, verified: VERIFIED })),
});
const RECORDS = { quickAccess: verified(PANEL_ROOT_RECORD), gameMenu: verified(GAME_MENU_RECORD) };

const MAIN = 1_000;
const TABS = 40;
const CLOSED_LEFT = 700;

const sizeObservers = new Map<object, { told: () => void; on: Set<Element> }>();
class Sizes {
  constructor(private readonly told: () => void) {
    sizeObservers.set(this, { told: this.told, on: new Set() });
  }
  observe(element: Element) {
    sizeObservers.get(this)?.on.add(element);
  }
  disconnect() {
    sizeObservers.delete(this);
  }
}
const resized = (element: Element) => {
  for (const { told, on } of Array.from(sizeObservers.values())) if (on.has(element)) told();
};

const removals: (() => void)[] = [];
beforeEach(() => void vi.stubGlobal("ResizeObserver", Sizes));
afterEach(() => {
  for (const remove of removals.splice(0)) remove();
  expect(sizeObservers.size).toBe(0);
  vi.unstubAllGlobals();
});

const addLayer = (width = 200) => {
  const layer = document.body.appendChild(document.createElement("div"));
  removals.push(() => layer.remove());
  layer.getBoundingClientRect = () => new DOMRect(0, 0, layer.isConnected ? width : 0, 400);
  return layer;
};

interface Options {
  motion?: boolean;
  takesFocus?: boolean;
  lostFocuses?: number;
  hasSystemFocus?: boolean;
  isCardHeldToo?: boolean;
  alsoHeld?: Element[];
  follows?: boolean;
  details?: (left: number) => unknown;
}

async function world(options: Options = {}) {
  const panel = quickAccessPanel();
  const draw = (more = {}) => panel.drawContained({ selected: 5, mounted: [5], ...more });
  const mounted = mountClient(draw());
  Object.defineProperty(window, "innerWidth", { value: MAIN, configurable: true });
  const places = placesOver({ scope: scopeOver(), records: RECORDS, pluginRoot: isPluginRoot });
  await places.read();
  const box = places.quickAccess?.element() as HTMLElement;
  const page = panel.panelDocument;
  box.style.width = "800px";
  panel.place(box, CLOSED_LEFT);
  const content = page.querySelector('[role="tabpanel"]') as HTMLElement;
  content.getBoundingClientRect = () => new DOMRect(TABS, 0, 760, 400);
  const tab = page.querySelector('[aria-selected="true"]') as HTMLElement;

  const follows = options.follows ?? true;
  let shown = 0;
  let lastWidth = box.style.width;
  // The client reads the place as its width changes, and a place in motion is still on its way.
  const followPlace = () => {
    const { translate, transition, width } = box.style;
    if (!follows || width === lastWidth) return;
    lastWidth = width;
    const to = Number.parseFloat(translate) || 0;
    const isMoving = /[1-9]\d*ms/.test(transition);
    shown = isMoving ? to + (shown - to) * 0.02 : to;
  };
  const windowLeft = () => CLOSED_LEFT + shown;
  const details = options.details ?? ((left: number) => `1&x=${left}&y=20&w=800&h=400`);
  Object.assign(page.defaultView as object, {
    SteamClient: { Window: { GetWindowRestoreDetails: async () => details(windowLeft()) } },
  });

  const focused: Element[] = [];
  page.hasFocus = () => options.hasSystemFocus ?? true;
  const card = document.body.appendChild(document.createElement("button"));
  removals.push(() => card.remove());
  const state = { held: content as Element | null, lost: options.lostFocuses ?? 0 };
  const also = options.alsoHeld ?? [];
  const isHeldToo = (element: Element) =>
    (options.isCardHeldToo === true && element === card) || also.includes(element);
  const moveFocus = (element: Element | null) => {
    state.held?.classList.remove("gpfocus");
    state.held = element;
    element?.classList.add("gpfocus");
  };
  const focus = {
    focus: (element: Element) => {
      focused.push(element);
      if (options.takesFocus === false) return { ok: false, reason: "refused" };
      if (state.lost-- > 0) return { ok: true };
      moveFocus(element);
      return { ok: true };
    },
    holds: (element: Element) => element === state.held || isHeldToo(element),
    current: (at: Document) => {
      if (state.held?.ownerDocument === at) return state.held;
      if (at !== document) return null;
      return also[0] ?? (options.isCardHeldToo ? card : null);
    },
  } as unknown as NativeFocus;
  let time = 0;
  const timers = new Set<{ due: number; task: () => void }>();
  const deps = {
    places,
    focus,
    isMotionReduced: () => options.motion === false,
    after: (ms: number, task: () => void) => {
      const timer = { due: time + ms, task };
      timers.add(timer);
      return () => void timers.delete(timer);
    },
  };
  const settle = async () => {
    for (let turn = 0; turn < 20; turn++) await Promise.resolve();
  };
  const pass = async (ms: number) => {
    await settle();
    for (const end = time + ms; time < end; ) {
      time += 50;
      followPlace();
      for (const timer of Array.from(timers).filter(({ due }) => due <= time)) {
        timers.delete(timer);
        timer.task();
      }
      await settle();
    }
  };
  const layer = addLayer();
  const makeFold = () => {
    const fold = foldOver(deps);
    removals.push(() => fold.unfold());
    return fold;
  };
  removals.push(() => layer.remove());
  const before = box.getAttribute("style");
  const isAsBefore = () =>
    box.getAttribute("style") === before && !box.hasAttribute("data-quick-access-fold");
  const redraw = (more = {}) => mounted.render(draw(more));
  return {
    panel,
    places,
    box,
    page,
    content,
    tab,
    focused,
    pass,
    layer,
    makeFold,
    isAsBefore,
    redraw,
    card,
    moveFocus,
    heldFocus: () => state.held,
    windowLeft,
  };
}

async function folded(options: Options = {}) {
  const w = await world(options);
  const fold = w.makeFold();
  const onUnfold = vi.fn();
  const answer = fold.fold(w.layer, onUnfold);
  await w.pass(500);
  expect(await answer).toEqual({ ok: true });
  return { ...w, fold, onUnfold };
}

const press = (element: Element, button: number | undefined) => {
  const view = element.ownerDocument.defaultView as Window & typeof globalThis;
  const event = new view.CustomEvent("vgp_ondirection", {
    bubbles: true,
    cancelable: true,
    detail: { button, is_repeat: false },
  });
  element.dispatchEvent(event);
  return event;
};

describe("folding the Quick Access", () => {
  it("takes the focus to the tab, then leaves only the tabs, and gives the room back", async () => {
    const w = await folded();
    expect(w.focused).toEqual([w.tab]);
    expect(w.box.style.translate).toBe("260px");
    expect(w.windowLeft()).toBe(CLOSED_LEFT + 260);
    expect(w.onUnfold).not.toHaveBeenCalled();
    w.fold.unfold();
    expect(w.onUnfold).toHaveBeenCalledTimes(1);
    expect(w.box.style.translate).toBe("0px");
    await w.pass(300);
    expect(w.isAsBefore()).toBe(true);
    w.fold.unfold();
    expect(w.onUnfold).toHaveBeenCalledTimes(1);
  });

  it("moves for a quarter of a second", async () => {
    const moving = await world();
    void moving.makeFold().fold(moving.layer, () => {});
    await moving.pass(100);
    expect(moving.box.style.transition).toContain("translate 250ms");
  });

  it.each([[true], [false]])("gives the window its place back, motion: %s", async (motion) => {
    const w = await folded({ motion });
    w.fold.unfold();
    await w.pass(200);
    expect(w.windowLeft() > CLOSED_LEFT).toBe(motion);
    await w.pass(200);
    expect(w.windowLeft()).toBe(CLOSED_LEFT);
  });

  it("does not move with less motion", async () => {
    const still = await folded({ motion: false });
    expect(still.box.style.transition).toBe("none");
    still.fold.unfold();
    expect(still.isAsBefore()).toBe(true);
  });

  it.each([
    ["its window stayed", { follows: false }],
    ["the client does not tell where its window is", { details: () => undefined }],
    ["what the client tells has no place", { details: () => "1&y=20" }],
  ])("leaves the menu as it was when %s", async (_, options) => {
    const w = await world(options);
    const onUnfold = vi.fn();
    const answer = w.makeFold().fold(w.layer, onUnfold);
    await w.pass(3_000);
    expect(await answer).toEqual({ ok: false, reason: "not-moved" });
    expect(w.isAsBefore()).toBe(true);
    expect(onUnfold).not.toHaveBeenCalled();
    if ("follows" in options) expect(w.focused).toEqual([w.tab, w.content]);
  });

  it("asks again for a focus that did not reach the tab, before it moves", async () => {
    const w = await world({ lostFocuses: 2 });
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(100);
    expect(w.box.style.translate).toBe("");
    await w.pass(900);
    expect(await answer).toEqual({ ok: true });
    expect(w.tab.classList.contains("gpfocus")).toBe(true);
  });

  it("leaves the focus alone when it went somewhere else during the motion", async () => {
    const w = await world();
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(200);
    w.moveFocus(w.card);
    await w.pass(800);
    expect(await answer).toEqual({ ok: false, reason: "no-focus" });
    expect(w.isAsBefore()).toBe(true);
    expect(w.focused).toEqual([w.tab]);
    expect(w.heldFocus()).toBe(w.card);
  });

  it("leaves the focus alone when it moved on while the tab was asked for", async () => {
    const w = await world({ hasSystemFocus: false });
    w.moveFocus(w.card);
    const other = document.body.appendChild(document.createElement("button"));
    removals.push(() => other.remove());
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(150);
    const asked = w.focused.length;
    w.moveFocus(other);
    await w.pass(1_000);
    expect(await answer).toEqual({ ok: false, reason: "no-focus" });
    expect(w.focused).toHaveLength(asked);
    expect(w.heldFocus()).toBe(other);
  });

  it.each([
    ["the card had it", false],
    ["the card and the tab had it", true],
  ])("gives the focus back to the card when it only went down the tabs: %s", async (_, isToo) => {
    const w = await world({ hasSystemFocus: false, isCardHeldToo: isToo });
    w.moveFocus(isToo ? w.tab : w.card);
    const [other] = w.page.querySelectorAll('[role="tab"]');
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(200);
    const asked = w.focused.length;
    w.moveFocus(other as Element);
    await w.pass(1_000);
    expect(await answer).toEqual({ ok: false, reason: "no-focus" });
    expect(w.focused.slice(asked)).toEqual([w.card]);
    expect(w.heldFocus()).toBe(w.card);
  });

  it.each([
    ["the open tab", '[aria-selected="true"]'],
    ["another tab", '[aria-selected="false"], [role="tab"]:not([aria-selected])'],
  ])("leaves a user at the card they went to while %s has the focus too", async (_, held) => {
    const alsoHeld: Element[] = [];
    const w = await world({ hasSystemFocus: false, alsoHeld });
    w.moveFocus(w.card);
    const second = document.body.appendChild(document.createElement("button"));
    removals.push(() => second.remove());
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(200);
    const asked = w.focused.length;
    w.moveFocus(w.page.querySelector(held));
    alsoHeld.push(second);
    await w.pass(1_000);
    expect(await answer).toEqual({ ok: false, reason: "no-focus" });
    expect(w.focused.slice(asked)).toEqual([]);
  });

  it.each([
    ["gives the focus back with the controller in the card's window", false],
    ["leaves the controller to a dialog", true],
  ])("%s", async (_, isOn) => {
    const w = await world({ hasSystemFocus: false });
    w.moveFocus(w.card);
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(200);
    Object.assign(aside, { isOn, isOnlyTab: true });
    await w.pass(1_000);
    Object.assign(aside, { isOn: false, isOnlyTab: false });
    expect(await answer).toEqual({ ok: false, reason: "no-focus" });
    expect(w.focused.includes(w.card)).toBe(!isOn);
  });

  it("leaves a user who asked from the tabs there, with a card that kept the focus", async () => {
    const w = await world({ follows: false, isCardHeldToo: true });
    w.moveFocus(w.tab);
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(3_000);
    expect(await answer).toEqual({ ok: false, reason: "not-moved" });
    expect(w.focused).not.toContain(w.card);
    expect(w.heldFocus()).toBe(w.tab);
  });

  it("leaves a user who began in the tabs at the tab they went to", async () => {
    const w = await world({ hasSystemFocus: false });
    w.moveFocus(w.tab);
    const [other] = w.page.querySelectorAll('[role="tab"]');
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(200);
    w.moveFocus(other as Element);
    await w.pass(1_000);
    expect(await answer).toEqual({ ok: false, reason: "no-focus" });
    expect(w.heldFocus()).toBe(other);
  });

  it("asks for the tab again when nothing has the focus", async () => {
    const w = await world();
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(200);
    w.moveFocus(null);
    await w.pass(800);
    expect(await answer).toEqual({ ok: true });
    expect(w.heldFocus()).toBe(w.tab);
  });

  it("gives the focus back from nowhere, but not from under another menu", async () => {
    const w = await world({ follows: false });
    const held: (Element | null)[] = [];
    for (const isOn of [false, true]) {
      w.moveFocus(w.card);
      const answer = w.makeFold().fold(w.layer, () => {});
      await w.pass(400);
      w.moveFocus(null);
      aside.isOn = isOn;
      await w.pass(3_000);
      aside.isOn = false;
      expect(await answer).toEqual({ ok: false, reason: "not-moved" });
      held.push(w.heldFocus());
    }
    expect(held).toEqual([w.card, null]);
  });

  it("leaves the focus alone when the menu closed meanwhile", async () => {
    const w = await world({ hasSystemFocus: false });
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(150);
    const asked = w.focused.length;
    w.redraw({ shown: false });
    await w.pass(1_000);
    expect(await answer).toEqual({ ok: false, reason: "closed" });
    expect(w.focused).toHaveLength(asked);
  });

  it("stays with a user who goes through the tabs meanwhile", async () => {
    const w = await world();
    const tabs = w.page.querySelectorAll('[role="tab"]');
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(200);
    w.moveFocus(tabs[0] as Element);
    await w.pass(150);
    w.redraw({ selected: 0 });
    await w.pass(800);
    expect(await answer).toEqual({ ok: true });
    expect(w.focused).toEqual([w.tab]);
  });

  it.each([
    ["the client refuses it", { takesFocus: false }],
    ["the tab never shows it", { lostFocuses: 5 }],
    ["the window has not the system's", { hasSystemFocus: false }],
  ])("is refused when the focus does not go to the tab: %s", async (_, options) => {
    const w = await world(options);
    w.moveFocus(w.card);
    const answer = w.makeFold().fold(w.layer, () => {});
    await w.pass(1_000);
    expect(await answer).toEqual({ ok: false, reason: "no-focus" });
    expect(w.isAsBefore()).toBe(true);
    expect(w.heldFocus()).toBe(w.card);
  });

  describe("while the client's wide state cannot be read", () => {
    const hideState = (w: Awaited<ReturnType<typeof world>>) => {
      const root = boxRootOf(w.places.quickAccess as never) as { memoizedProps: object };
      const { memoizedProps } = root;
      root.memoizedProps = { ...memoizedProps, ...flipped(memoizedProps) };
      expect(typeof wideStateOf(root)).toBe("string");
      return () => {
        root.memoizedProps = memoizedProps;
      };
    };
    const flipped = (props: object) => {
      const header = PANEL_ROOT.header as keyof typeof props;
      return { [header]: !props[header] };
    };

    it("looks again, and folds", async () => {
      const w = await world();
      const show = hideState(w);
      const answer = w.makeFold().fold(w.layer, () => {});
      await w.pass(200);
      show();
      await w.pass(800);
      expect(await answer).toEqual({ ok: true });
    });

    it("says to ask again when it stays so, and changes nothing", async () => {
      const w = await world();
      hideState(w);
      const answer = w.makeFold().fold(w.layer, () => {});
      await w.pass(1_000);
      expect(await answer).toEqual({ ok: false, reason: "not-ready" });
      expect(w.isAsBefore()).toBe(true);
    });

    it("keeps a fold for a while, and no longer", async () => {
      const w = await folded();
      const show = hideState(w);
      resized(w.box);
      await w.pass(200);
      show();
      await w.pass(1_000);
      expect(w.onUnfold).not.toHaveBeenCalled();
      hideState(w);
      resized(w.box);
      await w.pass(1_000);
      expect(w.onUnfold).toHaveBeenCalledTimes(1);
      expect(w.isAsBefore()).toBe(true);
    });
  });

  it("is refused with the menu closed or wide, and with no layer in the page", async () => {
    const w = await world();
    const reasonNow = async () => {
      const answer = await w.makeFold().fold(w.layer, () => {});
      return answer.ok || answer.reason;
    };
    w.layer.remove();
    expect(await reasonNow()).toBe("no-layer");
    await React.act(() => {
      const state = wideStateOf(boxRootOf(w.places.quickAccess as never));
      if (typeof state !== "string") state.set(true);
    });
    expect(await reasonNow()).toBe("wide");
    w.redraw({ shown: false });
    expect(await reasonNow()).toBe("closed");
  });

  it("belongs to one caller at a time", async () => {
    const w = await folded();
    const other = w.makeFold();
    const layer = addLayer();
    removals.push(() => layer.remove());
    expect(await other.fold(layer, () => {})).toEqual({ ok: false, reason: "taken" });
    expect(await w.fold.fold(layer, () => {})).toEqual({ ok: false, reason: "taken" });
    other.unfold();
    expect(w.box.style.translate).toBe("260px");
    expect(await w.fold.fold(w.layer, () => {})).toEqual({ ok: true });
    w.fold.unfold();
    await w.pass(300);
    const answer = other.fold(layer, () => {});
    await w.pass(500);
    expect(await answer).toEqual({ ok: true });
  });

  it("is taken by one of two callers that ask at the same moment", async () => {
    const w = await world();
    const folds = [w.makeFold(), w.makeFold()];
    const answers = folds.map((fold) => fold.fold(addLayer(), () => {}));
    await w.pass(1_000);
    const reasons = (await Promise.all(answers)).map((answer) => answer.ok || answer.reason);
    expect(reasons).toEqual([true, "taken"]);
    expect(w.heldFocus()).toBe(w.tab);
    for (const fold of folds) fold.unfold();
    await w.pass(300);
    expect(w.isAsBefore()).toBe(true);
  });

  it("is refused for a layer with no size", async () => {
    const w = await world();
    const answer = await w.makeFold().fold(addLayer(0), () => {});
    expect(answer).toEqual({ ok: false, reason: "no-layer" });
  });

  it("tells everybody who asked for the same layer as it ends", async () => {
    const w = await folded();
    const other = vi.fn();
    expect(await w.fold.fold(w.layer, other)).toEqual({ ok: true });
    w.fold.unfold();
    expect(w.onUnfold).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(1);
  });

  it("ends when unfolded before it was done, and folds again at once", async () => {
    const w = await world();
    const fold = w.makeFold();
    const onUnfold = vi.fn();
    const first = fold.fold(w.layer, onUnfold);
    await w.pass(100);
    fold.unfold();
    const second = fold.fold(w.layer, () => {});
    await w.pass(800);
    expect(await first).toEqual({ ok: false, reason: "ended" });
    expect(await second).toEqual({ ok: true });
    expect(onUnfold).not.toHaveBeenCalled();
    fold.unfold();
    await w.pass(300);
    expect(w.isAsBefore()).toBe(true);
  });

  it("folds again while the room is still being given back", async () => {
    const w = await folded();
    w.fold.unfold();
    const answer = w.fold.fold(w.layer, () => {});
    await w.pass(800);
    expect(await answer).toEqual({ ok: true });
  });
});

describe("what ends a fold", () => {
  type Folded = Awaited<ReturnType<typeof folded>>;
  const hide = (w: Folded) => {
    w.panel.hide(w.box);
    resized(w.box);
  };
  it.each<[string, (w: Folded) => unknown]>([
    ["the menu closes", hide],
    [
      "its window hides",
      (w) => {
        Object.defineProperty(w.page, "visibilityState", { value: "hidden", configurable: true });
        w.page.dispatchEvent(new Event("visibilitychange"));
      },
    ],
    [
      "the client turns it wide",
      async (w) => {
        await React.act(() => {
          const state = wideStateOf(boxRootOf(w.places.quickAccess as never));
          if (typeof state !== "string") state.set(true);
        });
        w.box.classList.add("wide");
      },
    ],
    [
      "the layer leaves the page",
      (w) => {
        w.layer.remove();
        resized(w.layer);
      },
    ],
    ["the main window changes size", () => window.dispatchEvent(new Event("resize"))],
  ])("%s, and the menu is as before at once", async (_, leave) => {
    const w = await folded();
    await leave(w);
    await w.pass(0);
    expect(w.onUnfold).toHaveBeenCalledTimes(1);
    w.box.classList.remove("wide");
    expect(w.isAsBefore()).toBe(true);
  });

  it("is not another tab, nor a class that changes with the menu narrow", async () => {
    const w = await folded();
    w.box.classList.add("other");
    w.redraw({ selected: 0 });
    resized(w.box);
    await w.pass(0);
    expect(w.onUnfold).not.toHaveBeenCalled();
  });

  it("is the focus in the hidden content, which the menu comes back for", async () => {
    const w = await folded();
    const event = new Event("vgp_onfocus", { bubbles: true });
    w.content.dispatchEvent(event);
    expect(w.onUnfold).toHaveBeenCalledTimes(1);
    expect(w.box.style.translate).toBe("0px");
  });

  it("is a layer's listener that throws too", async () => {
    const w = await folded();
    w.onUnfold.mockImplementation(() => {
      throw new Error("the caller's own");
    });
    w.fold.unfold();
    await w.pass(300);
    expect(w.isAsBefore()).toBe(true);
  });
});

describe("the controller and the touch while folded", () => {
  it("keeps the focus in the tabs when right is pressed there, and nothing else", async () => {
    const w = await folded();
    const reached = vi.fn();
    w.page.body.addEventListener("vgp_ondirection", reached);
    expect(press(w.tab, RECORDED_CODES.DIR_RIGHT).defaultPrevented).toBe(true);
    expect(reached).not.toHaveBeenCalled();
    expect(press(w.tab, RECORDED_CODES.DIR_LEFT).defaultPrevented).toBe(false);
    expect(press(w.content, RECORDED_CODES.DIR_RIGHT).defaultPrevented).toBe(false);
    w.fold.unfold();
    expect(press(w.tab, RECORDED_CODES.DIR_RIGHT).defaultPrevented).toBe(false);
  });

  const touch = (element: Element, type: string, x = 0) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, { changedTouches: [{ clientX: x, clientY: 0 }] });
    element.dispatchEvent(event);
    return event;
  };

  it("uses up the layer's touches, and makes a tap into a click", async () => {
    const w = await folded();
    const button = w.layer.appendChild(document.createElement("button"));
    const clicked = vi.fn();
    const outside = vi.fn();
    button.addEventListener("click", clicked);
    for (const name of ["touchstart", "click"]) document.body.addEventListener(name, outside);
    expect(touch(button, "touchstart").defaultPrevented).toBe(true);
    touch(button, "touchend", 3);
    expect(clicked).toHaveBeenCalledTimes(1);
    touch(button, "touchstart");
    touch(button, "touchend", 80);
    touch(button, "touchstart");
    touch(button, "touchcancel");
    touch(button, "touchend");
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(outside).not.toHaveBeenCalled();
    w.fold.unfold();
    expect(touch(button, "touchstart").defaultPrevented).toBe(false);
  });
});

it("is made over the client's own places", async () => {
  const w = await world();
  const fold = createQuickAccessFold({ places: w.places, global: {} });
  const answer = await fold.fold(w.layer, () => {});
  expect(answer.ok).toBe(false);
  expect(w.isAsBefore()).toBe(true);
});
