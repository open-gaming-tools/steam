// The Quick Access panel as the main window holds it: the panel's root, found by the list it
// memoizes for its tabs, the chain of records from it up through the portal into the panel's
// window, the element that holds that window in the main window's document, and the wide state
// the container above it keeps. Reads only: the wide state's setter is the client's, handed out.
import { memberOf, offers } from "./client-reads";
import type { CriteriaRecord, VerifiedBuild } from "./criteria";
import { isElementNode, isNodeLike, kindOf } from "./inspect";
import { propsOf } from "./mounted";
import { firstHostNode, typesOf } from "./tree";

/**
 * The props the panel's root receives: whether it shows, whether it is wide, whether its header
 * shows. `active` follows every opening and closing; `visible` can stay true long after the panel
 * closed.
 * @category Quick Access panel
 */
export const PANEL_ROOT = Object.freeze({
  shown: "active",
  wide: "expanded",
  header: "showHeaderAndFooter",
});

/**
 * How many inputs the root memoizes its tab list over.
 * @category Quick Access panel
 */
export const PANEL_LIST_INPUTS = 12;

// The builds the panel root's record is verified on.
const ROOT_BUILDS: readonly VerifiedBuild[] = Object.freeze([
  { build: "1794424036" },
  { build: "1794536281" },
  { build: "1795048523" },
  { build: "1795567705" },
]);

/**
 * The record of the Quick Access panel's root: the mounted record whose hooks hold the panel's
 * memoized list of tabs.
 * @category Quick Access panel
 */
export const PANEL_ROOT_RECORD = Object.freeze<CriteriaRecord>({
  capability: "panel-root",
  target: "mounted",
  groups: [
    {
      name: "memoized-list",
      criteria: [{ is: "memoized-list", inputs: PANEL_LIST_INPUTS }],
      verified: ROOT_BUILDS,
    },
  ],
  required: 1,
  confirm: { by: "mounted" },
  verified: ROOT_BUILDS,
  fingerprint: "7cf74cca",
});

// How far up the root's chain the portal sits, and how many links reach the root of the tree.
const PORTAL_LINKS = 4;
const TREE_DEPTH = 1_024;
// The dimming layer's element, the first record above the portal that stands for an element, holds
// the box as its childless child; the client places that child itself.
const LAYER_LINKS = 4;
// Box edges within half a pixel of the window's count as inside it.
const EDGE = 0.5;
// How many records below the panel's root are read for the first host node.
const HOST_LIMIT = 2_000;

/**
 * The fields of a React record the panel's reads use, each one optional.
 * @category Quick Access panel
 */
export interface RecordLike {
  /** The record above. */
  readonly return?: unknown;
  /** The first record below. */
  readonly child?: unknown;
  /** The next record at the same level. */
  readonly sibling?: unknown;
  /** The other record React keeps for the same node. */
  readonly alternate?: unknown;
  /** The record's node or instance. */
  readonly stateNode?: unknown;
  /** The props of the last render. */
  readonly memoizedProps?: unknown;
  /** The state of the last render; a function component's first hook. */
  readonly memoizedState?: unknown;
}

/**
 * A value as a `RecordLike` when it is an object; null otherwise.
 * @category Quick Access panel
 */
export const asRecord = (value: unknown): RecordLike | null =>
  typeof value === "object" && value !== null ? (value as RecordLike) : null;

const isPortal = (record: RecordLike): boolean => {
  const holder = asRecord(record.stateNode) as { containerInfo?: unknown } | null;
  return record.return != null && isNodeLike(holder?.containerInfo);
};

const topOf = (record: RecordLike): RecordLike | null => {
  let at = record;
  for (let link = 0; link < TREE_DEPTH; link++) {
    const up = asRecord(at.return);
    if (!up) return at;
    at = up;
  }
  return null;
};

// Whether a record's chain reaches the root record the tree's root currently names.
function reachesCurrent(record: RecordLike): boolean {
  const top = topOf(record);
  const root = asRecord(top?.stateNode) as { current?: unknown } | null;
  return top !== null && root !== null && root.current === top;
}

// Of a record and its pair, the one the committed tree holds.
function committed(record: RecordLike): RecordLike | null {
  const pair = [record, asRecord(record.alternate)];
  return pair.find((candidate) => candidate !== null && reachesCurrent(candidate)) ?? null;
}

/**
 * The panel root's record the committed tree holds, or null.
 * @category Quick Access panel
 */
