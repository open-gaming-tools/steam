// Nodes of a caller's own in the column of the client's gamepad Home: at its top, right before or
// right after the recent games, and after its last block. Each place that has a node holds an
// element of the caller's while the Home is on screen, drawn inside the column's gamepad
// navigation, and nothing of the Home is mounted again for it. While another page shows, only the
// main window's moves between pages and its closing are heard. Sections of other copies of the
// package at the same place share it in one order, read from the marks on their elements.
import { offers, quietly } from "./client-reads";
import { type HeldList, routerAgain, routerIn } from "./client-router";
import { type HomeCardSizes, type HomeCards, homeCardsOver } from "./home-cards";
import { type HomeHiding, homeHidingOver } from "./home-hiding";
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

/** Whether a block is hidden, or why it is still in sight though asked for. @since 0.8.0 */
export type HomeBlockState = "shown" | "hidden" | HomeSectionMiss;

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
  /** Tells the listener after an offer or a `hiding` changed: a place was found, or is gone. With
   *  no node drawn the Home is read once at each showing. Answers the remover. */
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
  /** Hides a block of the client's until it is shown again or `stop`; the client has it back as
   *  it was. Move the focus out of it before, with `stopNear`. @since 0.8.0 */
  setHidden(block: keyof HomeBlocks, hidden: boolean): void;
  /** `not-found` also says that another party keeps showing the block. @since 0.8.0 */
  hiding(block: keyof HomeBlocks): HomeBlockState;
  /**
   * The controller's stop nearest to `element`, an element of the column, above or below it: where
   * to move the focus before what holds it is taken away. Null when there is none, and while the
   * Home is not on screen.
   */
  stopNear(element: Element, side: "above" | "below"): Element | null;
  /**
   * The sizes of the cards in the row of the recent games, as they are without the focus. Null with
   * another page on screen, with the row hidden, with no two portrait cards side by side, and until
   * the wide card is first without the focus. While nobody listens to them each ask reads the row;
   * otherwise it answers from memory.
   * @since 0.8.0
   */
  cardSizes(): HomeCardSizes | null;
  /**
   * Tells the listener of changes: all the sizes when they become known or one changes by half a
   * pixel or more, and null when they are no longer known. Sizes `cardSizes` already gave are not
   * told again, so ask it for the ones to start from. Cards that take another size while the row
   * keeps its own are told at the Home's next showing. Answers the remover.
   * @since 0.8.0
   */
  subscribeCardSizes(listener: (sizes: HomeCardSizes | null) => void): () => void;
  /** Takes every node away, gives the client's blocks back and stops hearing the client. */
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
  readonly deep: boolean;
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
  readonly cards: HomeCards;
  readonly hiding: HomeHiding;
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
const HOME_BLOCKS = ["recents", "tabs"] as const;

const inUse = (s: State): boolean =>
  s.wanted.size > 0 || s.listeners.size > 0 || s.cards.heard() || s.hiding.isAsked();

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

function answerAll(s: State, offer: HomeSectionMiss): void {
  for (const place of HOME_PLACES) s.offers.set(place, offer);
}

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
  s.cards.rest();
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
  if (s.hiding.nextLook() !== undefined) schedule(s);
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

const isHeard = (s: State, nodes: readonly Node[], deep: boolean, sized?: Element | null) =>
  s.heard?.deep === deep &&
  s.heard?.sized === sized &&
  s.heard?.nodes.length === nodes.length &&
  nodes.every((node, at) => node === s.heard?.nodes[at]);

