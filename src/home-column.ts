// The column of the client's gamepad Home: the element that scrolls, the client's own blocks in it,
// the four places a caller's element can go between them, and the controller's stops above and
// below an element of it. Reads only, each when called.
import { callOf, itemsOf, memberOf } from "./client-reads";
import type { HeldList } from "./client-router";
import { isElementNode } from "./inspect";
import { propsOf } from "./mounted";
import { type QuickAccessNavigation, contextsAbove, tabNavigationOf } from "./quick-access-tabs";
import { type SectionPoint, isDrawnByClient } from "./section-elements";
import { firstHostNode, recordOf, walk } from "./tree";

/**
 * A place in the Home's column: before everything, right before or right after the recent games,
 * or after the client's last block.
 * @since 0.7.0
 */
export type HomePlace = "top" | "before-recents" | "after-recents" | "end";

/**
 * The client's own blocks in the Home's column, each null while it is not there.
 * @since 0.7.0
 */
export interface HomeBlocks {
  /** The block that holds the recent games. */
  readonly recents: Element | null;
  /** The block that holds the tabs below them, with its strip. */
  readonly tabs: Element | null;
}

/**
 * The Home's column as the client has it mounted.
 * @category Home
 */
export interface HomeColumn {
  /** The element that scrolls, whose children are the Home's blocks. */
  readonly column: Element;
  /** The client's React context and the column's navigation node, its value. */
  readonly navigation: QuickAccessNavigation;
}

/**
 * The path of the client's gamepad Home.
 * @category Home
 */
export const HOME_PATH = "/library/home";

/**
 * The four places of the Home's column, from the top down.
 * @category Home
 */
export const HOME_PLACES: readonly HomePlace[] = Object.freeze([
  "top",
  "before-recents",
  "after-recents",
  "end",
]);

/**
 * The attribute that marks each element the package puts in the Home, with its place.
 * @category Home
 */
export const HOME_SECTION_MARK = "data-home-section";

// How many records below the router hold the Home's route, how many below the route its first
// element, and how many below a block's own the recent games' row.
const ROUTE_LIMIT = 200;
const HOST_LIMIT = 400;
const ROW_LIMIT = 8;
// How many levels below the page's element the column is looked for, and among how many elements
// of each.
const COLUMN_DEPTH = 6;
const COLUMN_BREADTH = 8;
const SCROLLS = new Set(["auto", "scroll"]);
// The only props the client gives the row of the recent games, both true or false.
const ROW_PROPS = ["autoFocus", "showBackground"];

function firstBelow(
  from: unknown,
  fits: (record: unknown) => boolean,
  limit: number,
  enter?: (record: unknown) => boolean,
): unknown {
  let found: unknown = null;
  walk(
    from,
    (record) => {
      if (fits(record)) found = record;
      return found !== null;
    },
    limit,
    enter,
  );
  return found;
}

const clientChildren = (element: Element): Element[] =>
  Array.from(element.children).filter((child) =>
    isDrawnByClient(child, element, HOME_SECTION_MARK),
  );

const scrolls = (element: Element): boolean =>
  SCROLLS.has(element.ownerDocument.defaultView?.getComputedStyle(element).overflowY ?? "");

/**
 * The Home's column at an element that scrolls, once it stands for a node of the gamepad
 * navigation and holds a block of the client's; null otherwise.
 * @category Home
 */
export function homeColumnAt(column: Element): HomeColumn | null {
  if (!scrolls(column)) return null;
  const { recents, tabs } = homeBlocksOf(column);
  return (recents ?? tabs) && homeAgain(column);
}

/**
 * The Home's column held before, read again with its navigation; null once it left the page. Its
 * blocks may be away for a moment, while the client draws them.
 * @category Home
 */
export function homeAgain(column: Element): HomeColumn | null {
  const navigation = column.isConnected ? tabNavigationOf(column, column) : null;
  return navigation && { column, navigation };
}

// The elements of the page level by level, down to the column. The route draws more than one
// element once the client puts a line above the page.
function columnBelow(page: Element): HomeColumn | null {
  let level: Element[] = [page];
  for (let depth = 0; depth <= COLUMN_DEPTH; depth++) {
    const found = level.map(homeColumnAt).find((home) => home !== null);
    if (found) return found;
    level = level.flatMap((element) => Array.from(element.children)).slice(0, COLUMN_BREADTH);
  }
  return null;
}

const isHomeRoute = (record: unknown): boolean => propsOf(record)?.path === HOME_PATH;

// The client keeps the page it showed before beside the one it shows: another page's route is not
// looked into.
const leadsToHome = (record: unknown): boolean => propsOf(record)?.path === undefined;

/**
 * The Home's column below the client's router: the first element that is one below the page the
 * Home's route draws. Null while the client keeps no Home, or draws it still.
 * @category Home
 */
export function homeColumnIn(router: HeldList): HomeColumn | null {
  const route = firstBelow(router.record, isHomeRoute, ROUTE_LIMIT, leadsToHome);
  const page = firstHostNode(route, HOST_LIMIT)?.parentElement;
  return page ? columnBelow(page) : null;
}

function isRow(record: unknown): boolean {
  const props = propsOf(record);
  return (
    props !== null &&
    Object.keys(props).length === ROW_PROPS.length &&
    ROW_PROPS.every((name) => typeof props[name] === "boolean")
  );
}

