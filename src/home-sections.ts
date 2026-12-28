// Nodes of a caller's own in the column of the client's gamepad Home: at its top, right before or
// right after the recent games, and after its last block. Each place that has a node holds an
// element of the caller's while the Home is on screen, drawn inside the column's gamepad
// navigation, and nothing of the Home is mounted again for it. While another page shows, only the
// main window's moves between pages and its closing are heard. Sections of other copies of the
// package at the same place share it in one order, read from the marks on their elements.
import { offers, quietly } from "./client-reads";
import { type HeldList, routerAgain, routerIn } from "./client-router";
import {
  HOME_PATH,
  HOME_PLACES,
  HOME_SECTION_MARK,
  type HomeBlocks,
  type HomeColumn,
  type HomePlace,
  homeBlocksOf,
  homeAgain,
  homeColumnIn,
  homePointOf,
  homeStopNear,
  orderStops,
} from "./home-column";
import type { MainWindow } from "./main-window";
import {
  type PlacedSection,
  type Pushes,
  type SectionPoint,
  type SectionRank,
  dropSection,
  finiteOr0,
  firstCalm,
  isClientChange,
  madeSection,
  mayGo,
  newArrival,
  noPushes,
  notePushes,
  putSection,
} from "./section-elements";

/**
 * Why a place of the Home takes no node now: `pending`, the Home has not been on screen since the
 * sections were made, or is still being drawn; `unsupported`, the Home is on screen and its column
 * was not found in it, or the React given makes no elements; `not-found`, the column is there and
 * the recent games are not, so nothing says where the places beside them are, or another party
 * keeps taking what is drawn at the place out of the page.
 * @since 0.7.0
 */
export type HomeSectionMiss = "pending" | "unsupported" | "not-found";

/**
 * How a node takes its turn among the other sections at its place.
 * @since 0.7.0
 */
export interface HomeSectionOptions {
  /**
   * Where the node goes among the sections at the same place, from any plugin: a lower order
   * first, then the earlier drawn. Left out, or not a finite number, it counts as 0.
   */
  readonly order?: number;
}

/**
 * Places nodes in the column of the client's gamepad Home.
 * @since 0.7.0
 */
export interface HomeSections {
  /**
   * Whether the place takes a node, or why not. The answer stays as the Home last gave it while
   * another page shows.
   */
  offer(place: HomePlace): true | HomeSectionMiss;
  /** Tells the listener after an offer changed: a place was found, or is gone. With no node drawn
   *  the Home is read once at each showing. Answers the remover. */
  subscribe(listener: () => void): () => void;
  /**
   * Draws `node` at the place while the Home is on screen, inside its gamepad navigation and
   * mounted anew each time the Home is; null takes it away. Another node replaces it in place and
   * keeps its turn among the sections at the same place. A node drawn at a place that is gone is
   * kept, and shows once the place is back.
   */
  draw(place: HomePlace, node: unknown, options?: HomeSectionOptions): void;
  /** The client's own blocks in the column, both null while the Home is not on screen. */
  blocks(): HomeBlocks;
  /**
   * The controller's stop nearest to `element`, an element of the column, above or below it: where
   * to move the focus before what holds it is taken away. Null when there is none, and while the
   * Home is not on screen.
   */
  stopNear(element: Element, side: "above" | "below"): Element | null;
  /** Takes every node away and stops hearing the client. */
  stop(): void;
}

/**
 * What placing nodes in the Home needs.
 * @category Home
 */
export interface HomeSectionsDeps {
  /** The client's React: its `createElement` provides the column's navigation. */
  readonly react: unknown;
  /** Makes a React root of the client's in an element, with `render` and `unmount`. */
  readonly root: (element: Element) => unknown;
  /** The document whose React roots hold the client's router. */
  readonly document: Document | null;
  /** The client's main window. */
  readonly main: Pick<MainWindow, "view" | "path" | "subscribe">;
  /** Calls a task once `ms` milliseconds have passed; answers the call that cancels it. */
  readonly after: (ms: number, task: () => void) => () => void;
  /** A clock in milliseconds. */
  readonly now: () => number;
}

