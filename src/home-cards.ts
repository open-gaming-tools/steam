// The sizes of the cards in the Home's row of recent games, as the client draws them with no focus:
// a portrait card, the wide one the row may start with, and the gap between two portrait cards side
// by side.
import { RECORDED_CLASSES } from "./client-classes";
import { quietly } from "./client-reads";

/**
 * A card's size, in CSS pixels of the Home's document.
 * @since 0.8.0
 */
export interface HomeCardSize {
  /** Its width, above 0. */
  readonly width: number;
  /** Its height, above 0. */
  readonly height: number;
}

/**
 * The sizes of the cards in the Home's row of recent games, with the user's theme and without what
 * the focus adds to a card.
 * @since 0.8.0
 */
export interface HomeCardSizes {
  /** A portrait card. It is square while the user's covers are. */
  readonly portrait: HomeCardSize;
  /** The wide card the row starts with; null when it starts with a portrait one. */
  readonly wide: HomeCardSize | null;
  /** The gap between two portrait cards side by side, 0 or more. */
  readonly gap: number;
}

/**
 * What following the cards takes.
 * @category Home
 */
export interface HomeCardsDeps {
  /** Calls a task once `ms` milliseconds have passed; answers the call that cancels it. */
  readonly after: (ms: number, task: () => void) => () => void;
  /** Called once the row followed changed and is still again: follow it anew then. */
  readonly changed: () => void;
}

/**
 * The sizes of the cards, as last known, and the row they are followed in.
 * @category Home
 */
export interface HomeCards {
  /** The sizes as last read; null while they are not known. */
  sizes(): HomeCardSizes | null;
  /** Reads the cards of the block of the recent games now. */
  read(recents: Element | null): void;
  /**
   * Reads the block and follows it: again only once it changed, or with another block. With null
   * the sizes are no longer known, and nothing is followed.
   */
  follow(recents: Element | null): void;
  /** Stops following; the sizes stay as they are. */
  rest(): void;
  /** Whether someone listens. */
  heard(): boolean;
  /** Tells the listener of other sizes, or null once not known; answers the remover. */
  subscribe(listener: (sizes: HomeCardSizes | null) => void): () => void;
  /** Stops following and lets every listener go. */
  stop(): void;
}

const ROW = '[role="list"]';
const FOCUSED = ".gpfocus, .gpfocuswithin";
// Less than this, in pixels, is no difference.
const SAME = 0.5;
// How long a card may take to reach its size once the focus moved.
const STILL_FOR = 250;

const NAMES = RECORDED_CLASSES.map(({ groups }) => groups.libraryItem).find(Boolean) ?? {};
const { LibraryItemBox: CARD = "", Portrait: PORTRAIT = "" } = NAMES;
// The names of the wide card: either one tells it.
const WIDE = [NAMES.Landscape ?? "", NAMES.FeaturedCapsule ?? ""];

type View = NonNullable<Document["defaultView"]>;

const isSame = (one: number, other: number): boolean => Math.abs(one - other) < SAME;

const isSameSize = (one: HomeCardSize | null, other: HomeCardSize | null): boolean =>
  one === other ||
  (one !== null &&
    other !== null &&
    isSame(one.width, other.width) &&
    isSame(one.height, other.height));

const isSameSizes = (one: HomeCardSizes | null, other: HomeCardSizes | null): boolean =>
  one === other ||
  (one !== null &&
    other !== null &&
    isSame(one.gap, other.gap) &&
    isSameSize(one.portrait, other.portrait) &&
    isSameSize(one.wide, other.wide));

const sizeOf = ({ width, height }: HomeCardSize): HomeCardSize => ({ width, height });

// The card in each item of the row; null for an item that holds none, as the one after the games.
const cardsOf = (row: Element): (HTMLElement | null)[] =>
  Array.from(row.children, (item) => item.querySelector<HTMLElement>(`.${CARD}`));

// A card on its way from one look to another; an animation a theme gives it does not count.
const isChanging = (card: HTMLElement): boolean =>
  (card.getAnimations?.() ?? []).some((one) => "transitionProperty" in one);

// The box of a card at rest; null for one with the focus or losing it, one drawn larger or smaller
// than it is laid out, and one that takes no room.
function boxAtRest(card: HTMLElement): DOMRect | null {
  if (card.matches(FOCUSED) || isChanging(card)) return null;
  const box = card.getBoundingClientRect();
  const isPlain =
    Math.abs(box.width - card.offsetWidth) <= 1 && Math.abs(box.height - card.offsetHeight) <= 1;
  return isPlain && box.width > 0 && box.height > 0 ? box : null;
}

const isWide = (card: HTMLElement): boolean => WIDE.some((name) => card.classList.contains(name));

const portraitBox = (card: HTMLElement | null): DOMRect | null =>
  card?.classList.contains(PORTRAIT) && !isWide(card) ? boxAtRest(card) : null;

type Pair = Pick<HomeCardSizes, "portrait" | "gap">;

