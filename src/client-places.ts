// The places reader: finds where the client holds the Quick Access panel's window and its own tabs
// and, while one shows, the parts of its game menu, and hands out reads of them. It reads when
// asked and changes nothing in the client, not even for a render.
import {
  type PluginRoot,
  RECORDS_LIMIT,
  type Reading,
  TOTAL_LIMIT,
  absentDetail,
  buildOf,
  buildsOf,
  classOfDocument,
  isUnnamedBuild,
  outsideRoots,
  refusalOf,
  rootsOf,
  tell,
} from "./client-ui";
import type { ConfirmationContext } from "./confirm";
import type { CriteriaRecord, VerifiedBuild } from "./criteria";
import type { Candidate, Outcome } from "./criteria-evaluation";
import {
  GAME_MENU_PROPS,
  GAME_MENU_RECORD,
  MENU_INITIAL_ITEM,
  type MenuList,
  type MenuParts,
  type OwnElement,
  menuListOf,
  topLevelListOf,
} from "./game-menu";
import { type MountedIndex, indexing, memoizedListOf } from "./mounted";
import {
  PANEL_LIST_INPUTS,
  PANEL_ROOT,
  PANEL_ROOT_RECORD,
  panelChain,
  panelDocumentOf,
  readPanel,
  rootCommitted,
} from "./quick-access";
import {
  QUICK_ACCESS_TABS_RECORD,
  type QuickAccessTabs,
  tabsInList,
  tabsOver,
} from "./quick-access-tabs";
import { type Resolution, listRecords, listTypes, settling } from "./resolve";
import { type ClientScope, timerAfter } from "./scope";
import { SEARCHES, inTurn, restOf, searchesLeft } from "./searches";
import { hookStates } from "./tree";
import { type Work, perform, timerOf } from "./work";

/**
 * Why a place is not handed out. A next read may still find one left `not-read`, `not-found`,
 * `several-candidates`, `confirmation-failed`, `no-tree` or `not-reached`, which is a place the
 * read ended before it looked for; `unverified` stands.
 */
export type PlaceReason =
  | "not-read"
  | "not-found"
  | "several-candidates"
  | "confirmation-failed"
  | "unverified"
  | "no-tree"
  | "not-reached";

/** The places the reader looks for, as `ClientPlaces` names them. */
export type PlaceName = "quickAccess" | "gameMenu" | "quickAccessTabs";

/** One place, as the last read left it. */
export interface PlaceReport {
  /** The place, as `ClientPlaces` names it. */
  readonly name: PlaceName;
  /** Whether the place is handed out now. */
  readonly found: boolean;
  /** Why the place is absent; only while it is. */
  readonly reason?: PlaceReason;
  /** Counts and kinds that say more about the reason; never a name or a text of the client's. */
  readonly detail?: string;
  /** What the last search of this place took, in milliseconds. */
  readonly durationMs: number;
  /** The client builds this place's reading is verified on. */
  readonly verifiedBuilds: readonly string[];
  /** How many more reads look for this place without delay; `canJoin` says whether any may. */
  readonly readsLeft: number;
  /**
   * Whether a read asked for later may still hand the place out. A place found before always
   * may, so ask as something happens (your content shows, the panel opens), never in a loop.
   * @since 0.7.0
   */
  readonly canJoin: boolean;
}

/** What the reader found, and why each absent place is absent. */
export interface ClientPlacesReport {
  /** The client build the user agent names, else the one the system's details give, or null. */
  readonly build: string | null;
  /** True when no place's record names that build. */
  readonly unnamedBuild: boolean;
  /** How many reads were made. */
  readonly reads: number;
  /** The mounted records the last read indexed. */
  readonly records: number;
  /** What the last read took, in milliseconds. */
  readonly durationMs: number;
  /** One line per place. */
  readonly places: readonly PlaceReport[];
}

/** Where the Quick Access panel's box lies now. */
export interface QuickAccessMeasure {
  /** The panel's root receives that the panel shows. */
  readonly shown: boolean;
  /**
   * The box lies wholly inside the main window, so the panel shows its whole window. False while
   * the panel is closed.
   */
  readonly wide: boolean;
  /** The width the narrow panel shows; null while wide, and while the panel is closed. */
  readonly narrow: number | null;
  /** The panel window's size. */
  readonly window: { readonly width: number; readonly height: number };
}