interface Wanted extends SectionRank {
  readonly node: unknown;
}

type View = NonNullable<Document["defaultView"]>;

// The client's changes heard now, and the nodes they are heard on.
interface Heard {
  readonly nodes: readonly Node[];
  readonly sized?: Element | null;
  /** The changes not told yet. */
  readonly take: () => readonly MutationRecord[];
  readonly stop: () => void;
}

interface State {
  readonly deps: HomeSectionsDeps;
  readonly wanted: Map<HomePlace, Wanted>;
  readonly placed: Map<HomePlace, PlacedSection>;
  // What other parties did to the section at each place, while the Home shows.
  readonly pushes: Map<HomePlace, Pushes>;
  readonly offers: Map<HomePlace, true | HomeSectionMiss>;
  readonly listeners: Set<() => void>;
  router: HeldList | null;
  lastFind: number;
  home: HomeColumn | null;
  // Since when the Home is awaited, a place is missing from it, and it is being left.
  readonly since: { home?: number; place?: number; left?: number };
  view?: { readonly window: Window; readonly unheard: () => void };
  // The page of the window that closed last, which the client may hold a while longer.
  closed?: Document;
  heard?: Heard;
  timer?: () => void;
  queued: boolean;
  stopped: boolean;
}

// The router, or a main window the client does not have yet, asked for again.
const FIND_EVERY = 1_000;
const WINDOW_EVERY = 2_000;
// How long the client has to draw the Home, a block of it, and the page that comes after it.
const HOME_WITHIN = 60_000;
const PLACE_WITHIN = 1_000;
const LEFT_WITHIN = 1_000;

const inUse = (s: State): boolean => s.wanted.size > 0 || s.listeners.size > 0;

function again(s: State, ms: number): void {
  s.timer?.();
  s.timer = s.deps.after(ms, () => {
    s.timer = undefined;
    sync(s);
  });
}

function schedule(s: State): void {
  if (s.queued || s.stopped) return;
  s.queued = true;
  queueMicrotask(() => {
    s.queued = false;
    sync(s);
  });
}

// Whether something has lasted longer than it may; the first ask starts the count.
function lasted(s: State, what: keyof State["since"], ms: number): boolean {
  const since = (s.since[what] ??= s.deps.now());
  return s.deps.now() - since >= ms;
}

function answer(s: State, place: HomePlace, offer: true | HomeSectionMiss): boolean {
  const changed = s.offers.get(place) !== offer;
  s.offers.set(place, offer);
  return changed;
}

const answerAll = (s: State, offer: HomeSectionMiss): boolean =>
  HOME_PLACES.map((place) => answer(s, place, offer)).includes(true);

function tell(s: State): void {
  for (const listener of Array.from(s.listeners)) quietly(listener);
}

function drop(s: State, place: HomePlace): void {
  const at = s.placed.get(place);
  s.placed.delete(place);
  if (at) dropSection(at);
}

function unhear(s: State): void {
  s.heard?.stop();
  s.heard = undefined;
}

function close(s: State): void {
  for (const place of HOME_PLACES) drop(s, place);
  unhear(s);
  s.pushes.clear();
  s.home = null;
  s.since.place = undefined;
  s.since.left = undefined;
}

function hasClientChange(s: State, records: readonly MutationRecord[]): boolean {
  const placed = Array.from(s.placed.values());
  return records.some((record) => isClientChange(record, HOME_SECTION_MARK, placed));
}

// The client drew something anew, another party moved a section, or a section's own content was
// drawn and has its stops now.
function changed(s: State, records: readonly MutationRecord[]): void {
  const placed = Array.from(s.placed.values());
  if (s.home && records.some(({ target }) => placed.some((at) => at.element === target)))
    orderStops(s.home);
  const pushed = notePushes(records, placed);
  if (pushed || hasClientChange(s, records)) schedule(s);
}

