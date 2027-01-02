import { RECORDED_CODES } from "./button-codes";
import { type ClientPlaces, boxRootOf } from "./client-places";
import { answerOf, callOf, memberOf, quietly, textOf } from "./client-reads";
import { FOCUSED } from "./focus-ring";
import { FOCUS_CLASS, type NativeFocus, focusNodeOf, isAside } from "./native-focus";
import { wideStateOf } from "./quick-access";
import { detailOf } from "./stray-press";

/** Why not: `taken`, by another; `not-ready`, ask again; `no-focus`, do not. @since 0.8.0 */
export type QuickAccessFoldRefusal =
  | "not-found"
  | "not-ready"
  | "closed"
  | "wide"
  | "taken"
  | "no-layer"
  | "no-focus"
  | "not-moved"
  | "ended";

/** Whether the Quick Access folded; refused, it is as it was. @since 0.8.0 */
export type QuickAccessFolding =
  { readonly ok: true } | { readonly ok: false; readonly reason: QuickAccessFoldRefusal };

/** Folds the Quick Access to its column of tabs. @since 0.8.0 */
export interface QuickAccessFold {
  /** Folds it while `layer` is in the main window; `onUnfold` is called once as the fold ends. */
  fold(layer: HTMLElement, onUnfold: () => void): Promise<QuickAccessFolding>;
  /** Gives the room back. Call it too as your plugin is turned off. */
  unfold(): void;
}

export interface QuickAccessFoldDeps {
  readonly places: ClientPlaces;
  readonly focus: NativeFocus;
  readonly isMotionReduced: () => boolean;
  readonly after: (ms: number, task: () => void) => () => void;
}

interface Menu {
  readonly box: HTMLElement;
  readonly page: Document;
  readonly main: Window;
  readonly width: number;
  readonly shift: number;
  readonly readWide: () => boolean | undefined;
}

interface Shifted {
  readonly rest: () => void;
  readonly slideBack: (ms: number) => void;
  readonly clear: () => void;
}

interface Fold {
  readonly layer: HTMLElement;
  readonly onUnfold: Set<() => void>;
  answer?: Promise<QuickAccessFolding>;
  shifted?: Shifted;
  origin?: Element | undefined;
  left: readonly Element[];
  ending?: QuickAccessFoldRefusal;
  stops: (() => void)[];
  hasTaken: boolean;
  isOver: boolean;
}

const MARK = "data-quick-access-fold";
const TAB = '[role="tab"]';
const OPEN_TAB = `${TAB}[aria-selected="true"]`;
const CONTENT = '[role="tabpanel"]';
const STYLES = ["translate", "width", "transition"] as const;
const MOTION_MS = 250;
const CONFIRM_EVERY_MS = 100;
const CONFIRM_TRIES = 8;
const READY_TRIES = 5;
const TAP_SLOP = 10;

const refuse = (reason: QuickAccessFoldRefusal): QuickAccessFolding => ({ ok: false, reason });

function hasSize(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0;
}

function findMenu(places: ClientPlaces, layer: Element): Menu | QuickAccessFoldRefusal {
  const place = places.quickAccess;
  const box = place?.element() as HTMLElement | null | undefined;
  const page = place?.panelDocument();
  const main = box?.ownerDocument.defaultView;
  const measure = place?.measure();
  if (!place || !box || !page || !main || !measure) return "not-found";
  if (!measure.shown) return "closed";
  const readWide = () => {
    const state = wideStateOf(boxRootOf(place));
    return typeof state === "string" ? undefined : state.wide;
  };
  const isWide = measure.wide || readWide();
  if (isWide === undefined) return "not-ready";
  if (isWide) return "wide";
  if (measure.narrow === null) return "closed";
  if (layer.ownerDocument !== main.document || !hasSize(layer)) return "no-layer";
  if (box.hasAttribute(MARK)) return "taken";
  const content = Array.from(page.querySelectorAll(CONTENT), (one) => one.getBoundingClientRect());
  const tabsWidth = content.find(({ width }) => width > 0)?.left ?? 0;
  const shift = Math.round(measure.narrow - tabsWidth);
  if (!page.querySelector(OPEN_TAB) || tabsWidth <= 0 || shift <= 0) return "not-found";
  const width = Number.parseFloat(main.getComputedStyle(box).width);
  return Number.isFinite(width) ? { box, page, main, width, shift, readWide } : "not-found";
}