function hear(s: State, nodes: readonly Node[], deep: boolean, sized?: Element | null): void {
  if (isHeard(s, nodes, deep, sized)) return;
  unhear(s);
  const view = nodes[0]?.ownerDocument?.defaultView;
  if (!view) return;
  const changes = changesUnder(s, nodes, view, deep);
  const sizes = sizeOf(s, sized, view);
  const stop = () => {
    changes.disconnect();
    sizes?.disconnect();
  };
  s.heard = { nodes, deep, sized, take: () => changes.takeRecords(), stop };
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

function answerPlaces(s: State, points: ReadonlyMap<HomePlace, SectionPoint>): void {
  const gone = points.size < HOME_PLACES.length && lasted(s, "place", PLACE_WITHIN);
  for (const place of HOME_PLACES) {
    if (points.has(place)) s.offers.set(place, true);
    else if (gone) s.offers.set(place, "not-found");
  }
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
  s.offers.set(place, "not-found");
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

// The client's changes are followed only while a node is there to keep in its place, or the row
// whose cards are followed is not there.
function followHome(s: State, home: HomeColumn): void {
  const { recents, tabs } = homeBlocksOf(home.column);
  const isRowMissing = s.cards.heard() && recents === null;
  if (s.wanted.size === 0 && !isRowMissing && !s.hiding.isAsked()) {
    unhear(s);
    return;
  }
  // The tabs' block takes no room whether it shows or not, but what it holds does.
  const isBlockAwaited = HOME_BLOCKS.some((block) => s.hiding.state(block) === "pending");
  hear(s, followed(s, home), isBlockAwaited, tabs?.firstElementChild);
  if (s.wanted.size > 0) orderStops(home);
}

function followCards(s: State, home: HomeColumn): void {
  if (s.cards.heard()) s.cards.follow(homeBlocksOf(home.column).recents);
  else s.cards.follow(null);
}

const isAwaitingPlace = (s: State): boolean =>
  s.since.place !== undefined && !lasted(s, "place", PLACE_WITHIN);

// Looks again once a missing block has had its time, or a pushed section its calm.
function lookAgain(s: State): void {
  const calm = firstCalm(Array.from(s.pushes.values()));
  const due = [isAwaitingPlace(s) ? PLACE_WITHIN : undefined, calm, s.hiding.nextLook()];
  const ms = Math.min(...due.map((one) => one ?? Number.POSITIVE_INFINITY));
  if (Number.isFinite(ms)) again(s, ms);
}

const answersOf = (s: State): string =>
  [
    ...HOME_PLACES.map((place) => s.offers.get(place)),
    ...HOME_BLOCKS.map((block) => s.hiding.state(block)),
  ].join();

const isDrawing = (s: State): boolean =>
  Array.from(s.placed.values()).some(({ element }) => element.firstChild === null);

function placeAll(s: State, home: HomeColumn): void {
  notePushes(s.heard?.take() ?? [], Array.from(s.placed.values()));
  const points = readPlaces(s, home);
  answerPlaces(s, points);
  for (const place of HOME_PLACES) settlePlace(s, place, points.get(place));
  // Taken here, the placing itself is never told as another party's.
  const own = s.heard?.take() ?? [];
  if (hasClientChange(s, own)) schedule(s);
}

function settleHome(s: State, home: HomeColumn): void {
  placeAll(s, home);
  const before = s.hiding.state("tabs");
  s.hiding.apply(home, isDrawing(s));
  if (s.hiding.state("tabs") !== before) placeAll(s, home);
  s.hiding.keepFocusOut(home);
  lookAgain(s);
}

function shown(s: State, home: HomeColumn): void {
  if (s.home?.column !== home.column) close(s);
  s.home = home;
  s.since.home = undefined;
  s.since.left = undefined;
  const before = answersOf(s);
  settleHome(s, home);
  followHome(s, home);
  followCards(s, home);
  if (answersOf(s) !== before) tell(s);
}

// The Home is the page and its column is not there yet.
function awaited(s: State): void {
  close(s);
  s.hiding.rest();
  s.cards.follow(null);
  if (lasted(s, "home", HOME_WITHIN)) {
    const before = answersOf(s);
    s.hiding.giveUp();
    answerAll(s, "unsupported");
    if (answersOf(s) !== before) tell(s);
    return;
  }
  const page = s.view?.window.document.body;
  if (page) hear(s, [page], true);
  again(s, FIND_EVERY);
}

// Another page shows. The nodes stay for a moment, while the client fades the Home away.
function left(s: State): void {
  s.since.home = undefined;
  s.cards.follow(null);
  const leaving = s.home?.column.isConnected === true && !lasted(s, "left", LEFT_WITHIN);
  if (leaving) {
    again(s, LEFT_WITHIN);
    return;
  }
  close(s);
  s.hiding.rest();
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
    s.hiding.rest();
    s.cards.follow(null);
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
  if (s.stopped) s.hiding.stop();
  s.cards.follow(null);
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
  if (hearWindow(s)) {
    follow(s);
    return;
  }
  s.cards.follow(null);
  again(s, WINDOW_EVERY);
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

const openHome = (s: State): HomeColumn | null => (windowNow(s) ? homeNow(s) : null);

// The sizes known, read now when nobody has them followed.
function cardSizesOf(s: State): HomeCardSizes | null {
  if (!s.stopped && !s.cards.heard())
    quietly(() => {
      const home = openHome(s);
      s.cards.read(home && homeBlocksOf(home.column).recents);
    });
  return s.cards.sizes();
}

// What an ask left known goes with the Home it was read in.
function forgetGone(s: State): void {
  if (s.cards.heard() || s.cards.sizes() === null) return;
  quietly(() => {
    if (!openHome(s)) s.cards.follow(null);
  });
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
    cards: homeCardsOver({ after: deps.after, changed: () => schedule(s) }),
    hiding: homeHidingOver({ now: deps.now, changed: () => schedule(s) }),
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
    setHidden(block: keyof HomeBlocks, hidden: boolean) {
      if (!s.stopped && s.hiding.set(block, hidden)) schedule(s);
    },
    hiding: (block: keyof HomeBlocks) => s.hiding.state(block),
    stopNear(element: Element, side: "above" | "below") {
      const home = homeNow(s);
      return home && homeStopNear(home, element, side);
    },
    cardSizes: () => cardSizesOf(s),
    subscribeCardSizes(listener: (sizes: HomeCardSizes | null) => void) {
      forgetGone(s);
      const leave = s.cards.subscribe(listener);
      schedule(s);
      return () => {
        leave();
        schedule(s);
      };
    },
    stop() {
      s.stopped = true;
      s.cards.stop();
      s.listeners.clear();
      s.wanted.clear();
      rest(s);
    },
  });
}