/**
 * The Quick Access panel's box: the element of the main window that holds the panel's window. Each
 * read follows the panel's root as it is when called, and answers null once the root left the
 * tree; `read` the places again then.
 */
export interface QuickAccessBox {
  /** The element of the main window that holds the panel's window. */
  element(): Element | null;
  /** The document the panel's tabs draw in. */
  panelDocument(): Document | null;
  /** Where the box lies now. */
  measure(): QuickAccessMeasure | null;
}

/** The client's game menu, read while one showed. */
export interface GameMenu {
  /** The client's component that draws the context menu of one app. */
  readonly menu: unknown;
  /** The client's menu entry component. */
  readonly entry: unknown;
  /** The client's submenu component. */
  readonly submenu: unknown;
  /**
   * The props that make an entry or a submenu the one the focus starts on when its menu or
   * submenu opens.
   * @since 0.7.0
   */
  readonly initialItem: Readonly<Record<string, unknown>>;
  /** The menu's top-level list among the arrays of `output`, and its app; null when none is. */
  topLevelOf(output: unknown): MenuList | null;
}

/** Reads where the client draws the Quick Access panel and its game menu. */
export interface ClientPlaces {
  /** Null until a read finds it, and again once the panel's root left the tree. */
  readonly quickAccess: QuickAccessBox | null;
  /** Null until a read made while a game menu shows finds it. */
  readonly gameMenu: GameMenu | null;
  /** The client's own Quick Access tabs: null until a read finds the panel's root, and again once
   *  it left the tree. */
  readonly quickAccessTabs: QuickAccessTabs | null;
  /**
   * Looks for the places still absent in what the client has mounted by now. Call it when your
   * own content mounts or shows, and while a game menu shows; it never throws, and may take a
   * moment to answer.
   */
  read(): Promise<ClientPlacesReport>;
  /** What the reads so far found, without reading again. */
  report(): ClientPlacesReport;
  /** Tells `listener` after a place joined, changed or left; answers the remover. */
  subscribe(listener: () => void): () => void;
}

/**
 * What the places reader is made over.
 * @category Readers
 */
export interface PlacesDeps {
  /** The document, user agent and clock the reader reads by. */
  readonly scope: ClientScope;
  /** Tells the elements a plugin draws under, which are never taken as the client's. */
  readonly pluginRoot?: PluginRoot;
  /** Tells the entries the caller put in a game menu's list itself. */
  readonly ownElement?: OwnElement;
  /**
   * The records of the panel's root, the game menu and the Quick Access tabs; the package's own by
   * default. Each is validated once, as the reader is made.
   */
  readonly records?: {
    readonly quickAccess: CriteriaRecord;
    readonly gameMenu: CriteriaRecord;
    readonly quickAccessTabs?: CriteriaRecord;
  };
  /** Calls a task once the milliseconds given have passed; a timeout by default. */
  readonly after?: (ms: number, task: () => void) => () => void;
}

const BOX_BUILDS: readonly VerifiedBuild[] = Object.freeze([
  { build: "1795048523" },
  { build: "1795567705" },
  { build: "1797808375" },
  { build: "1797911173" },
  { build: "1798075442" },
]);

const MENU_ALONE_BUILDS: readonly VerifiedBuild[] = Object.freeze([
  { build: "1795567705" },
  { build: "1798075442" },
]);

/**
 * The builds on which each place is verified as this reader finds it. A place without one is
 * searched and reported, never handed out.
 * @category Readers
 */
export const PLACES_READ_ALONE: Readonly<Record<PlaceName, readonly VerifiedBuild[]>> =
  Object.freeze({
    quickAccess: BOX_BUILDS,
    gameMenu: MENU_ALONE_BUILDS,
    quickAccessTabs: QUICK_ACCESS_TABS_RECORD.verified,
  });

const OPEN: ReadonlySet<PlaceReason> = new Set([
  "not-read",
  "not-found",
  "several-candidates",
  "confirmation-failed",
  "no-tree",
  "not-reached",
]);

