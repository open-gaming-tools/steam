// The client's own Quick Access tabs, read from the panel's root: which of them the strip holds,
// the element each mounted tab's rows sit in, and the row that holds the control setting the
// performance overlay's level. Reads only, each when called.
import type { CriteriaRecord } from "./criteria";
import { isElementNode } from "./inspect";
import { hookStates, walk } from "./tree";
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

// The key the client gives each of its tabs in the panel's list.
export const QUICK_ACCESS_TAB_KEYS: Readonly<Record<QuickAccessTabName, number>> = Object.freeze({
  notifications: 0,
  friends: 3,
  "quick-settings": 4,
  performance: 5,
  help: 6,
  soundtrack: 7,
});

/** Why a tab read answers nothing: the panel's root left the tree, the strip does not hold the
 *  tab, its content is not mounted, no element holding its rows was found under it, or no row of
 *  the performance tab holds the level control. */
export type QuickAccessTabMiss =
  | "gone"
  | "not-in-strip"
  | "not-mounted"
  | "no-rows"
  | "no-level-control";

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
}

// Found the way the panel's root is; kept apart so the tab reads are verified on their own.
export const QUICK_ACCESS_TABS_RECORD = Object.freeze<CriteriaRecord>({
  ...PANEL_ROOT_RECORD,
  capability: "quick-access-tabs",
  verified: [],
});

// How far below the panel's root the tab contents are looked for, and how far below a record
// keyed by a tab its content's wrapper sits.
const ROOT_WALK = 4_000;
const WRAPPER_WALK = 16;
// How many single children lead from a tab's wrapper down to the element holding its rows.
const ROWS_DEPTH = 8;

const NAME_OF_KEY = new Map<number, QuickAccessTabName>(
  Object.entries(QUICK_ACCESS_TAB_KEYS).map(([name, key]) => [key, name as QuickAccessTabName]),
);

const keyOf = (entry: unknown): unknown =>
  typeof entry === "object" && entry !== null ? (entry as { key?: unknown }).key : undefined;

// The client tabs among the root's list entries, in the list's order.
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
    WRAPPER_WALK,
  );
  return found;
}

// The mounted content of the tab with this key: the tab panel element below a record keyed by it.
export function tabContentOf(panelRoot: unknown, key: number): Element | null {
  const root = committedRoot(panelRoot);
  let found: Element | null = null;
  walk(
    root,
    (at) => {
      if (keyOf(at) === String(key)) found = wrapperBelow(at);
      return found !== null;
    },
    ROOT_WALK,
  );
  return found;
}

// Down the single children of a tab's content to the first element with two or more.
export function tabRowsOf(content: Element): QuickAccessTabRows | null {
  let at: Element = content;
  for (let depth = 0; depth < ROWS_DEPTH && at.childElementCount === 1; depth++)
    at = at.firstElementChild as Element;
  if (at.childElementCount < 2) return null;
  return { holder: at, rows: Array.from(at.children) };
}

const holds = (row: Element | undefined, selector: string): boolean =>
  row?.querySelector(selector) != null;

// In the performance tab, the level control's row: the first that holds a slider and is followed
// by a row holding a button, the one that switches the tab's view.
export const overlayLevelOf = (rows: QuickAccessTabRows): Element | null =>
  rows.rows.find((row, i) => holds(row, '[role="slider"]') && holds(rows.rows[i + 1], "button")) ??
  null;

const listOf = (panelRoot: unknown): readonly unknown[] | null => {
  const root = committedRoot(panelRoot);
  return root && memoizedListOf(root, PANEL_LIST_INPUTS, { hookStates });
};

function rowsIn(
  panelRoot: unknown,
  tab: QuickAccessTabName,
): QuickAccessTabRows | QuickAccessTabMiss {
  const list = listOf(panelRoot);
  if (!list) return "gone";
  if (!tabsInList(list).includes(tab)) return "not-in-strip";
  const content = tabContentOf(panelRoot, QUICK_ACCESS_TAB_KEYS[tab]);
  if (!content) return "not-mounted";
  return tabRowsOf(content) ?? "no-rows";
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

export function tabsOver(panelRoot: unknown): QuickAccessTabs {
  const rows = (tab: QuickAccessTabName): QuickAccessTabRows | QuickAccessTabMiss =>
    rowsIn(panelRoot, tab);
  return Object.freeze({
    inStrip: guarded(() => tabsInList(listOf(panelRoot) ?? []), []),
    rows: guarded(rows, "gone"),
    overlayLevel: guarded(() => {
      const read = rows("performance");
      if (typeof read === "string") return read;
      return overlayLevelOf(read) ?? "no-level-control";
    }, "gone"),
  });
}