export const committedRoot = (panelRoot: unknown): RecordLike | null =>
  committed(asRecord(panelRoot) ?? {});

/**
 * Whether the root's record, or its pair, is still in the committed tree.
 * @category Quick Access panel
 */
export const rootCommitted = (panelRoot: unknown): boolean => committedRoot(panelRoot) !== null;

function hostOf(links: readonly RecordLike[]): Element | null {
  for (const link of links.slice(0, LAYER_LINKS)) {
    const node = link.stateNode;
    if (isElementNode(node))
      return Array.from(node.children).find((child) => child.childElementCount === 0) ?? null;
  }
  return null;
}

/**
 * The panel's root props, the records above its portal and the panel's box.
 * @category Quick Access panel
 */
export interface PanelChain {
  /** The props of the panel's root record. */
  readonly rootProps: Record<string, unknown>;
  /** The records above the portal, nearest first. */
  readonly links: readonly RecordLike[];
  /** The panel's box, the element of the main window that holds the panel's window; or null. */
  readonly host: Element | null;
}

// The portal a few records above the panel's root.
function portalAbove(root: RecordLike): RecordLike | null {
  let portal = asRecord(root.return);
  for (let link = 0; portal && !isPortal(portal) && link < PORTAL_LINKS; link++)
    portal = asRecord(portal.return);
  return portal && isPortal(portal) ? portal : null;
}

// The records above a record, nearest first, at most `count` of them.
function linksAbove(record: RecordLike, count: number): RecordLike[] {
  const links: RecordLike[] = [];
  let up: RecordLike | null = record;
  for (let link = 0; up && link < count; link++) {
    up = asRecord(up.return);
    if (up) links.push(up);
  }
  return links;
}

/**
 * The root's committed record, `count` records above its portal and the panel's box.
 * @category Quick Access panel
 */
export function panelChain(panelRoot: unknown, count: number): PanelChain | string {
  const root = committedRoot(panelRoot);
  const rootProps = root ? propsOf(root) : null;
  if (!root || !rootProps) return "the panel's root is not in the committed tree";
  const portal = portalAbove(root);
  if (!portal) return "no portal above the panel's root";
  const links = linksAbove(portal, Math.max(count, LAYER_LINKS));
  return { rootProps, links, host: hostOf(links) };
}

/**
 * The panel window's document: the one the root's first host node sits in.
 * @category Quick Access panel
 */
export function panelDocumentOf(panelRoot: unknown): Document | null {
  const root = committedRoot(panelRoot);
  return (root && firstHostNode(root, HOST_LIMIT)?.ownerDocument) || null;
}

/**
 * Whether the panel shows wide or narrow, and the size of its window.
 * @category Quick Access panel
 */
export interface PanelRead {
  /** The panel shows its whole window: the box lies inside the main window. */
  readonly wide: boolean;
  /**
   * The width the narrow panel shows, read while narrow; null while the panel reads wide, and
   * while it is closed.
   */
  readonly narrow: number | null;
  /** The size of the panel's window. */
  readonly window: { readonly width: number; readonly height: number };
}

// The client takes the box out of layout while the panel is closed: it then has no size.
const outOfLayout = (box: DOMRect): boolean => box.width === 0 && box.height === 0;

/**
 * The panel is wide when its box lies wholly inside the main window. A box out of layout lies
 * nowhere, so a closed panel reads neither wide nor narrow.
 * @category Quick Access panel
 */
export function readPanel(host: Element, panel: Document | null): PanelRead | string {
  const main = host.ownerDocument.defaultView;
  const panelWindow = panel?.defaultView;
  if (!main || !panelWindow || !host.isConnected) return "the panel's windows are gone";
  const window = { width: panelWindow.innerWidth, height: panelWindow.innerHeight };
  const box = host.getBoundingClientRect();
  if (outOfLayout(box)) return { wide: false, narrow: null, window };
  const wide = box.left >= -EDGE && box.right <= main.innerWidth + EDGE;
  return { wide, narrow: wide ? null : Math.max(0, main.innerWidth - box.left), window };
}

/**
 * Where the panel's wide state is kept: in the side menus' container, the record `links` above the
 * portal, a memo that receives whether a side menu is active and the client's modal manager.
 * Among its hooks, `flags` hold a boolean state with its setter; the one at `header` is passed to
 * the root as whether its header shows, the one at `wide` as whether it is wide.
 * @category Quick Access panel
 */
