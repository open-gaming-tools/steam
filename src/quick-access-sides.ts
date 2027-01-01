// Areas of a caller's own at the left and at the right of the Quick Access, whatever tab it shows.
// Each is drawn in an element of the caller's, inside the menu's own gamepad navigation, as a child
// of its root. A direction nothing in the menu used takes the focus from the column of tabs to the
// left one, or from the shown tab's content to the right one, and the way back or B returns it.
// With the menu closed nothing stays drawn and only its window's visibility is heard, with no area
// drawn too, to know when it opened.
import { RECORDED_CODES } from "./button-codes";
import type { ClientPlaces } from "./client-places";
import { callOf, memberOf, noticesOver, offers, quietly } from "./client-reads";
import { FOCUSED, type FocusRing, focusRingIn } from "./focus-ring";
import { isElementNode } from "./inspect";
import { type NativeFocus, focusNodeOf, isAside, under } from "./native-focus";
import { type QuickAccessNavigation, contextsAbove } from "./quick-access-tabs";
import { type Drawn, type Provided, drawInside, insideOf } from "./section-elements";
import { PRESS, detailOf, hearingPresses, isEarly, strayPressOf } from "./stray-press";

/**
 * A side of the Quick Access.
 * @since 0.8.0
 */
export type QuickAccessSide = "left" | "right";

/**
 * An area of your own beside the Quick Access.
 * @since 0.8.0
 */
export interface QuickAccessSideArea {
  /** The element of yours the node is drawn in, already in a document of the client's and at the
   *  place you want: it is neither moved nor taken out. One that holds an area already, of any
   *  reader, takes no other: that one is `no-focus-target`. */
  readonly element: Element;
  /** What is drawn in it, with the client's focus targets in it. */
  readonly node: unknown;
}

/**
 * Where an area stands: `off`, none is drawn at the side; `closed`, the Quick Access is closed or
 * closing, or was not looked for yet; `not-found`, its root is not where the package reads it, and
 * the menu is left as it is, told of a side with no area too while `subscribeAsks` has a listener;
 * `no-focus-target`, the area is drawn and nothing in it joined the menu's navigation; `ready`, the
 * focus can go there. `not-found` may pass for a moment as the menu opens, before its root is
 * there, and nothing in the state or in its notice tells that one from one that stays. It is also
 * the state with the menu closed while its window is not found, as when it was never opened.
 * @since 0.8.0
 */
export type QuickAccessSideState = "off" | "closed" | "not-found" | "no-focus-target" | "ready";

/**
 * What a side's area came to.
 * @since 0.8.0
 */
export interface QuickAccessSideChange {
  /** The side the area stands at. */
  readonly side: QuickAccessSide;
  /** Where it stands now. */
  readonly state: QuickAccessSideState;
}

/**
 * Areas of your own at the sides of the Quick Access.
 * @since 0.8.0
 */
export interface QuickAccessSides {
  /**
   * Draws an area at a side while the Quick Access is open, mounted anew at each opening, in place
   * of the one there; null takes it away. The focus of an area, or of a node, that leaves goes back
   * to the menu. Drawn after the caller's own task, so call it as you render. The first call hears
   * the menu open from then on, with no area drawn too, until `stop`; an area with nothing in it,
   * drawn as the caller loads, has the first opening heard.
   */
  draw(side: QuickAccessSide, area: QuickAccessSideArea | null): void;
  /**
   * Takes the focus to a side's area, as the way there does; the menu must be open. Answers whether
   * the focus is there, to stay. For a second after the menu opens, a focus put in an area any
   * other way, before a press other than A or a touch on an area, goes to the column of tabs, and
   * the first A does nothing in the area. The second counts from the opening, also for an area
   * drawn after it; a menu first found already open, when its window does not tell since when,
   * counts as open for longer. Call it once the area is `ready`. Called from an effect of the
   * area's content, which comes with each mounting, it takes the focus from the menu again when the
   * area leaves and comes back with the menu open. Areas that left with a menu that then stayed
   * open are drawn again by it, and it answers false until they are.
   * An A or a B that comes with the opening is used up in an area entered this way too.
   */
  enter(side: QuickAccessSide): boolean;
  /**
   * Gives the focus in an area back to where it was in the menu, or to the selected tab when that
   * is gone. Answers whether the focus moved: false with no focus in an area, or with a dialog of
   * the client's over the menu.
   */
  back(): boolean;
  /** Where a side's area stands now. */
  state(side: QuickAccessSide): QuickAccessSideState;
  /** Hears each side whose state changed, with the new one; answers the remover. A drawn area is
   *  `no-focus-target` until its content is in the page, so drawing it in a new element at each
   *  change never ends. */
  subscribe(listener: (change: QuickAccessSideChange) => void): () => void;
  /** Hears the side a press asked for, which neither the menu nor an area of any reader used and
   *  would have taken the focus to an area there, had one a focus target; answers the remover.
   *  Draw the area then, and `enter` it once `ready`. The open menu is heard for this with no
   *  area drawn too. */
  subscribeAsks(listener: (side: QuickAccessSide) => void): () => void;
  /** Takes both areas away and stops hearing the menu; for good. */
  stop(): void;
}