// The client opens a tab as the focus comes to it only in the window with the system's focus.
function isOpenTabFocused(page: Document, focus: NativeFocus): boolean {
  const tab = page.querySelector(OPEN_TAB);
  const marked = page.querySelector(`.${FOCUS_CLASS}`);
  if (!tab || !marked || !page.hasFocus() || !focus.holds(tab)) return false;
  return tab.contains(marked) || marked.contains(tab);
}

function listen(target: EventTarget, names: readonly string[], heard: (event: Event) => void) {
  const options = { capture: true, passive: false };
  for (const name of names) target.addEventListener(name, heard, options);
  return () => {
    for (const name of names) target.removeEventListener(name, heard, options);
  };
}

// A touch that gives the main window the focus leaves the tabs deaf to the controller.
function keepFocusOnTouch(layer: HTMLElement): () => void {
  let start: { target: EventTarget | null; x: number; y: number } | undefined;
  const hold = (event: Event) => {
    event.stopPropagation();
    const isTouch = event.type.startsWith("touch");
    if ((isTouch || event.type === "mousedown") && event.cancelable) event.preventDefault();
    if (!isTouch) return;
    const began = start;
    start = undefined;
    const point = (event as TouchEvent).changedTouches?.[0];
    if (!point) return;
    const { clientX: x, clientY: y } = point;
    if (event.type === "touchstart") start = { target: event.target, x, y };
    if (event.type === "touchend" && began && Math.hypot(x - began.x, y - began.y) < TAP_SLOP)
      (began.target as HTMLElement).click();
  };
  const names = [
    "touchstart",
    "touchend",
    "touchcancel",
    "pointerdown",
    "pointerup",
    "mousedown",
    "mouseup",
    "click",
  ];
  for (const name of names) layer.addEventListener(name, hold, { passive: false });
  return () => {
    for (const name of names) layer.removeEventListener(name, hold);
  };
}

// The hidden content still takes the focus.
function guardContent(page: Document, unfold: () => void): (() => void)[] {
  const isIn = (event: Event, where: string) =>
    (event.target as Partial<Element> | null)?.closest?.(where) != null;
  return [
    listen(page, ["vgp_ondirection"], (event) => {
      if (detailOf(event, "button") !== RECORDED_CODES.DIR_RIGHT || !isIn(event, TAB)) return;
      event.preventDefault();
      event.stopPropagation();
    }),
    listen(page, ["focusin", FOCUSED], (event) => {
      if (isIn(event, CONTENT)) unfold();
    }),
  ];
}

function followExits(
  { box, page, main, readWide }: Menu,
  layer: Element,
  after: QuickAccessFoldDeps["after"],
  end: (reason: QuickAccessFoldRefusal) => void,
) {
  let triesLeft = READY_TRIES;
  let cancelCheck = () => {};
  const check = () => {
    cancelCheck();
    const isClosed = page.visibilityState === "hidden" || box.getBoundingClientRect().width === 0;
    const isWide = readWide();
    if (isClosed || !layer.isConnected || isWide) return end("ended");
    if (isWide === false) triesLeft = READY_TRIES;
    else if (triesLeft-- > 0) cancelCheck = after(CONFIRM_EVERY_MS, check);
    else end("not-ready");
  };
  const view = main as NonNullable<Document["defaultView"]>;
  const classes = new view.MutationObserver(check);
  classes.observe(box, { attributeFilter: ["class"] });
  const sizes = new view.ResizeObserver(check);
  sizes.observe(box);
  sizes.observe(layer);
  return [
    () => cancelCheck(),
    () => classes.disconnect(),
    () => sizes.disconnect(),
    listen(page, ["visibilitychange"], check),
    listen(main, ["resize", "pagehide"], () => end("ended")),
  ];
}

// The client moves the menu's window only as the width changes: it changes again at rest.
function shiftBox({ box, width, shift }: Menu, ms: number): Shifted {
  const { style } = box;
  const before = STYLES.map(
    (name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)] as const,
  );
  const put = (x: number, to: number, transition: string) => {
    style.setProperty("transition", transition, "important");
    style.setProperty("translate", `${x}px`, "important");
    style.setProperty("width", `${to}px`, "important");
    box.getBoundingClientRect();
  };
  const slide = (x: number, to: number, duration: number) =>
    put(x, to, `translate ${duration}ms, width ${duration}ms`);
  const rest = () => put(shift, width + 2, "none");
  box.setAttribute(MARK, "");
  put(0, width, "none");
  if (ms > 0) slide(shift, width + 1, ms);
  else rest();
  return {
    rest,
    slideBack: (duration) => slide(0, width + 3, duration),
    clear: () => {
      put(0, width, "none");
      for (const [name, value, priority] of before) style.setProperty(name, value, priority);
      box.removeAttribute(MARK);
    },
  };
}

