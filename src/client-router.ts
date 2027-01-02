// The client's router in its main tree, and the record above it that keeps the client's content
// mounted. The router is the record whose props hold the list of the client's routes: an array of
// elements, each naming in its props the path it answers to. An entry of the caller's goes into
// that list, or into the list the record above draws, and the record is asked to render again.
// While only that record renders, React gives it the props it already had, so it reads the list
// with the entry in it; once a record above it renders, the list is made anew without the entry,
// and the keeper puts the entry back. Copies of the package tell their entries apart by the marks
// in the entries' props.
import { memberOf, quietly } from "./client-reads";
import { isDocumentLike, isElement } from "./inspect";
import { propsOf } from "./mounted";
import { type RecordLike, asRecord, committedRoot } from "./quick-access";
import { committedLine, firstHostNode, hookStates, rootContainersOf, walk } from "./tree";

/**
 * The most records read below the roots while the router is looked for.
 * @category Client pages
 */
export const ROUTER_RECORDS_LIMIT = 40_000;

/**
 * The fewest routes a list holds to be taken for the client's router.
 * @category Client pages
 */
export const ROUTES_MIN = 3;

// How many records below a record are read for its first element, how far up from the router the
// mount root is looked for, and how deep below a record its list may be drawn.
const HOST_LIMIT = 2_000;
const ANCESTOR_DEPTH = 256;
const DRAW_DEPTH = 3;
const DRAW_SCAN = 64;

/**
 * A list a committed record holds as its props' children, with the call that renders it again.
 * @category Client pages
 */
export interface HeldList {
  /** The committed record whose props hold the list. */
  readonly record: object;
  /** The list itself: the props' own array, which the record reads when it renders again. */
  readonly list: unknown[];
  /** Asks the record to render again with the props it has. */
  readonly again: () => void;
}

/**
 * Where an element sits: the array that holds it, the list itself or one right inside it.
 * @category Client pages
 */
export interface Slot {
  /** The array that holds the element. */
  readonly items: unknown[];
  /** The element's index in that array. */
  readonly at: number;
  /** The element. */
  readonly element: unknown;
}

const isGap = (item: unknown): boolean =>
  item === null || item === undefined || typeof item === "boolean";

/**
 * The paths a route element answers to: its `path` prop, one text or a list of them, each starting
 * with `/`.
 * @category Client pages
 */
export function pathsOf(element: unknown): string[] {
  const path = memberOf(memberOf(element, "props"), "path");
  const all: unknown[] = Array.isArray(path) ? path : [path];
  return all.filter((one): one is string => typeof one === "string" && one.startsWith("/"));
}

function slotIn(items: unknown[], at: number, slots: Slot[]): boolean {
  const item = items[at];
  if (isGap(item)) return true;
  if (!isElement(item)) return false;
  slots.push({ items, at, element: item });
  return true;
}

const innerSlots = (items: unknown[], slots: Slot[]): boolean =>
  items.every((_, at) => slotIn(items, at, slots));

/**
 * The elements of a list and of the lists right inside it, each with where it sits; null when the
 * list holds anything but elements, lists of them and the gaps a condition leaves.
 * @category Client pages
 */
export function slotsOf(list: unknown): Slot[] | null {
  if (!Array.isArray(list)) return null;
  const slots: Slot[] = [];
  const whole = list.every((item, at) =>
    Array.isArray(item) ? innerSlots(item, slots) : slotIn(list, at, slots),
  );
  return whole ? slots : null;
}

/**
 * How many routes a list holds; 0 for a value that is no list of elements.
 * @category Client pages
 */
export const routeCountOf = (list: unknown): number =>
  (slotsOf(list) ?? []).filter((slot) => pathsOf(slot.element).length > 0).length;

function takeOutAt(items: unknown[], at: number, drop: (element: unknown) => boolean): boolean {
  const item = items[at];
  if (Array.isArray(item)) return takeOutWhere(item, drop);
  if (!isElement(item) || !drop(item)) return false;
  items.splice(at, 1);
  return true;
}

/**
 * Takes the elements `drop` names out of a list and the lists right inside it; answers whether
 * any was there.
 * @category Client pages
 */
export function takeOutWhere(list: unknown[], drop: (element: unknown) => boolean): boolean {
  let changed = false;
  for (let at = list.length - 1; at >= 0; at--) if (takeOutAt(list, at, drop)) changed = true;
  return changed;
}