/**
 * What the areas are made over.
 * @category Quick Access sides
 */
export interface QuickAccessSidesDeps {
  /** The places reader whose box holds the menu's window. */
  readonly places: ClientPlaces;
  /** The client's React: its `createElement` provides the menu's navigation. */
  readonly react: unknown;
  /** Makes a React root of the client's in an element, with `render` and `unmount`. */
  readonly root: (element: Element) => unknown;
  /** Moves the controller's focus. */
  readonly focus: Pick<NativeFocus, "focus">;
  /** Calls `changed` after each change in the menu's document; answers the remover. */
  readonly follow: (document: Document, changed: () => void) => () => void;
}

/**
 * The menu's root: its element, which hears what nothing below it used, and what an area is drawn
 * inside to join the navigation as a child of the root's node.
 * @category Quick Access sides
 */
export interface QuickAccessMenuRoot {
  /** The root's element. */
  readonly element: Element;
  /** The navigation's context, with the root's node as the value to provide. */
  readonly navigation: QuickAccessNavigation;
  /** The contexts the column and the content are both drawn inside, the nearest first. */
  readonly contexts: readonly Provided[];
}

const DIRECTION = "vgp_ondirection";
const CANCEL = "vgp_oncancel";
// What the navigation's tree makes a press at its root into: a direction, an activation, a cancel.
const TREAT = "OnRootButtonDown";
const ROOT = "[data-react-nav-root]";
const TAB = '[role="tab"]';
const CONTENT = '[role="tabpanel"]';
const SELECTED = `${TAB}[aria-selected="true"]`;
const SLIDER = '[role="slider"]';
// Marks the element of each area, from any copy of the package: nothing in one is the menu's.
const MARK = "data-quick-access-side";
// How deep the navigation below the root is looked in for the focus.
const DEPTH = 40;
// How long the client may take to give an opened menu the focus.
const OPENING = 1_000;
// How many times an opened menu takes the focus, should the client put it back each time.
const TURNS = 8;

const SIDES: readonly QuickAccessSide[] = ["left", "right"];
// The way to each side, the way back, and what of the menu the focus leaves for it.
const WAYS = {
  left: { there: RECORDED_CODES.DIR_LEFT, back: RECORDED_CODES.DIR_RIGHT, from: TAB },
  right: { there: RECORDED_CODES.DIR_RIGHT, back: RECORDED_CODES.DIR_LEFT, from: CONTENT },
} as const;

interface Placed {
  readonly element: Element;
  readonly root: unknown;
  /** Shows which target in it has the focus. */
  readonly ring: FocusRing;
  readonly unhear: () => void;
  /** Hears the element leave or come back from where it stands now. */
  readonly follow: () => void;
  drawn?: Drawn;
}

// The focus in an area, and what had it in the menu before.
interface Visit {
  readonly side: QuickAccessSide;
  readonly origin?: Element | undefined;
}

interface State {
  readonly deps: QuickAccessSidesDeps;
  readonly wanted: Map<QuickAccessSide, QuickAccessSideArea>;
  readonly placed: Map<QuickAccessSide, Placed>;
  page?: Document;
  unhearPage: () => void;
  /** Uses up the open menu's stray presses, told of in the menu or in an area. */
  stray?: ((event: Event) => void) | undefined;
  /** Stops hearing them in the menu. */
  unguard?: (() => void) | undefined;
  /** When the menu opened, for its stray presses; 0 once an area was touched. */
  openedAt: number;
  menu?: QuickAccessMenuRoot;
  unhearMenu: () => void;
  /** Stops following the open menu's changes. */
  unfollow?: () => void;
  visit?: Visit;
  /** Whether the areas are gone before the window of a closing menu hides. */
  isFolded: boolean;
  /** Whether an area was touched since the menu last had the focus. */
  isTouched: boolean;
  /** What an opened menu had the focus put on from here. */
  opened?: Element | undefined;
  /** Whether the menu closed from an area and was not opened in itself since. */
  isKept: boolean;
  /** How many times more this opening may take the focus to the menu. */
  turns: number;
  /** Whether the focus is being moved from here, and not by the client. */
  isMoving: boolean;
  /** Until when an opened menu nobody has used yet takes the focus the client gives an area. */
  freshUntil: number;
  /** What had the focus in the menu before the area it closed from. */
  origin?: Element | undefined;
  unhearPlaces?: () => void;
  /** Tells the sides whose state changed since. */
  check: () => void;
  /** Tells a side was asked for; left out while nobody listens. */
  ask?: ((side: QuickAccessSide) => void) | undefined;
  /** Whether the places reader has answered. */
  looked: boolean;
  scheduled: boolean;
  stopped: boolean;
}