// The client's changes under each of the nodes or, with `deep`, anywhere below them.
function changesUnder(s: State, nodes: readonly Node[], view: View, deep: boolean) {
  const changes = new view.MutationObserver((records) => changed(s, records));
  for (const node of nodes) changes.observe(node, { childList: true, subtree: deep });
  return changes;
}

function sizeOf(s: State, element: Element | null | undefined, view: View) {
  const Sizes = view.ResizeObserver;
  if (!element || typeof Sizes !== "function") return undefined;
  const sizes = new Sizes(() => schedule(s));
  sizes.observe(element);
  return sizes;
}

const isHeard = (s: State, nodes: readonly Node[], sized?: Element | null): boolean =>
  s.heard?.sized === sized &&
  s.heard?.nodes.length === nodes.length &&
  nodes.every((node, at) => node === s.heard?.nodes[at]);

function hear(s: State, nodes: readonly Node[], deep: boolean, sized?: Element | null): void {
  if (isHeard(s, nodes, sized)) return;
  unhear(s);
  const view = nodes[0]?.ownerDocument?.defaultView;
  if (!view) return;
  const changes = changesUnder(s, nodes, view, deep);
  const sizes = sizeOf(s, sized, view);
  const stop = () => {
    changes.disconnect();
    sizes?.disconnect();
  };
  s.heard = { nodes, sized, take: () => changes.takeRecords(), stop };
}

function routerNow(s: State): HeldList | null {
  const kept = s.router && routerAgain(s.router);
  if (kept) return (s.router = kept);
  if (s.deps.now() - s.lastFind < FIND_EVERY) return null;
  s.lastFind = s.deps.now();
  return (s.router = routerIn({ document: s.deps.document, main: s.deps.main.view()?.document }));
}

const atHome = (s: State): boolean => s.deps.main.path() === HOME_PATH;

// The column on screen, read again with its navigation: the client may give the same element
// another node. The client keeps the Home a while after another page shows, so the page says
// whether it is the one on screen.
function homeNow(s: State): HomeColumn | null {
  if (!atHome(s)) return null;
  const kept = s.home && homeAgain(s.home.column);
  if (kept) return kept;
  const router = routerNow(s);
  return router && homeColumnIn(router);
}

// A place with no point keeps its answer for a moment, since the client may be drawing the block
// it lies beside.
function readPlaces(s: State, home: HomeColumn): Map<HomePlace, SectionPoint> {
  const points = new Map<HomePlace, SectionPoint>();
  for (const place of HOME_PLACES) {
    const point = homePointOf(home, place);
    if (point) points.set(place, point);
  }
  if (points.size === HOME_PLACES.length) s.since.place = undefined;
  return points;
}

function answerPlaces(s: State, points: ReadonlyMap<HomePlace, SectionPoint>): boolean {
  const gone = points.size < HOME_PLACES.length && lasted(s, "place", PLACE_WITHIN);
  return HOME_PLACES.map((place) => {
    if (points.has(place)) return answer(s, place, true);
    return gone && answer(s, place, "not-found");
  }).includes(true);
}

function put(s: State, place: HomePlace, point: SectionPoint, wanted: Wanted): void {
  const page = point.holder.ownerDocument;
  const pushes = s.pushes.get(place) ?? noPushes();
  s.pushes.set(place, pushes);
  const at =
    s.placed.get(place) ?? madeSection(page, HOME_SECTION_MARK, place, s.deps.root, pushes);
  if (!at) return;
  s.placed.set(place, at);
  putSection(at, point, wanted, s.deps.react);
}

// Another party keeps the section at a place out of the page: nothing is drawn for it, and the
// place is not there to offer, until the calm.
const isOut = (s: State, place: HomePlace): boolean =>
  s.pushes.get(place)?.waits === true && !s.placed.get(place)?.element.isConnected;