function classAgain(instance: unknown): (() => void) | null {
  const forceUpdate = memberOf(instance, "forceUpdate");
  if (typeof forceUpdate !== "function" || typeof memberOf(instance, "render") !== "function")
    return null;
  return () => quietly(() => forceUpdate.call(instance));
}

// The record's subscription to one of the client's stores: React renders the record again once
// told of a change whose version differs from the one it last read.
function storeAgain(record: unknown): (() => void) | null {
  const subscription = hookStates(record)
    .map((state) => memberOf(state, "current"))
    .find((held) => typeof memberOf(held, "onStoreChange") === "function");
  if (!subscription || typeof memberOf(subscription, "stateVersion") !== "symbol") return null;
  const held = subscription as { stateVersion: symbol; onStoreChange: () => void };
  return () =>
    quietly(() => {
      held.stateVersion = Symbol();
      held.onStoreChange();
    });
}

/**
 * The call that renders a record again on its own: a class instance's `forceUpdate`, or the
 * subscription a component keeps to one of the client's stores; null for a record that has
 * neither.
 * @category Client pages
 */
export const againOf = (record: unknown): (() => void) | null =>
  classAgain(asRecord(record)?.stateNode) ?? storeAgain(record);

function heldAt(
  record: RecordLike | null,
  fits: (list: unknown[], record: RecordLike) => boolean,
): HeldList | null {
  const list = record ? propsOf(record)?.children : undefined;
  if (!record || !Array.isArray(list) || Object.isFrozen(list) || !fits(list, record)) return null;
  const again = againOf(record);
  return again ? { record, list, again } : null;
}

const holdsRoutes = (list: unknown[]): boolean => routeCountOf(list) >= ROUTES_MIN;

/**
 * The router at a record: the committed record of its pair, when its props hold a list of at
 * least {@link ROUTES_MIN} routes that can be written and it renders again on its own.
 * @category Client pages
 */
export function routerAt(record: unknown): HeldList | null {
  if (!holdsRoutes(asList(propsOf(record)?.children))) return null;
  return heldAt(committedRoot(record), holdsRoutes);
}

const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * Where the router is looked for: the document whose roots are read, and the main window's
 * document, whose routers rank first.
 * @category Client pages
 */
export interface RouterSearch {
  /** The document whose React roots are read. */
  readonly document: Document | null;
  /** The main window's document; undefined when the client holds no main window. */
  readonly main: Document | undefined;
}

const drawsIn = (held: HeldList, main: Document | undefined): boolean =>
  main !== undefined && firstHostNode(held.record, HOST_LIMIT)?.ownerDocument === main;

const rankOf = (held: HeldList, main: Document | undefined): number =>
  routeCountOf(held.list) + (drawsIn(held, main) ? ROUTER_RECORDS_LIMIT : 0);

interface Best {
  held: HeldList | null;
  rank: number;
}

function consider(best: Best, record: unknown, main: Document | undefined): void {
  const held = routerAt(record);
  if (!held) return;
  const rank = rankOf(held, main);
  if (rank > best.rank) Object.assign(best, { held, rank });
}

/**
 * The client's router: of the records below the document's roots, the one drawn in the main
 * window whose list holds the most routes, or the one with the most routes anywhere when none is
 * drawn there. Reads at most {@link ROUTER_RECORDS_LIMIT} records.
 * @category Client pages
 */
export function routerIn(search: RouterSearch): HeldList | null {
  if (!search.document) return null;
  const best: Best = { held: null, rank: -1 };
  const visit = (record: unknown) => void consider(best, record, search.main);
  let left = ROUTER_RECORDS_LIMIT;
  for (const root of rootContainersOf(search.document)) {
    left -= walk(root.record, visit, left);
    if (left <= 0) break;
  }
  return best.held;
}

/**
 * The router held before, read again at its record: its list now, which the client may have made
 * anew; null once the record left the committed tree or holds no routes.
 * @category Client pages
 */
export const routerAgain = (held: HeldList): HeldList | null => routerAt(held.record);

function childrenOf(record: unknown): RecordLike[] {
  const children: RecordLike[] = [];
  let child = asRecord(asRecord(record)?.child);
  for (; child && children.length < DRAW_SCAN; child = asRecord(child.sibling))
    children.push(child);
  return children;
}

const sameAs = (child: RecordLike | undefined, element: unknown): boolean =>
  child !== undefined &&
  memberOf(child, "elementType") === memberOf(element, "type") &&
  (memberOf(child, "key") ?? null) === (memberOf(element, "key") ?? null);