const isInArea = (element: Element): boolean => element.closest(`[${MARK}]`) !== null;

// The first element of the menu's own the selector names.
const ownIn = (within: ParentNode, selector: string): Element | undefined =>
  Array.from(within.querySelectorAll(selector)).find((element) => !isInArea(element));

const childrenOf = (node: unknown): readonly unknown[] => {
  const children = memberOf(node, "m_rgChildren");
  return Array.isArray(children) ? children : [];
};

const elementOf = (node: unknown): Element | undefined => {
  const element = memberOf(node, "m_element");
  return isElementNode(element) ? element : undefined;
};

const treeOf = (node: unknown): unknown => memberOf(node, "m_Tree");

const isNode = (value: unknown): value is object => Array.isArray(memberOf(value, "m_rgChildren"));

// The nearest element around a tab that holds the content too.
function sharedBy(tab: Element): Element | null {
  let at = tab.parentElement;
  while (at && !ownIn(at, CONTENT)) at = at.parentElement;
  return at;
}

function navigationFor(tab: Element): QuickAccessNavigation | null {
  const own = contextsAbove(tab).find(({ value }) => isNode(value));
  const tree = treeOf(own?.value);
  const value = memberOf(tree, "m_Root");
  if (!own || !isNode(value) || !under(value, own.value)) return null;
  return offers(tree, TREAT) ? { context: own.context, value } : null;
}

/**
 * The root of the Quick Access in its window's document; null unless the column of tabs, the shown
 * content, the navigation of both and its way with a press are read. Nothing drawn in an area
 * counts.
 * @category Quick Access sides
 */
export function quickAccessMenuRootOf(page: Document): QuickAccessMenuRoot | null {
  const tab = ownIn(page, SELECTED);
  const element = tab?.closest(ROOT);
  const shared = tab && sharedBy(tab);
  const navigation = tab && navigationFor(tab);
  if (!element || !shared || !navigation || !element.contains(shared)) return null;
  return { element, navigation, contexts: contextsAbove(shared) };
}

const BELOW = { childList: true, subtree: true } as const;

function observing(
  targets: readonly Node[],
  options: MutationObserverInit,
  changed: () => void,
): () => void {
  const page = targets[0]?.ownerDocument ?? (targets[0] as Document | undefined);
  const Observer = page?.defaultView?.MutationObserver;
  if (typeof Observer !== "function") return () => {};
  const observer = new Observer(() => changed());
  for (const target of targets) observer.observe(target, options);
  return () => observer.disconnect();
}

const isSameList = (one: readonly unknown[], other: readonly unknown[]): boolean =>
  one.length === other.length && one.every((item, at) => item === other[at]);

function nodesAround(element: Element): Node[] {
  const around: Node[] = [];
  for (let at = element.parentNode; at; at = at.parentNode) around.push(at);
  return around;
}

const NOWHERE: { nodes: Node[]; options: MutationObserverInit } = { nodes: [], options: BELOW };

// Where the element would be seen to leave from or, out of its document, to come back to. With
// nothing in it neither changes what its area is.
function placeOf(element: Element): typeof NOWHERE {
  if (!element.hasChildNodes()) return NOWHERE;
  return element.isConnected
    ? { nodes: nodesAround(element), options: { childList: true } }
    : { nodes: [element.ownerDocument], options: BELOW };
}

// Hears the element leave its document and come back to it, from where it stands at each `follow`.
function hearingPlace(element: Element, changed: () => void) {
  let around: readonly Node[] = [];
  let wasIn = element.isConnected;
  let stop = () => {};
  const follow = () => {
    wasIn = element.isConnected;
    const now = placeOf(element);
    if (isSameList(around, now.nodes)) return;
    stop();
    around = now.nodes;
    stop = observing(around, now.options, moved);
  };
  const moved = () => {
    const before = wasIn;
    follow();
    if (wasIn !== before) changed();
  };
  follow();
  return { follow, stop: () => stop() };
}

/**
 * Calls `changed` after the nodes of the menu's document change or another tab is selected; answers
 * the remover.
 * @category Quick Access sides
 */
export const followMenu = (document: Document, changed: () => void): (() => void) =>
  observing([document], { ...BELOW, attributeFilter: ["aria-selected"] }, changed);

// The direction nothing used yet, told for the first time rather than as it is held.
const freeDirection = (event: Event): unknown =>
  !event.defaultPrevented && detailOf(event, "is_repeat") === false
    ? detailOf(event, "button")
    : undefined;

function useUp(event: Event): void {
  event.preventDefault();
  event.stopPropagation();
}

