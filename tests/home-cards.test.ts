import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RECORDED_CLASSES } from "../src/client-classes";
import { type HomeCards, homeCardSizesIn, homeCardsOver } from "../src/home-cards";
import {
  ONE,
  SIZES,
  THREE,
  TWO,
  WIDE,
  blockOf,
  cardsIn,
  itemOf,
  size,
} from "./home-cards-stand-in";

const FEATURED = RECORDED_CLASSES[0]?.groups.libraryItem?.FeaturedCapsule ?? "";

describe("the sizes of the cards of the recent games", () => {
  it("are the portrait card, the wide one and the gap between two portrait ones", () => {
    const sizes = homeCardSizesIn(blockOf([WIDE, ONE, TWO, null]));
    expect(sizes).toEqual(SIZES);
  });

  it("have no wide card when the row starts with a portrait one", () => {
    expect(homeCardSizesIn(blockOf([ONE, TWO]))).toEqual({ ...SIZES, wide: null });
  });

  it("tell the wide card from the portrait ones whatever its shape", () => {
    const block = blockOf([{ ...WIDE, kind: "Portrait", width: 30 }, ONE, TWO, THREE]);
    cardsIn(block)[0]?.classList.add(FEATURED);
    expect(homeCardSizesIn(block)).toEqual({ ...SIZES, wide: { width: 30, height: 30 } });
  });

  it("have a gap of 0 when the portrait cards touch", () => {
    expect(homeCardSizesIn(blockOf([ONE, { ...TWO, left: 95 }]))?.gap).toBe(0);
  });

  it("read a row that goes to the left", () => {
    expect(homeCardSizesIn(blockOf([TWO, ONE]))?.gap).toBe(5);
  });

  it.each([
    ["no block", null],
    ["no row", document.createElement("div")],
    ["no card", []],
    ["one portrait card", [WIDE, ONE]],
    ["a gap between the wide card and a portrait one only", [WIDE, ONE, null, THREE]],
    ["two portrait cards that overlap", [ONE, { ...TWO, left: 90 }]],
    ["two portrait cards of other sizes", [ONE, { ...TWO, width: 25 }]],
    ["cards that take no room", [ONE, TWO].map((card) => ({ ...card, width: 0 }))],
    ["a first card of another kind", [{ ...WIDE, kind: "other" as const }, ONE, TWO]],
    ["a first item with no card", [null, ONE, TWO]],
    ["a wide card with the focus", [{ ...WIDE, focus: "gpfocus" }, ONE, TWO]],
    ["a wide card drawn larger", [{ ...WIDE, scale: 1.1 }, ONE, TWO]],
  ])("are not known with %s", (_, given) => {
    expect(homeCardSizesIn(Array.isArray(given) ? blockOf(given) : given)).toBeNull();
  });

  it.each([
    ["has the focus and takes more room", { ...ONE, width: 24, focus: "gpfocus" }],
    ["holds the focus", { ...ONE, focus: "gpfocuswithin" }],
    ["is drawn larger", { ...ONE, scale: 1.1 }],
  ])("leave out a portrait card that %s", (_, first) => {
    expect(homeCardSizesIn(blockOf([WIDE, first, TWO, THREE]))).toEqual(SIZES);
    expect(homeCardSizesIn(blockOf([WIDE, first, TWO]))).toBeNull();
  });

  it("leave out a card on its way to another look, and not one with an animation that goes on", () => {
    const block = blockOf([WIDE, ONE, TWO]);
    const [wide] = cardsIn(block) as [HTMLElement];
    wide.getAnimations = () => [{ transitionProperty: "transform" } as CSSTransition];
    expect(homeCardSizesIn(block)).toBeNull();
    wide.getAnimations = () => [{ animationName: "shine" } as CSSAnimation];
    expect(homeCardSizesIn(block)).toEqual(SIZES);
  });
});

