// The reader: finds the client's own UI components among the mounted types and keeps them in a
// map, by family. It reads when asked and hands out nothing it could not tie to the client. Its one
// write there is React's hooks dispatcher slot while a simulated render confirms a component, given
// back as found.
import { clientBuildOf } from "./build";
import { type ButtonCodes, RECORDED_CODES } from "./button-codes";
import { type ConfirmationContext, type ReliedMember, clientsReact } from "./confirm";
import type { CriteriaRecord, VerifiedBuild } from "./criteria";
import { isNodeLike, readProperty } from "./inspect";
import { CODES_BUILDS, MEMBER_RECORDS, READ_ALONE, RELIED_PROPS } from "./members";
import { type MountedIndex, dataProvidedAbove, indexMounted } from "./mounted";
import { LATER_READS, mountedTypes, settleRecord } from "./resolve";
import type { ClientScope } from "./scope";
import { type DispatcherSlot, dispatcherSlotOf, simulateRender } from "./simulate";
import { hookStates, rootContainersOf } from "./tree";

/** Why a member is not on the map. */
export type AbsentReason =
  | "not-read"
  | "not-found"
  | "several-candidates"
  | "confirmation-failed"
  | "unverified"
  | "unconfirmed-build"
  | "not-clients-react"
  | "no-tree"
  | "withheld"
  | "failed"
  | "not-reached";

/** One member of the component map, as the last read left it. */
export interface MemberReport {
  /** The member's path in the map, such as `controls.ToggleRow`. */
  readonly path: string;
  readonly found: boolean;
  readonly reason?: AbsentReason;
  /** Counts and kinds that say more about the reason; never a name or a text of the client's. */
  readonly detail?: string;
  /** What the last search of this member took, in milliseconds. */
  readonly durationMs: number;
  /** The client builds the member's record was verified on. */
  readonly verifiedBuilds: readonly string[];
  /** How many more reads will look for this member. */
  readonly readsLeft: number;
}

/** What the reader found, and why each absent member is absent. */
export interface ClientUiReport {
  /** The client build the user agent names, or null. */
  readonly build: string | null;
  /** True when no record names that build. */
  readonly unnamedBuild: boolean;
  readonly reactVersion: string | null;
  /** Whether the React given is the one the client's own components were drawn with. */
  readonly clientsReact: boolean;
  /** How many reads have run. */
  readonly reads: number;
  /** The mounted records the last read indexed. */
  readonly records: number;
  /** What the last read took, in milliseconds. */
  readonly durationMs: number;
  readonly members: readonly MemberReport[];
}

/**
 * The members found, by family. An absent member is left out: draw your own piece in its place. Each
 * component takes the client's own props.
 */
export interface ClientUiMap {
  readonly focus?: { readonly FocusTarget?: unknown; readonly buttonCodes?: ButtonCodes };
  readonly choice?: { readonly PickerRow?: unknown };
  readonly controls?: {
    readonly ActionButton?: unknown;
    readonly ToggleRow?: unknown;
    readonly SliderRow?: unknown;
    readonly TextInput?: unknown;
  };
  readonly page?: { readonly ControlGroup?: unknown };
  readonly text?: { readonly RichText?: unknown };
  /** Takes a component that threw while it was drawn off the map; call it once that draw is over. */
  readonly reportFailure: (path: string, detail: string) => void;
}

/** Reads the client's mounted tree for its own UI components. */
export interface ClientUi {
  /** The same object until a member joins or leaves. */
  readonly map: ClientUiMap;
  /**
   * Looks for the members still absent in what the client has mounted by now. Call it when your
   * own content mounts or shows; it never throws, and does nothing once no member is left to find.
   */
  read(): Promise<ClientUiReport>;
  report(): ClientUiReport;
  /** Tells `listener` after `map` changed; answers the remover. */
  subscribe(listener: () => void): () => void;
}

/** Tells the element a plugin's drawing hangs from: nothing below it is taken as the client's. */
export type PluginRoot = (element: Element) => boolean;

export interface ReaderDeps {
  // The React the caller draws with.
  readonly react: unknown;
  readonly scope: ClientScope;
  readonly pluginRoot?: PluginRoot;
  readonly records?: readonly CriteriaRecord[];
  readonly relied?: readonly ReliedMember[];
  readonly codesBuilds?: readonly VerifiedBuild[];
}

