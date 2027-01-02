// Pages of the caller's own on the client's router, and frames around the client's own pages. A
// page is a route element put first in the router's list, drawn with the caller's React inside a
// boundary; a frame is a route element of its own put right before the client's, which stays as
// it is, so whatever else changes the client's page or reads it finds it as if no frame were
// there. The keeper puts both back when the client makes the list anew. Copies of the package read
// each other's marks: a newer page at the same path takes it from an older one, and the frames of
// every copy at one route are applied together, the one made last outermost.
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
import { usingUpPageStray } from "./stray-press";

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
   * with the client's React. The A that opens it does nothing in it: the first A is used up when it
   * comes as the page shows, before any other button. Never throws.
   */
  page(path: string, page: () => unknown): ClientPage;
  /**
   * A frame around the page the client draws at `path`: `frame` gets that page and answers the one
   * to draw. The frames at one path, of every copy of the package, apply in the order they were
   * made, each getting the page the one before answered, so the frame made last is outermost.
   * The path matches the client's in any case, with or without a `/` at its end and with any name
   * for a parameter; the last one may end in `?`, for a route that can do without it. `/shelf/:id?`
   * and `/shelf/:id` are two routes: a frame at one answers `waiting` while the client has only the
   * other. The client's route stays as it is, so what another program makes of its page is framed
   * too, and stays once the frame is taken off. Never throws.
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
 * The prop of a frame's route element that carries the frames a copy has at that route.
 * @category Client pages
 */
export const CLIENT_PAGE_FRAME_MARK = "clientPageFrame";

const PAGE_KEY = "client-page:";
const FRAME_KEY = "client-frame:";

interface PageMark {
  readonly path: string;
  readonly rank: Rank;
}

interface Layer {
  readonly rank: Rank;
  readonly path: string;
  readonly frame: ClientPageFrame;
  readonly failed: () => void;
}

interface FrameMark {
  readonly owner: object;
  readonly layers: readonly Layer[];
}