interface Place {
  readonly name: PlaceName;
  readonly record: CriteriaRecord;
  found: boolean;
  // The panel's root record, or the game menu's class.
  held: unknown;
  value: QuickAccessBox | GameMenu | QuickAccessTabs | null;
  reason: PlaceReason;
  detail: string | undefined;
  durationMs: number;
  // The searches since the reader was made or the place was last found, and when the last one began.
  searches: number;
  searchedAt: number;
  // Whether it was ever found: the client may take the panel away and make it anew at any time.
  known: boolean;
}

// The panel's root each box was made over, for the space beside the panel.
const BOX_ROOTS = new WeakMap<QuickAccessBox, unknown>();

/**
 * The panel's root record a box reads from, or null for one the package did not make.
 * @category Readers
 */
export const boxRootOf = (box: QuickAccessBox): unknown => BOX_ROOTS.get(box) ?? null;

function boxOver(root: unknown): QuickAccessBox {
  const element = (): Element | null => {
    const chain = panelChain(root, 0);
    return typeof chain === "string" ? null : chain.host;
  };
  const guarded =
    <T>(read: () => T | null) =>
    (): T | null => {
      try {
        return read();
      } catch {
        return null;
      }
    };
  const box: QuickAccessBox = Object.freeze({
    element: guarded(element),
    panelDocument: guarded(() => panelDocumentOf(root)),
    measure: guarded((): QuickAccessMeasure | null => {
      const chain = panelChain(root, 0);
      if (typeof chain === "string" || !chain.host) return null;
      const read = readPanel(chain.host, panelDocumentOf(root));
      if (typeof read === "string") return null;
      return { shown: chain.rootProps[PANEL_ROOT.shown] === true, ...read };
    }),
  });
  BOX_ROOTS.set(box, root);
  return box;
}

function menuOver(menu: unknown, parts: MenuParts, own?: OwnElement): GameMenu {
  return Object.freeze({
    menu,
    entry: parts.entry,
    submenu: parts.submenu,
    initialItem: MENU_INITIAL_ITEM,
    topLevelOf: (output: unknown) => topLevelListOf(output, parts, GAME_MENU_PROPS, own),
  });
}

// What a places reader keeps between reads.
interface PlacesState {
  readonly scope: ClientScope;
  readonly ownElement: OwnElement | undefined;
  readonly outsidePlugins: (record: unknown) => boolean;
  readonly quick: Place;
  readonly menu: Place;
  readonly tabs: Place;
  reads: number;
  indexed: number;
  lastDuration: number;
}

const placeOf = (name: PlaceName, record: CriteriaRecord): Place => ({
  name,
  record,
  found: false,
  held: undefined,
  value: null,
  reason: "not-read",
  detail: undefined,
  durationMs: 0,
  searches: 0,
  searchedAt: 0,
  known: false,
});

const placesIn = (state: PlacesState): Place[] => [state.quick, state.menu, state.tabs];

// A host's records, validated once as its reader is made: one refused is never searched and
// reads `unverified`, with what the rules found.
function refuseInvalid(places: readonly Place[]): void {
  for (const at of places) {
    const refusal = refusalOf(at.record);
    if (refusal) leave(at, "unverified", refusal);
  }
}

function leave(at: Place, reason: PlaceReason, detail?: string): void {
  at.found = false;
  at.held = undefined;
  at.value = null;
  at.reason = reason;
  at.detail = detail === "" ? undefined : detail;
}

function hold(
  at: Place,
  held: unknown,
  value: QuickAccessBox | GameMenu | QuickAccessTabs,
  notes: readonly string[],
): void {
  at.held = held;
  at.value = value;
  at.found = true;
  at.known = true;
  at.searches = 0;
  at.detail = notes.join("; ") || undefined;
}

const isOpen = (at: Place): boolean => !at.found && OPEN.has(at.reason);

const canJoin = (at: Place): boolean => isOpen(at) && (at.searches < SEARCHES || at.known);

// The box and the tabs are found only while the panel's root is in the committed tree.
const staleIn = (state: PlacesState): Place[] =>
  [state.quick, state.tabs].filter((at) => at.found && !rootCommitted(at.held));

function contextOver(
  state: PlacesState,
  index: MountedIndex,
  roots: readonly unknown[],
): ConfirmationContext {
  return {
    valueOf: () => undefined,
    render: () => ({ ok: false }),
    makeElement: () => null,
    classOf: (document) => classOfDocument(document, state.scope.document),
    hookStates,
    mounted: () => index,
    ownElement: state.ownElement,
    members: [],
    mainRoots: roots,
    treeWalkLimit: RECORDS_LIMIT,
  };
}

