// The places reader: finds where the client holds the Quick Access panel's window and, while one
// shows, the parts of its game menu, and hands out reads of them. It reads when asked and changes
// nothing in the client, not even for a render.
import { clientBuildOf } from "./build";
import { BUSY_MS, type PluginRoot, RECORDS_LIMIT, TOTAL_MS, outsideRoots } from "./client-ui";
import type { ConfirmationContext } from "./confirm";
import type { CriteriaRecord, VerifiedBuild } from "./criteria";
import {
  GAME_MENU_PROPS,
  GAME_MENU_RECORD,
  type MenuList,
  type MenuParts,
  type OwnElement,
  menuListOf,
  topLevelListOf,
} from "./game-menu";
import { type MountedIndex, indexMounted } from "./mounted";
import {
  PANEL_ROOT,
  PANEL_ROOT_RECORD,
  panelChain,
  panelDocumentOf,
  readPanel,
  rootCommitted,
} from "./quick-access";
import { LATER_READS, mountedRecords, mountedTypes, settleRecord } from "./resolve";
import type { ClientScope } from "./scope";
import { hookStates, rootContainersOf } from "./tree";

/** Why a place is not handed out. */
export type PlaceReason =
  | "not-read"
  | "not-found"
  | "several-candidates"
  | "confirmation-failed"
  | "unverified"
  | "no-tree"
  | "not-reached";

export type PlaceName = "quickAccess" | "gameMenu";

/** One place, as the last read left it. */
export interface PlaceReport {
  readonly name: PlaceName;
  readonly found: boolean;
  readonly reason?: PlaceReason;
  /** Counts and kinds that say more about the reason; never a name or a text of the client's. */
  readonly detail?: string;
  /** What the last search of this place took, in milliseconds. */
  readonly durationMs: number;
  /** The client builds this place's reading is verified on. */
  readonly verifiedBuilds: readonly string[];
  /** How many more reads will look for this place. */
  readonly readsLeft: number;
}

/** What the reader found, and why each absent place is absent. */
export interface ClientPlacesReport {
  /** The client build the user agent names, or null. */
  readonly build: string | null;
  /** True when no place's record names that build. */
  readonly unnamedBuild: boolean;
  readonly reads: number;
  /** The mounted records the last read indexed. */
  readonly records: number;
  readonly durationMs: number;
  readonly places: readonly PlaceReport[];
}

/** Where the Quick Access panel's box lies now. */
export interface QuickAccessMeasure {
  /** The panel's root receives that the panel shows. */
  readonly shown: boolean;
  /** The box lies wholly inside the main window, so the panel shows its whole window. */
  readonly wide: boolean;
  /** The width the narrow panel shows; null while wide. */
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
  element(): Element | null;
  /** The document the panel's tabs draw in. */
  panelDocument(): Document | null;
  measure(): QuickAccessMeasure | null;
}

/** The client's game menu, read while one showed. */
export interface GameMenu {
  /** The client's component that draws the context menu of one app. */
  readonly menu: unknown;
  /** The client's menu entry and submenu components. */
  readonly entry: unknown;
  readonly submenu: unknown;
  /** The menu's top-level list among the arrays of `output`, and its app; null when none is. */
  topLevelOf(output: unknown): MenuList | null;
}

/** Reads where the client draws the Quick Access panel and its game menu. */
export interface ClientPlaces {
  /** Null until a read finds it, and again once the panel's root left the tree. */
  readonly quickAccess: QuickAccessBox | null;
  /** Null until a read made while a game menu shows finds it. */
  readonly gameMenu: GameMenu | null;
  /**
   * Looks for the places still absent in what the client has mounted by now. Call it when your
   * own content mounts or shows, and while a game menu shows; it never throws.
   */
  read(): Promise<ClientPlacesReport>;
  report(): ClientPlacesReport;
  /** Tells `listener` after a place joined, changed or left; answers the remover. */
  subscribe(listener: () => void): () => void;
}