function hearing(
  element: Element,
  name: string,
  heard: (event: Event) => void,
  isFirst = false,
): () => void {
  element.addEventListener(name, heard, isFirst);
  return () => element.removeEventListener(name, heard, isFirst);
}

const childrenIn = (s: State): readonly unknown[] => childrenOf(s.menu?.navigation.value);

// What stands in the area for a child of the navigation's root.
function stopsIn(s: State, side: QuickAccessSide): unknown[] {
  const area = s.placed.get(side)?.element;
  if (!area?.isConnected) return [];
  return childrenIn(s).filter((node) => area.contains(elementOf(node) ?? null));
}

// A node whose element left the page has no focus, whatever it says.
function saysFocus(node: unknown): boolean {
  const element = elementOf(node);
  if (!element?.isConnected) return false;
  if (offers(node, "BHasFocus")) return callOf(node, "BHasFocus") === true;
  return element === element.ownerDocument.activeElement;
}

const holdsFocus = (node: unknown, left = DEPTH): boolean =>
  saysFocus(node) || (left > 0 && childrenOf(node).some((child) => holdsFocus(child, left - 1)));

const hasFocus = (s: State, side: QuickAccessSide): boolean =>
  stopsIn(s, side).some((node) => holdsFocus(node));

const areaHasFocus = (s: State): boolean => !isUnder(s) && SIDES.some((side) => hasFocus(s, side));

// The menu's own below the root.
const menuNodes = (s: State): readonly unknown[] =>
  childrenIn(s).filter((node) => {
    const element = elementOf(node);
    return element !== undefined && !isInArea(element);
  });

const menuHasFocus = (s: State): boolean => menuNodes(s).some((node) => holdsFocus(node));

// Inputs of any other type take text.
const NO_TEXT = [
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
];

function takesText(element: Element): boolean {
  if (element.matches("input")) return !NO_TEXT.includes((element as HTMLInputElement).type);
  if (element.matches("textarea")) return true;
  const around = element.closest("[contenteditable]");
  return around?.matches('[contenteditable="false" i]') === false;
}

// What has the focus within an element that has it, through the shadow roots that can be read.
function innermost(element: Element): Element {
  const inner = element.shadowRoot?.activeElement;
  return inner ? innermost(inner) : element;
}

// Whether somebody can be typing in it. What a frame holds is not read.
const mayBeTyped = (element: Element): boolean => element.matches("iframe") || takesText(element);

// Whether something beside the area, as the page a closing menu leaves, has its document's focus. A
// target of a navigation that is not the active one is only where the client puts that back, unless
// somebody can be typing in it.
function isElsewhere(area: Element): boolean {
  const { activeElement, body } = area.ownerDocument;
  if (!activeElement || activeElement === body || isInArea(activeElement)) return false;
  return mayBeTyped(innermost(activeElement)) || !isAside(focusNodeOf(activeElement));
}

const take = (s: State, element: Element | null | undefined): boolean =>
  element?.isConnected === true && s.deps.focus.focus(element, { by: "controller" }).ok;

// Whether a dialog or another menu of the client's has the controller, whatever the nodes say.
const isUnder = (s: State): boolean => isAside(s.menu?.navigation.value);

// A target around others gives the focus to one of them, and has none itself.
const takeIn = (s: State, node: unknown): boolean =>
  take(s, elementOf(node)) || (!isUnder(s) && holdsFocus(node));

// The client keeps the content of tabs it does not show, with no width.
function isShown(element: Element): boolean {
  const content = element.closest(CONTENT);
  return content === null || (content as HTMLElement).offsetWidth > 0;
}

// A slider keeps its directions, at its ends too.
const isSlider = (element: Element): boolean =>
  element.closest(SLIDER) !== null || element.querySelector(SLIDER) !== null;

function leavesTo(button: unknown, target: Element): QuickAccessSide | undefined {
  const side = SIDES.find((one) => WAYS[one].there === button);
  if (!side || isInArea(target) || !target.closest(WAYS[side].from)) return undefined;
  return isSlider(target) ? undefined : side;
}

function moving(s: State, move: () => boolean): boolean {
  s.isMoving = true;
  const isMoved = move();
  s.isMoving = false;
  return isMoved;
}

function enter(s: State, side: QuickAccessSide, origin?: Element): boolean {
  if (!moving(s, () => takeIn(s, stopsIn(s, side)[0]))) return false;
  s.visit = { side, origin };
  return true;
}

// Areas that left with a closing menu come back by themselves.
const isVacant = (s: State, side: QuickAccessSide): boolean =>
  !s.isFolded && stopsIn(s, side).length === 0;

// Another reader with an area there may still use the press.
function askAfter(s: State, side: QuickAccessSide, event: Event): void {
  queueMicrotask(() => {
    if (!event.defaultPrevented && isOpen(s) && isVacant(s, side)) s.ask?.(side);
  });
}