function goTo(s: State, place: HomePlace, point: SectionPoint, wanted: Wanted): void {
  const pushes = s.pushes.get(place);
  if (!pushes || !isOut(s, place) || mayGo(pushes)) put(s, place, point, wanted);
  if (!isOut(s, place)) return;
  drop(s, place);
  answer(s, place, "not-found");
}

function settlePlace(s: State, place: HomePlace, point: SectionPoint | undefined): void {
  const wanted = s.wanted.get(place);
  if (wanted && point) {
    goTo(s, place, point, wanted);
    return;
  }
  if (!wanted) s.pushes.delete(place);
  if (!wanted || s.offers.get(place) !== true) drop(s, place);
}

// The sections, the column, the block the last place lies in and every element above the column:
// what changes when a section is drawn, or when the client draws a block or the Home itself anew.
function followed(s: State, home: HomeColumn): Node[] {
  const nodes: Node[] = Array.from(s.placed.values(), (at) => at.element);
  nodes.push(home.column);
  const { tabs } = homeBlocksOf(home.column);
  if (tabs) nodes.push(tabs);
  for (let up = home.column.parentElement; up; up = up.parentElement) nodes.push(up);
  return nodes;
}

// The client's changes are followed only while a node is there to keep in its place.
function followHome(s: State, home: HomeColumn): void {
  if (s.wanted.size === 0) {
    unhear(s);
    return;
  }
  // The tabs' block takes no room whether it shows or not, but what it holds does.
  hear(s, followed(s, home), false, homeBlocksOf(home.column).tabs?.firstElementChild);
  orderStops(home);
}

const isAwaitingPlace = (s: State): boolean =>
  s.since.place !== undefined && !lasted(s, "place", PLACE_WITHIN);

// Looks again once a missing block has had its time, or a pushed section its calm.
function lookAgain(s: State): void {
  const calm = firstCalm(Array.from(s.pushes.values()));
  const waits = [isAwaitingPlace(s) ? PLACE_WITHIN : undefined, calm];
  const ms = Math.min(...waits.map((one) => one ?? Number.POSITIVE_INFINITY));
  if (Number.isFinite(ms)) again(s, ms);
}

const offersOf = (s: State): string => HOME_PLACES.map((place) => s.offers.get(place)).join();

// Reads the places of the Home again and answers whether an offer changed.
function placeAll(s: State, home: HomeColumn): boolean {
  const before = offersOf(s);
  notePushes(s.heard?.take() ?? [], Array.from(s.placed.values()));
  const points = readPlaces(s, home);
  answerPlaces(s, points);
  for (const place of HOME_PLACES) settlePlace(s, place, points.get(place));
  // Taken here, the placing itself is never told as another party's.
  const own = s.heard?.take() ?? [];
  if (hasClientChange(s, own)) schedule(s);
  lookAgain(s);
  return offersOf(s) !== before;
}

function shown(s: State, home: HomeColumn): void {
  if (s.home?.column !== home.column) close(s);
  s.home = home;
  s.since.home = undefined;
  s.since.left = undefined;
  const offered = placeAll(s, home);
  followHome(s, home);
  if (offered) tell(s);
}

// The Home is the page and its column is not there yet.
function awaited(s: State): void {
  close(s);
  if (lasted(s, "home", HOME_WITHIN)) {
    if (answerAll(s, "unsupported")) tell(s);
    return;
  }
  const page = s.view?.window.document.body;
  if (page) hear(s, [page], true);
  again(s, FIND_EVERY);
}

// Another page shows. The nodes stay for a moment, while the client fades the Home away.
function left(s: State): void {
  s.since.home = undefined;
  const leaving = s.home?.column.isConnected === true && !lasted(s, "left", LEFT_WITHIN);
  if (leaving) again(s, LEFT_WITHIN);
  else close(s);
}