// The records right below the record are the list's elements, in their order.
function drawsDirectly(record: RecordLike, list: unknown[]): boolean {
  const elements = list.filter((item) => !isGap(item));
  const children = childrenOf(record);
  return elements.length > 0 && elements.every((element, at) => sameAs(children[at], element));
}

// A record a few levels below holds the same list as its own children, as an element the record
// draws around its children does.
function drawsBelow(record: RecordLike, list: unknown[]): boolean {
  let level = childrenOf(record);
  for (let depth = 0; depth < DRAW_DEPTH && level.length > 0; depth++) {
    if (level.some((below) => propsOf(below)?.children === list)) return true;
    level = level.flatMap(childrenOf).slice(0, DRAW_SCAN);
  }
  return false;
}

const holdsElements = (list: unknown[]): boolean =>
  list.every((item) => isGap(item) || isElement(item));

const drawsList = (list: unknown[], record: RecordLike): boolean =>
  holdsElements(list) && (drawsDirectly(record, list) || drawsBelow(record, list));

/**
 * The mount root at a record: the committed record of its pair, when its props hold a list of
 * elements that can be written, it draws that list as its children and it renders again on its own.
 * @category Client mounts
 */
export const mountRootAt = (record: unknown): HeldList | null =>
  heldAt(committedRoot(record), drawsList);

/**
 * The mount roots above the router, the farthest first.
 * @category Client mounts
 */
export function mountRootsAbove(router: HeldList): HeldList[] {
  const found: HeldList[] = [];
  for (const record of committedLine(router.record).slice(1, ANCESTOR_DEPTH + 1)) {
    const root = heldAt(record, drawsList);
    if (root) found.unshift(root);
  }
  return found;
}

/**
 * The mount root farthest above the router, which holds a mount until the client makes its list
 * anew.
 * @category Client mounts
 */
export const mountRootAbove = (router: HeldList): HeldList | null =>
  mountRootsAbove(router)[0] ?? null;

/**
 * The mount root held before, read again at its record. Its list need not be drawn yet, since an
 * entry just put in it is drawn only once the record renders again.
 * @category Client mounts
 */
export const mountRootAgain = (held: HeldList): HeldList | null =>
  heldAt(committedRoot(held.record), holdsElements);

/**
 * The document an object holds as its `document`, as the client's window does; undefined when it
 * holds none.
 * @category Client pages
 */
export function documentIn(global: object): Document | undefined {
  const held = memberOf(global, "document");
  return isDocumentLike(held) ? held : undefined;
}

/**
 * When an entry was made, as a rank among the entries of every copy: the wall clock, then a
 * number each copy draws once, then the order of the copy's own entries.
 * @category Client pages
 */
export interface Rank {
  /** The wall clock in milliseconds when the entry was made. */
  readonly at: number;
  /** The number the copy drew, for entries of two copies made at the same moment. */
  readonly tie: number;
  /** The entry's place among the copy's own entries. */
  readonly seq: number;
}

/**
 * Whether one rank comes after the other.
 * @category Client pages
 */
export function ranksAfter(one: Rank, other: Rank): boolean {
  if (one.at !== other.at) return one.at > other.at;
  return one.tie !== other.tie ? one.tie > other.tie : one.seq > other.seq;
}

const isNumber = (value: unknown): value is number => typeof value === "number";

/**
 * A value as a rank, when its three fields are numbers.
 * @category Client pages
 */
export function asRank(value: unknown): Rank | undefined {
  const fields = [memberOf(value, "at"), memberOf(value, "tie"), memberOf(value, "seq")];
  return fields.every(isNumber) ? (value as Rank) : undefined;
}

/**
 * What the keeper of an entry list is made over.
 * @category Client pages
 */
export interface KeeperDeps {
  /** The document whose roots are read, followed too. */
  readonly document: Document | null;
  /** Finds the list anew. */
  readonly find: () => HeldList | null;
  /** Reads the list held before again; null once it is gone. */
  readonly refresh: (held: HeldList) => HeldList | null;
  /**
   * Puts the caller's entries in the list held, takes out the ones taken off, or marks them
   * waiting when no list is held; answers whether the list changed.
   */
  readonly apply: (held: HeldList | null) => boolean;
  /** Whether any entry is wanted or still to be taken out. */
  readonly active: () => boolean;
  /** Calls `changed` after each change in the document's tree; answers the remover. */
  readonly follow: (document: Document, changed: () => void) => () => void;
  /** Tells each time the main window shows another page; answers the remover. */
  readonly moves: (listener: () => void) => () => void;
  /** Calls a task once `ms` milliseconds have passed; answers the call that cancels it. */
  readonly after: (ms: number, task: () => void) => () => void;
  /** Calls a task after the current one. */
  readonly later: (task: () => void) => void;
  /** A clock in milliseconds. */
  readonly now: () => number;
}

