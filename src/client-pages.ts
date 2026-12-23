// Pages of the caller's own on the client's router, and frames around the client's own pages. A
// page is a route element put first in the router's list, drawn with the caller's React inside a
// boundary; a frame replaces the client's route element with one whose children are the page the
// caller's call answers, and keeps the client's element in its mark to give it back. The keeper
// puts both back when the client makes the list anew. Copies of the package read each other's
// marks: a newer page at the same path takes it from an older one, and the frames of every copy at
// one path are applied together, the one made last outermost.
import { type Drawing, drawingOf } from "./client-drawing";
import { memberOf, quietly } from "./client-reads";
import {
  type HeldList,
  type Keeper,
  type KeeperDeps,
  type Rank,
  type Slot,
  asRank,
  keeperOver,
  pathsOf,
  ranksAfter,
  routerAgain,
  routerIn,
  slotsOf,
  takeOutWhere,
} from "./client-router";
import { isElement } from "./inspect";

/**
 * Where a page or a frame stands: waiting for the router or for the route it frames; in the
 * router; kept out by a route of the client's, or by a page at the same path made later; refused
 * for a path that does not start with one `/`; or failed, because its page threw, its frame threw,
 * or the React given cannot draw.
 * @since 0.6.0
 */
export type ClientPageState = "waiting" | "added" | "taken" | "bad-path" | "failed";

/**
 * A page of yours on the client's router, or a frame around one of the client's pages.
 * @since 0.6.0
 */
export interface ClientPage {
  /** The path it was made for. */
  readonly path: string;
  /** Where it stands: waiting for the router, in the router, refused, or failed. */
  state(): ClientPageState;
  /**
   * Takes it off the router; nothing of it stays. Safe to call twice. It then answers `waiting`,
   * and never enters again.
   */
  remove(): void;
}

/**
 * Gets the page a route of the client's draws and the path it was asked for, and answers the page
 * to draw in its place; answering the same page, or nothing, leaves the route as it is.
 * @since 0.6.0
 */
export type ClientPageFrame = (page: unknown, path: string) => unknown;

/**
 * What a reader of the client's pages finds now.
 * @since 0.6.0
 */
export interface ClientPagesReport {
  /** Whether the router's record was found in the main window's tree. */
  readonly router: boolean;
  /** Each page and frame not taken off, with where it stands. */
  readonly pages: readonly { readonly path: string; readonly state: ClientPageState }[];
}

/**
 * Pages of your own on the client's router, and frames around the client's own pages.
 * @since 0.6.0
 */
export interface ClientPages {
  /**
   * A page of yours at `path` (starts with one `/`, not a path the client has), drawn by `page`
   * with the client's React. Never throws.
   */
  page(path: string, page: () => unknown): ClientPage;
  /**
   * A frame around the page the client draws at `path`: `frame` gets that page and answers the one
   * to draw. The frames at one path, of every copy of the package, apply in the order they were
   * made, each getting the page the one before answered, so the frame made last is outermost.
   * Never throws.
   */
  frame(path: string, frame: ClientPageFrame): ClientPage;
  /** Tells once after a task in which a page's state changed; answers the remover. */
  subscribe(listener: () => void): () => void;
  /** What the reader finds now. */
  report(): ClientPagesReport;
  /** Takes every page and frame of this reader off. */
  stop(): void;
}

/**
 * What the reader of the client's pages is made over.
 * @category Client pages
 */
export interface ClientPagesDeps
  extends Pick<KeeperDeps, "follow" | "moves" | "after" | "later" | "now"> {
  /** The React the pages are drawn with: the client's own. */
  readonly react: unknown;
  /** The document whose React roots hold the router. */
  readonly document: Document | null;
  /** The main window's document, whose router ranks first; undefined while there is none. */
  readonly main: () => Document | undefined;
  /** The wall clock in milliseconds, which ranks the entries of every copy. */
  readonly clock: () => number;
  /** A number this copy draws once, for entries of two copies made at the same moment. */
  readonly tie: number;
}

/**
 * The prop of a page's route element that carries the package's mark.
 * @category Client pages
 */
export const CLIENT_PAGE_MARK = "clientPage";

/**
 * The prop of a framed route element that carries the client's element and the frames applied.
 * @category Client pages
 */
export const CLIENT_PAGE_FRAME_MARK = "clientPageFrame";

const PAGE_KEY = "client-page:";

interface PageMark {
  readonly path: string;
  readonly rank: Rank;
}

interface Layer {
  readonly rank: Rank;
  readonly frame: ClientPageFrame;
  readonly failed: () => void;
}

interface FrameMark {
  readonly original: unknown;
  readonly layers: readonly Layer[];
}

