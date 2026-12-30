// Components of the caller's kept mounted in the client's main tree. Each one is an element put at
// the end of the list a mount root draws, a record above the router that draws its props' children
// and renders again on its own, and is drawn there inside a boundary with the caller's React. From
// there a component can carry portals to elements of the client's in any of its documents. When the
// client makes the list anew the element enters again, in the mount root whose list was made anew
// the fewest times, the farthest from the router among equals. Copies of the package read each
// other's marks in every mount root: a newer mount with the same name takes it from an older one.
import { type Drawing, drawingOf } from "./client-drawing";
import { memberOf, quietly } from "./client-reads";
import {
  type HeldList,
  type Keeper,
  type Rank,
  asRank,
  keeperOver,
  mountRootAgain,
  mountRootsAbove,
  ranksAfter,
  routerIn,
  takeOutWhere,
} from "./client-router";
import type { ClientPagesDeps } from "./client-pages";

/**
 * Where a component of yours stands: waiting for the mount root, or for its first mounting;
 * mounted; kept out by a mount of another copy made later with the same name; or failed, because
 * it threw or the React given cannot draw.
 * @since 0.6.0
 */
export type ClientMountState = "waiting" | "mounted" | "taken" | "failed";

/**
 * A component of yours kept mounted in the client's main tree.
 * @since 0.6.0
 */
export interface ClientMount {
  /** The name it was mounted under. */
  readonly name: string;
  /** Where it stands. */
  state(): ClientMountState;
  /**
   * Takes it out of the client's tree; nothing of it stays. Safe to call twice. It then answers
   * `waiting`, and never enters again.
   */
  remove(): void;
}

/**
 * What a reader of the client's mounts finds now.
 * @since 0.6.0
 */
export interface ClientMountsReport {
  /** Whether the mount root was found in the client's tree. */
  readonly root: boolean;
  /** Each mount not taken off, with where it stands. */
  readonly mounts: readonly { readonly name: string; readonly state: ClientMountState }[];
}

/**
 * Components of your own kept mounted in the client's main tree.
 * @since 0.6.0
 */
export interface ClientMounts {
  /**
   * Keeps `component` mounted in the client's main tree while it runs; `name` is unique among
   * copies. Never throws.
   */
  keep(name: string, component: () => unknown): ClientMount;
  /** Tells when any mount's state may have changed; answers the remover. */
  subscribe(listener: () => void): () => void;
  /** What the reader finds now. */
  report(): ClientMountsReport;
  /** Takes every mount of this reader out. */
  stop(): void;
}

/**
 * What the reader of the client's mounts is made over: the same calls as the pages' reader.
 * @category Client mounts
 */
export type ClientMountsDeps = ClientPagesDeps;

/**
 * The prop of a mount's element that carries the package's mark.
 * @category Client mounts
 */
export const CLIENT_MOUNT_MARK = "clientMount";

const MOUNT_KEY = "client-mount:";

interface MountMark {
  readonly name: string;
  readonly rank: Rank;
}

interface Entry {
  readonly name: string;
  readonly mark: MountMark;
  inert: boolean;
  element: unknown;
  placed: boolean;
  taken: boolean;
  failed: boolean;
  mounted: boolean;
  removed: boolean;
}

// The mount roots of the last search, farthest from the router first, the one in use, and how many
// times the client made the list of each anew.
interface Roots {
  all: readonly HeldList[];
  at: number;
  readonly remade: number[];
}

interface State {
  readonly deps: ClientMountsDeps;
  readonly roots: Roots;
  readonly drawing: Drawing | null;
  readonly entries: Entry[];
  readonly listeners: Set<() => void>;
  keeper: Keeper;
  seq: number;
  told: string;
}

function mountMarkOf(element: unknown): MountMark | undefined {
  const mark = memberOf(memberOf(element, "props"), CLIENT_MOUNT_MARK);
  return typeof memberOf(mark, "name") === "string" && asRank(memberOf(mark, "rank"))
    ? (mark as MountMark)
    : undefined;
}

function stateOf(e: Entry): ClientMountState {
  if (e.failed) return "failed";
  if (e.taken) return "taken";
  return e.placed && e.mounted ? "mounted" : "waiting";
}

// Each entry's element has a key of its own, so React mounts the boundary of a copy that takes
// the name instead of handing it the boundary of the copy that held it, which never tells it.
const keyOf = (mark: MountMark): string =>
  `${MOUNT_KEY}${mark.name}:${mark.rank.at}:${mark.rank.tie}:${mark.rank.seq}`;

function elementOf(s: State, e: Entry, component: () => unknown): unknown {
  const d = s.drawing as Drawing;
  const told = (change: () => void) => () => {
    change();
    s.keeper.soon();
  };
  return d.createElement(d.Boundary, {
    key: keyOf(e.mark),
    draw: () => d.createElement(component, {}),
    onMounted: told(() => {
      [e.mounted, e.failed] = [true, false];
    }),
    onFailed: told(() => {
      e.failed = true;
    }),
    onUnmounted: told(() => {
      e.mounted = false;
    }),
    [CLIENT_MOUNT_MARK]: e.mark,
  });
}

const newerIn = (e: Entry, marks: readonly (MountMark | undefined)[]): boolean =>
  marks.some(
    (mark) => mark && mark !== e.mark && mark.name === e.name && ranksAfter(mark.rank, e.mark.rank),
  );

const marksIn = (roots: readonly HeldList[]) => roots.flatMap((root) => root.list.map(mountMarkOf));