function cross(s: State, event: Event): void {
  const { target } = event;
  const button = freeDirection(event);
  if (button === undefined || !isElementNode(target)) return;
  const side = leavesTo(button, target);
  if (!side) return;
  if (enter(s, side, target)) useUp(event);
  else if (isVacant(s, side)) askAfter(s, side, event);
}

const goBackTo = (s: State, origin: Element | undefined): boolean =>
  origin !== undefined && isShown(origin) && take(s, origin);

function giveBack(s: State): boolean {
  if (!goBackTo(s, s.visit?.origin) && !take(s, s.page && ownIn(s.page, SELECTED))) return false;
  s.visit = undefined;
  return true;
}

const isFresh = (s: State): boolean => Date.now() < s.freshUntil;

// Whoever uses the menu or an area decides from then on where the focus is.
function settled(s: State): void {
  s.freshUntil = 0;
  s.isKept = false;
  s.origin = undefined;
}

// A row of the content could act on a press meant for what was there before the menu opened.
const goToMenu = (s: State): boolean =>
  goBackTo(s, s.origin?.closest(TAB) ?? undefined) ||
  take(s, s.page && ownIn(s.page, SELECTED)) ||
  menuNodes(s).some((node) => takeIn(s, node));

function sendToMenu(s: State): boolean {
  if (s.turns === 0 || isUnder(s) || !moving(s, () => goToMenu(s))) return false;
  s.turns -= 1;
  s.opened = heldIn(s.menu?.element);
  return true;
}

// The client may give an opened menu the focus where its navigation last had it, an area included.
function bringIn(s: State): void {
  if (areaHasFocus(s) && sendToMenu(s)) s.visit = undefined;
}

// The same as the client tells a target of the focus, before a press can reach it. The client may
// not be done with its own move yet, so where the focus ended is looked at once it is.
function turnBack(s: State): boolean {
  if (!isFresh(s) || s.isMoving) return false;
  schedule(s);
  return sendToMenu(s);
}

// Whether the menu or an area of another reader has the focus.
function isTaken(s: State): boolean {
  const own = Array.from(s.placed.values(), ({ element }) => element);
  return childrenIn(s).some((node) => {
    const element = elementOf(node) ?? null;
    return !own.some((area) => area.contains(element)) && holdsFocus(node);
  });
}

// A menu that closed from an area may open with the focus nowhere, and a press then goes to what
// had it.
function openInMenu(s: State): void {
  if (s.isKept && isFresh(s) && !isTaken(s)) s.isKept = !sendToMenu(s);
}

// Whether another child of the navigation's root has the focus: the menu, or an area of any reader.
const othersHaveFocus = (s: State, area: Element): boolean =>
  childrenIn(s).some((node) => !area.contains(elementOf(node) ?? null) && holdsFocus(node));

// Whether nothing of the client has the focus once the area is without it.
function isLost(s: State, side: QuickAccessSide): boolean {
  const area = s.placed.get(side)?.element;
  if (!area || isUnder(s)) return false;
  return !othersHaveFocus(s, area) && !isElsewhere(area);
}

// The area with the focus, the visited one first.
const sideWithFocus = (s: State, visited: QuickAccessSide): QuickAccessSide | undefined =>
  [visited, ...SIDES].find((side) => hasFocus(s, side));

// The focus went from the area with what it was on, rather than to somewhere else.
function recover(s: State): void {
  if (isFresh(s)) bringIn(s);
  if (!s.visit) return;
  const side = sideWithFocus(s, s.visit.side);
  if (side) s.visit = { ...s.visit, side };
  else if (menuHasFocus(s)) s.visit = undefined;
  else if (isLost(s, s.visit.side)) giveBack(s);
}

// What in the menu has its document's focus.
function heldIn(menu: Element | undefined): Element | undefined {
  const active = menu?.ownerDocument.activeElement;
  return active && menu?.contains(active) && !isInArea(active) ? active : undefined;
}

function originOf(s: State): Element | undefined {
  const held = heldIn(s.menu?.element);
  if (menuHasFocus(s)) return (held === s.opened && s.origin) || held;
  return s.visit?.origin ?? (isFresh(s) ? s.origin : undefined) ?? held;
}

// The areas a closing menu lost come back to one that stayed open.
function unfold(s: State): void {
  if (s.isFolded) schedule(s);
}

function goTo(s: State, side: QuickAccessSide): boolean {
  unfold(s);
  const origin = originOf(s);
  if (!isUnder(s) && hasFocus(s, side)) s.visit = { side, origin };
  else if (!enter(s, side, origin)) return false;
  settled(s);
  return true;
}

function drop(s: State, side: QuickAccessSide): void {
  const at = s.placed.get(side);
  if (!at) return;
  if (s.visit?.side === side && isLost(s, side)) giveBack(s);
  s.placed.delete(side);
  at.unhear();
  callOf(at.root, "unmount");
  at.element.removeAttribute(MARK);
}

