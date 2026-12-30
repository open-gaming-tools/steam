// The client's own Quick Access tabs, read from the panel's root: which of them the strip holds,
// the element each mounted tab's rows sit in, the row that holds the control setting the
// performance overlay's level, and the point at each anchor where a host puts a section of its
// own. Reads only, each when called.
import type { CriteriaRecord } from "./criteria";
import { isElementNode, reactMarker, readProperty } from "./inspect";
import { hookStates, recordOf, walk } from "./tree";
import { PANEL_LIST_INPUTS, PANEL_ROOT_RECORD, committedRoot } from "./quick-access";
import { memoizedListOf } from "./mounted";

/** The client's own tabs in the Quick Access panel, by what each is for. */
export type QuickAccessTabName =
  | "notifications"
  | "friends"
  | "quick-settings"
  | "performance"
  | "soundtrack"
  | "help";

/**
 * The key the client gives each of its tabs in the panel's list.
 * @category Quick Access tabs
 */
export const QUICK_ACCESS_TAB_KEYS: Readonly<Record<QuickAccessTabName, number>> = Object.freeze({
  notifications: 0,
  friends: 3,
  "quick-settings": 4,
  performance: 5,
  help: 6,
  soundtrack: 7,
});

/** Why a tab read answers nothing: the panel's root left the tree, the strip does not hold the
 *  tab, its content is not mounted, no element holding its rows was found under it, no row of the
 *  performance tab holds the level control, or no gamepad navigation holds the tab's rows. */
export type QuickAccessTabMiss =
  | "gone"
  | "not-in-strip"
  | "not-mounted"
  | "no-rows"
  | "no-level-control"
  | "no-navigation";

/** A place among a tab's rows: before the first, after the last, or right before or right after
 *  the performance overlay's level control. */
export type QuickAccessAnchor = "top" | "end" | "before-overlay-level" | "after-overlay-level";

/** What the client's focusable elements in a tab read their place in the gamepad navigation
 *  from: one of the client's React contexts, and the value the tab's rows receive from it. */
export interface QuickAccessNavigation {
  /** The context, to render a provider of. */
  readonly context: object;
  /** The tab's navigation node, the value to provide. */
  readonly value: object;
}

/**
 * One of the React contexts the client's rows are drawn inside, with the value they receive.
 * @since 0.7.0
 */
export interface QuickAccessContext {
  /** The context, to render a provider of. */
  readonly context: object;
  /** The value to provide, as the client has it. */
  readonly value: unknown;
}

/** Where a section goes at an anchor, for the tab's current render. */
export interface QuickAccessAnchorPoint {
  /** The element the section's own element goes into. */
  readonly holder: Element;
  /** The child of `holder` it goes before; null for after the last. */
  readonly before: Element | null;
  /** What the section's content renders inside to join the tab's gamepad navigation. */
  readonly navigation: QuickAccessNavigation;
  /**
   * Every context the tab's rows are drawn inside, the nearest first: which window and which
   * navigation they are of, whether it is the active one, where their menus and dialogs open.
   * Content drawn from another place of the client's tree takes them from here.
   * @since 0.7.0
   */
  readonly contexts: readonly QuickAccessContext[];
}

/** The rows of one tab, as the client has them mounted. */
export interface QuickAccessTabRows {
  /** The element whose children are the tab's rows. */
  readonly holder: Element;
  /** The rows, in their order. */
  readonly rows: readonly Element[];
}

/** The client's own tabs in the Quick Access panel, read from its root at each call. */
export interface QuickAccessTabs {
  /** The client tabs the strip holds now, in its order; none once the panel's root is gone. */
  inStrip(): readonly QuickAccessTabName[];
  /** The rows of a tab whose content is mounted, or why not. */
  rows(tab: QuickAccessTabName): QuickAccessTabRows | QuickAccessTabMiss;
  /** The row that holds the control setting the performance overlay's level, or why not. */
  overlayLevel(): Element | QuickAccessTabMiss;
  /** Where a section goes at an anchor of a tab, for its current render, or why not. */
  anchor(
    tab: QuickAccessTabName,
    anchor: QuickAccessAnchor,
  ): QuickAccessAnchorPoint | QuickAccessTabMiss;
}

/**
 * Found the way the panel's root is; kept apart so the tab reads are verified on their own.
 * @category Quick Access tabs
 */
export const QUICK_ACCESS_TABS_RECORD = Object.freeze<CriteriaRecord>({
  ...PANEL_ROOT_RECORD,
  capability: "quick-access-tabs",
  verified: Object.freeze([
    { build: "1797035034" },
    { build: "1797911173" },
    { build: "1798075442" },
  ]),
});

// How many records below the panel's root are read for the tab contents, and how many below a
// record keyed by a tab for its content's wrapper.
const ROOT_LIMIT = 4_000;
const WRAPPER_LIMIT = 16;
// How many single children lead from a tab's wrapper down to the element holding its rows, and
// how far above that element the tab's navigation is provided.
const ROWS_DEPTH = 8;
const NAVIGATION_DEPTH = 24;
const CONTEXTS_DEPTH = 256;

