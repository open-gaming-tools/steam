// Nodes of a caller's own inside the client's Quick Access tabs. The tabs place says which tabs the
// strip holds and where each anchor lies; this puts an element of the caller's at the point of
// each anchor that has a node while the open panel shows its tab, and draws the node there from a
// React root inside the tab's gamepad navigation. With the panel closed nothing of it stays in the
// client's tabs and only the panel window's visibility is heard. Sections of other copies of the
// package at the same anchor share its place in one order, read from the marks on their elements.
import type { ClientPlaces } from "./client-places";
import { readProperty } from "./inspect";
import {
  type QuickAccessAnchor,
  type QuickAccessAnchorPoint,
  type QuickAccessTabMiss,
  type QuickAccessTabName,
  type QuickAccessTabs,
  SECTION_MARK,
} from "./quick-access-tabs";

/** Why an anchor takes no node now: the tabs place not read yet, not handed out on this build, or
 *  not found with no reads left; the panel's root gone; the tab not in the strip;
 *  the performance tab not drawn since the client started, or drawn with no level control; or the
 *  anchor missing from its shown tab earlier in the life of these sections.
 * @since 0.4.0
 */
export type QuickAccessSectionMiss =
  | "not-read"
  | "unverified"
  | "not-found"
  | "gone"
  | "not-in-strip"
  | "not-mounted"
  | "no-level-control"
  | "lost";

/**
 * How a node takes its place among the other sections at its anchor.
 * @since 0.4.0
 */
export interface QuickAccessSectionOptions {
  /**
   * Where the node goes among the sections at the same anchor, from any plugin: a lower order
   * first, then the earlier drawn. Left out, or not a finite number, it counts as 0.
   */
  readonly order?: number;
}

/**
 * Places nodes at the anchors of the client's Quick Access tabs.
 * @since 0.4.0
 */
export interface QuickAccessSections {
  /** Whether the anchor takes a node now, or why not. The first call starts reading the tabs. */
  offer(tab: QuickAccessTabName, anchor: QuickAccessAnchor): true | QuickAccessSectionMiss;
  /** Tells the listener after an offer may have changed: the tabs place joined or left, the panel
   *  opened, or an anchor went missing from its shown tab. Answers the remover. */
  subscribe(listener: () => void): () => void;
  /**
   * Draws `node` at the anchor while the open panel shows its tab, inside the tab's gamepad
   * navigation and mounted anew at each showing; null takes it away. Another node replaces it in
   * place and keeps its turn among the sections drawn at the same anchor.
   */
  draw(
    tab: QuickAccessTabName,
    anchor: QuickAccessAnchor,
    node: unknown,
    options?: QuickAccessSectionOptions,
  ): void;
  /** Takes every node away and stops hearing the panel. */
  stop(): void;
}

/** What placing the nodes needs. */
export interface SectionsDeps {
  readonly places: ClientPlaces;
  /** The client's React: its `createElement` provides a tab's navigation. */
  readonly react: unknown;
  /** Makes a React root of the client's in an element, with `render` and `unmount`. */
  readonly root: (element: Element) => unknown;
}

const ORDER = "data-quick-access-section-order";
const ARRIVAL = "data-quick-access-section-arrival";

// The anchors placed by the performance overlay's level control.
const LEVEL_ANCHORS: ReadonlySet<QuickAccessAnchor> = new Set([
  "before-overlay-level",
  "after-overlay-level",
]);

// Misses that mean the shown tab lacks what the anchor names, rather than a tab not drawn yet.
const LACKS: ReadonlySet<QuickAccessTabMiss> = new Set(["no-level-control", "no-navigation"]);

// Where a section stands among the others at its anchor. Every copy of the package reads the same
// clock, so the time of the first draw orders sections across copies; its random fraction keeps
// two drawn in the same millisecond apart, the same way for every copy and every showing.
interface Rank {
  readonly order: number;
  readonly arrival: number;
}

interface Wanted extends Rank {
  readonly tab: QuickAccessTabName;
  readonly anchor: QuickAccessAnchor;
  readonly node: unknown;
}

interface Placed {
  readonly element: HTMLElement;
  readonly root: unknown;
  drawn?: { readonly node: unknown; readonly value: object };
}