// The client treats a press at the element of the menu's root, which none from an area reaches. A
// tree that fails leaves nobody in the area.
function treat(s: State, event: Event): void {
  const tree = treeOf(s.menu?.navigation.value);
  const treated = memberOf(tree, TREAT);
  try {
    if (typeof treated === "function") treated.call(tree, event);
    else giveBack(s);
  } catch {
    giveBack(s);
  }
}

function hearButtons(s: State, side: QuickAccessSide, element: Element): (() => void)[] {
  let isHeld = false;
  const pressed = (event: Event) => {
    isHeld = detailOf(event, "is_repeat") !== false;
    if (!isHeld) settled(s);
    treat(s, event);
    isHeld = false;
    // The client treats no press already stopped, and another root around the area would treat this
    // one again.
    event.stopPropagation();
  };
  const directed = (event: Event) => {
    if (freeDirection(event) === WAYS[side].back && giveBack(s)) useUp(event);
  };
  const canceled = (event: Event) => {
    if (!isHeld && !event.defaultPrevented && giveBack(s)) useUp(event);
  };
  return [
    hearing(element, PRESS, (event) => s.stray?.(event), true),
    hearing(element, PRESS, pressed),
    hearing(element, DIRECTION, directed),
    hearing(element, CANCEL, canceled),
  ];
}

// A closing menu hands its focus to an area, with another navigation active already: the areas
// leave before they show it. One in use stays until the window hides.
const isPassing = (s: State): boolean =>
  !s.visit && !s.isTouched && isUnder(s) && SIDES.some((side) => hasFocus(s, side));

// The focus is in one place: what takes it takes the ring of everything else away.
function ringsOff(s: State, but?: QuickAccessSide): void {
  for (const [side, at] of s.placed) if (side !== but) at.ring.off();
}

function checkRings(s: State): void {
  for (const at of s.placed.values()) at.ring.check();
}

function ringFor(s: State, side: QuickAccessSide, element: Element): FocusRing {
  const marked = () => {
    if (isPassing(s)) s.isFolded = true;
    if (s.isFolded || isFresh(s)) schedule(s);
  };
  return focusRingIn(element, {
    mayShow: () => !s.isFolded && !isUnder(s),
    focused: () => {
      ringsOff(s, side);
      return !turnBack(s);
    },
    changed: marked,
  });
}

function hearArea(s: State, side: QuickAccessSide, element: Element): () => void {
  const moved = () => {
    if (isPassing(s)) s.isFolded = true;
    else s.visit = { ...s.visit, side };
    schedule(s);
  };
  const touched = () => {
    settled(s);
    s.isTouched = true;
    s.openedAt = 0;
  };
  const filled = () => {
    s.placed.get(side)?.follow();
    if (s.visit) schedule(s);
    else s.check();
  };
  const ends = [
    ...hearButtons(s, side, element),
    hearing(element, "focusin", moved),
    hearing(element, "pointerdown", touched, true),
    observing([element], BELOW, filled),
  ];
  return () => {
    for (const end of ends) end();
  };
}

// An element holds one area: a second one in it would treat each press again.
function made(s: State, side: QuickAccessSide, element: Element): Placed | undefined {
  if (element.hasAttribute(MARK)) return undefined;
  let root: unknown;
  quietly(() => {
    root = s.deps.root(element);
  });
  if (!offers(root, "render")) return undefined;
  element.setAttribute(MARK, side);
  const stand = hearingPlace(element, () => schedule(s));
  const ring = ringFor(s, side, element);
  const unhear = hearArea(s, side, element);
  const at = {
    element,
    root,
    ring,
    follow: stand.follow,
    unhear: () => {
      unhear();
      ring.stop();
      stand.stop();
    },
  };
  s.placed.set(side, at);
  return at;
}

function place(s: State, side: QuickAccessSide, menu: QuickAccessMenuRoot): void {
  const area = s.wanted.get(side);
  const at = area && (s.placed.get(side) ?? made(s, side, area.element));
  if (!at) return;
  at.follow();
  drawInside(at, insideOf(menu), s.deps.react, area.node);
}

function dropAll(s: State): void {
  for (const side of SIDES) drop(s, side);
}

// What leaves goes first: its element may be the other side's now.
function placeAll(s: State, menu: QuickAccessMenuRoot): void {
  for (const side of SIDES)
    if (s.placed.get(side)?.element !== s.wanted.get(side)?.element) drop(s, side);
  for (const side of SIDES) place(s, side, menu);
}

function leaveMenu(s: State): void {
  dropAll(s);
  s.unhearMenu();
  s.unhearMenu = () => {};
  s.menu = undefined;
}

// The focus of a menu that closed is the client's to give.
function close(s: State): void {
  s.visit = undefined;
  s.isFolded = false;
  s.isTouched = false;
  s.unfollow?.();
  s.unfollow = undefined;
  leaveMenu(s);
}