// The frames a copy has at one of the client's routes: the element they are drawn by, what it was
// made from, and the page to draw.
interface Framed {
  readonly key: string;
  readonly view: unknown;
  list: unknown[];
  route: unknown;
  /** The client's page the element was given as its children. */
  content: unknown;
  made: readonly unknown[];
  page: unknown;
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
  built: { readonly type: unknown; readonly turn: number; readonly element: unknown } | null;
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
  /** Tells this copy's frames from those of others. */
  readonly owner: object;
  readonly framed: Map<string, Framed>;
  keeper: Keeper;
  seq: number;
  /** How many frames of this copy are being called now. */
  calls: number;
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

// A route of the client's may end in a parameter it can do without, such as `/shelf/:id?`.
const isFramePath = (path: unknown): path is string =>
  typeof path === "string" && isClientPath(path.replace(/(\/:\w+)\?(?=\/?$)/, "$1"));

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
  typeof memberOf(value, "path") === "string" &&
  typeof memberOf(value, "frame") === "function" &&
  typeof memberOf(value, "failed") === "function";

function frameMarkOf(element: unknown): FrameMark | undefined {
  const mark = memberOf(memberOf(element, "props"), CLIENT_PAGE_FRAME_MARK);
  const layers = memberOf(mark, "layers");
  return memberOf(mark, "owner") !== undefined && Array.isArray(layers) && layers.every(isLayer)
    ? (mark as FrameMark)
    : undefined;
}

function stateOf(e: Entry): ClientPageState {
  if (e.bad) return "bad-path";
  if (e.failed) return "failed";
  if (e.taken) return "taken";
  return e.placed ? "added" : "waiting";
}

function countTypes(slots: readonly Slot[]): Map<unknown, number> {
  const counts = new Map<unknown, number>();
  const routes = slots.filter(
    ({ element }) => pathsOf(element).length > 0 && !frameMarkOf(element),
  );
  for (const slot of routes) {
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
  return pathsOf(element).some((theirs) => clashes(e.path, theirs));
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

// The A that opened the page is not for the control the page then has the focus on.
function guarding(s: State): (() => void) | undefined {
  const shownIn = s.deps.main() ?? s.deps.document;
  return shownIn ? usingUpPageStray(shownIn, s.deps.clock) : undefined;
}

// What a path shows, for every reader that draws with the same React: a page that takes the place of
// one on screen is drawn by the same boundary, which once it failed draws nothing more.
interface Stand {
  /** Tells the boundary there from one drawn after it failed. */
  turn: number;
  /** Whether what is on screen failed. */
  isFailed: boolean;
}

const STANDS = new WeakMap<Drawing, Map<string, Stand>>();

function standAt(d: Drawing, path: string): Stand {
  const stands = STANDS.get(d) ?? new Map<string, Stand>();
  STANDS.set(d, stands);
  const stand = stands.get(path) ?? { turn: 0, isFailed: false };
  stands.set(path, stand);
  return stand;
}

function boundaryAt(s: State, e: PageEntry, stand: Stand, turn: number): unknown {
  const d = s.drawing as Drawing;
  // Nobody opened a page that takes the place of a failed one on screen.
  let isOpened = !stand.isFailed;
  return d.createElement(d.Boundary, {
    key: turn,
    draw: () => d.createElement(e.page, {}),
    onMounted: () => {
      e.failed = false;
      Object.assign(stand, { turn, isFailed: false });
      s.keeper.soon();
      const guard = isOpened ? guarding(s) : undefined;
      isOpened = true;
      return guard;
    },
    onFailed: () => {
      e.failed = true;
      Object.assign(stand, { turn, isFailed: true });
      s.keeper.soon();
    },
    // A page that leaves the tree may have left with the list the client made anew.
    onUnmounted: () => {
      stand.isFailed = false;
      s.keeper.soon();
    },
  });
}

function pageElement(s: State, e: PageEntry, type: unknown): unknown {
  const d = s.drawing as Drawing;
  const stand = standAt(d, e.path);
  const turn = stand.isFailed ? stand.turn + 1 : stand.turn;
  const built = e.built;
  if (built && built.type === type && built.turn === turn) return built.element;
  const element = d.createElement(type, {
    key: `${PAGE_KEY}${e.path}`,
    path: e.path,
    children: boundaryAt(s, e, stand, turn),
    [CLIENT_PAGE_MARK]: e.mark,
  });
  e.built = { type, turn, element };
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

const sameItems = (one: readonly unknown[], other: readonly unknown[]): boolean =>
  one.length === other.length && one.every((item, at) => item === other[at]);

// A new page is drawn inside a boundary that draws the page before it once it throws.
function guarded(d: Drawing, layer: Layer, before: unknown, after: unknown): unknown {
  return d.createElement(d.Boundary, {
    draw: () => after,
    fallback: before,
    onFailed: layer.failed,
  });
}

// The page a frame answers; the page it got once it threw, which takes the frame off.
function throughFrame(d: Drawing, page: unknown, layer: Layer): unknown {
  try {
    const next = layer.frame(page, layer.path);
    return next === undefined || next === page ? page : guarded(d, layer, page, next);
  } catch {
    quietly(layer.failed);
    return page;
  }
}

const contentOf = (element: unknown): unknown => memberOf(memberOf(element, "props"), "children");

// The same route, whoever spells its path: one whole text for the paths it answers to.
const routeKeyOf = (element: unknown): string => Array.from(new Set(pathsOf(element))).join(" ");

const looseOf = (path: string): string =>
  segmentsOf(path)
    .map((segment) => segment.replace(/^:\w+/, ":"))
    .join("/");

const isPageMarked = (element: unknown): boolean =>
  pageMarkOf(element) !== undefined || frameMarkOf(element) !== undefined;

// A route draws a page a frame can take when the page is its children.
const clientRoutesIn = (list: unknown): Slot[] =>
  (slotsOf(list) ?? []).filter(
    ({ items, element }) =>
      !isPageMarked(element) && contentOf(element) !== undefined && !Object.isFrozen(items),
  );

// The client's route at a path: spelled as asked, or else told apart by nothing but its spelling.
function routeFor(routes: readonly Slot[], path: string): Slot | undefined {
  const loose = looseOf(path);
  return (
    routes.find(({ element }) => pathsOf(element).includes(path)) ??
    routes.find(({ element }) => pathsOf(element).some((theirs) => looseOf(theirs) === loose))
  );
}

const routeAt = (list: unknown, key: string): Slot | undefined =>
  clientRoutesIn(list).find(({ element }) => routeKeyOf(element) === key);

const framesAt = (list: unknown, key: string): Slot[] =>
  (slotsOf(list) ?? []).filter(
    ({ element }) => frameMarkOf(element) !== undefined && routeKeyOf(element) === key,
  );

// The frames of those elements and the ones given, the one made last at the end.
const layersOf = (frames: readonly Slot[], own: readonly Layer[] = []): readonly Layer[] =>
  [...frames.flatMap(({ element }) => frameMarkOf(element)?.layers ?? []), ...own].sort(byRank);

// Another program may put another page in the route, or change the page's own element.
const partsOf = (page: unknown): unknown[] =>
  [page].flat().flatMap((one) => [one, memberOf(one, "type"), memberOf(one, "props")]);

// All the page drawn depends on, to compare with what it was made from.
const madeFrom = (route: unknown, content: unknown, layers: readonly Layer[]): unknown[] => [
  route,
  ...partsOf(content),
  ...layers,
];

// Makes the page again when what it was made from changed; answers whether it did.
function makePage(
  s: State,
  f: Framed,
  route: unknown,
  content: unknown,
  layers: readonly Layer[],
): boolean {
  const made = madeFrom(route, content, layers);
  if (sameItems(f.made, made)) return false;
  const d = s.drawing as Drawing;
  const page = layers.reduce((before, layer) => throughFrame(d, before, layer), content);
  Object.assign(f, { route, made, page });
  return true;
}

// Another program may have changed the route, or the frame's own element, since it was placed.
// The page is drawn as it is now; answers whether the list is behind it.
function catchUp(s: State, f: Framed, given: unknown): boolean {
  const route = routeAt(f.list, f.key)?.element;
  if (!route) return true;
  const isGiven = given !== f.content;
  const layers = layersOf(framesAt(f.list, f.key));
  return makePage(s, f, route, isGiven ? given : contentOf(route), layers) || isGiven;
}

// Draws the client's route with the framed page in it, as the router would have drawn the route.
function framedRoute(s: State, key: string): Framed {
  const f = {
    key,
    list: [],
    route: null,
    content: null,
    made: [],
    page: null,
  } as unknown as Framed;
  const view = (given: object) => {
    if (catchUp(s, f, memberOf(given, "children"))) s.keeper.soon();
    const props = { ...given, ...(memberOf(f.route, "props") as object), children: f.page };
    const d = s.drawing as Drawing;
    // The route may leave with the window it was drawn in, which then tells nothing more.
    const leaving = { key: "leaving", draw: () => null, onUnmounted: () => s.keeper.soon() };
    return [
      d.createElement(memberOf(f.route, "type"), { ...props, key: "route" }),
      d.createElement(d.Boundary, leaving),
    ];
  };
  return Object.assign(f, { view });
}

// Its path is a list, so that a program that looks for the client's route by its path finds the
// client's own element, and its children are the client's page.
function frameElement(s: State, f: Framed, own: readonly Layer[]): unknown {
  const paths = pathsOf(f.route);
  return (s.drawing as Drawing).createElement(f.view, {
    ...(memberOf(f.route, "props") as object),
    key: `${FRAME_KEY}${s.deps.tie}:${f.key}`,
    path: [...paths, paths[0]],
    [CLIENT_PAGE_MARK]: Object.freeze({ path: paths[0], rank: own[0].rank }),
    [CLIENT_PAGE_FRAME_MARK]: Object.freeze({ owner: s.owner, layers: Object.freeze(own) }),
  });
}

const isOwn = (s: State, element: unknown): boolean => frameMarkOf(element)?.owner === s.owner;

function setContent(d: Drawing, { items, at, element }: Slot, children: unknown): void {
  const props = memberOf(element, "props") as Record<string, unknown>;
  if (!Object.isFrozen(props)) props.children = children;
  else {
    const key = memberOf(element, "key") ?? undefined;
    items[at] = d.createElement(memberOf(element, "type"), { ...props, key, children });
  }
}

// What another program put in a frame's element was meant for the client's route.
function passOn(s: State, list: unknown[], f: Framed): void {
  const mine = framesAt(list, f.key).find(({ element }) => isOwn(s, element));
  const route = routeAt(list, f.key);
  const content = contentOf(mine?.element);
  if (!route || content === undefined || content === f.content) return;
  setContent(s.drawing as Drawing, route, content);
}

// The frames to draw, by the route they frame.
function wantedFrames(s: State, list: unknown[]): Map<string, Layer[]> {
  const routes = clientRoutesIn(list);
  const wanted = new Map<string, Layer[]>();
  const want = (e: FrameEntry) => {
    const route = routeFor(routes, e.path);
    e.placed = route !== undefined;
    if (!route) return;
    const key = routeKeyOf(route.element);
    wanted.set(key, [...(wanted.get(key) ?? []), e.layer]);
  };
  s.entries.filter((e): e is FrameEntry => e.kind === "frame" && isWanted(e)).forEach(want);
  return wanted;
}

function framedFor(s: State, key: string): Framed {
  const f = s.framed.get(key) ?? framedRoute(s, key);
  s.framed.set(key, f);
  return f;
}

const isBefore = (one: Slot, route: Slot): boolean =>
  one.items === route.items && one.at < route.at;

// Put in place of the one it was drawn by before, or else before those of the other copies.
function putFrame(s: State, f: Framed, own: readonly Layer[]): void {
  const before = framesAt(f.list, f.key).find((one) => isOwn(s, one.element));
  takeOutWhere(f.list, (element) => isOwn(s, element) && routeKeyOf(element) === f.key);
  const route = routeAt(f.list, f.key) as Slot;
  const others = framesAt(f.list, f.key).filter((one) => isBefore(one, route));
  const first = [...others, route][0].at;
  const at = before?.items === route.items ? Math.min(before.at, route.at) : first;
  route.items.splice(at, 0, frameElement(s, f, own));
}

function placeFrames(s: State, list: unknown[], key: string, own: readonly Layer[]): boolean {
  const route = routeAt(list, key) as Slot;
  const frames = framesAt(list, key);
  const isMine = (one: Slot) => isOwn(s, one.element);
  const layers = layersOf(
    frames.filter((one) => !isMine(one)),
    own,
  );
  const f = framedFor(s, key);
  const content = contentOf(route.element);
  const isPlaced =
    f.list === list &&
    f.content === content &&
    frames.some((one) => isMine(one) && isBefore(one, route));
  if (!makePage(s, f, route.element, content, layers) && isPlaced) return false;
  Object.assign(f, { list, content });
  putFrame(s, f, own);
  return true;
}

function applyFrames(s: State, { list }: HeldList): boolean {
  for (const f of s.framed.values()) passOn(s, list, f);
  const wanted = wantedFrames(s, list);
  const isLeft = (element: unknown) => isOwn(s, element) && !wanted.has(routeKeyOf(element));
  const left = takeOutWhere(list, isLeft);
  for (const key of Array.from(s.framed.keys())) if (!wanted.has(key)) s.framed.delete(key);
  const placed = Array.from(wanted, ([key, own]) => placeFrames(s, list, key, own));
  return left || placed.includes(true);
}

const isLive = (e: Entry): boolean => !e.bad && !e.inert;

const isWanted = (e: Entry): boolean => isLive(e) && !e.removed && !e.failed;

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
  const pages = s.entries
    .filter((e): e is PageEntry => e.kind === "page" && isLive(e))
    .map((e) => applyPage(s, held, e));
  return [...pages, applyFrames(s, held)].includes(true);
}

function apply(s: State, held: HeldList | null): boolean {
  if (!held) for (const e of s.entries) [e.placed, e.taken] = [false, false];
  const changed = held ? placeAll(s, held) : false;
  purge(s);
  tellChanges(s);
  return changed;
}

// What a frame asks for while it is called is settled after the call.
const attempt = (s: State): void =>
  quietly(() => (s.calls > 0 ? s.keeper.soon() : s.keeper.settle()));

function called(s: State, call: ClientPageFrame, page: unknown, path: string): unknown {
  s.calls++;
  try {
    return call(page, path);
  } finally {
    s.calls--;
  }
}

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

function baseOf(s: State, path: unknown, call: unknown, isPath = isClientPath): EntryBase {
  const inert = !s.drawing || typeof call !== "function";
  return {
    path: String(path),
    bad: !isPath(path),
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
  const base = baseOf(s, path, call, isFramePath);
  const e = { ...base, kind: "frame" } as FrameEntry;
  const layer: Layer = Object.freeze({
    rank: nextRank(s),
    path: base.path,
    frame: (before: unknown, at: string) => called(s, call, before, at),
    failed: () => {
      e.failed = true;
      s.keeper.soon();
    },
  });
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
    owner: Object.freeze({}),
    framed: new Map(),
    seq: 0,
    calls: 0,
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
