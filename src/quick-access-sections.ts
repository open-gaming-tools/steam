// Nodes of a caller's own inside the client's Quick Access tabs. The tabs place says which tabs the
// strip holds and where each anchor lies; this puts an element of the caller's at the point of
// each anchor that has a node while the open panel shows its tab, and draws the node there from a
// React root inside the tab's gamepad navigation. With the panel closed nothing of it stays in the
// client's tabs and only the panel window's visibility is heard. Sections of other copies of the
// package at the same anchor share its place in one order, read from the marks on their elements.
import type { ClientPlaces } from "./client-places";
import { quietly } from "./client-reads";
import {
  type QuickAccessAnchor,
  type QuickAccessAnchorPoint,
  type QuickAccessTabMiss,
  type QuickAccessTabName,
  type QuickAccessTabs,
  SECTION_MARK,
} from "./quick-access-tabs";
import {
  type PlacedSection,
  type SectionRank,
  dropSection,
  finiteOr0,
  firstCalm,
  isClientChange,
  madeSection,
  newArrival,
  notePushes,
  putSection,
} from "./section-elements";

/** Why an anchor takes no node now: the tabs place not read yet, not handed out on this build, or
 *  not found with no reads left; the panel's root gone; the tab not in the strip;
 *  the performance tab not drawn since the client started, or drawn with no level control; or the
 *  anchor missing from its shown tab earlier in the life of these sections, or what was drawn there
 *  taken out of the page by another party again and again.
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
   * place and keeps its turn among the sections drawn at the same anchor. At a lost anchor it does
   * nothing.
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

// The anchors placed by the performance overlay's level control.
const LEVEL_ANCHORS: ReadonlySet<QuickAccessAnchor> = new Set([
  "before-overlay-level",
  "after-overlay-level",
]);

// Misses that mean the shown tab lacks what the anchor names, rather than a tab not drawn yet.
const LACKS: ReadonlySet<QuickAccessTabMiss> = new Set(["no-level-control", "no-navigation"]);

interface Wanted extends SectionRank {
  readonly tab: QuickAccessTabName;
  readonly anchor: QuickAccessAnchor;
  readonly node: unknown;
}

// What is heard while the panel is open and a node is wanted: the client's changes in the panel's
// document, the focus moving in it, and the height of each tab holding an anchor, which is none
// while the tab is hidden.
interface Heard {
  readonly page: Document;
  readonly changes?: MutationObserver;
  readonly sizes?: ResizeObserver;
  readonly holders: Set<Element>;
  readonly unfocus: () => void;
  /** Cancels the look at the sections that wait for the calm. */
  unwait?: () => void;
}

interface State {
  readonly deps: SectionsDeps;
  readonly wanted: Map<string, Wanted>;
  readonly placed: Map<string, PlacedSection>;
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

function tell(s: State): void {
  for (const listener of Array.from(s.listeners)) quietly(listener);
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
  dropSection(at);
}

function unhear(s: State): void {
  s.heard?.changes?.disconnect();
  s.heard?.sizes?.disconnect();
  s.heard?.unfocus();
  s.heard?.unwait?.();
  s.heard = undefined;
}

function close(s: State): void {
  for (const key of Array.from(s.placed.keys())) drop(s, key);
  unhear(s);
}

function schedule(s: State): void {
  if (s.scheduled || s.stopped) return;
  s.scheduled = true;
  queueMicrotask(() => {
    s.scheduled = false;
    if (!s.stopped) sync(s);
  });
}

function hasClientChange(s: State, records: readonly MutationRecord[]): boolean {
  const placed = Array.from(s.placed.values());
  return records.some((record) => isClientChange(record, SECTION_MARK, placed));
}

// The client tells its rows which navigation is the active one with no change of an element, and
// it matters to a section only once the focus moves.
function heardFocus(s: State, page: Document): () => void {
  const moved = () => schedule(s);
  page.addEventListener("focusin", moved);
  return () => page.removeEventListener("focusin", moved);
}

function heardIn(s: State, page: Document): Heard {
  const view = page.defaultView;
  const changes = view
    ? new view.MutationObserver((records) => {
        const pushed = notePushes(records, Array.from(s.placed.values()));
        if (pushed || hasClientChange(s, records)) schedule(s);
      })
    : undefined;
  if (page.body) changes?.observe(page.body, { childList: true, subtree: true });
  const Sizes = view?.ResizeObserver;
  const sizes = typeof Sizes === "function" ? new Sizes(() => schedule(s)) : undefined;
  return { page, changes, sizes, holders: new Set(), unfocus: heardFocus(s, page) };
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

function made(s: State, key: string, page: Document): PlacedSection | undefined {
  const at = madeSection(page, SECTION_MARK, key, s.deps.root);
  if (at) s.placed.set(key, at);
  return at;
}

// A lost anchor stays so for the life of the sections: what was drawn there ends.
function lose(s: State, key: string): void {
  drop(s, key);
  s.wanted.delete(key);
  s.lost.add(key);
  tell(s);
}

function put(s: State, key: string, point: QuickAccessAnchorPoint, wanted: Wanted): void {
  const at = s.placed.get(key) ?? made(s, key, point.holder.ownerDocument);
  if (!at) return;
  putSection(at, point, wanted, s.deps.react);
  if (at.pushes.waits && !at.element.isConnected) lose(s, key);
}

function tabShown(s: State, tab: QuickAccessTabName): boolean {
  const rows = s.deps.places.quickAccessTabs?.rows(tab);
  return typeof rows === "object" && isShown(rows.holder);
}

function missed(s: State, key: string, wanted: Wanted, miss: QuickAccessTabMiss): void {
  drop(s, key);
  if (miss === "gone") void s.deps.places.read();
  if (LACKS.has(miss) && tabShown(s, wanted.tab)) lose(s, key);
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

const untold = (heard: Heard): readonly MutationRecord[] => heard.changes?.takeRecords() ?? [];

// Looks again once a pushed section has had its calm.
function waitForCalm(s: State, heard: Heard): void {
  heard.unwait?.();
  heard.unwait = undefined;
  const ms = firstCalm(Array.from(s.placed.values(), (at) => at.pushes));
  const view = heard.page.defaultView;
  if (ms === undefined || !view) return;
  const timer = view.setTimeout(() => schedule(s), ms);
  heard.unwait = () => view.clearTimeout(timer);
}

function placeWanted(s: State, heard: Heard): void {
  for (const [key, wanted] of Array.from(s.wanted)) syncAnchor(s, key, wanted, heard);
  for (const key of Array.from(s.placed.keys())) if (!s.wanted.has(key)) drop(s, key);
}

function placeAll(s: State, page: Document): void {
  if (s.heard?.page !== page) s.heard = heardIn(s, page);
  const { heard } = s;
  notePushes(untold(heard), Array.from(s.placed.values()));
  placeWanted(s, heard);
  // Taken here, the placing itself is never told as another party's.
  if (hasClientChange(s, untold(heard))) schedule(s);
  waitForCalm(s, heard);
}

function sync(s: State): void {
  const page = openPage(s);
  if (page && s.wanted.size > 0) placeAll(s, page);
  else close(s);
}

function want(s: State, key: string, wanted: Wanted): void {
  if (s.lost.has(key)) return;
  if (wanted.node === null || wanted.node === undefined) s.wanted.delete(key);
  else s.wanted.set(key, wanted);
  schedule(s);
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
      const arrival = s.wanted.get(key)?.arrival ?? newArrival();
      want(s, key, { tab, anchor, node, order: finiteOr0(options?.order), arrival });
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