// What is heard while the panel is open and a node is wanted: the client's changes in the panel's
// document, and the height of each tab holding an anchor, which is none while the tab is hidden.
interface Heard {
  readonly page: Document;
  readonly changes?: MutationObserver;
  readonly sizes?: ResizeObserver;
  readonly holders: Set<Element>;
}

interface State {
  readonly deps: SectionsDeps;
  readonly wanted: Map<string, Wanted>;
  readonly placed: Map<string, Placed>;
  readonly lost: Set<string>;
  readonly listeners: Set<() => void>;
  readonly level: { seen: boolean };
  page?: Document;
  heard?: Heard;
  unheard?: () => void;
  scheduled: boolean;
  stopped: boolean;
}

const keyOf = (tab: QuickAccessTabName, anchor: QuickAccessAnchor) => `${tab}/${anchor}`;

/** A tab the panel shows has a height; a hidden one keeps its rows with none. */
const isShown = (element: Element) => (element as HTMLElement).offsetHeight > 0;

const methodOf = (value: unknown, name: string): ((...args: unknown[]) => unknown) | undefined => {
  if (typeof value !== "object" || value === null) return undefined;
  const read = readProperty(value, name);
  const method = read.ok ? read.value : undefined;
  return typeof method === "function" ? (...args) => method.apply(value, args) : undefined;
};

function tried(call: () => void): void {
  try {
    call();
  } catch {
    // A throw of the client's root leaves the tab as it is.
  }
}

function tell(s: State): void {
  for (const listener of Array.from(s.listeners)) tried(listener);
}

// Without the tabs place: why the reader has not handed it out.
function placeMiss(places: ClientPlaces): QuickAccessSectionMiss {
  const read = places.report().places.find((place) => place.name === "quickAccessTabs");
  if (read?.reason === "unverified") return "unverified";
  return read?.canJoin === false ? "not-found" : "not-read";
}

// The level control, once found, stays offered until a read of a mounted performance tab finds
// none: a tab the client unmounted while hidden still has it.
function levelOffer(s: State, tabs: QuickAccessTabs): true | QuickAccessSectionMiss {
  const read = tabs.overlayLevel();
  if (typeof read !== "string") s.level.seen = true;
  else if (read === "no-level-control") s.level.seen = false;
  if (s.level.seen) return true;
  return read === "no-level-control" ? read : "not-mounted";
}

function stripMiss(tabs: QuickAccessTabs, tab: QuickAccessTabName) {
  const strip = tabs.inStrip();
  if (strip.length === 0) return "gone";
  return strip.includes(tab) ? undefined : "not-in-strip";
}

function offerOf(
  s: State,
  tab: QuickAccessTabName,
  anchor: QuickAccessAnchor,
): true | QuickAccessSectionMiss {
  if (s.lost.has(keyOf(tab, anchor))) return "lost";
  const tabs = s.deps.places.quickAccessTabs;
  if (!tabs) return placeMiss(s.deps.places);
  const missing = stripMiss(tabs, tab);
  if (missing) return missing;
  if (!LEVEL_ANCHORS.has(anchor)) return true;
  return tab === "performance" ? levelOffer(s, tabs) : "no-level-control";
}

function drop(s: State, key: string): void {
  const at = s.placed.get(key);
  if (!at) return;
  s.placed.delete(key);
  tried(() => methodOf(at.root, "unmount")?.());
  at.element.remove();
}

function unhear(s: State): void {
  s.heard?.changes?.disconnect();
  s.heard?.sizes?.disconnect();
  s.heard = undefined;
}

function close(s: State): void {
  for (const key of Array.from(s.placed.keys())) drop(s, key);
  unhear(s);
}

// One of the package's elements, placed now or just taken away.
const ours = (s: State, node: Node) =>
  (node as Partial<Element>).hasAttribute?.(SECTION_MARK) === true ||
  Array.from(s.placed.values()).some((at) => at.element.contains(node));

// A change of the client's, not one of the nodes' own drawing or placing.
function isClients(s: State, record: MutationRecord): boolean {
  if (ours(s, record.target)) return false;
  const nodes = [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)];
  return !nodes.every((node) => ours(s, node));
}