export const RECORDS_LIMIT = 10_000;
export const BUSY_MS = 8;
export const TOTAL_MS = 2_000;
const RENDER_MS = 5;
const SEARCHES = 1 + LATER_READS;
// A failure report keeps one short line of its detail.
const DETAIL_LIMIT = 120;
const CODES = "focus.buttonCodes";

// What a later read may still change.
const OPEN: ReadonlySet<AbsentReason> = new Set([
  "not-read",
  "not-found",
  "several-candidates",
  "confirmation-failed",
  "no-tree",
  "not-reached",
]);

interface Member {
  readonly path: string;
  // Null for the button codes, which are recorded data and no search.
  readonly record: CriteriaRecord | null;
  found: boolean;
  value: unknown;
  reason: AbsentReason;
  detail: string | undefined;
  durationMs: number;
  searches: number;
}

// The package's records as it holds them: each verified only on the builds `READ_ALONE` names
// for it.
const readAlone = (record: CriteriaRecord): CriteriaRecord => ({
  ...record,
  verified: READ_ALONE[record.capability] ?? [],
});

const ELEMENT_NODE = 1;

// The index's filter: a record whose element the rule takes as a plugin's root is left out, with
// everything below it. With no rule nothing is.
export function outsideRoots(pluginRoot?: PluginRoot): (record: unknown) => boolean {
  if (!pluginRoot) return () => true;
  return (record) => {
    const node = (record as { stateNode?: unknown } | null)?.stateNode;
    return !isNodeLike(node) || node.nodeType !== ELEMENT_NODE || !pluginRoot(node as Element);
  };
}

const absent = (path: string, record: CriteriaRecord | null): Member => ({
  path,
  record,
  found: false,
  value: undefined,
  reason: "not-read",
  detail: undefined,
  durationMs: 0,
  searches: 0,
});

// In the table's order: the codes close the focus family.
function membersOf(records: readonly CriteriaRecord[]): Member[] {
  const members: Member[] = [];
  for (const record of records) {
    const path = record.capability;
    if (!path.startsWith("focus.") && members.at(-1)?.path.startsWith("focus."))
      members.push(absent(CODES, null));
    members.push(absent(path, record));
  }
  if (!members.some((member) => member.path === CODES)) members.push(absent(CODES, null));
  return members;
}