async function readWindowLeft(page: Document): Promise<number | undefined> {
  const client = memberOf(memberOf(page.defaultView, "SteamClient"), "Window");
  const details = await answerOf(() => callOf(client, "GetWindowRestoreDetails"));
  const left = textOf(details)?.match(/(?:^|[^a-z])x[^\w-]{1,3}(-?\d+)/i)?.[1];
  return left === undefined ? undefined : Number(left);
}

export function foldOver(deps: QuickAccessFoldDeps): QuickAccessFold {
  const { places, focus, isMotionReduced, after } = deps;
  let current: Fold | undefined;
  let finishSlide = () => {};
  let windowSettles = Promise.resolve();
  const motion = () => (isMotionReduced() ? 0 : MOTION_MS);
  const delay = (ms: number) => new Promise<void>((done) => void after(ms, done));
  const windowLeft = (page: Document) =>
    Promise.race([readWindowLeft(page), delay(CONFIRM_EVERY_MS).then(() => undefined)]);

  const clear = (shifted: Shifted) => {
    shifted.clear();
    windowSettles = delay(CONFIRM_EVERY_MS);
  };

  const slideBack = (shifted: Shifted, ms: number) => {
    shifted.slideBack(ms);
    finishSlide = () => {
      finishSlide = () => {};
      cancel();
      clear(shifted);
    };
    const cancel = after(ms, () => finishSlide());
  };

  const end = (fold: Fold, ms = 0, reason: QuickAccessFoldRefusal = "ended") => {
    if (fold.isOver) return;
    fold.isOver = true;
    fold.ending = reason;
    current = undefined;
    for (const stop of fold.stops) quietly(stop);
    if (fold.shifted && ms > 0) slideBack(fold.shifted, ms);
    else if (fold.shifted) clear(fold.shifted);
    if (fold.hasTaken) for (const onUnfold of fold.onUnfold) quietly(onUnfold);
  };

  const hasMoved = async (fold: Fold, { page, shift }: Menu, before: number) => {
    for (let tries = 0; tries < CONFIRM_TRIES && !fold.isOver; tries++) {
      const left = await windowLeft(page);
      if (left !== undefined && left - before >= shift * 0.9) return true;
      await delay(CONFIRM_EVERY_MS);
    }
    return false;
  };

  const findReadyMenu = async (fold: Fold) => {
    let found = findMenu(places, fold.layer);
    for (let tries = 1; tries < READY_TRIES && found === "not-ready" && !fold.isOver; tries++) {
      await delay(CONFIRM_EVERY_MS);
      found = findMenu(places, fold.layer);
    }
    return found;
  };

  const isShown = (page: Document) =>
    page.visibilityState !== "hidden" && places.quickAccess?.measure()?.shown === true;

  const findFocused = (pages: readonly Document[]) =>
    pages
      .map((page) => focus.current(page))
      .filter((element): element is Element => element !== null && focus.holds(element));

  const isFocusWhereLeft = (fold: Fold, page: Document, focused: readonly Element[]) => {
    if (focused.length > 0) return focused.every((element) => fold.left.includes(element));
    const tab = page.querySelector(OPEN_TAB);
    return tab !== null && !isAside(focusNodeOf(tab));
  };

  const isTab = (page: Document, element: Element) =>
    page.contains(element) && element.closest(TAB) !== null;

  const isFocusInTabs = (page: Document, focused: readonly Element[]) =>
    focused.some((element) => isTab(page, element));

  // After a touch the tabs and the card may both hold the focus.
  const findOrigin = (page: Document, focused: readonly Element[]) => {
    const isFromTabs = page.hasFocus() && isFocusInTabs(page, focused);
    const card = focused.find((element) => !page.contains(element));
    return isFromTabs ? focused.find((element) => isTab(page, element)) : (card ?? focused[0]);
  };

  const isControllerElsewhere = (page: Document, origin: Element) => {
    const tab = page.querySelector(OPEN_TAB);
    return isAside(focusNodeOf(origin)) && tab !== null && isAside(focusNodeOf(tab));
  };

  const canGiveBack = (fold: Fold, origin: Element, page: Document, main: Document) => {
    const focused = findFocused([page, main]);
    const isElsewhere = focused.some((element) => element !== origin && !isTab(page, element));
    if (isElsewhere || isControllerElsewhere(page, origin)) return false;
    if (main.contains(origin) && isFocusInTabs(page, focused)) return true;
    return focused.every((element) => fold.left.includes(element));
  };

  const askForOpenTab = (fold: Fold, pages: readonly [Document, Document]): boolean => {
    const [page] = pages;
    const focused = findFocused(pages);
    if (!isFocusWhereLeft(fold, page, focused)) return isFocusInTabs(page, focused);
    const tab = page.querySelector(OPEN_TAB);
    if (tab) focus.focus(tab, { by: "controller" });
    fold.left = findFocused(pages);
    return true;
  };

  const focusOpenTab = async (fold: Fold, pages: readonly [Document, Document]) => {
    const [page] = pages;
    for (let tries = 0; tries < READY_TRIES && !fold.isOver && isShown(page); tries++) {
      if (!isOpenTabFocused(page, focus) && !askForOpenTab(fold, pages)) return false;
      if (isOpenTabFocused(page, focus)) {
        fold.left = findFocused(pages);
        return true;
      }
      await delay(CONFIRM_EVERY_MS);
    }
    return false;
  };

  const start = (fold: Fold, menu: Menu, ms: number) => {
    const { layer } = fold;
    fold.stops = [
      ...followExits(menu, layer, after, (reason) => end(fold, 0, reason)),
      ...guardContent(menu.page, () => end(fold, motion())),
      keepFocusOnTouch(layer),
    ];
    fold.shifted = shiftBox(menu, ms);
  };

  const pagesOf = ({ page, main }: Menu) => [page, main.document] as const;

  const confirm = async (fold: Fold, menu: Menu, before: number): Promise<QuickAccessFolding> => {
    const isMoved = await hasMoved(fold, menu, before);
    const isFocused = isMoved && (await focusOpenTab(fold, pagesOf(menu)));
    if (fold.isOver) return refuse(fold.ending ?? "ended");
    if (!isMoved) return refuse("not-moved");
    if (!isFocused) return refuse("no-focus");
    fold.hasTaken = true;
    return { ok: true };
  };

  const attempt = async (fold: Fold): Promise<QuickAccessFolding> => {
    const found = await findReadyMenu(fold);
    if (typeof found === "string") return refuse(found);
    await windowSettles;
    const before = await windowLeft(found.page);
    if (before === undefined) return refuse("not-moved");
    fold.left = findFocused(pagesOf(found));
    fold.origin = findOrigin(found.page, fold.left);
    const isFocused = await focusOpenTab(fold, pagesOf(found));
    const menu = await findReadyMenu(fold);
    if (fold.isOver) return refuse("ended");
    if (typeof menu === "string") return refuse(menu);
    if (!isFocused) return refuse("no-focus");
    if (menu.box.hasAttribute(MARK)) return refuse("taken");
    const ms = motion();
    start(fold, menu, ms);
    await delay(ms);
    if (!fold.isOver) fold.shifted?.rest();
    return confirm(fold, menu, before);
  };

  const giveUp = (fold: Fold, reason: QuickAccessFoldRefusal) => {
    end(fold);
    const place = places.quickAccess;
    const page = place?.panelDocument();
    const main = place?.element()?.ownerDocument;
    const { origin } = fold;
    if (!origin || !page || !main || !isShown(page)) return;
    if (reason === "ended" || reason === "taken") return;
    if (canGiveBack(fold, origin, page, main)) focus.focus(origin, { by: "controller" });
  };

  return {
    fold(layer, onUnfold) {
      if (current?.layer === layer && current.answer) {
        current.onUnfold.add(onUnfold);
        return current.answer;
      }
      if (current) return Promise.resolve(refuse("taken"));
      finishSlide();
      const fold: Fold = {
        layer,
        onUnfold: new Set([onUnfold]),
        left: [],
        stops: [],
        hasTaken: false,
        isOver: false,
      };
      current = fold;
      fold.answer = attempt(fold)
        .catch(() => refuse("ended"))
        .then((answer) => {
          if (!answer.ok) giveUp(fold, answer.reason);
          return answer;
        });
      return fold.answer;
    },
    unfold: () => {
      if (current) end(current, motion());
    },
  };
}