function unhearWindow(s: State): void {
  s.view?.unheard();
  s.view = undefined;
}

// A window that shows no page yet has no moves to hear, and one that closed has none to come:
// both count as none.
function windowNow(s: State): Window | undefined {
  const window = s.deps.main.path() === undefined ? undefined : s.deps.main.view();
  return window && !window.closed && window.document !== s.closed ? window : undefined;
}

function hearWindow(s: State): boolean {
  const window = windowNow(s);
  if (s.view?.window === window) return window !== undefined;
  close(s);
  unhearWindow(s);
  if (!window) return false;
  s.closed = undefined;
  const heard = () => schedule(s);
  const page = window.document;
  const gone = () => {
    s.closed = page;
    s.router = null;
    unhearWindow(s);
    close(s);
    again(s, WINDOW_EVERY);
  };
  const unmoved = s.deps.main.subscribe(heard);
  window.addEventListener("pagehide", gone);
  const unheard = () => {
    unmoved();
    window.removeEventListener("pagehide", gone);
  };
  s.view = { window, unheard };
  return true;
}

function rest(s: State): void {
  close(s);
  unhearWindow(s);
  s.timer?.();
  s.timer = undefined;
  s.since.home = undefined;
}

function follow(s: State): void {
  const home = homeNow(s);
  if (home) shown(s, home);
  else if (atHome(s)) awaited(s);
  else left(s);
}

function settle(s: State): void {
  s.timer?.();
  s.timer = undefined;
  if (hearWindow(s)) follow(s);
  else again(s, WINDOW_EVERY);
}

function sync(s: State): void {
  if (s.stopped || !inUse(s)) rest(s);
  else quietly(() => settle(s));
}

// An ask while nothing is followed reads the Home then.
function glance(s: State): void {
  const home = homeNow(s);
  if (home) {
    s.since.home = undefined;
    answerPlaces(s, readPlaces(s, home));
  } else if (atHome(s) && lasted(s, "home", HOME_WITHIN)) answerAll(s, "unsupported");
}

function offerOf(s: State, place: HomePlace): true | HomeSectionMiss {
  if (!s.stopped && !inUse(s)) quietly(() => glance(s));
  return s.offers.get(place) ?? "pending";
}

const NO_BLOCKS: HomeBlocks = Object.freeze({ recents: null, tabs: null });

/**
 * The sections of the client's Home, over the calls given rather than the global ones.
 * @category Home
 */
export function homeSectionsOver(deps: HomeSectionsDeps): HomeSections {
  const s: State = {
    deps,
    wanted: new Map(),
    placed: new Map(),
    pushes: new Map(),
    offers: new Map(),
    listeners: new Set(),
    router: null,
    lastFind: Number.NEGATIVE_INFINITY,
    home: null,
    since: {},
    queued: false,
    stopped: false,
  };
  if (!offers(deps.react, "createElement")) {
    answerAll(s, "unsupported");
    s.stopped = true;
  }
  return Object.freeze({
    offer: (place: HomePlace) => offerOf(s, place),
    subscribe(listener: () => void) {
      s.listeners.add(listener);
      schedule(s);
      return () => {
        s.listeners.delete(listener);
        schedule(s);
      };
    },
    draw(place: HomePlace, node: unknown, options?: HomeSectionOptions) {
      const arrival = s.wanted.get(place)?.arrival ?? newArrival();
      if (node === null || node === undefined) s.wanted.delete(place);
      else s.wanted.set(place, { node, order: finiteOr0(options?.order), arrival });
      schedule(s);
    },
    blocks() {
      const home = homeNow(s);
      return home ? homeBlocksOf(home.column) : NO_BLOCKS;
    },
    stopNear(element: Element, side: "above" | "below") {
      const home = homeNow(s);
      return home && homeStopNear(home, element, side);
    },
    stop() {
      s.stopped = true;
      s.listeners.clear();
      s.wanted.clear();
      rest(s);
    },
  });
}