const NAME_OF_KEY = new Map<number, QuickAccessTabName>(
  Object.entries(QUICK_ACCESS_TAB_KEYS).map(([name, key]) => [key, name as QuickAccessTabName]),
);

const keyOf = (entry: unknown): unknown =>
  typeof entry === "object" && entry !== null ? (entry as { key?: unknown }).key : undefined;

/**
 * The client tabs among the root's list entries, in the list's order.
 * @category Quick Access tabs
 */
export function tabsInList(list: readonly unknown[]): QuickAccessTabName[] {
  return list
    .map((entry) => NAME_OF_KEY.get(keyOf(entry) as number))
    .filter((name): name is QuickAccessTabName => name !== undefined);
}

const isTabPanel = (record: unknown): boolean => {
  const node = (record as { stateNode?: unknown }).stateNode;
  return isElementNode(node) && node.getAttribute("role") === "tabpanel";
};

// The tab panel element below a record, a few records down.
function wrapperBelow(record: unknown): Element | null {
  let found: Element | null = null;
  walk(
    record,
    (at) => {
      if (isTabPanel(at)) found = (at as { stateNode: Element }).stateNode;
      return found !== null;
    },
    WRAPPER_LIMIT,
  );
  return found;
}

/**
 * The mounted content of the tab with this key: the tab panel element below a record keyed by it.
 * @category Quick Access tabs
 */
export function tabContentOf(panelRoot: unknown, key: number): Element | null {
  const root = committedRoot(panelRoot);
  let found: Element | null = null;
  walk(
    root,
    (at) => {
      if (keyOf(at) === String(key)) found = wrapperBelow(at);
      return found !== null;
    },
    ROOT_LIMIT,
  );
  return found;
}

// Marks the element each section is drawn in, for sections from any copy of the package.
export const SECTION_MARK = "data-quick-access-section";

// A section a host drew among the rows is not one of the client's.
const isClients = (element: Element): boolean => !element.hasAttribute(SECTION_MARK);

/**
 * Down the single children of a tab's content to the first element with two or more; its rows
 * leave out the sections drawn among them.
 * @category Quick Access tabs
 */
export function tabRowsOf(content: Element): QuickAccessTabRows | null {
  let at: Element = content;
  for (let depth = 0; depth < ROWS_DEPTH && at.childElementCount === 1; depth++)
    at = at.firstElementChild as Element;
  if (at.childElementCount < 2) return null;
  return { holder: at, rows: Array.from(at.children).filter(isClients) };
}

const holds = (row: Element | null, selector: string): boolean =>
  row?.querySelector(selector) != null;

// A separator between rows holds nothing.
const isEmpty = (element: Element): boolean => element.childNodes.length === 0;

function nextFilled(row: Element): Element | null {
  let next = row.nextElementSibling;
  while (next && (isEmpty(next) || !isClients(next))) next = next.nextElementSibling;
  return next;
}

const isLevelControl = (row: Element): boolean => {
  const next = nextFilled(row);
  return holds(row, '[role="slider"]') && holds(next, "button") && !holds(next, '[role="slider"]');
};

/**
 * In the performance tab, the level control's row: among the rows each of its blocks holds, the
 * first with a slider whose next row holds a button and no slider, the one that switches the
 * tab's view. Sections drawn among the rows are neither blocks, rows nor the next row.
 * @category Quick Access tabs
 */
export const overlayLevelOf = (rows: QuickAccessTabRows): Element | null =>
  rows.rows
    .filter(isClients)
    .flatMap((block) => Array.from(block.children).filter(isClients))
    .find(isLevelControl) ?? null;

type AnchorPlace = Omit<QuickAccessAnchorPoint, "navigation" | "contexts">;

function levelPlaceOf(rows: QuickAccessTabRows, anchor: QuickAccessAnchor): AnchorPlace | null {
  const level = overlayLevelOf(rows);
  const block = level?.parentElement;
  if (!level || !block) return null;
  return {
    holder: block,
    before: anchor === "before-overlay-level" ? level : level.nextElementSibling,
  };
}

/**
 * Where a section goes at an anchor among a tab's rows: `top` before the first row that holds
 * anything, `end` after the last, `before-overlay-level` and `after-overlay-level` right before
 * and right after the level control's row, in its block. Null when the tab has no level control.
 * @category Quick Access tabs
 */
export function anchorPlaceOf(
  rows: QuickAccessTabRows,
  anchor: QuickAccessAnchor,
): AnchorPlace | null {
  if (anchor === "top")
    return { holder: rows.holder, before: rows.rows.find((row) => !isEmpty(row)) ?? null };
  if (anchor === "end") return { holder: rows.holder, before: null };
  return levelPlaceOf(rows, anchor);
}

const memberOf = (holder: unknown, name: string): unknown => {
  if (typeof holder !== "object" || holder === null) return undefined;
  const read = readProperty(holder, name);
  return read.ok ? read.value : undefined;
};