// With nothing to draw in an open menu, the focus of what was drawn goes back first.
function leaveOpen(s: State): void {
  leaveMenu(s);
  close(s);
}

function schedule(s: State): void {
  if (s.scheduled) return;
  s.scheduled = true;
  queueMicrotask(() => {
    s.scheduled = false;
    sync(s);
  });
}

// The client tells which navigation is the active one with no change of an element, and it matters
// to an area only once the focus moves.
function hearMenu(s: State, element: Element): () => void {
  const pressed = (event: Event) => {
    // The button that opened the menu may still be held, and an activation moves nothing.
    if (detailOf(event, "is_repeat") === false) {
      s.isTouched = false;
      if (detailOf(event, "button") !== RECORDED_CODES.OK) settled(s);
    }
    unfold(s);
  };
  const moved = () => {
    s.isTouched = false;
    schedule(s);
  };
  const ends = [
    hearing(element, FOCUSED, () => ringsOff(s), true),
    hearing(element, DIRECTION, (event) => cross(s, event)),
    hearing(element, PRESS, pressed, true),
    hearing(element, "focusin", moved),
  ];
  return () => {
    for (const end of ends) end();
  };
}

function joinMenu(s: State, menu: QuickAccessMenuRoot): void {
  const isSame =
    s.menu?.element === menu.element && s.menu.navigation.value === menu.navigation.value;
  if (!isSame) {
    leaveMenu(s);
    s.unhearMenu = hearMenu(s, menu.element);
  }
  s.menu = menu;
  s.isFolded &&= isUnder(s);
  if (s.isFolded) dropAll(s);
  else placeAll(s, menu);
  openInMenu(s);
  recover(s);
  checkRings(s);
}

const isRead = (s: State): boolean => s.menu?.element.isConnected === true;

const isOpen = (s: State): boolean => isRead(s) && s.page?.hidden === false;

function placeIn(s: State, page: Document): void {
  s.unfollow ??= s.deps.follow(page, () => !isRead(s) && schedule(s));
  const menu = quickAccessMenuRootOf(page);
  if (menu) joinMenu(s, menu);
  else leaveMenu(s);
}

function read(s: State): void {
  void s.deps.places.read().finally(() => {
    s.looked = true;
    schedule(s);
  });
}

const isNeeded = (s: State): boolean => s.wanted.size > 0 || s.ask !== undefined;

// A page that leaves while hidden has no opening left to count, and what had its focus is gone.
function leavePage(s: State): void {
  if (s.page?.hidden) {
    s.freshUntil = 0;
    s.origin = undefined;
  } else if (s.page) {
    freshen(s, s.page);
    leaveMenu(s);
  }
}

// How long a page has been as it is, at most: since its last change or, untold, since its window
// was made.
function standingFor(page: Document): number {
  let standing = Infinity;
  quietly(() => {
    const clock = page.defaultView?.performance;
    if (!clock) return;
    const changes = clock.getEntriesByType?.("visibility-state") ?? [];
    standing = clock.now() - (changes.at(-1)?.startTime ?? 0);
  });
  return standing;
}

// A page found open is as good as heard to open only while its second lasts.
function meetPage(s: State, page: Document): void {
  if (page.hidden) return;
  s.turns = TURNS;
  s.freshUntil = Math.max(s.freshUntil, Date.now() + OPENING - standingFor(page));
}

function followPage(s: State): Document | undefined {
  const next = s.stopped ? undefined : (s.deps.places.quickAccess?.panelDocument() ?? undefined);
  if (next === s.page) return next;
  leavePage(s);
  close(s);
  s.unhearPage();
  s.unhearPage = () => {};
  unguard(s);
  s.page = next;
  if (!next) return undefined;
  meetPage(s, next);
  const shown = () => {
    // The client made the menu anew since the last read.
    if (!next.hidden && !s.deps.places.quickAccess) read(s);
    sync(s);
  };
  next.addEventListener("visibilitychange", shown);
  s.unhearPage = () => next.removeEventListener("visibilitychange", shown);
  return next;
}

function freshen(s: State, page: Document): void {
  if (page.hidden && s.freshUntil !== Infinity) {
    s.origin = s.visit?.origin;
    s.isKept = s.visit !== undefined;
    s.turns = TURNS;
  }
  s.freshUntil = page.hidden ? Infinity : Math.min(s.freshUntil, Date.now() + OPENING);
}

function unguard(s: State): void {
  s.unguard?.();
  s.unguard = undefined;
  s.stray = undefined;
}

const isOwnArea = (s: State, target: unknown): boolean =>
  Array.from(s.placed.values()).some(({ element }) => element.contains(target as Element));

