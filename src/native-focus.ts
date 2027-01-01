// The controller's focus as the client keeps it, as far as moving it to one element, telling
// whether an element has it and which element has it go: an element the client's focus wrapper
// drew has a navigation node, and the node takes the focus through the navigation, which the D-pad
// then follows. Only the mechanism: when, where and why to move the focus is the caller's.
import { callOf, memberOf } from "./client-reads";
import { isElementNode } from "./inspect";
import { ancestorsOf } from "./mounted";
import { navigationNodeOf } from "./navigation-node";
import { hookStates, recordOf } from "./tree";

/**
 * Why a focus move did not take: `detached`, the element is not in its document;
 * `not-focusable`, the client keeps no navigation node for it or around it; `refused`, the client
 * turned the focus down or threw; `not-held`, the client took the request but the focus is not on
 * the element after it.
 * @since 0.6.0
 */
export type NativeFocusRefusal = "detached" | "not-focusable" | "refused" | "not-held";

/**
 * What a focus move came to.
 * @since 0.6.0
 */
export type NativeFocusMove =
  { readonly ok: true } | { readonly ok: false; readonly reason: NativeFocusRefusal };

/**
 * What `focus` takes; every option may be left out.
 * @since 0.6.0
 */
export interface NativeFocusMoveOptions {
  /** Who the client is told asks for the focus: the application, or the controller as when the
   *  user moves it. @default "application" */
  readonly by?: "application" | "controller";
}

/**
 * What the client offers the native focus now.
 * @since 0.6.0
 */
export interface NativeFocusReport {
  /** Whether the client's controller navigation is there. */
  readonly controller: boolean;
}

/**
 * The controller's focus: moving it to an element, telling whether an element has it and which
 * element has it in a document.
 * @since 0.6.0
 */
export interface NativeFocus {
  /**
   * Moves the controller's focus to the element, through the navigation node the client keeps for
   * it or, without one, for the nearest focusable element around it, in whatever document it sits.
   * When the client's active navigation context cannot reach that node (a client that starts cold)
   * the node's own context becomes the active one first; in a window without the system's focus
   * it is made inactive again once the focus has moved, so the navigation is left as it was. With
   * the navigation awake in another tree, as with a side menu open, the node's tree becomes the
   * active one. In a window without the system's focus the element takes the document's focus
   * too, which the window gives back to the navigation once it gets the system's focus. Answers
   * `{ ok: true }` only when the focus is then on the element.
   */
  focus(element: Element, options?: NativeFocusMoveOptions): NativeFocusMove;
  /** Whether the element has the focus: the document's focus is on it or inside it; where the
   *  client keeps a node for it, the node says so too; and no other tree of the node's navigation
   *  context is the active one while the node's is not, as with a side menu open. */
  holds(element: Element): boolean;
  /** The element that has the focus in the document: the one with the document's focus, else the
   *  one the navigation marked; null for none, and null while another navigation tree has the
   *  controller, as with a side menu open. The client marks an element only while the controller's
   *  input can take a focus, so at rest, with the document's focus on the page itself, this is
   *  null. */
  current(document: Document): Element | null;
  /** What the client offers now. */
  report(): NativeFocusReport;
}

/**
 * What `nativeFocusOver` reads the client from.
 * @category Native focus
 */
export interface NativeFocusDeps {
  /** The object the client keeps its navigation controller on. */
  readonly global: object;
}

// How far above the element's own record the component that keeps its node is looked for.
const COMPONENTS = 11;
// How deep a navigation tree is walked to tell whether a context reaches a node.
const DEPTH = 40;
// The client's numbers for who asks for the focus.
const BY = { controller: 0, application: 2 } as const;
/** The class the client's navigation puts on the element it has the focus on. */
export const FOCUS_CLASS = "gpfocus";
const CONTROLLER = "FocusNavController";
const TREES = "m_rgGamepadNavigationTrees";

const REFUSED: Readonly<Record<NativeFocusRefusal, NativeFocusMove>> = Object.freeze({
  detached: Object.freeze({ ok: false, reason: "detached" }),
  "not-focusable": Object.freeze({ ok: false, reason: "not-focusable" }),
  refused: Object.freeze({ ok: false, reason: "refused" }),
  "not-held": Object.freeze({ ok: false, reason: "not-held" }),
});
const TOOK: NativeFocusMove = Object.freeze({ ok: true });

function tried<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

const itemsOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

// A node knows its tree and the element it stands for; the component that drew the element keeps
// it in a reference hook.
function keptBy(component: unknown, element: Element): unknown {
  return hookStates(component)
    .map((state) => memberOf(state, "current"))
    .find(
      (node) => memberOf(node, "m_Tree") !== undefined && memberOf(node, "m_element") === element,
    );
}

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

// The element's own record and the ones above it.
function componentsOf(element: Element): unknown[] {
  const record = tried(() => recordOf(element));
  return record ? [record, ...ancestorsOf(record, COMPONENTS)] : [];
}

function keptNodeOf(element: Element): object | null {
  for (const component of componentsOf(element)) {
    const node = tried(() => keptBy(component, element));
    if (isObject(node)) return node;
  }
  return null;
}

/**
 * The navigation node the client keeps for the element itself or, without one, for the nearest
 * focusable element around it; null for none.
 * @category Native focus
 */