export const PANEL_CONTAINER = Object.freeze({
  links: 5,
  props: Object.freeze({ active: "active", modals: "ModalManager" }),
  flags: 3,
  header: 1,
  wide: 2,
});

/**
 * The panel's wide state as its container keeps it, with the container's own setter.
 * @category Quick Access panel
 */
export interface WideState {
  /** Whether the container holds the panel wide now. */
  readonly wide: boolean;
  /** Asks the client to draw the panel wide, or narrow. */
  set(wide: boolean): void;
}

interface Flag {
  readonly value: boolean;
  readonly set: (value: boolean) => void;
}

interface HookLike {
  readonly memoizedState?: unknown;
  readonly queue?: { readonly dispatch?: unknown } | null;
  readonly next?: unknown;
}

const HOOKS_LIMIT = 256;

function flagOf(hook: HookLike): Flag | null {
  const value = hook.memoizedState;
  const set = hook.queue?.dispatch;
  return typeof value === "boolean" && typeof set === "function"
    ? { value, set: set as Flag["set"] }
    : null;
}

// A component's hooks, in their order.
function hooksOf(record: RecordLike): HookLike[] {
  const hooks: HookLike[] = [];
  let hook = asRecord(record.memoizedState) as HookLike | null;
  for (let at = 0; hook && at < HOOKS_LIMIT; at++) {
    hooks.push(hook);
    hook = asRecord(hook.next) as HookLike | null;
  }
  return hooks;
}

// A component's boolean states, in the order of its hooks.
const flagsOf = (record: RecordLike): Flag[] =>
  hooksOf(record).flatMap((hook) => flagOf(hook) ?? []);

function isContainer(record: RecordLike | undefined): record is RecordLike {
  const props = propsOf(record);
  const { active, modals } = PANEL_CONTAINER.props;
  return (
    props !== null &&
    kindOf(typesOf(record).declared) === "memo" &&
    typeof props[active] === "boolean" &&
    typeof props[modals] === "object" &&
    props[modals] !== null
  );
}

// The container's flags, once the root receives what they hold.
function containerFlags(chain: PanelChain): Flag[] | string {
  const container = chain.links[PANEL_CONTAINER.links - 1];
  if (!isContainer(container)) return "no side menus' container above the portal";
  const flags = flagsOf(container);
  if (flags.length !== PANEL_CONTAINER.flags) return `the container holds ${flags.length} flags`;
  const { wide, header } = PANEL_ROOT;
  const agree =
    chain.rootProps[wide] === flags[PANEL_CONTAINER.wide].value &&
    chain.rootProps[header] === flags[PANEL_CONTAINER.header].value;
  return agree ? flags : "the container's flags differ from the root's props";
}

/**
 * Where the panel keeps the menus it shows: a state of the side menus' container holds the
 * window's menu manager, whose `active` member is the menu it shows and whose `changed` member is
 * the list it calls, with `register`, each time a menu shows or hides.
 * @category Quick Access panel
 */
export const PANEL_MENUS = Object.freeze({
  active: "ActiveMenu",
  changed: "OnMenusChanged",
  register: "Register",
});

/** Whether a value is one of the client's menu managers: it says the menu it shows and tells its
 *  changes. */
export const isMenus = (value: unknown): value is object =>
  typeof value === "object" &&
  value !== null &&
  PANEL_MENUS.active in value &&
  offers(memberOf(value, PANEL_MENUS.changed), PANEL_MENUS.register);

/**
 * The menu manager of the panel's window, read from the root at each call; null when the
 * container holds none.
 * @category Quick Access panel
 */
export function panelMenusOf(panelRoot: unknown): object | null {
  const chain = panelChain(panelRoot, PANEL_CONTAINER.links);
  if (typeof chain === "string") return null;
  const container = chain.links[PANEL_CONTAINER.links - 1];
  if (!isContainer(container)) return null;
  const states = hooksOf(container).map((hook) => (hook.queue ? hook.memoizedState : null));
  return states.find(isMenus) ?? null;
}

/**
 * The panel's wide state, read from the root at each call, or why it is not where the container
 * keeps it.
 * @category Quick Access panel
 */
export function wideStateOf(panelRoot: unknown): WideState | string {
  const chain = panelChain(panelRoot, PANEL_CONTAINER.links);
  if (typeof chain === "string") return chain;
  const flags = containerFlags(chain);
  if (typeof flags === "string") return flags;
  const flag = flags[PANEL_CONTAINER.wide] as Flag;
  return { wide: flag.value, set: (wide) => flag.set(wide) };
}