// An A or a B told of as the menu opens is not its user's, unless they have moved in it already or
// touched an area. A program that puts the focus in one has not moved for them. An A in an area
// nobody has gone to is not theirs either, while the focus may still be put in one. One A at most
// is used up, for either reason.
function strayIn(s: State): (event: Event) => void {
  const isNew = () => isEarly(s.openedAt, Date.now());
  const isUnasked = ({ target }: Event) => isFresh(s) && isOwnArea(s, target);
  const cancel = strayPressOf(RECORDED_CODES.CANCEL, isNew);
  const activate = strayPressOf(RECORDED_CODES.OK, (event) => isNew() || isUnasked(event));
  return (event) => {
    if (!cancel(event) && activate(event) && isOwnArea(s, event.target)) turnBack(s);
  };
}

function guard(s: State, page: Document): void {
  if (s.unguard) return;
  s.openedAt = s.freshUntil - OPENING;
  s.stray = strayIn(s);
  s.unguard = hearingPresses(page, s.stray);
}

function shutPage(s: State): void {
  unguard(s);
  close(s);
}

function openPage(s: State, page: Document): void {
  guard(s, page);
  if (isNeeded(s)) placeIn(s, page);
  else leaveOpen(s);
}

function sync(s: State): void {
  const page = followPage(s);
  if (page) freshen(s, page);
  if (page?.hidden === false) openPage(s, page);
  else shutPage(s);
  s.check();
}

function start(s: State): void {
  if (s.unhearPlaces) return;
  s.unhearPlaces = s.deps.places.subscribe(() => schedule(s));
  read(s);
}

function draw(s: State, side: QuickAccessSide, area: QuickAccessSideArea | null): void {
  if (s.stopped) return;
  if (area) {
    s.wanted.set(side, area);
    start(s);
  } else s.wanted.delete(side);
  schedule(s);
}

function openState(s: State, side: QuickAccessSide): QuickAccessSideState {
  if (!isRead(s)) return "not-found";
  if (s.isFolded) return "closed";
  return stopsIn(s, side).length > 0 ? "ready" : "no-focus-target";
}

function stateOf(s: State, side: QuickAccessSide): QuickAccessSideState {
  const isClosed = s.page ? s.page.hidden : !s.looked;
  const state = isClosed ? "closed" : openState(s, side);
  const isOff = !s.wanted.has(side) && (!s.ask || state !== "not-found");
  return isOff ? "off" : state;
}

function stop(s: State): void {
  s.stopped = true;
  s.unhearPlaces?.();
  s.wanted.clear();
  s.check = () => {};
  s.ask = undefined;
  schedule(s);
}

// A listener may stop the areas in the middle of a notice.
const untilStop =
  <T>(s: State, listener: (value: T) => void) =>
  (value: T): void => {
    if (!s.stopped) listener(value);
  };

const changesOf = (s: State) =>
  noticesOver<QuickAccessSideChange>((tell) => {
    const last = new Map(SIDES.map((side) => [side, stateOf(s, side)]));
    const checkSide = (side: QuickAccessSide) => {
      const state = stateOf(s, side);
      if (last.get(side) === state) return;
      last.set(side, state);
      tell({ side, state });
    };
    s.check = () => SIDES.forEach(checkSide);
    const off = () => {
      s.check = () => {};
    };
    return [{ removable: true, off }];
  });

const asksOf = (s: State) =>
  noticesOver<QuickAccessSide>((tell) => {
    s.ask = tell;
    start(s);
    schedule(s);
    const off = () => {
      s.ask = undefined;
      schedule(s);
    };
    return [{ removable: true, off }];
  });

/**
 * The areas at the sides of the Quick Access, over the places reader and the focus given.
 * @category Quick Access sides
 */
export function sidesOver(deps: QuickAccessSidesDeps): QuickAccessSides {
  const s: State = {
    deps,
    wanted: new Map(),
    placed: new Map(),
    unhearPage: () => {},
    unhearMenu: () => {},
    openedAt: 0,
    isFolded: false,
    isTouched: false,
    isKept: false,
    turns: 0,
    isMoving: false,
    freshUntil: 0,
    check: () => {},
    looked: false,
    scheduled: false,
    stopped: false,
  };
  const changes = changesOf(s);
  const asks = asksOf(s);
  return Object.freeze({
    draw: (side: QuickAccessSide, area: QuickAccessSideArea | null) => draw(s, side, area),
    enter: (side: QuickAccessSide) => goTo(s, side),
    back: () => areaHasFocus(s) && giveBack(s),
    state: (side: QuickAccessSide) => stateOf(s, side),
    subscribe: (listener: (change: QuickAccessSideChange) => void) =>
      s.stopped ? () => {} : changes.subscribe(untilStop(s, listener)),
    subscribeAsks: (listener: (side: QuickAccessSide) => void) =>
      s.stopped ? () => {} : asks.subscribe(untilStop(s, listener)),
    stop: () => stop(s),
  });
}
