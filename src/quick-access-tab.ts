// A tab of the caller's own in the Quick Access strip. The panel's root keeps one list of entries
// for its strip and its panels; this puts an entry of the caller's in that list, after the
// performance tab, and asks the root to render again. The client then draws it as it draws its
// own: the strip's button, the panel, the controller's focus and back. The entry comes back when
// the client makes the list anew. Copies of the package keep their tabs in one block, in one order
// read from the mark each entry carries.
import type { ClientPlaces } from "./client-places";
import { memberOf, quietly } from "./client-reads";
import { memoizedListOf } from "./mounted";
import { PANEL_LIST_INPUTS, committedRoot, panelDocumentOf } from "./quick-access";
import { QUICK_ACCESS_TAB_KEYS, panelRootOf } from "./quick-access-tabs";
import { hookStates } from "./tree";

/**
 * What a tab of your own shows, each part a React element drawn with the client's React.
 * @since 0.4.0
 */
export interface QuickAccessTabContent {
  /** The icon in the strip. */
  readonly icon: unknown;
  /** The tab's accessible name. */
  readonly label: string;
  /** What the panel shows while the tab is selected. */
  readonly panel: unknown;
  /** What the panel shows above it; nothing by default. */
  readonly title?: unknown;
}

/**
 * Where a tab of your own stands: not shown; the panel's root not found by the places reader yet;
 * in the strip; kept out because an entry that is not this tab's holds its key; or given up
 * to a copy of the package shown later with the same id.
 * @since 0.4.0
 */
export type QuickAccessTabState = "off" | "not-found" | "shown" | "key-taken" | "newer-copy";

/**
 * A tab of your own in the Quick Access strip.
 * @since 0.4.0
 */
export interface QuickAccessTab {
  /** The key the tab's entry has in the client's list, the same for the same id in every start. */
  readonly key: number;
  /**
   * Shows the tab in the package's block after the performance tab, or gives it new content
   * in place, and keeps it there while the client makes new lists. Answers where it stands.
   */
  show(content: QuickAccessTabContent): QuickAccessTabState;
  /** Takes the tab off and stops following the panel; nothing of it stays in the client's list. */
  remove(): void;
  /** Where the tab stands now. */
  state(): QuickAccessTabState;
  /**
   * Tells `onState` each time the tab's state changes, once per change and never for the state it
   * already had; answers the remover. A listener that throws stops no other.
   */
  subscribe(onState: (state: QuickAccessTabState) => void): () => void;
}

/**
 * What a tab of your own is made over.
 * @category Quick Access tabs
 */
export interface QuickAccessTabDeps {
  /** The places reader whose tabs place holds the panel's root. */
  readonly places: ClientPlaces;
  /** Names the tab; copies that give the same id share one tab, the one shown last. */
  readonly id: string;
  /** The tab's key; a fixed hash of the id when left out or not a whole number. */
  readonly key?: number;
  /** Where the tab goes among the other tabs of the package's copies: a lower order first. */
  readonly order: number;
  /** When the tab was made, as a rank: among equal orders the earlier goes first. */
  readonly arrival: number;
  /** Calls `changed` after each change in the document's tree; answers the remover. */
  readonly follow: (document: Document, changed: () => void) => () => void;
}

interface Mark {
  readonly id: string;
  readonly order: number;
  readonly arrival: number;
}

interface TabState {
  readonly deps: QuickAccessTabDeps;
  readonly key: number;
  readonly mark: Mark;
  entry: object | null;
  current: QuickAccessTabState;
  readonly listeners: Set<(state: QuickAccessTabState) => void>;
  followed: Document | null;
  stopFollowing: () => void;
  stopPlaces: () => void;
  reading: boolean;
}

/**
 * The field of an entry that carries the mark of the package's tabs.
 * @category Quick Access tabs
 */
export const QUICK_ACCESS_TAB_MARK = "quickAccessTab";

const CLIENT_KEYS = new Set<unknown>(Object.values(QUICK_ACCESS_TAB_KEYS));

// Keys for the package's tabs lie well above the client's and the other parties' small numbers.
const KEY_FLOOR = 10_000;
const KEY_SPAN = 2_000_000_000;

/**
 * The key for a tab id: the id's 32-bit FNV-1a hash, moved above the keys the client uses.
 * @category Quick Access tabs
 */
export function tabKeyOf(id: string): number {
  let hash = 0x811c9dc5;
  for (const char of id) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0;
  return KEY_FLOOR + (hash % KEY_SPAN);
}