export function focusNodeOf(element: Element): object | null {
  return keptNodeOf(element) ?? tried(() => navigationNodeOf(element)) ?? null;
}

/** Whether a navigation node is the one given or holds it, at most `left` levels down. */
export function under(at: unknown, node: unknown, left = DEPTH): boolean {
  if (at === node) return true;
  return left > 0 && itemsOf(memberOf(at, "m_rgChildren")).some((c) => under(c, node, left - 1));
}

const reaches = (context: unknown, node: unknown) =>
  itemsOf(memberOf(context, TREES)).some((tree) => under(memberOf(tree, "m_Root"), node));

const contextOf = (node: unknown) => memberOf(memberOf(node, "m_Tree"), "m_context");

// The navigation sleeps for the node when the controller's active context neither is the node's
// own nor reaches it.
function sleeping(node: object): boolean {
  const own = contextOf(node);
  const controller = memberOf(memberOf(node, "m_Tree"), "m_Controller");
  if (own === undefined || controller === undefined) return false;
  const active = memberOf(controller, "m_ActiveContext");
  return active !== own && !reaches(active, node);
}

// Whether the element's window has the system's focus.
const focused = (element: Element) => tried(() => element.ownerDocument.hasFocus()) === true;

// The node's own context becomes the active one when the active one cannot reach the node. In a
// window without the system's focus it stays so only for the move: answers whether to put it back.
function wake(node: object, element: Element): boolean {
  if (!sleeping(node)) return false;
  callOf(contextOf(node), "SetActive", true);
  return !focused(element);
}

const isActive = (tree: unknown) => callOf(tree, "BIsActive");

// Another tree of the node's context is the active one and the node's is not, as with a side menu
// open over the node's window.
function setAside(node: unknown): boolean {
  const tree = memberOf(node, "m_Tree");
  if (isActive(tree) !== false) return false;
  return itemsOf(memberOf(contextOf(node), TREES)).some((t) => t !== tree && isActive(t) === true);
}

/** Whether another of the client's navigations has the controller and the node's has not: another
 *  tree of its context or another context, as with a dialog or the keyboard open. */
export function isAside(node: unknown): boolean {
  if (typeof node !== "object" || node === null) return false;
  const active = memberOf(memberOf(memberOf(node, "m_Tree"), "m_Controller"), "m_ActiveContext");
  return setAside(node) || (isObject(active) && sleeping(node));
}

const isPage = (page: Document, element: Element) =>
  element === page.body || element === page.documentElement;

// The element with the document's focus, which on the page itself is on nothing.
function activeIn(page: Document): Element | null {
  const active = page.activeElement;
  return active && !isPage(page, active) ? active : null;
}

function nodeHolds(node: object | null): boolean {
  const has = memberOf(node, "BHasFocus");
  return typeof has !== "function" || tried(() => has.call(node)) === true;
}

function holds(element: Element): boolean {
  if (!isElementNode(element) || !element.isConnected) return false;
  const active = activeIn(element.ownerDocument);
  if (!active || !element.contains(active)) return false;
  const node = focusNodeOf(element);
  return !setAside(node) && nodeHolds(node);
}

// The client answers false to a focus it turns down.
function take(node: object, by: number): boolean {
  const grab = memberOf(node, "BTakeFocus");
  if (typeof grab !== "function") return false;
  return tried(() => grab.call(node, by) !== false) === true;
}

// The element's node, or why there is none to move the focus to.
function nodeFor(element: Element): object | NativeFocusRefusal {
  if (!isElementNode(element)) return "not-focusable";
  if (!element.isConnected) return "detached";
  return focusNodeOf(element) ?? "not-focusable";
}

// The node's tree becomes the active one, as the client does when its own focus moves there.
function activateTree(node: object): void {
  if (!sleeping(node) && isActive(memberOf(node, "m_Tree")) === false)
    callOf(memberOf(node, "m_Tree"), "Activate");
}

// In a window without the system's focus, as with a side menu open, the client leaves the
// document's focus where it was and gives it back to that element once the window gets the
// system's focus; the element takes the document's focus now.
function settle(element: Element): void {
  if (focused(element) || element.contains(activeIn(element.ownerDocument))) return;
  tried(() => (element as HTMLElement).focus({ preventScroll: true }));
}

function moveTo(node: object, element: Element, by: number): boolean {
  if (!take(node, by)) return false;
  activateTree(node);
  settle(element);
  return true;
}

export function focus(element: Element, options: NativeFocusMoveOptions = {}): NativeFocusMove {
  const node = nodeFor(element);
  if (typeof node === "string") return REFUSED[node];
  const lent = wake(node, element);
  const took = moveTo(node, element, BY[options.by ?? "application"]);
  if (lent) callOf(contextOf(node), "SetActive", false);
  if (!took) return REFUSED.refused;
  return holds(element) ? TOOK : REFUSED["not-held"];
}

function current(page: Document): Element | null {
  const found = activeIn(page) ?? tried(() => page.querySelector(`.${FOCUS_CLASS}`)) ?? null;
  return found && !setAside(focusNodeOf(found)) ? found : null;
}

/**
 * The native focus, over the object given rather than the global one.
 * @category Native focus
 */
export function nativeFocusOver(deps: NativeFocusDeps): NativeFocus {
  return {
    focus,
    holds,
    current,
    report: () => ({ controller: memberOf(deps.global, CONTROLLER) !== undefined }),
  };
}