const holdsRow = (block: Element): boolean =>
  firstBelow(recordOf(block), isRow, ROW_LIMIT) !== null;

/**
 * The client's blocks among a column's children.
 * @category Home
 */
export function homeBlocksOf(column: Element): HomeBlocks {
  const children = clientChildren(column);
  return Object.freeze({
    recents: children.find(holdsRow) ?? null,
    tabs: children.find((block) => block.querySelector('[role="tablist"]') !== null) ?? null,
  });
}

/**
 * Puts the column's navigation in the page's order, as the client does before a move. The client
 * gives the focus back by the place its nodes had in that order, and a node just added is last.
 * @category Home
 */
export function orderStops(home: HomeColumn): void {
  callOf(home.navigation.value, "EnsureChildrenSorted");
}

type Spot = Pick<SectionPoint, "holder" | "before">;

const overflows = (block: Element): boolean =>
  (block as HTMLElement).offsetHeight === 0 && block.scrollHeight > 0;

// The tabs' block takes no room in the column and what it holds overflows it, so what comes after
// the tabs goes inside the block, below them. A block another party hides holds nothing in sight,
// and what comes after it goes in the column.
function endSpot(column: Element, tabs: Element | null): Spot {
  if (tabs && overflows(tabs)) return { holder: tabs, before: null };
  return { holder: column, before: tabs ? tabs.nextElementSibling : null };
}

function spotOf(column: Element, place: HomePlace): Spot | null {
  const { recents, tabs } = homeBlocksOf(column);
  if (place === "top") return { holder: column, before: column.firstElementChild };
  if (place === "end") return endSpot(column, tabs);
  if (!recents) return null;
  return {
    holder: column,
    before: place === "before-recents" ? recents : recents.nextElementSibling,
  };
}

/**
 * Where an element goes at a place of the column, for its current render; null for the places
 * beside the recent games while their block is not there.
 * @category Home
 */
export function homePointOf(home: HomeColumn, place: HomePlace): SectionPoint | null {
  const spot = spotOf(home.column, place);
  return spot && { ...spot, navigation: home.navigation, contexts: contextsAbove(home.column) };
}

// How deep the column's navigation is read, and how many of its nodes.
const STOP_DEPTH = 40;

const elementOf = (node: unknown): Element | null => {
  const element = memberOf(node, "m_element");
  return isElementNode(element) ? element : null;
};

// The nodes of the navigation with no node below them.
function leafNodesOf(node: unknown, depth = 0): unknown[] {
  const below = itemsOf(memberOf(node, "m_rgChildren"));
  if (below.length === 0) return [node];
  return depth < STOP_DEPTH ? below.flatMap((one) => leafNodesOf(one, depth + 1)) : [];
}

const leavesOf = (node: unknown): Element[] =>
  leafNodesOf(node)
    .map(elementOf)
    .filter((element) => element !== null);

// A stop is drawn, and the controller can focus it.
function isStop(element: Element): boolean {
  const box = element.getBoundingClientRect();
  return element.isConnected && element.hasAttribute("tabindex") && box.width > 0 && box.height > 0;
}

const isOn = (side: number, one: Element, other: Element): boolean =>
  (one.compareDocumentPosition(other) & side) !== 0 && !one.contains(other) && !other.contains(one);

const apart = (from: number, to: number, start: number, end: number): number =>
  Math.max(0, start - to, from - end);

const inPageOrder = (one: Element, other: Element): number =>
  (one.compareDocumentPosition(other) & 4) !== 0 ? -1 : 1;

const stopsOf = (home: HomeColumn): Element[] => leavesOf(home.navigation.value).filter(isStop);

function nearestTo(element: Element, stops: readonly Element[], above: boolean): Element | null {
  const at = element.getBoundingClientRect();
  const far = (stop: Element): readonly [number, number] => {
    const box = stop.getBoundingClientRect();
    const down = above ? at.top - box.bottom : box.top - at.bottom;
    return [Math.abs(down), apart(at.left, at.left, box.left, box.right)];
  };
  const [nearest] = stops
    .map((stop) => ({ stop, far: far(stop) }))
    .sort((one, other) => one.far[0] - other.far[0] || one.far[1] - other.far[1]);
  return nearest?.stop ?? null;
}

/**
 * The controller's stop nearest to an element of the column, among the ones before it in the page
 * (`above`) or after it (`below`): the least far from its edge, then the least far to its side.
 * Null when there is none.
 * @category Home
 */
export function homeStopNear(
  home: HomeColumn,
  element: Element,
  side: "above" | "below",
): Element | null {
  const above = side === "above";
  const stops = stopsOf(home).filter((stop) => isOn(above ? 2 : 4, element, stop));
  return nearestTo(element, stops, above);
}

export const homeFirstStop = (home: HomeColumn): Element | null =>
  stopsOf(home).sort(inPageOrder)[0] ?? null;

export function homeStopPast(home: HomeColumn, block: Element, from: Element): Element | null {
  const above = isOn(2, from, block);
  const stops = stopsOf(home).filter((stop) => isOn(above ? 2 : 4, block, stop));
  return nearestTo(from, stops, above);
}

export const homeNodeIn = (home: HomeColumn, block: Element): boolean =>
  leafNodesOf(home.navigation.value).some(
    (node) => block.contains(elementOf(node)) && callOf(node, "BHasFocus") === true,
  );