interface EntryBase {
  readonly path: string;
  readonly bad: boolean;
  readonly inert: boolean;
  placed: boolean;
  taken: boolean;
  failed: boolean;
  removed: boolean;
}

interface PageEntry extends EntryBase {
  readonly kind: "page";
  readonly page: () => unknown;
  readonly mark: PageMark;
  built: { readonly type: unknown; readonly element: unknown } | null;
}

interface FrameEntry extends EntryBase {
  readonly kind: "frame";
  readonly layer: Layer;
}

type Entry = PageEntry | FrameEntry;

interface State {
  readonly deps: ClientPagesDeps;
  readonly drawing: Drawing | null;
  readonly entries: Entry[];
  readonly listeners: Set<() => void>;
  readonly ours: WeakSet<Layer>;
  keeper: Keeper;
  seq: number;
  told: string;
  telling: boolean;
}

const PATH = /^\/$|^(\/[^/\s?#]+)+\/?$/;

/**
 * Whether a path is one the router may hold: it starts with one `/`, and holds no space, `?` or
 * `#`.
 * @category Client pages
 */
export const isClientPath = (path: unknown): path is string =>
  typeof path === "string" && PATH.test(path);

const segmentsOf = (path: string): string[] =>
  path
    .toLowerCase()
    .split("/")
    .filter((segment) => segment !== "");

const isPattern = (segment: string): boolean => segment.startsWith(":") || /[*(]/.test(segment);

/**
 * Whether a page at `ours`, put before the client's routes, would answer a path the route at
 * `theirs` answers: their path holds ours, as a whole or at its start, a pattern's segment holding
 * any text.
 * @category Client pages
 */
export function clashes(ours: string, theirs: string): boolean {
  const mine = segmentsOf(ours);
  const other = segmentsOf(theirs);
  return (
    mine.length <= other.length &&
    mine.every((segment, at) => isPattern(other[at]) || segment === other[at])
  );
}

function pageMarkOf(element: unknown): PageMark | undefined {
  const mark = memberOf(memberOf(element, "props"), CLIENT_PAGE_MARK);
  return typeof memberOf(mark, "path") === "string" && asRank(memberOf(mark, "rank"))
    ? (mark as PageMark)
    : undefined;
}

const isLayer = (value: unknown): boolean =>
  asRank(memberOf(value, "rank")) !== undefined &&
  typeof memberOf(value, "frame") === "function" &&
  typeof memberOf(value, "failed") === "function";

function frameMarkOf(element: unknown): FrameMark | undefined {
  const mark = memberOf(memberOf(element, "props"), CLIENT_PAGE_FRAME_MARK);
  const layers = memberOf(mark, "layers");
  return isElement(memberOf(mark, "original")) && Array.isArray(layers) && layers.every(isLayer)
    ? (mark as FrameMark)
    : undefined;
}

// The paths of a route of the client's, read from its own element when a frame replaced it.
const clientPathsOf = (element: unknown): string[] =>
  pathsOf(frameMarkOf(element)?.original ?? element);

function stateOf(e: Entry): ClientPageState {
  if (e.bad) return "bad-path";
  if (e.failed) return "failed";
  if (e.taken) return "taken";
  return e.placed ? "added" : "waiting";
}

function countTypes(slots: readonly Slot[]): Map<unknown, number> {
  const counts = new Map<unknown, number>();
  for (const slot of slots.filter((one) => pathsOf(one.element).length > 0)) {
    const type = memberOf(slot.element, "type");
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  return counts;
}

// The type most of the client's routes have: the route component the router reads.
function routeTypeOf(slots: readonly Slot[]): unknown {
  let best: unknown;
  let most = 0;
  for (const [type, count] of countTypes(slots)) {
    if (count <= most) continue;
    best = type;
    most = count;
  }
  return best;
}

// Whether an element of the list keeps the page out: a page of another copy at the same path
// made later, or a route of the client's whose path the page would answer.
function blocks(e: PageEntry, element: unknown): boolean {
  const mark = pageMarkOf(element);
  if (mark) return mark !== e.mark && mark.path === e.path && ranksAfter(mark.rank, e.mark.rank);
  return clientPathsOf(element).some((theirs) => clashes(e.path, theirs));
}

// A page goes first in the list, after the pages whose paths lie below its own, so that each page
// answers its own path.
function pageIndexIn(list: readonly unknown[], e: PageEntry): number {
  let index = 0;
  list.forEach((item, at) => {
    const path = pageMarkOf(item)?.path;
    if (path !== undefined && path !== e.path && clashes(e.path, path)) index = at + 1;
  });
  return index;
}

function pageElement(s: State, e: PageEntry, type: unknown): unknown {
  const built = e.built;
  if (built && built.type === type) return built.element;
  const d = s.drawing as Drawing;
  const children = d.createElement(d.Boundary, {
    draw: () => d.createElement(e.page, {}),
    onMounted: () => {
      e.failed = false;
      s.keeper.soon();
    },
    onFailed: () => {
      e.failed = true;
      s.keeper.soon();
    },
    // A page that leaves the tree may have left with the list the client made anew.
    onUnmounted: () => s.keeper.soon(),
  });
  const element = d.createElement(type, {
    key: `${PAGE_KEY}${e.path}`,
    path: e.path,
    children,
    [CLIENT_PAGE_MARK]: e.mark,
  });
  e.built = { type, element };
  return element;
}

function applyPage(s: State, held: HeldList, e: PageEntry): boolean {
  const slots = slotsOf(held.list) ?? [];
  const mine = (element: unknown) => pageMarkOf(element) === e.mark;
  e.taken = !e.removed && slots.some((slot) => blocks(e, slot.element));
  e.placed = !e.taken && !e.removed;
  if (!e.placed) return takeOutWhere(held.list, mine);
  if (slots.some((slot) => mine(slot.element))) return false;
  takeOutWhere(held.list, (element) => pageMarkOf(element)?.path === e.path);
  held.list.splice(pageIndexIn(held.list, e), 0, pageElement(s, e, routeTypeOf(slots)));
  return true;
}

function byRank(one: Layer, other: Layer): number {
  if (ranksAfter(one.rank, other.rank)) return 1;
  return ranksAfter(other.rank, one.rank) ? -1 : 0;
}

const sameLayers = (one: readonly Layer[], other: readonly Layer[]): boolean =>
  one.length === other.length && one.every((layer, at) => layer === other[at]);

// A new page is drawn inside a boundary that draws the page before it once it throws.
function guarded(d: Drawing, layer: Layer, before: unknown, after: unknown): unknown {
  return d.createElement(d.Boundary, {
    draw: () => after,
    fallback: before,
    onFailed: layer.failed,
  });
}

// The page a frame answers; null once it threw, which takes the frame off.
function frameOnce(
  d: Drawing,
  layer: Layer,
  page: unknown,
  path: string,
): { page: unknown } | null {
  try {
    const next = layer.frame(page, path);
    return { page: next === undefined || next === page ? page : guarded(d, layer, page, next) };
  } catch {
    quietly(layer.failed);
    return null;
  }
}

const keyOf = (element: unknown): unknown => memberOf(element, "key") ?? undefined;

// The client's page drawn through each frame in turn, with the frames that answered in its mark;
// the client's element itself when none answered.
function framed(d: Drawing, original: unknown, layers: readonly Layer[], path: string): unknown {
  const kept: Layer[] = [];
  const props = memberOf(original, "props") as Record<string, unknown>;
  let page = props.children;
  for (const layer of layers) {
    const next = frameOnce(d, layer, page, path);
    if (!next) continue;
    page = next.page;
    kept.push(layer);
  }
  if (kept.length === 0) return original;
  return d.createElement(memberOf(original, "type"), {
    ...props,
    children: page,
    key: keyOf(original),
    [CLIENT_PAGE_FRAME_MARK]: Object.freeze({ original, layers: Object.freeze(kept) }),
  });
}

// A route draws a page a frame can take when the page is its children.
const drawsChildren = (element: unknown): boolean =>
  memberOf(memberOf(frameMarkOf(element)?.original ?? element, "props"), "children") !== undefined;

function frameSlot(held: HeldList, path: string): Slot | undefined {
  return (slotsOf(held.list) ?? []).find(
    (slot) =>
      !pageMarkOf(slot.element) &&
      clientPathsOf(slot.element).includes(path) &&
      drawsChildren(slot.element) &&
      !Object.isFrozen(slot.items),
  );
}

function reframe(s: State, slot: Slot, frames: readonly FrameEntry[], path: string): boolean {
  const mark = frameMarkOf(slot.element);
  const original = mark ? mark.original : slot.element;
  const before = mark ? mark.layers : [];
  const others = before.filter((layer) => !s.ours.has(layer));
  const own = frames.filter((e) => e.placed).map((e) => e.layer);
  const layers = [...others, ...own].sort(byRank);
  if (sameLayers(before, layers)) return false;
  slot.items[slot.at] = framed(s.drawing as Drawing, original, layers, path);
  return true;
}

function applyFrames(s: State, held: HeldList, path: string): boolean {
  const frames = s.entries.filter(
    (e): e is FrameEntry => e.kind === "frame" && e.path === path && isLive(e),
  );
  const slot = frameSlot(held, path);
  for (const e of frames) e.placed = slot !== undefined && !e.removed && !e.failed;
  return slot ? reframe(s, slot, frames, path) : false;
}

const isLive = (e: Entry): boolean => !e.bad && !e.inert;

function purge(s: State): void {
  const kept = s.entries.filter((e) => !e.removed);
  s.entries.splice(0, s.entries.length, ...kept);
}

const snapshotOf = (s: State): string => s.entries.map((e) => `${e.path} ${stateOf(e)}`).join("\n");

// Listeners are told after the current task, so one that adds or removes a page runs outside the
// settling that told it, and once for every change made in that task.
function tellChanges(s: State): void {
  if (s.telling || snapshotOf(s) === s.told) return;
  s.telling = true;
  s.deps.later(() => {
    s.telling = false;
    const now = snapshotOf(s);
    if (now === s.told) return;
    s.told = now;
    for (const listener of Array.from(s.listeners)) quietly(listener);
  });
}

function placeAll(s: State, held: HeldList): boolean {
  const live = s.entries.filter(isLive);
  const pages = live
    .filter((e): e is PageEntry => e.kind === "page")
    .map((e) => applyPage(s, held, e));
  const paths = new Set(live.filter((e) => e.kind === "frame").map((e) => e.path));
  const frames = Array.from(paths, (path) => applyFrames(s, held, path));
  return [...pages, ...frames].includes(true);
}

function apply(s: State, held: HeldList | null): boolean {
  if (!held) for (const e of s.entries) [e.placed, e.taken] = [false, false];
  const changed = held ? placeAll(s, held) : false;
  purge(s);
  tellChanges(s);
  return changed;
}

const attempt = (s: State): void => quietly(() => s.keeper.settle());

function remove(s: State, e: Entry): void {
  if (e.removed || !s.entries.includes(e)) return;
  [e.removed, e.placed, e.taken, e.failed] = [true, false, false, false];
  attempt(s);
}

function handleOf(s: State, e: Entry): ClientPage {
  return Object.freeze({
    path: e.path,
    state: () => stateOf(e),
    remove: () => remove(s, e),
  });
}

function enter(s: State, e: Entry): ClientPage {
  s.entries.push(e);
  if (isLive(e)) attempt(s);
  else tellChanges(s);
  return handleOf(s, e);
}

const nextRank = (s: State): Rank =>
  Object.freeze({ at: s.deps.clock(), tie: s.deps.tie, seq: s.seq++ });

function baseOf(s: State, path: unknown, call: unknown): EntryBase {
  const inert = !s.drawing || typeof call !== "function";
  return {
    path: String(path),
    bad: !isClientPath(path),
    inert,
    placed: false,
    taken: false,
    failed: inert,
    removed: false,
  };
}

function page(s: State, path: string, draw: () => unknown): ClientPage {
  const base = baseOf(s, path, draw);
  const mark = Object.freeze({ path: base.path, rank: nextRank(s) });
  return enter(s, { ...base, kind: "page", page: draw, mark, built: null });
}

function frame(s: State, path: string, call: ClientPageFrame): ClientPage {
  const base = baseOf(s, path, call);
  const e = { ...base, kind: "frame" } as FrameEntry;
  const layer: Layer = Object.freeze({
    rank: nextRank(s),
    frame: call,
    failed: () => {
      e.failed = true;
      s.keeper.soon();
    },
  });
  s.ours.add(layer);
  return enter(s, Object.assign(e, { layer }));
}

function stop(s: State): void {
  for (const e of s.entries) [e.removed, e.placed, e.taken, e.failed] = [true, false, false, false];
  attempt(s);
}

function report(s: State): ClientPagesReport {
  let router = false;
  quietly(() => {
    router = s.keeper.held() !== null;
  });
  return Object.freeze({
    router,
    pages: Object.freeze(s.entries.map((e) => Object.freeze({ path: e.path, state: stateOf(e) }))),
  });
}

/**
 * The reader of the client's pages, over the calls given rather than the global ones.
 * @category Client pages
 */
export function clientPagesOver(deps: ClientPagesDeps): ClientPages {
  const s = {
    deps,
    drawing: drawingOf(deps.react),
    entries: [],
    listeners: new Set(),
    ours: new WeakSet(),
    seq: 0,
    told: "",
    telling: false,
  } as unknown as State;
  s.keeper = keeperOver({
    document: deps.document,
    find: () => routerIn({ document: deps.document, main: deps.main() }),
    refresh: routerAgain,
    apply: (held) => apply(s, held),
    active: () => s.entries.some(isLive),
    follow: deps.follow,
    moves: deps.moves,
    after: deps.after,
    later: deps.later,
    now: deps.now,
  });
  return Object.freeze({
    page: (path: string, draw: () => unknown) => page(s, path, draw),
    frame: (path: string, call: ClientPageFrame) => frame(s, path, call),
    subscribe: (listener: () => void) => {
      s.listeners.add(listener);
      return () => {
        s.listeners.delete(listener);
      };
    },
    report: () => report(s),
    stop: () => stop(s),
  });
}