export function readerOver(deps: ReaderDeps): ClientUi {
  const { react, scope } = deps;
  const codesBuilds = deps.codesBuilds ?? CODES_BUILDS;
  const members = membersOf(deps.records ?? MEMBER_RECORDS.map(readAlone));
  const outsidePlugins = outsideRoots(deps.pluginRoot);

  const listeners = new Set<() => void>();
  let running: Promise<ClientUiReport> | null = null;
  let reads = 0;
  let indexed = 0;
  let lastMs = 0;
  let clients = false;
  let slot: DispatcherSlot | null = null;
  let codes: ButtonCodes | null = null;

  const leave = (member: Member, reason: AbsentReason, detail?: string): void => {
    member.found = false;
    member.value = undefined;
    member.reason = reason;
    member.detail = detail === "" ? undefined : detail;
  };
  const wanted = (member: Member): boolean =>
    !member.found && OPEN.has(member.reason) && member.searches < SEARCHES;

  const reportFailure = (path: string, detail: string): void => {
    const member = members.find((held) => held.path === path);
    if (!member?.found || member.record === null) return;
    const line = typeof detail === "string" ? (detail.split(/[\r\n]/, 1)[0] ?? "") : "";
    leave(member, "failed", line.slice(0, DETAIL_LIMIT));
    publish();
  };

  const mapOf = (): ClientUiMap => {
    const families: Record<string, Record<string, unknown>> = {};
    for (const member of members) {
      if (!member.found) continue;
      const [family, name] = member.path.split(".") as [string, string];
      (families[family] ??= {})[name] = member.value;
    }
    for (const family of Object.values(families)) Object.freeze(family);
    return Object.freeze({ ...families, reportFailure });
  };
  let map = mapOf();

  function publish(): void {
    map = mapOf();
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
    valueOf: (capability) => {
      if (capability === "react") return react;
      return members.find((member) => member.found && member.path === capability)?.value;
    },
    render: (component, props, standsFor) => {
      const result = simulateRender(component, props, {
        now: scope.now,
        renderMs: RENDER_MS,
        slot,
        provided: standsFor ? (context) => dataProvidedAbove(standsFor, context) : undefined,
      });
      return result.ok ? { ok: true, output: result.output } : { ok: false };
    },
    makeElement: () =>
      (react as { createElement?: (type: string, props: object) => unknown }).createElement?.(
        "span",
        { "data-sample": "element" },
      ) ?? null,
    classOf: (document) => {
      if (document === null) return null;
      return document === scope.document ? "shared" : "other";
    },
    hookStates,
    mounted: () => index,
    members: deps.relied ?? RELIED_PROPS,
    mainRoots: roots,
    treeWalkLimit: RECORDS_LIMIT,
  });

  async function search(
    member: Member,
    record: CriteriaRecord,
    index: MountedIndex,
    ctx: ConfirmationContext,
  ): Promise<boolean> {
    const began = scope.now();
    member.searches++;
    const missing = (record.needs ?? []).find((need) => ctx.valueOf(need) == null);
    if (missing !== undefined) {
      leave(member, "not-found", `needs ${missing}`);
      return false;
    }
    const { outcome, notes } = await settleRecord(record, mountedTypes(index), ctx, {
      now: scope.now,
      busyMs: BUSY_MS,
      later,
      describe: false,
    });
    member.durationMs = scope.now() - began;
    if (outcome.state === "unavailable") {
      const counted = outcome.count === undefined ? undefined : `${outcome.count} candidates`;
      leave(
        member,
        outcome.reason,
        [outcome.detail ?? counted, ...notes].filter(Boolean).join("; "),
      );
      return false;
    }
    member.found = true;
    member.value = outcome.candidate.value;
    member.detail = notes.join("; ") || undefined;
    return true;
  }

  // The recorded codes, on a build whose enumeration was read holding them.
  function readCodes(member: Member): boolean {
    const build = clientBuildOf(scope.userAgent);
    if (!codesBuilds.some((verified) => verified.build === build)) {
      leave(member, "unconfirmed-build");
      return false;
    }
    codes ??= Object.freeze({ ...RECORDED_CODES });
    member.found = true;
    member.value = codes;
    return true;
  }

  async function readOnce(): Promise<boolean> {
    const started = scope.now();
    const open = members.filter(wanted);
    const roots = scope.document ? rootContainersOf(scope.document).map((root) => root.record) : [];
    if (roots.length === 0) {
      for (const member of open) leave(member, "no-tree");
      return false;
    }
    const index = indexMounted(roots, RECORDS_LIMIT, outsidePlugins);
    indexed = index.records.length;
    if (!clients) {
      const judged = clientsReact(react, roots, RECORDS_LIMIT);
      if (!judged.ok) {
        for (const member of open) leave(member, "not-clients-react", judged.notes.join("; "));
        return false;
      }
      clients = true;
      slot = dispatcherSlotOf(react as object).slot;
    }
    const ctx = contextOver(index, roots);
    let changed = false;
    for (const member of open) {
      const record = member.record;
      if (record === null) changed = readCodes(member) || changed;
      else if (record.withheld !== undefined) leave(member, "withheld", record.withheld);
      else if (scope.now() - started > TOTAL_MS) leave(member, "not-reached");
      else {
        await later();
        changed = (await search(member, record, index, ctx)) || changed;
      }
    }
    return changed;
  }

  async function read(): Promise<ClientUiReport> {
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

  function report(): ClientUiReport {
    const build = clientBuildOf(scope.userAgent);
    const version =
      typeof react === "object" && react !== null ? readProperty(react, "version") : null;
    const lines = members.map((member): MemberReport => {
      const verified = member.record === null ? codesBuilds : member.record.verified;
      return {
        path: member.path,
        found: member.found,
        ...(member.found ? {} : { reason: member.reason }),
        ...(member.detail === undefined ? {} : { detail: member.detail }),
        durationMs: member.durationMs,
        verifiedBuilds: [...new Set(verified.map((entry) => entry.build))].sort(),
        readsLeft: wanted(member) ? SEARCHES - member.searches : 0,
      };
    });
    return {
      build,
      unnamedBuild: build === null || !lines.some((line) => line.verifiedBuilds.includes(build)),
      reactVersion: version?.ok && typeof version.value === "string" ? version.value : null,
      clientsReact: clients,
      reads,
      records: indexed,
      durationMs: lastMs,
      members: lines,
    };
  }

  return {
    get map() {
      return map;
    },
    read: () => {
      if (running) return running;
      if (!members.some(wanted)) return Promise.resolve(report());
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