/**
 * The key a tab takes: the one given when it is a whole number, the id's otherwise. Neither is
 * moved when an entry already has it, so a tab's key never changes.
 * @category Quick Access tabs
 */
export const tabKeyFor = (id: string, key?: number): number =>
  Number.isSafeInteger(key) ? (key as number) : tabKeyOf(id);

const isText = (value: unknown): value is string => typeof value === "string";
const isNumber = (value: unknown): value is number => typeof value === "number";

/**
 * The mark an entry carries, when a copy of the package put it there.
 * @category Quick Access tabs
 */
export function tabMarkOf(entry: unknown): Mark | undefined {
  const mark = memberOf(entry, QUICK_ACCESS_TAB_MARK);
  const fields = [memberOf(mark, "id"), memberOf(mark, "order"), memberOf(mark, "arrival")];
  return isText(fields[0]) && isNumber(fields[1]) && isNumber(fields[2])
    ? (mark as Mark)
    : undefined;
}

const ranksBefore = (one: Mark, other: Mark): boolean =>
  one.order === other.order ? one.arrival < other.arrival : one.order < other.order;

const PERFORMANCE = QUICK_ACCESS_TAB_KEYS.performance;

const isClientTab = (entry: unknown): boolean => CLIENT_KEYS.has(memberOf(entry, "key"));

// The entry right after which the package's block begins: the performance tab, or the client's
// last tab in a strip without it.
function anchorEndIn(list: readonly unknown[]): number {
  const performance = list.findIndex((entry) => memberOf(entry, "key") === PERFORMANCE);
  if (performance >= 0) return performance + 1;
  let end = 0;
  list.forEach((entry, at) => {
    if (isClientTab(entry)) end = at + 1;
  });
  return end;
}

// The package's tabs form one block after that entry and after the other parties' entries that
// follow it directly.
function blockStartIn(list: readonly unknown[]): number {
  let start = anchorEndIn(list);
  while (start < list.length && !isClientTab(list[start]) && !tabMarkOf(list[start])) start++;
  return start;
}

/**
 * Where a tab with this mark goes: in the package's block, after the performance tab and the other
 * parties' entries that follow it directly, after every marked tab that ranks before it.
 * @category Quick Access tabs
 */
export function tabPlaceIn(list: readonly unknown[], mark: Mark): number {
  let place = blockStartIn(list);
  list.forEach((entry, at) => {
    const other = tabMarkOf(entry);
    if (other && ranksBefore(other, mark)) place = Math.max(place, at + 1);
  });
  return place;
}

// The root's subscription to one of the client's stores: React renders the root again once told
// of a change whose version differs from the one it last read.
function renderAgain(root: unknown): void {
  const subscription = hookStates(root)
    .map((state) => memberOf(state, "current"))
    .find((held) => typeof memberOf(held, "onStoreChange") === "function");
  if (!subscription || typeof memberOf(subscription, "stateVersion") !== "symbol") return;
  try {
    (subscription as { stateVersion: symbol }).stateVersion = Symbol();
    (subscription as { onStoreChange: () => void }).onStoreChange();
  } catch {
    // The tab then shows at the panel's next render.
  }
}

interface Held {
  readonly root: unknown;
  readonly list: unknown[];
}

function heldNow(s: TabState): Held | null {
  const tabs = s.deps.places.quickAccessTabs;
  const root = tabs && committedRoot(panelRootOf(tabs));
  const list = root && memoizedListOf(root, PANEL_LIST_INPUTS, { hookStates });
  return list ? { root, list } : null;
}

const sameId = (s: TabState, entry: unknown): boolean => tabMarkOf(entry)?.id === s.mark.id;

const takenIn = (s: TabState, list: readonly unknown[]): boolean =>
  list.some((entry) => memberOf(entry, "key") === s.key && !sameId(s, entry));

const newerIn = (s: TabState, list: readonly unknown[]): boolean =>
  list.some((entry) => sameId(s, entry) && (tabMarkOf(entry)?.arrival ?? 0) > s.mark.arrival);

// Takes this tab's entries and older copies' out of the list; answers whether any was there.
function takeOut(s: TabState, list: unknown[]): boolean {
  const before = list.length;
  const kept = list.filter((entry) => !sameId(s, entry) || newerIn(s, [entry]));
  list.splice(0, list.length, ...kept);
  return kept.length !== before;
}