// The lists of the other mount roots as they are now, where another copy may keep the same name.
const othersOf = ({ all, at }: Roots): HeldList[] =>
  all.flatMap((root, place) => (place === at ? [] : (mountRootAgain(root) ?? [])));

function applyMount(held: HeldList, e: Entry, elsewhere: ReturnType<typeof marksIn>): boolean {
  const marks = held.list.map(mountMarkOf);
  const mine = (element: unknown) => mountMarkOf(element) === e.mark;
  e.taken = !e.removed && newerIn(e, [...marks, ...elsewhere]);
  e.placed = !e.taken && !e.removed;
  if (!e.placed) return takeOutWhere(held.list, mine);
  if (marks.includes(e.mark)) return false;
  takeOutWhere(held.list, (element) => mountMarkOf(element)?.name === e.name);
  held.list.push(e.element);
  return true;
}

function purge(s: State): void {
  const kept = s.entries.filter((e) => !e.removed);
  s.entries.splice(0, s.entries.length, ...kept);
}

function tellChanges(s: State): void {
  const now = s.entries.map((e) => `${e.name} ${stateOf(e)}`).join("\n");
  if (now === s.told) return;
  s.told = now;
  s.deps.later(() => {
    for (const listener of Array.from(s.listeners)) quietly(listener);
  });
}

function apply(s: State, held: HeldList | null): boolean {
  const live = s.entries.filter((one) => !one.inert);
  if (!held) for (const e of live) [e.placed, e.taken] = [false, false];
  const elsewhere = marksIn(othersOf(s.roots));
  const changed = held ? live.map((e) => applyMount(held, e, elsewhere)).includes(true) : false;
  purge(s);
  tellChanges(s);
  return changed;
}

// The farthest of the mount roots whose list was made anew the fewest times.
function steadiest({ all, remade }: Roots): number {
  const counts = all.map((_, place) => remade[place] ?? 0);
  return Math.max(0, counts.indexOf(Math.min(...counts)));
}

// The mount roots lie above the client's router, so the router is looked for first.
function findRoot(deps: ClientMountsDeps, roots: Roots): HeldList | null {
  const router = routerIn({ document: deps.document, main: deps.main() });
  roots.all = router ? mountRootsAbove(router) : [];
  roots.at = steadiest(roots);
  return roots.all[roots.at] ?? null;
}

const isRemade = (root: HeldList): boolean => {
  const now = mountRootAgain(root);
  return now !== null && now.list !== root.list;
};

// Nothing for a list made anew: the mounts have left with the old one, so the place is chosen
// again. A record the client renders anew makes the lists below it anew too, so each is looked at.
function sameRoot(held: HeldList, roots: Roots): HeldList | null {
  if (!isRemade(held)) return mountRootAgain(held);
  roots.all.forEach((root, place) => {
    if (isRemade(root)) roots.remade[place] = (roots.remade[place] ?? 0) + 1;
  });
  return null;
}

const attempt = (s: State): void => quietly(() => s.keeper.settle());

function remove(s: State, e: Entry): void {
  if (e.removed || !s.entries.includes(e)) return;
  [e.removed, e.placed, e.taken, e.failed] = [true, false, false, false];
  attempt(s);
}

function entryOf(s: State, name: string, component: () => unknown): Entry {
  const inert = !s.drawing || typeof component !== "function" || typeof name !== "string";
  const rank = Object.freeze({ at: s.deps.clock(), tie: s.deps.tie, seq: s.seq++ });
  const e: Entry = {
    name: String(name),
    mark: Object.freeze({ name: String(name), rank }),
    inert,
    element: null,
    placed: false,
    taken: false,
    failed: inert,
    mounted: false,
    removed: false,
  };
  if (!inert) quietly(() => (e.element = elementOf(s, e, component)));
  return e;
}

function keep(s: State, name: string, component: () => unknown): ClientMount {
  const e = entryOf(s, name, component);
  if (e.element === null) [e.inert, e.failed] = [true, true];
  s.entries.push(e);
  if (e.inert) tellChanges(s);
  else attempt(s);
  return Object.freeze({ name: e.name, state: () => stateOf(e), remove: () => remove(s, e) });
}

function stop(s: State): void {
  for (const e of s.entries) [e.removed, e.placed, e.taken, e.failed] = [true, false, false, false];
  attempt(s);
}

function report(s: State): ClientMountsReport {
  let root = false;
  quietly(() => {
    root = s.keeper.held() !== null;
  });
  return Object.freeze({
    root,
    mounts: Object.freeze(s.entries.map((e) => Object.freeze({ name: e.name, state: stateOf(e) }))),
  });
}

/**
 * The reader of the client's mounts, over the calls given rather than the global ones.
 * @category Client mounts
 */
export function clientMountsOver(deps: ClientMountsDeps): ClientMounts {
  const roots: Roots = { all: [], at: 0, remade: [] };
  const s = {
    deps,
    roots,
    drawing: drawingOf(deps.react),
    entries: [],
    listeners: new Set(),
    seq: 0,
    told: "",
  } as unknown as State;
  s.keeper = keeperOver({
    document: deps.document,
    find: () => findRoot(deps, roots),
    refresh: (held) => sameRoot(held, roots),
    apply: (held) => apply(s, held),
    active: () => s.entries.some((e) => !e.inert),
    follow: deps.follow,
    moves: deps.moves,
    after: deps.after,
    later: deps.later,
    now: deps.now,
  });
  return Object.freeze({
    keep: (name: string, component: () => unknown) => keep(s, name, component),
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