// The row goes to either side, by the language's direction.
function pairOf(one: DOMRect | null, other: DOMRect | null): Pair | null {
  if (!one || !other || !isSameSize(one, other)) return null;
  const gap = Math.max(other.left - one.right, one.left - other.right);
  return gap >= 0 ? { portrait: sizeOf(one), gap } : null;
}

function firstPair(cards: readonly (HTMLElement | null)[]): Pair | null {
  const boxes = cards.map(portraitBox);
  return boxes.map((box, at) => pairOf(box, boxes[at + 1] ?? null)).find(Boolean) ?? null;
}

// The wide card at the row's start; undefined while it is there and not at rest, or while what the
// row starts with is no card the package knows.
function wideOf(first: HTMLElement | null | undefined): HomeCardSize | null | undefined {
  if (first && isWide(first)) {
    const box = boxAtRest(first);
    return box ? sizeOf(box) : undefined;
  }
  return first?.classList.contains(PORTRAIT) ? null : undefined;
}

/**
 * The sizes of the cards in the block of the recent games; null without two portrait cards side by
 * side at rest, or while the wide card is there and not at rest.
 * @category Home
 */
export function homeCardSizesIn(recents: Element | null): HomeCardSizes | null {
  const row = recents?.querySelector(ROW);
  if (!row) return null;
  const cards = cardsOf(row);
  const pair = firstPair(cards);
  const wide = wideOf(cards[0]);
  return pair && wide !== undefined ? { ...pair, wide } : null;
}

// Whether a card of the block has the focus, or is drawn otherwise than at rest.
const isUnsettled = (recents: Element | null): boolean =>
  Array.from(recents?.querySelectorAll<HTMLElement>(`.${CARD}`) ?? []).some(
    (card) => card.offsetWidth > 0 && boxAtRest(card) === null,
  );

// Calls `heard` as the block or its row takes another size.
function hearSizes(recents: Element, view: View, heard: () => void): () => void {
  if (typeof view.ResizeObserver !== "function") return () => {};
  const sizes = new view.ResizeObserver(heard);
  sizes.observe(recents);
  const row = recents.querySelector(ROW);
  if (row) sizes.observe(row);
  return () => sizes.disconnect();
}

// Calls `heard` as anything that may put the cards at rest happens in the block.
function hearInside(recents: Element, view: View, heard: () => void): () => void {
  const changes = new view.MutationObserver(heard);
  changes.observe(recents, { childList: true, subtree: true, attributeFilter: ["class"] });
  recents.addEventListener("transitionend", heard);
  return () => {
    changes.disconnect();
    recents.removeEventListener("transitionend", heard);
  };
}

function hear(recents: Element, closely: boolean, heard: () => void): (() => void)[] {
  const view = recents.ownerDocument.defaultView;
  if (!view) return [];
  const sizes = hearSizes(recents, view, heard);
  return closely ? [sizes, hearInside(recents, view, heard)] : [sizes];
}

const isHeld = (one: readonly unknown[], other: readonly unknown[]): boolean =>
  one.length === other.length && one.every((value, at) => value === other[at]);

/**
 * The cards of the recent games, over the calls given.
 * @category Home
 */
export function homeCardsOver({ after, changed }: HomeCardsDeps): HomeCards {
  const listeners = new Set<(sizes: HomeCardSizes | null) => void>();
  let last: HomeCardSizes | null = null;
  // The block, its row, and whether its cards could be read.
  let followed: readonly unknown[] = [];
  let isDirty = false;
  let heard: readonly (() => void)[] = [];
  let unwait = () => {};

  const moved = () => {
    unwait();
    unwait = after(STILL_FOR, () => {
      isDirty = true;
      changed();
    });
  };
  const letGo = () => {
    for (const stop of heard) stop();
    unwait();
    heard = [];
    followed = [];
  };
  const know = (sizes: HomeCardSizes | null) => {
    if (isSameSizes(last, sizes)) return;
    last = sizes;
    for (const listener of Array.from(listeners)) quietly(() => listener(sizes));
  };
  // Answers whether the cards could be read; the focus on one of them takes nothing known away.
  const read = (recents: Element | null): boolean => {
    const sizes = homeCardSizesIn(recents);
    if (sizes || !isUnsettled(recents)) know(sizes);
    return sizes !== null;
  };
  // What happens inside the block is followed only until the cards could be read.
  const hearAgain = (recents: Element, wasRead: boolean) => {
    const now = [recents, recents.querySelector(ROW), wasRead];
    if (isHeld(followed, now)) return;
    letGo();
    followed = now;
    heard = hear(recents, !wasRead, moved);
  };
  return {
    sizes: () => last,
    read: (recents) => void read(recents),
    follow(recents) {
      if (!recents) {
        letGo();
        know(null);
        return;
      }
      if (!isDirty && followed[0] === recents) return;
      isDirty = false;
      hearAgain(recents, read(recents));
    },
    rest: letGo,
    heard: () => listeners.size > 0,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    stop() {
      listeners.clear();
      letGo();
    },
  };
}