function putIn(s: TabState, held: Held, entry: object): QuickAccessTabState {
  if (held.list.includes(entry)) return "shown";
  takeOut(s, held.list);
  held.list.splice(tabPlaceIn(held.list, s.mark), 0, entry);
  renderAgain(held.root);
  return "shown";
}

function settle(s: TabState, held: Held, entry: object): QuickAccessTabState {
  if (takenIn(s, held.list)) return "key-taken";
  if (!newerIn(s, held.list)) return putIn(s, held, entry);
  if (takeOut(s, held.list)) renderAgain(held.root);
  return "newer-copy";
}

function stop(s: TabState): void {
  s.stopFollowing();
  s.stopPlaces();
  s.stopFollowing = () => {};
  s.stopPlaces = () => {};
  s.followed = null;
}

function followPanel(s: TabState): void {
  const tabs = s.deps.places.quickAccessTabs;
  const document = tabs && panelDocumentOf(panelRootOf(tabs));
  if (!document || document === s.followed) return;
  s.stopFollowing();
  s.followed = document;
  s.stopFollowing = s.deps.follow(document, () => place(s));
}

// Without the panel's root the tab answers `not-found`, and shows once the places reader gives the
// root.
function askPlaces(s: TabState): void {
  if (s.reading) return;
  s.reading = true;
  void s.deps.places.read().finally(() => {
    s.reading = false;
    place(s, false);
  });
}

// A listener that changes the state again ends the telling of the one before, so no listener hears
// an older state after a newer one.
function become(s: TabState, next: QuickAccessTabState): void {
  if (next === s.current) return;
  s.current = next;
  for (const listener of Array.from(s.listeners))
    if (s.current === next && s.listeners.has(listener)) quietly(() => listener(next));
}

function place(s: TabState, ask = true): void {
  if (!s.entry) return;
  const held = heldNow(s);
  const next = held ? settle(s, held, s.entry) : "not-found";
  if (next === "newer-copy") stop(s);
  else if (held) followPanel(s);
  else if (ask) askPlaces(s);
  become(s, next);
}

function entryOf(s: TabState, content: QuickAccessTabContent): object {
  return {
    key: s.key,
    tab: content.icon,
    title: content.title ?? null,
    strTitle: content.label,
    panel: content.panel,
    [QUICK_ACCESS_TAB_MARK]: s.mark,
  };
}

// New content replaces the entry where it stands, so the tab keeps its place in the strip.
function replaceIn(held: Held | null, old: object, entry: object): void {
  const at = held ? held.list.indexOf(old) : -1;
  if (!held || at < 0) return;
  held.list[at] = entry;
  renderAgain(held.root);
}

function show(s: TabState, content: QuickAccessTabContent): QuickAccessTabState {
  const old = s.entry;
  s.entry = entryOf(s, content);
  if (old) replaceIn(heldNow(s), old, s.entry);
  if (s.current === "off" || s.current === "newer-copy")
    s.stopPlaces = s.deps.places.subscribe(() => place(s));
  place(s);
  return s.current;
}

function remove(s: TabState): void {
  stop(s);
  const held = s.entry && heldNow(s);
  s.entry = null;
  if (held && takeOut(s, held.list)) renderAgain(held.root);
  become(s, "off");
}

/**
 * Calls `changed` after each change of the nodes in a document's tree; answers the remover.
 * @category Quick Access tabs
 */
export function followDocument(document: Document, changed: () => void): () => void {
  const Observer = document.defaultView?.MutationObserver;
  if (typeof Observer !== "function") return () => {};
  const observer = new Observer(() => changed());
  observer.observe(document, { childList: true, subtree: true });
  return () => observer.disconnect();
}

/**
 * A tab of your own in the Quick Access strip, made over the places reader given.
 * @category Quick Access tabs
 */
export function quickAccessTabOver(deps: QuickAccessTabDeps): QuickAccessTab {
  const s: TabState = {
    deps,
    key: tabKeyFor(deps.id, deps.key),
    mark: Object.freeze({ id: deps.id, order: deps.order, arrival: deps.arrival }),
    entry: null,
    current: "off",
    listeners: new Set(),
    followed: null,
    stopFollowing: () => {},
    stopPlaces: () => {},
    reading: false,
  };
  return Object.freeze({
    key: s.key,
    show: (content: QuickAccessTabContent) => show(s, content),
    remove: () => remove(s),
    state: () => s.current,
    subscribe: (onState: (state: QuickAccessTabState) => void) => {
      s.listeners.add(onState);
      return () => {
        s.listeners.delete(onState);
      };
    },
  });
}