// The context a record provides, as its type holds it, and the value it gives.
function providedBy(record: unknown): { context: object; value: unknown } | null {
  const type = memberOf(record, "type");
  const marker = reactMarker(type);
  const context = marker === "react.provider" ? memberOf(type, "_context") : type;
  if (marker !== "react.context" && marker !== "react.provider") return null;
  const value = memberOf(memberOf(record, "memoizedProps"), "value");
  return typeof context === "object" && context !== null ? { context, value } : null;
}

// A navigation node of the tab: it lists children, and its element holds the rows' holder within
// the tab's content.
function isNavigationOf(value: unknown, holder: Element, content: Element): value is object {
  const element = memberOf(value, "m_element");
  if (!Array.isArray(memberOf(value, "m_rgChildren")) || !isElementNode(element)) return false;
  return element === holder || (element.contains(holder) && content.contains(element));
}

/**
 * The tab's gamepad navigation: the nearest record above the rows' holder, at most 24 up, that
 * provides a context whose value is the navigation node of the holder or of an element above it
 * within the tab's content.
 * @category Quick Access tabs
 */
export function tabNavigationOf(holder: Element, content: Element): QuickAccessNavigation | null {
  let record = recordOf(holder);
  for (let up = 0; record && up <= NAVIGATION_DEPTH; up++) {
    const provided = providedBy(record);
    if (provided && isNavigationOf(provided.value, holder, content))
      return { context: provided.context, value: provided.value };
    record = memberOf(record, "return");
  }
  return null;
}

/**
 * The contexts provided above an element, the nearest first, each with the value its nearest
 * provider gives.
 * @category Quick Access tabs
 */
export const contextsAbove = (element: Element): readonly QuickAccessContext[] =>
  contextsAboveRecord(recordOf(element));

/** The contexts provided at a record or above it, the nearest first. */
export function contextsAboveRecord(from: unknown): readonly QuickAccessContext[] {
  const found = new Map<object, QuickAccessContext>();
  let record = from;
  for (let up = 0; record && up < CONTEXTS_DEPTH; up++) {
    const provided = providedBy(record);
    if (provided && !found.has(provided.context)) found.set(provided.context, provided);
    record = memberOf(record, "return");
  }
  return [...found.values()];
}

const listOf = (panelRoot: unknown): readonly unknown[] | null => {
  const root = committedRoot(panelRoot);
  return root && memoizedListOf(root, PANEL_LIST_INPUTS, { hookStates });
};

function contentIn(panelRoot: unknown, tab: QuickAccessTabName): Element | QuickAccessTabMiss {
  const list = listOf(panelRoot);
  if (!list) return "gone";
  if (!tabsInList(list).includes(tab)) return "not-in-strip";
  return tabContentOf(panelRoot, QUICK_ACCESS_TAB_KEYS[tab]) ?? "not-mounted";
}

function rowsIn(
  panelRoot: unknown,
  tab: QuickAccessTabName,
): QuickAccessTabRows | QuickAccessTabMiss {
  const content = contentIn(panelRoot, tab);
  if (typeof content === "string") return content;
  return tabRowsOf(content) ?? "no-rows";
}

function pointIn(
  panelRoot: unknown,
  tab: QuickAccessTabName,
  anchor: QuickAccessAnchor,
): QuickAccessAnchorPoint | QuickAccessTabMiss {
  const content = contentIn(panelRoot, tab);
  if (typeof content === "string") return content;
  const rows = tabRowsOf(content);
  if (!rows) return "no-rows";
  const place = anchorPlaceOf(rows, anchor);
  if (!place) return "no-level-control";
  const navigation = tabNavigationOf(rows.holder, content);
  if (!navigation) return "no-navigation";
  return { ...place, navigation, contexts: contextsAbove(rows.holder) };
}

const guarded =
  <A extends unknown[], T>(read: (...args: A) => T, otherwise: T) =>
  (...args: A): T => {
    try {
      return read(...args);
    } catch {
      return otherwise;
    }
  };

// The panel's root each tabs reader was made over, for the readers that place a tab of their own.
const ROOTS = new WeakMap<QuickAccessTabs, unknown>();

/**
 * The panel's root record a tabs reader reads from, or null for one the package did not make.
 * @category Quick Access tabs
 */
export const panelRootOf = (tabs: QuickAccessTabs): unknown => ROOTS.get(tabs) ?? null;

/**
 * The client's own Quick Access tabs, read from the panel's root record given.
 * @category Quick Access tabs
 */
export function tabsOver(panelRoot: unknown): QuickAccessTabs {
  const rows = (tab: QuickAccessTabName): QuickAccessTabRows | QuickAccessTabMiss =>
    rowsIn(panelRoot, tab);
  const tabs: QuickAccessTabs = Object.freeze({
    inStrip: guarded(() => tabsInList(listOf(panelRoot) ?? []), []),
    rows: guarded(rows, "gone"),
    overlayLevel: guarded(() => {
      const read = rows("performance");
      if (typeof read === "string") return read;
      return overlayLevelOf(read) ?? "no-level-control";
    }, "gone"),
    anchor: guarded(
      (tab: QuickAccessTabName, anchor: QuickAccessAnchor) => pointIn(panelRoot, tab, anchor),
      "gone",
    ),
  });
  ROOTS.set(tabs, panelRoot);
  return tabs;
}