export interface PlacesDeps {
  readonly scope: ClientScope;
  readonly pluginRoot?: PluginRoot;
  readonly ownElement?: OwnElement;
  readonly records?: { readonly quickAccess: CriteriaRecord; readonly gameMenu: CriteriaRecord };
}

const BOX_BUILD: VerifiedBuild = Object.freeze({ build: "1795048523" });

// The builds on which each place is verified as this reader finds it. A place without one is
// searched and reported, never handed out.
export const PLACES_READ_ALONE: Readonly<Record<PlaceName, readonly VerifiedBuild[]>> =
  Object.freeze({
    quickAccess: Object.freeze([BOX_BUILD]),
    gameMenu: Object.freeze([]),
  });

const SEARCHES = 1 + LATER_READS;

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
  value: QuickAccessBox | GameMenu | null;
  reason: PlaceReason;
  detail: string | undefined;
  durationMs: number;
  searches: number;
}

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
  return Object.freeze({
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
}

function menuOver(menu: unknown, parts: MenuParts, own?: OwnElement): GameMenu {
  return Object.freeze({
    menu,
    entry: parts.entry,
    submenu: parts.submenu,
    topLevelOf: (output: unknown) => topLevelListOf(output, parts, GAME_MENU_PROPS, own),
  });
}

export function placesOver(deps: PlacesDeps): ClientPlaces {
  const { scope, ownElement } = deps;
  const outsidePlugins = outsideRoots(deps.pluginRoot);
  const records = deps.records ?? {
    quickAccess: { ...PANEL_ROOT_RECORD, verified: PLACES_READ_ALONE.quickAccess },
    gameMenu: { ...GAME_MENU_RECORD, verified: PLACES_READ_ALONE.gameMenu },
  };
  const place = (name: PlaceName, record: CriteriaRecord): Place => ({
    name,
    record,
    found: false,
    held: undefined,
    value: null,
    reason: "not-read",
    detail: undefined,
    durationMs: 0,
    searches: 0,
  });
  const quick = place("quickAccess", records.quickAccess);
  const menu = place("gameMenu", records.gameMenu);
  const places = [quick, menu];

  const listeners = new Set<() => void>();
  let running: Promise<ClientPlacesReport> | null = null;
  let reads = 0;
  let indexed = 0;
  let lastMs = 0;

  const leave = (at: Place, reason: PlaceReason, detail?: string): void => {
    at.found = false;
    at.held = undefined;
    at.value = null;
    at.reason = reason;
    at.detail = detail === "" ? undefined : detail;
  };
  const wanted = (at: Place): boolean => !at.found && OPEN.has(at.reason) && at.searches < SEARCHES;
  // A box is found only while its root is in the committed tree.
  const stale = (): boolean => quick.found && !rootCommitted(quick.held);

  function publish(): void {
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch {
        // A subscriber's error stays its own.
      }
    }
  }

  const later = () => new Promise<void>((resolve) => scope.later(resolve));

  const contextOver = (index: MountedIndex, roots: readonly unknown[]): ConfirmationContext => ({
    valueOf: () => undefined,
    render: () => ({ ok: false }),
    makeElement: () => null,
    classOf: (document) => {
      if (document === null) return null;
      return document === scope.document ? "shared" : "other";
    },
    hookStates,
    mounted: () => index,
    ownElement,
    members: [],
    mainRoots: roots,
    treeWalkLimit: RECORDS_LIMIT,
  });

  // What the classes that name an app met, when none of them drew a game menu's list.
  function menuShortfall(index: MountedIndex): string | undefined {
    for (const candidate of mountedTypes(index)) {
      if (candidate.kind !== "class") continue;
      for (const record of index.recordsOf(candidate.value)) {
        const met = menuListOf(record, GAME_MENU_PROPS, ownElement);
        if (typeof met === "string" && met !== "the record names no app") return met;
      }
    }
    return undefined;
  }

  async function search(
    at: Place,
    index: MountedIndex,
    ctx: ConfirmationContext,
  ): Promise<boolean> {
    const began = scope.now();
    at.searches++;
    const pool = at === quick ? mountedRecords(index) : mountedTypes(index);
    const { outcome, notes } = await settleRecord(at.record, pool, ctx, {
      now: scope.now,
      busyMs: BUSY_MS,
      later,
      describe: false,
    });
    at.durationMs = scope.now() - began;
    if (outcome.state === "unavailable") {
      const counted = outcome.count === undefined ? undefined : `${outcome.count} candidates`;
      const met = at === menu && outcome.reason === "not-found" ? menuShortfall(index) : undefined;
      leave(
        at,
        outcome.reason,
        [outcome.detail ?? counted, met, ...notes].filter(Boolean).join("; "),
      );
      return false;
    }
    if (at === quick) {
      const root = outcome.candidate.record;
      const chain = panelChain(root, 0);
      if (typeof chain === "string" || chain.host === null) {
        leave(
          at,
          "confirmation-failed",
          typeof chain === "string" ? chain : "no element holds the panel's window",
        );
        return false;
      }
      at.held = root;
      at.value = boxOver(root);
    } else {
      const type = outcome.candidate.value;
      const read = index
        .recordsOf(type)
        .map((record) => menuListOf(record, GAME_MENU_PROPS, ownElement))
        .find((met) => typeof met !== "string");
      if (read === undefined || typeof read === "string") {
        leave(at, "confirmation-failed", "the list the search read is gone");
        return false;
      }
      at.held = type;
      at.value = menuOver(type, read.parts, ownElement);
    }
    at.found = true;
    at.detail = notes.join("; ") || undefined;
    return true;
  }

  async function readOnce(): Promise<boolean> {
    const started = scope.now();
    let changed = false;
    if (stale()) {
      leave(quick, "not-found", "the panel's root left the tree");
      changed = true;
    }
    const open = places.filter(wanted);
    const roots = scope.document ? rootContainersOf(scope.document).map((root) => root.record) : [];
    if (roots.length === 0) {
      for (const at of open) leave(at, "no-tree");
      return changed;
    }
    const index = indexMounted(roots, RECORDS_LIMIT, outsidePlugins);
    indexed = index.records.length;
    const ctx = contextOver(index, roots);
    for (const at of open) {
      if (scope.now() - started > TOTAL_MS) leave(at, "not-reached");
      else {
        await later();
        changed = (await search(at, index, ctx)) || changed;
      }
    }
    return changed;
  }

  async function read(): Promise<ClientPlacesReport> {
    const started = scope.now();
    reads++;
    let changed = false;
    try {
      changed = await readOnce();
    } catch {
      // A read never throws: what it had not settled stays as it was.
    }
    lastMs = scope.now() - started;
    if (changed) publish();
    return report();
  }

  function report(): ClientPlacesReport {
    const build = clientBuildOf(scope.userAgent);
    const lines = places.map(
      (at): PlaceReport => ({
        name: at.name,
        found: at.found,
        ...(at.found ? {} : { reason: at.reason }),
        ...(at.detail === undefined ? {} : { detail: at.detail }),
        durationMs: at.durationMs,
        verifiedBuilds: [...new Set(at.record.verified.map((entry) => entry.build))].sort(),
        readsLeft: wanted(at) ? SEARCHES - at.searches : 0,
      }),
    );
    return {
      build,
      unnamedBuild: build === null || !lines.some((line) => line.verifiedBuilds.includes(build)),
      reads,
      records: indexed,
      durationMs: lastMs,
      places: lines,
    };
  }

  return {
    get quickAccess() {
      return quick.value as QuickAccessBox | null;
    },
    get gameMenu() {
      return menu.value as GameMenu | null;
    },
    read: () => {
      if (running) return running;
      if (!places.some(wanted) && !stale()) return Promise.resolve(report());
      running = read().finally(() => {
        running = null;
      });
      return running;
    },
    report,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