function schedule(s: State): void {
  if (s.scheduled || s.stopped) return;
  s.scheduled = true;
  queueMicrotask(() => {
    s.scheduled = false;
    if (!s.stopped) sync(s);
  });
}

function heardIn(s: State, page: Document): Heard {
  const view = page.defaultView;
  const changes = view
    ? new view.MutationObserver((records) => {
        if (records.some((record) => isClients(s, record))) schedule(s);
      })
    : undefined;
  if (page.body) changes?.observe(page.body, { childList: true, subtree: true });
  const Sizes = view?.ResizeObserver;
  const sizes = typeof Sizes === "function" ? new Sizes(() => schedule(s)) : undefined;
  return { page, changes, sizes, holders: new Set() };
}

// Without the tabs, or with a strip read from a panel root the client has since made anew.
function tabsMissing(places: ClientPlaces): boolean {
  const tabs = places.quickAccessTabs;
  return !tabs || tabs.inStrip().length === 0;
}

function opened(s: State, page: Document): void {
  if (!page.hidden) {
    if (tabsMissing(s.deps.places)) void s.deps.places.read();
    tell(s);
  }
  schedule(s);
}

// The panel window's visibility is heard only while a node is wanted or a listener is subscribed
// to the offers.
function follow(s: State, next: Document | undefined): void {
  if (next === s.page) return;
  close(s);
  s.unheard?.();
  s.unheard = undefined;
  s.page = next;
  if (!next) return;
  const heard = () => opened(s, next);
  next.addEventListener("visibilitychange", heard);
  s.unheard = () => next.removeEventListener("visibilitychange", heard);
}

function made(s: State, key: string, page: Document): Placed | undefined {
  const element = page.createElement("div");
  element.setAttribute(SECTION_MARK, key);
  let root: unknown;
  tried(() => {
    root = s.deps.root(element);
  });
  if (!methodOf(root, "render")) return undefined;
  const at = { element, root };
  s.placed.set(key, at);
  return at;
}

const orderOf = (options: QuickAccessSectionOptions | undefined) => {
  const order = options?.order;
  return typeof order === "number" && Number.isFinite(order) ? order : 0;
};

const numberIn = (element: Element, name: string, otherwise: number) => {
  const value = Number.parseFloat(element.getAttribute(name) ?? "");
  return Number.isFinite(value) ? value : otherwise;
};

const rankOf = (element: Element): Rank => ({
  order: numberIn(element, ORDER, 0),
  arrival: numberIn(element, ARRIVAL, Number.POSITIVE_INFINITY),
});

const goesAfter = (one: Rank, other: Rank) =>
  one.order === other.order ? one.arrival > other.arrival : one.order > other.order;

const isSection = (element: Element | null, key: string) =>
  element?.getAttribute(SECTION_MARK) === key;

// The client's own node the anchor's sections sit before: the point's, past any of theirs.
function endOf(key: string, before: Element | null): Element | null {
  let end = before;
  while (end && isSection(end, key)) end = end.nextElementSibling;
  return end;
}

// The anchor's sections in the holder, in the page's order, from any copy of the package.
function sectionsBefore(key: string, holder: Element, end: Element | null): Element[] {
  const group: Element[] = [];
  let at = end ? end.previousElementSibling : holder.lastElementChild;
  while (at && isSection(at, key)) {
    group.unshift(at);
    at = at.previousElementSibling;
  }
  return group;
}

// In place when it sits among the anchor's sections and none on either side is out of order with
// it; sections of the same rank keep the page's order.
function inPlace(element: Element, group: readonly Element[]): boolean {
  const at = group.indexOf(element);
  if (at < 0) return false;
  const rank = rankOf(element);
  const earlier = group.filter((_, i) => i < at);
  const later = group.filter((_, i) => i > at);
  return (
    earlier.every((other) => !goesAfter(rankOf(other), rank)) &&
    later.every((other) => !goesAfter(rank, rankOf(other)))
  );
}

function settle(element: HTMLElement, key: string, point: QuickAccessAnchorPoint): void {
  const end = endOf(key, point.before);
  const group = sectionsBefore(key, point.holder, end);
  if (inPlace(element, group)) return;
  const rank = rankOf(element);
  const next = group.find((other) => other !== element && goesAfter(rankOf(other), rank));
  point.holder.insertBefore(element, next ?? end);
}