// What the classes that name an app met, when none of them drew a game menu's list.
function menuShortfall(
  types: readonly Candidate[],
  own: OwnElement | undefined,
): string | undefined {
  const records = types
    .filter((candidate) => candidate.kind === "class")
    .flatMap((candidate) => candidate.records ?? []);
  for (const record of records) {
    const met = menuListOf(record, GAME_MENU_PROPS, own);
    if (typeof met === "string" && met !== "the record names no app") return met;
  }
  return undefined;
}

// Leaves a place its search did not find; for a game menu, with what the classes that name an
// app met.
function leaveUnfound(
  state: PlacesState,
  at: Place,
  outcome: Extract<Outcome, { state: "unavailable" }>,
  notes: readonly string[],
  pool: readonly Candidate[],
): void {
  const met =
    at === state.menu && outcome.reason === "not-found"
      ? menuShortfall(pool, state.ownElement)
      : undefined;
  leave(at, outcome.reason, absentDetail(outcome, met, ...notes));
}

// The box read from the panel's root the search found; without an element holding the panel's
// window the place fails its confirmation.
function holdBox(at: Place, root: unknown, notes: readonly string[]): boolean {
  const chain = panelChain(root, 0);
  if (typeof chain === "string" || chain.host === null) {
    leave(
      at,
      "confirmation-failed",
      typeof chain === "string" ? chain : "no element holds the panel's window",
    );
    return false;
  }
  hold(at, root, boxOver(root), notes);
  return true;
}

// The game menu's parts, read again from a record of the class the search found.
function holdMenu(
  at: Place,
  type: unknown,
  index: MountedIndex,
  notes: readonly string[],
  own: OwnElement | undefined,
): boolean {
  const read = index
    .recordsOf(type)
    .map((record) => menuListOf(record, GAME_MENU_PROPS, own))
    .find((met) => typeof met !== "string");
  if (read === undefined || typeof read === "string") {
    leave(at, "confirmation-failed", "the list the search read is gone");
    return false;
  }
  hold(at, type, menuOver(type, read.parts, own), notes);
  return true;
}

// The tabs read from the panel's root the search found, once its list holds a tab of the client's.
function holdTabs(at: Place, root: unknown, notes: readonly string[]): boolean {
  const list = memoizedListOf(root, PANEL_LIST_INPUTS, { hookStates }) ?? [];
  if (tabsInList(list).length === 0) {
    leave(at, "confirmation-failed", "the panel's list holds none of the client's tabs");
    return false;
  }
  hold(at, root, tabsOver(root), notes);
  return true;
}

function holdFound(
  state: PlacesState,
  at: Place,
  candidate: Candidate,
  notes: readonly string[],
  index: MountedIndex,
): boolean {
  if (at === state.menu) return holdMenu(at, candidate.value, index, notes, state.ownElement);
  if (at === state.tabs) return holdTabs(at, candidate.record, notes);
  return holdBox(at, candidate.record, notes);
}

// What a search leaves at its place: the box, the menu's parts or the tabs, read from what it
// found, or the reason it found nothing.
function holdOrLeave(
  state: PlacesState,
  at: Place,
  { outcome, notes }: Resolution,
  pool: readonly Candidate[],
  index: MountedIndex,
): boolean {
  if (outcome.state === "unavailable") {
    leaveUnfound(state, at, outcome, notes, pool);
    return false;
  }
  return holdFound(state, at, outcome.candidate, notes, index);
}

function* search(state: PlacesState, at: Place, reading: Reading): Work<boolean> {
  const { scope } = state;
  const { index } = reading;
  const began = scope.now();
  at.searches++;
  at.searchedAt = began;
  const listed = at === state.menu ? listTypes(index) : listRecords(index);
  const pool = yield* listed;
  const resolution = yield* settling(at.record, pool, reading.ctx, { describe: false });
  yield "check";
  const found = holdOrLeave(state, at, resolution, pool, index);
  at.durationMs = scope.now() - began;
  return found;
}

function* readPlace(state: PlacesState, at: Place, reading: Reading): Work<boolean> {
  if (state.scope.now() - reading.started > TOTAL_LIMIT) {
    leave(at, "not-reached");
    return false;
  }
  yield "fresh";
  return yield* search(state, at, reading);
}