describe("following the cards", () => {
  const resized = new Map<object, { heard: () => void; on: Set<Element> }>();
  const timers = new Map<object, () => void>();
  const made: HomeCards[] = [];
  let reads = 0;

  const resize = (element: Element) => {
    for (const { heard, on } of Array.from(resized.values())) if (on.has(element)) heard();
  };
  const calm = () => {
    const due = Array.from(timers.values());
    timers.clear();
    for (const task of due) task();
  };
  const told = () => new Promise<void>((done) => queueMicrotask(done));

  // Cards followed in a block as the Home would: anew at each change told.
  function follower(block: HTMLElement) {
    const at = { block: block as HTMLElement | null };
    const cards: HomeCards = homeCardsOver({
      after: (_, task) => {
        const key = {};
        timers.set(key, task);
        return () => void timers.delete(key);
      },
      changed: () => {
        reads++;
        cards.follow(at.block);
      },
    });
    made.push(cards);
    const listener = vi.fn();
    const leave = cards.subscribe(listener);
    return { at, cards, listener, leave };
  }

  beforeEach(() => {
    reads = 0;
    class Sizes {
      private readonly on = new Set<Element>();
      constructor(heard: () => void) {
        resized.set(this, { heard, on: this.on });
      }
      observe(element: Element) {
        this.on.add(element);
      }
      disconnect() {
        resized.delete(this);
      }
    }
    vi.stubGlobal("ResizeObserver", Sizes);
  });
  afterEach(() => {
    for (const cards of made.splice(0)) cards.stop();
    expect(resized.size).toBe(0);
    expect(timers.size).toBe(0);
    vi.unstubAllGlobals();
  });

  it("tells all the sizes once, and again when one changes by half a pixel", () => {
    const block = blockOf([WIDE, ONE, TWO]);
    const { cards, listener } = follower(block);
    cards.follow(block);
    cards.follow(block);
    expect(listener.mock.calls).toEqual([[SIZES]]);
    const [, , two] = cardsIn(block) as [HTMLElement, HTMLElement, HTMLElement];
    size(two, { ...TWO, left: 100.3 });
    resize(block);
    calm();
    expect(listener).toHaveBeenCalledTimes(1);
    size(two, { ...TWO, left: 101 });
    resize(block);
    calm();
    expect(listener).toHaveBeenLastCalledWith({ ...SIZES, gap: 6 });
    expect(cards.sizes()).toEqual({ ...SIZES, gap: 6 });
  });

  it("reads once for a size that changes at every frame", () => {
    const block = blockOf([WIDE, ONE, TWO]);
    const { cards } = follower(block);
    cards.follow(block);
    for (let frame = 0; frame < 20; frame++) resize(block.firstElementChild as Element);
    expect(reads).toBe(0);
    calm();
    expect(reads).toBe(1);
    calm();
    expect(reads).toBe(1);
  });

  it("follows the focus only until the cards could be read", async () => {
    const block = blockOf([{ ...WIDE, focus: "gpfocus" }, ONE, TWO]);
    const { cards, listener } = follower(block);
    cards.follow(block);
    expect(cards.sizes()).toBeNull();
    const [wide, one] = cardsIn(block) as [HTMLElement, HTMLElement];
    wide.classList.remove("gpfocus");
    await told();
    calm();
    expect(listener.mock.calls).toEqual([[SIZES]]);
    one.classList.add("gpfocus");
    block.dispatchEvent(new Event("transitionend"));
    await told();
    expect(timers.size).toBe(0);
  });

  it("reads once the last transition ends, and as cards come to an empty block", async () => {
    const block = blockOf([{ ...WIDE, scale: 1.1 }, ONE, TWO]);
    const { cards } = follower(block);
    cards.follow(block);
    size(cardsIn(block)[0] as HTMLElement, WIDE);
    block.firstElementChild?.dispatchEvent(new Event("transitionend", { bubbles: true }));
    calm();
    expect(cards.sizes()).toEqual(SIZES);

    const empty = blockOf([]);
    const late = follower(empty);
    late.cards.follow(empty);
    empty.firstElementChild?.append(itemOf(ONE), itemOf(TWO));
    await told();
    calm();
    expect(late.cards.sizes()).toEqual({ ...SIZES, wide: null });
  });

  it("keeps the sizes while the wide card has the focus", () => {
    const block = blockOf([WIDE, ONE, TWO]);
    const { cards, listener } = follower(block);
    cards.follow(block);
    cardsIn(block)[0]?.classList.add("gpfocus");
    resize(block);
    calm();
    expect(reads).toBe(1);
    expect(cards.sizes()).toEqual(SIZES);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("tells null as the row is hidden, and the sizes once it is back", () => {
    const block = blockOf([WIDE, ONE, TWO]);
    const { cards, listener } = follower(block);
    cards.follow(block);
    const all = cardsIn(block);
    for (const card of all) size(card, { left: 0, width: 0, height: 0 });
    resize(block);
    calm();
    expect(listener).toHaveBeenLastCalledWith(null);
    [WIDE, ONE, TWO].forEach((card, at) => void size(all[at] as HTMLElement, card));
    resize(block);
    calm();
    expect(listener.mock.calls).toEqual([[SIZES], [null], [SIZES]]);
  });

  it("tells null once as the row is gone, and lets go of it", () => {
    const block = blockOf([WIDE, ONE, TWO]);
    const { cards, listener } = follower(block);
    cards.follow(block);
    cards.follow(null);
    cards.follow(null);
    expect(resized.size).toBe(0);
    expect(cards.sizes()).toBeNull();
    expect(listener.mock.calls).toEqual([[SIZES], [null]]);
  });

  it("outlives a listener that throws, and forgets one that left", () => {
    const block = blockOf([ONE, TWO]);
    const { cards, listener, leave } = follower(block);
    const last = vi.fn();
    leave();
    cards.subscribe(() => {
      throw new Error("a listener's own");
    });
    cards.subscribe(last);
    cards.follow(block);
    expect(listener).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
  });

  it("reads and follows nothing in a page of no window", () => {
    const block = document.implementation.createHTMLDocument("").createElement("div");
    const { cards } = follower(block);
    cards.follow(block);
    expect(resized.size).toBe(0);
  });
});