function mark(element: HTMLElement, rank: Rank): void {
  element.setAttribute(ORDER, String(rank.order));
  element.setAttribute(ARRIVAL, String(rank.arrival));
}

function render(s: State, at: Placed, point: QuickAccessAnchorPoint, node: unknown): void {
  const { context, value } = point.navigation;
  if (at.drawn?.node === node && at.drawn?.value === value) return;
  at.drawn = { node, value };
  tried(() => {
    const tree = methodOf(s.deps.react, "createElement")?.(context, { value }, node);
    methodOf(at.root, "render")?.(tree);
  });
}

function put(s: State, key: string, point: QuickAccessAnchorPoint, wanted: Wanted): void {
  const at = s.placed.get(key) ?? made(s, key, point.holder.ownerDocument);
  if (!at) return;
  mark(at.element, wanted);
  settle(at.element, key, point);
  render(s, at, point, wanted.node);
}

function tabShown(s: State, tab: QuickAccessTabName): boolean {
  const rows = s.deps.places.quickAccessTabs?.rows(tab);
  return typeof rows === "object" && isShown(rows.holder);
}

function missed(s: State, key: string, wanted: Wanted, miss: QuickAccessTabMiss): void {
  drop(s, key);
  if (miss === "gone") void s.deps.places.read();
  if (!LACKS.has(miss) || !tabShown(s, wanted.tab)) return;
  s.lost.add(key);
  tell(s);
}

function hold(heard: Heard, holder: Element): void {
  if (heard.holders.has(holder)) return;
  heard.holders.add(holder);
  heard.sizes?.observe(holder);
}

function syncAnchor(s: State, key: string, wanted: Wanted, heard: Heard): void {
  const read = s.deps.places.quickAccessTabs?.anchor(wanted.tab, wanted.anchor) ?? "gone";
  if (typeof read === "string") {
    missed(s, key, wanted, read);
    return;
  }
  hold(heard, read.holder);
  if (isShown(read.holder)) put(s, key, read, wanted);
  else drop(s, key);
}

function openPage(s: State): Document | undefined {
  const inUse = s.wanted.size > 0 || s.listeners.size > 0;
  const next = inUse ? s.deps.places.quickAccess?.panelDocument() : undefined;
  follow(s, next ?? undefined);
  return s.page && !s.page.hidden ? s.page : undefined;
}

function placeAll(s: State, page: Document): void {
  if (s.heard?.page !== page) s.heard = heardIn(s, page);
  for (const [key, wanted] of s.wanted) syncAnchor(s, key, wanted, s.heard);
  for (const key of Array.from(s.placed.keys())) if (!s.wanted.has(key)) drop(s, key);
}

function sync(s: State): void {
  const page = openPage(s);
  if (page && s.wanted.size > 0) placeAll(s, page);
  else close(s);
}

export function sectionsOver(deps: SectionsDeps): QuickAccessSections {
  const s: State = {
    deps,
    wanted: new Map(),
    placed: new Map(),
    lost: new Set(),
    listeners: new Set(),
    level: { seen: false },
    scheduled: false,
    stopped: false,
  };
  let placesHeard: (() => void) | undefined;
  // The first use starts the reads: a caller that never asks costs the client nothing.
  const start = () => {
    if (placesHeard || s.stopped) return;
    placesHeard = deps.places.subscribe(() => {
      tell(s);
      schedule(s);
    });
    void deps.places.read();
  };
  return {
    offer(tab, anchor) {
      start();
      return offerOf(s, tab, anchor);
    },
    subscribe(listener) {
      start();
      s.listeners.add(listener);
      schedule(s);
      return () => {
        s.listeners.delete(listener);
        schedule(s);
      };
    },
    draw(tab, anchor, node, options) {
      start();
      const key = keyOf(tab, anchor);
      const arrival = s.wanted.get(key)?.arrival ?? Date.now() + Math.random();
      if (node === null || node === undefined) s.wanted.delete(key);
      else s.wanted.set(key, { tab, anchor, node, order: orderOf(options), arrival });
      schedule(s);
    },
    stop() {
      s.stopped = true;
      placesHeard?.();
      s.listeners.clear();
      s.wanted.clear();
      follow(s, undefined);
    },
  };
}