// A place whose panel root left the committed tree leaves, to be looked for again; answers
// whether one did.
function dropStale(state: PlacesState): boolean {
  const stale = staleIn(state);
  for (const at of stale) leave(at, "not-found", "the panel's root left the tree");
  return stale.length > 0;
}

// One read, which began at `started`.
function* readOnce(state: PlacesState, started: number): Work<boolean> {
  let changed = dropStale(state);
  const open = placesIn(state).filter(canJoin);
  const roots = rootsOf(state.scope);
  if (roots.length === 0) {
    for (const at of open) leave(at, "no-tree");
    return changed;
  }
  const index = yield* indexing(roots, RECORDS_LIMIT, state.outsidePlugins);
  state.indexed = index.records.length;
  const reading: Reading = { index, ctx: contextOver(state, index, roots), started };
  for (const at of open) changed = (yield* readPlace(state, at, reading)) || changed;
  return changed;
}

const restIn = (state: PlacesState): number | undefined =>
  staleIn(state).length > 0 ? 0 : restOf(placesIn(state).filter(canJoin), state.scope.now());

function placeLine(at: Place): PlaceReport {
  return {
    name: at.name,
    found: at.found,
    ...(at.found ? {} : { reason: at.reason }),
    ...(at.detail === undefined ? {} : { detail: at.detail }),
    durationMs: at.durationMs,
    verifiedBuilds: buildsOf(at.record.verified),
    readsLeft: isOpen(at) ? searchesLeft(at) : 0,
    canJoin: canJoin(at),
  };
}

function reportOf(state: PlacesState): ClientPlacesReport {
  const build = buildOf(state.scope);
  const lines = placesIn(state).map(placeLine);
  return {
    build,
    unnamedBuild: isUnnamedBuild(build, lines),
    reads: state.reads,
    records: state.indexed,
    durationMs: state.lastDuration,
    places: lines,
  };
}

/**
 * The places reader, over the scope and records given.
 * @category Readers
 */
export function placesOver(deps: PlacesDeps): ClientPlaces {
  const records = deps.records ?? {
    quickAccess: { ...PANEL_ROOT_RECORD, verified: PLACES_READ_ALONE.quickAccess },
    gameMenu: { ...GAME_MENU_RECORD, verified: PLACES_READ_ALONE.gameMenu },
  };
  const tabsRecord = records.quickAccessTabs ?? {
    ...QUICK_ACCESS_TABS_RECORD,
    verified: PLACES_READ_ALONE.quickAccessTabs,
  };
  const state: PlacesState = {
    scope: deps.scope,
    ownElement: deps.ownElement,
    outsidePlugins: outsideRoots(deps.pluginRoot),
    quick: placeOf("quickAccess", records.quickAccess),
    menu: placeOf("gameMenu", records.gameMenu),
    tabs: placeOf("quickAccessTabs", tabsRecord),
    reads: 0,
    indexed: 0,
    lastDuration: 0,
  };
  if (deps.records) refuseInvalid(placesIn(state));
  const listeners = new Set<() => void>();
  let nextReport: Promise<ClientPlacesReport> | null = null;

  async function read(): Promise<ClientPlacesReport> {
    const started = state.scope.now();
    const held = placesIn(state).map((at) => at.value);
    state.reads++;
    let changed = false;
    try {
      changed = await perform(readOnce(state, started), timerOf(state.scope, started));
    } catch {
      // A read never throws: what it settled stays, and what it had not stays as it was.
      changed = placesIn(state).some((at, index) => at.value !== held[index]);
    }
    state.lastDuration = state.scope.now() - started;
    if (changed) tell(listeners);
    return reportOf(state);
  }

  return {
    get quickAccess() {
      return state.quick.value as QuickAccessBox | null;
    },
    get gameMenu() {
      return state.menu.value as GameMenu | null;
    },
    get quickAccessTabs() {
      return state.tabs.value as QuickAccessTabs | null;
    },
    read: () => {
      if (nextReport) return nextReport;
      const rest = restIn(state);
      if (rest === undefined) return Promise.resolve(reportOf(state));
      nextReport = inTurn(rest, deps.after ?? timerAfter, read).finally(() => {
        nextReport = null;
      });
      return nextReport;
    },
    report: () => reportOf(state),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
