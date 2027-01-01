import type { HomeBlocks, HomeColumn } from "./home-column";
import { homeBlocksOf, homeFirstStop, homeNodeIn, homeStopPast } from "./home-column";
import type { HomeBlockState } from "./home-sections";
import { FOCUS_CLASS, focus, isAside } from "./native-focus";

type Block = keyof HomeBlocks;

interface Taken {
  readonly element: WeakRef<HTMLElement>;
  readonly hadStyle: boolean;
  readonly display: string;
  readonly priority: string;
}

interface Hidden {
  state: Exclude<HomeBlockState, "shown">;
  isNew: boolean;
  since?: number;
  taken?: Taken;
  undone: number;
  unhear?: () => void;
}

export interface HomeHidingDeps {
  readonly now: () => number;
  readonly changed: () => void;
}

export interface HomeHiding {
  set(block: Block, hidden: boolean): boolean;
  state(block: Block): HomeBlockState;
  isAsked(): boolean;
  apply(home: HomeColumn, isDrawing: boolean): void;
  keepFocusOut(home: HomeColumn): void;
  nextLook(): number | undefined;
  rest(): void;
  giveUp(): void;
  stop(): void;
}

const FOUND_WITHIN = 1_000;
const DRAWN_WITHIN = 500;
const FREED_WITHIN = 10_000;
const FREED_EVERY = 250;
const UNDONE_MOST = 20;

const isOutOfSight = ({ style }: HTMLElement): boolean =>
  style.getPropertyValue("display") === "none" &&
  style.getPropertyPriority("display") === "important";

function takeOutOfSight(element: HTMLElement): Taken {
  const { style } = element;
  const taken = {
    element: new WeakRef(element),
    hadStyle: element.hasAttribute("style"),
    display: style.getPropertyValue("display"),
    priority: style.getPropertyPriority("display"),
  };
  style.setProperty("display", "none", "important");
  return taken;
}

function putInSight({ element: held, hadStyle, display, priority }: Taken): void {
  const element = held.deref();
  if (!element || !isOutOfSight(element)) return;
  element.style.removeProperty("display");
  if (display) element.style.setProperty("display", display, priority);
  if (!hadStyle && element.style.length === 0) element.removeAttribute("style");
}

function isFocusIn(home: HomeColumn, block: Element): boolean {
  const page = block.ownerDocument;
  if (block.contains(page.activeElement) || block.matches(`.${FOCUS_CLASS}`)) return true;
  if (block.querySelector(`.${FOCUS_CLASS}`)) return true;
  const isNowhere = page.activeElement === page.body && !page.querySelector(`.${FOCUS_CLASS}`);
  return isNowhere && homeNodeIn(home, block);
}

function freeFocus(home: HomeColumn, block: Element): boolean {
  if (isAside(home.navigation.value)) return false;
  // An element out of sight takes none of the document's focus, which stays where it came from.
  const from = block.ownerDocument.activeElement;
  const isStill = from && home.column.contains(from) && !block.contains(from);
  const to = isStill ? (homeStopPast(home, block, from) ?? from) : homeFirstStop(home);
  return to !== null && focus(to).ok;
}

export function homeHidingOver({ now, changed }: HomeHidingDeps): HomeHiding {
  const asked = new Map<Block, Hidden>();
  let stuckSince: number | undefined;

  const unhear = (one: Hidden) => {
    one.unhear?.();
    one.unhear = undefined;
  };
  const giveBack = (one: Hidden) => {
    unhear(one);
    if (one.taken) putInSight(one.taken);
    one.taken = undefined;
  };
  const hear = (one: Hidden, element: HTMLElement) => {
    const view = element.ownerDocument.defaultView;
    if (one.unhear || !view) return;
    const changes = new view.MutationObserver((records) => {
      if (records.some((r) => r.attributeName === "class" || r.target === element)) changed();
    });
    changes.observe(element, {
      attributes: true,
      attributeFilter: ["class", "style"],
      subtree: true,
    });
    one.unhear = () => changes.disconnect();
  };

  const isStillDrawing = (one: Hidden): boolean => {
    one.since ??= now();
    return now() - one.since < DRAWN_WITHIN;
  };

  const settleMissing = (one: Hidden) => {
    giveBack(one);
    one.isNew = false;
    one.since ??= now();
    if (now() - one.since >= FOUND_WITHIN) one.state = "not-found";
    else if (one.state === "hidden") one.state = "pending";
  };
  const settleFound = (one: Hidden, element: HTMLElement, isDrawing: boolean) => {
    const isSame = one.taken?.element.deref() === element;
    if (!isSame) {
      giveBack(one);
      one.undone = 0;
    }
    if (one.undone > UNDONE_MOST) return;
    if (one.isNew && isDrawing && isStillDrawing(one)) return;
    one.isNew = false;
    one.since = undefined;
    if (isSame && !isOutOfSight(element) && ++one.undone > UNDONE_MOST) {
      unhear(one);
      one.state = "not-found";
      return;
    }
    if (!isSame || !isOutOfSight(element)) one.taken = takeOutOfSight(element);
    hear(one, element);
    one.state = "hidden";
  };

  return {
    set(block, hidden) {
      const one = asked.get(block);
      if (hidden === (one !== undefined)) return false;
      if (one) {
        asked.delete(block);
        giveBack(one);
      } else asked.set(block, { state: "pending", isNew: true, undone: 0 });
      return true;
    },
    state: (block) => asked.get(block)?.state ?? "shown",
    isAsked: () => asked.size > 0,
    apply(home, isDrawing) {
      const blocks = homeBlocksOf(home.column);
      for (const [block, one] of asked) {
        const element = blocks[block] as HTMLElement | null;
        if (element) settleFound(one, element, isDrawing);
        else settleMissing(one);
      }
    },
    keepFocusOut(home) {
      const blocks = homeBlocksOf(home.column);
      const held = Array.from(asked)
        .filter(([, one]) => one.state === "hidden")
        .map(([block]) => blocks[block])
        .find((element) => element !== null && isFocusIn(home, element));
      if (!held || freeFocus(home, held)) stuckSince = undefined;
      else stuckSince ??= now();
    },
    nextLook() {
      const due = Array.from(asked.values(), ({ since, isNew, state }) => {
        if (since === undefined || state === "not-found") return Number.POSITIVE_INFINITY;
        return since + (isNew ? DRAWN_WITHIN : FOUND_WITHIN) - now();
      });
      const isStuck = stuckSince !== undefined && now() - stuckSince < FREED_WITHIN;
      const ms = Math.min(...due, isStuck ? FREED_EVERY : Number.POSITIVE_INFINITY);
      return Number.isFinite(ms) ? Math.max(1, ms) : undefined;
    },
    rest() {
      stuckSince = undefined;
      for (const one of asked.values()) {
        unhear(one);
        Object.assign(one, { isNew: false, since: undefined, undone: 0 });
      }
    },
    giveUp() {
      for (const one of asked.values()) {
        giveBack(one);
        one.state = "unsupported";
      }
    },
    stop() {
      for (const one of asked.values()) giveBack(one);
      asked.clear();
    },
  };
}