/**
 * Keeps the caller's entries in a list of the client's while any is wanted, and puts them back
 * once the client makes the list anew or the list is found again.
 * @category Client pages
 */
export interface Keeper {
  /** The list held now, read again; null while it is not found. */
  held(): HeldList | null;
  /** Settles the entries now. */
  settle(): void;
  /** Settles the entries after the current task, once however often it is asked. */
  soon(): void;
}

const KEEPER_EVERY = 1_000;
const KEEPER_MOST = 5_000;

interface KeeperState {
  readonly deps: KeeperDeps;
  held: HeldList | null;
  lastFind: number;
  queued: boolean;
  readonly followed: Map<Document, () => void>;
  timer: (() => void) | null;
  pause: number;
  stopMoves: (() => void) | null;
}

const documentOf = (held: HeldList): Document | null | undefined =>
  firstHostNode(held.record, HOST_LIMIT)?.ownerDocument;

// A window that closed may leave its records as they were for a while.
const isClosed = (held: HeldList): boolean => documentOf(held)?.defaultView === null;

function heldNow(k: KeeperState): HeldList | null {
  const kept = k.held && k.deps.refresh(k.held);
  if (kept && !isClosed(kept)) return (k.held = kept);
  const lost = k.held !== null;
  k.held = null;
  if (!lost && k.deps.now() - k.lastFind < KEEPER_EVERY) return null;
  k.lastFind = k.deps.now();
  return (k.held = k.deps.find());
}

function unfollow(k: KeeperState, document: Document): void {
  const stop = k.followed.get(document);
  k.followed.delete(document);
  if (stop) quietly(stop);
}

// A window that closes tells nothing of its document's changes any more.
function follow(k: KeeperState, document: Document | null | undefined): void {
  if (!document || k.followed.has(document)) return;
  const view = document.defaultView;
  const stop = k.deps.follow(document, () => soon(k));
  const closed = () => {
    unfollow(k, document);
    lookAgain(k);
  };
  view?.addEventListener("pagehide", closed);
  k.followed.set(document, () => {
    view?.removeEventListener("pagehide", closed);
    stop();
  });
}

function stopTimer(k: KeeperState): void {
  if (k.timer) quietly(k.timer);
  k.timer = null;
  k.pause = KEEPER_EVERY;
}

function stopMoves(k: KeeperState): void {
  if (k.stopMoves) quietly(k.stopMoves);
  k.stopMoves = null;
}

// A list that is held is followed by its documents' changes and the main window's moves alone.
function followList(k: KeeperState, held: HeldList): void {
  stopTimer(k);
  follow(k, documentOf(held));
  k.stopMoves ??= k.deps.moves(() => settle(k));
}

// The main window may not be there yet, so its moves are heard only once the list is found.
function lookAgain(k: KeeperState): void {
  stopMoves(k);
  k.timer ??= k.deps.after(k.pause, () => {
    k.timer = null;
    k.pause = Math.min(k.pause * 2, KEEPER_MOST);
    soon(k);
  });
}

function keepFollowing(k: KeeperState, held: HeldList | null): void {
  follow(k, k.deps.document);
  if (held && !isClosed(held)) followList(k, held);
  else lookAgain(k);
}

function stopFollowing(k: KeeperState): void {
  for (const document of Array.from(k.followed.keys())) unfollow(k, document);
  stopMoves(k);
  stopTimer(k);
}

function settle(k: KeeperState): void {
  k.queued = false;
  const held = heldNow(k);
  if (k.deps.apply(held) && held) held.again();
  if (k.deps.active()) keepFollowing(k, held);
  else stopFollowing(k);
}

function soon(k: KeeperState): void {
  if (k.queued) return;
  k.queued = true;
  k.deps.later(() => {
    if (k.queued) quietly(() => settle(k));
  });
}

/**
 * The keeper of an entry list, over the calls given.
 * @category Client pages
 */
export function keeperOver(deps: KeeperDeps): Keeper {
  const k: KeeperState = {
    deps,
    held: null,
    lastFind: Number.NEGATIVE_INFINITY,
    queued: false,
    followed: new Map(),
    timer: null,
    pause: KEEPER_EVERY,
    stopMoves: null,
  };
  return {
    held: () => heldNow(k),
    settle: () => settle(k),
    soon: () => soon(k),
  };
}
