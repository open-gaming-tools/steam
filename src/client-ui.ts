// The reader: finds the client's own UI components among the mounted types and keeps them in a
// map, by family. It reads when asked and hands out nothing it could not tie to the client. Its one
// write there is React's hooks dispatcher slot while a simulated render confirms a component, given
// back as found.
import { type ClientBuildSource, clientIdentityOf } from "./build";
import {
  type ButtonCodes,
  type ButtonName,
  type CodesBuild,
  type SortedCodes,
  codesOn,
  codesTied,
  contradicts,
  describedCodesOf,
  tiedOf,
} from "./button-codes";
import { type ConfirmationContext, type ReliedMember, clientsReact } from "./confirm";
import type { CriteriaRecord, VerifiedBuild } from "./criteria";
import type { Candidate, Outcome } from "./criteria-evaluation";
import { validateCriteriaRecord } from "./criteria-validation";
import { isElementNode, readProperty } from "./inspect";
import type { ClientComponent, MemberProps } from "./member-types";
import { CODES_BUILDS, MEMBER_RECORDS, READ_ALONE, RELIED_PROPS } from "./members";
import { type MountedIndex, dataProvidedAbove, indexing } from "./mounted";
import { listTypes, settling } from "./resolve";
import { type ClientScope, timerAfter } from "./scope";
import { inTurn, restOf, searchesLeft } from "./searches";
import { type DispatcherSlot, dispatcherSlotOf, simulateRender } from "./simulate";
import { hookStates, rootContainersOf } from "./tree";
import { type Work, mapChecked, perform, timerOf } from "./work";

/**
 * Why a member is not on the map. A next read may still find one left `not-read`, `not-found`,
 * `several-candidates`, `confirmation-failed`, `no-tree` or `not-reached`, which is a member the
 * read ended before it looked for; the other reasons stand.
 */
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
  /** Whether the member is on the map now. */
  readonly found: boolean;
  /** Why the member is absent; only while it is. */
  readonly reason?: AbsentReason;
  /** Counts and kinds that say more about the reason; never a name or a text of the client's. */
  readonly detail?: string;
  /** What the last search of this member took, in milliseconds. */
  readonly durationMs: number;
  /** The client builds the member's record was verified on. */
  readonly verifiedBuilds: readonly string[];
  /** How many more reads look for this member without delay; `canJoin` says whether any may. */
  readonly readsLeft: number;
  /**
   * Whether a read asked for later may still find the member or, for the button codes, tie more of
   * them. Ask as something happens, such as your content showing, never in a loop.
   * @since 0.7.0
   */
  readonly canJoin: boolean;
}

/** What the reader found, and why each absent member is absent. */
export interface ClientUiReport {
  /** The client build the user agent names, else the one the system's details give, or null. */
  readonly build: string | null;
  /**
   * Where that build was read; `none` until the user agent or the client names one.
   * @since 0.7.0
   */
  readonly buildFrom: ClientBuildSource;
  /** True when no record names that build. */
  readonly unnamedBuild: boolean;
  /** The version the React given names, or null. */
  readonly reactVersion: string | null;
  /** Whether the React given is the one the client's own components were drawn with. */
  readonly clientsReact: boolean;
  /** How many reads were made. */
  readonly reads: number;
  /** The mounted records the last read indexed. */
  readonly records: number;
  /** What the last read took, in milliseconds. */
  readonly durationMs: number;
  /** One line per member, in the table's order. */
  readonly members: readonly MemberReport[];
}

type Component<Path extends string> = ClientComponent<MemberProps<Path>>;

/**
 * The members found, by family. An absent member is left out: draw your own piece in its place.
 * Each component takes the client's own props, and is typed by the ones the reader confirms for
 * it. A member the reader does not hand out yet stays `unknown`.
 */
export interface ClientUiMap {
  /** The focus target and the button codes. */
  readonly focus?: {
    readonly FocusTarget?: Component<"focus.FocusTarget">;
    /** The codes confirmed on this client build, by the client's names for its controls. */
    readonly buttonCodes?: ButtonCodes;
    /**
     * The codes of the other controls as the package knows them, not confirmed on this client
     * build: on a newer one another control may have taken a code. Use one only where being without
     * it is worse, as for a way back. A control is never here and in `buttonCodes`; it moves there,
     * and the listeners are told, once its code is confirmed.
     * @since 0.7.0
     */
    readonly unconfirmedCodes?: ButtonCodes;
  };
  /** The picker row. */
  readonly choice?: {
    /**
     * A row whose button opens a list of the client's. In a panel as narrow as the Quick Access
     * give it `inlineWrap="shift-children-below"`, or the button overflows beside the label.
     */
    readonly PickerRow?: Component<"choice.PickerRow">;
  };
  /** The action button, the labeled row, the toggle row, the slider row and the text input. */
  readonly controls?: {
    readonly ActionButton?: Component<"controls.ActionButton">;
    /**
     * The client's own settings row, with a label, a description and content of yours beside them.
     * @since 0.7.0
     */
    readonly LabeledRow?: Component<"controls.LabeledRow">;
    readonly ToggleRow?: Component<"controls.ToggleRow">;
    readonly SliderRow?: Component<"controls.SliderRow">;
    readonly TextInput?: Component<"controls.TextInput">;
  };
  /** The control group, once the reader hands it out. */
  readonly page?: { readonly ControlGroup?: unknown };
  /** The rich text, once the reader hands it out. */
  readonly text?: { readonly RichText?: unknown };
  /** Takes a component that threw while it was drawn off the map. Call it once the draw is over. */
  readonly reportFailure: (path: string, detail: string) => void;
}

/** Reads the client's mounted tree for its own UI components. */
export interface ClientUi {
  /** The same object until a member joins or leaves. */
  readonly map: ClientUiMap;
  /**
   * Looks for the members still absent in what the client has mounted by now. Call it when your
   * own content mounts or shows, and again after the user opens a Quick Access tab, where the
   * client first draws its rows; it never throws, and does nothing once no member is left to find.
   * It may take a moment to answer.
   */
  read(): Promise<ClientUiReport>;
  /** What the reads so far found, without reading again. */
  report(): ClientUiReport;
  /** Tells `listener` after `map` changed; answers the remover. */
  subscribe(listener: () => void): () => void;
}

/**
 * Tells the element a plugin's drawing hangs from: nothing below it is taken as the client's.
 * @category Readers
 */
export type PluginRoot = (element: Element) => boolean;

/**
 * What the reader of the client's components is made over.
 * @category Readers
 */
export interface ReaderDeps {
  /** The React the caller draws with. */
  readonly react: unknown;
  /** The document, user agent and clock the reader reads by. */
  readonly scope: ClientScope;
  /** Tells the elements a plugin draws under, which are never taken as the client's. */
  readonly pluginRoot?: PluginRoot;
  /**
   * The members' records; the package's own by default. Each is validated once, as the reader is
   * made.
   */
  readonly records?: readonly CriteriaRecord[];
  /** The member table, each member's path and relied props; the package's own by default. */
  readonly relied?: readonly ReliedMember[];
  /** The client builds the button codes are verified on; the package's own by default. */
  readonly codesBuilds?: readonly CodesBuild[];
  /** Calls a task once the milliseconds given have passed; a timeout by default. */
  readonly after?: (ms: number, task: () => void) => () => void;
}

export const RECORDS_LIMIT = 10_000;
export const TOTAL_LIMIT = 2_000;
const RENDER_LIMIT = 5;
// A failure report keeps one short line of its detail.
const DETAIL_LIMIT = 120;
const CODES = "focus.buttonCodes";

// What the next reads may still change.
const OPEN: ReadonlySet<AbsentReason> = new Set([
  "not-read",
  "not-found",
  "several-candidates",
  "confirmation-failed",
  "no-tree",
  "not-reached",
  // The system may name the build after a read, and the client mount a target that ties the codes.
  "unconfirmed-build",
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
  searchedAt: number;
}

// The package's records as it holds them: each verified only on the builds `READ_ALONE` names
// for it.
const readAlone = (record: CriteriaRecord): CriteriaRecord => ({
  ...record,
  verified: READ_ALONE[record.capability] ?? [],
});

/**
 * The index's filter: a record whose element the rule takes as a plugin's root is left out, with
 * everything below it. With no rule nothing is.
 * @category Readers
 */
export function outsideRoots(pluginRoot?: PluginRoot): (record: unknown) => boolean {
  if (!pluginRoot) return () => true;
  return (record) => {
    const node = (record as { stateNode?: unknown } | null)?.stateNode;
    return !isElementNode(node) || !pluginRoot(node);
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
  searchedAt: 0,
});

// What keeps a host's record from being searched, as a report's detail; nothing for a valid one.
export function refusalOf(
  record: CriteriaRecord,
  relied: readonly ReliedMember[] = [],
): string | undefined {
  const problems = validateCriteriaRecord(record, {}, relied);
  return problems.length > 0 ? `the record was refused: ${problems.join("; ")}` : undefined;
}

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

// What a reader keeps between reads.
interface ReadState {
  readonly react: unknown;
  readonly scope: ClientScope;
  readonly members: readonly Member[];
  readonly relied: readonly ReliedMember[];
  readonly codesBuilds: readonly CodesBuild[];
  readonly outsidePlugins: (record: unknown) => boolean;
  reads: number;
  indexed: number;
  lastDuration: number;
  // Whether the React given passed as the client's, and the dispatcher slot found in it then.
  clients: boolean;
  slot: DispatcherSlot | null;
  // The controls the client's hints tied so far, and what they allow to hand out.
  readonly tied: Set<ButtonName>;
  codes: SortedCodes | null;
}

// One read's index of the tree, the context its criteria are judged in and when it began.
export interface Reading {
  readonly index: MountedIndex;
  readonly ctx: ConfirmationContext;
  readonly started: number;
}

// A read of the members lists the mounted types once, at its first search.
interface MembersReading extends Reading {
  types?: readonly Candidate[];
}

export const rootsOf = (scope: ClientScope): unknown[] =>
  scope.document ? rootContainersOf(scope.document).map((root) => root.record) : [];

// The class a criterion names a document by: the shared context's, or another window's.
export function classOfDocument(document: Document | null, shared: Document | null): string | null {
  if (document === null) return null;
  return document === shared ? "shared" : "other";
}

export function tell(listeners: ReadonlySet<() => void>): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // A subscriber's error stays its own.
    }
  }
}

// What an absent outcome says in its report line: its detail or its count, then the notes.
export function absentDetail(
  outcome: Extract<Outcome, { state: "unavailable" }>,
  ...notes: readonly (string | undefined)[]
): string {
  const counted = outcome.count === undefined ? undefined : `${outcome.count} candidates`;
  return [outcome.detail ?? counted, ...notes].filter(Boolean).join("; ");
}

export const buildsOf = (verified: readonly VerifiedBuild[]): string[] =>
  [...new Set(verified.map((entry) => entry.build))].sort();

// The client build: the one the user agent names, else the one the system's details give.
const identityOf = (scope: ClientScope) => clientIdentityOf(scope.userAgent, scope.system?.());
export const buildOf = (scope: ClientScope): string | null => identityOf(scope).build;

export const isUnnamedBuild = (
  build: string | null,
  lines: readonly { readonly verifiedBuilds: readonly string[] }[],
): boolean => build === null || !lines.some((line) => line.verifiedBuilds.includes(build));

function leave(member: Member, reason: AbsentReason, detail?: string): void {
  member.found = false;
  member.value = undefined;
  member.reason = reason;
  member.detail = detail === "" ? undefined : detail;
}

function leaveAll(members: readonly Member[], reason: AbsentReason, detail?: string): void {
  for (const member of members) if (!member.found) leave(member, reason, detail);
}

function refuseInvalid(member: Member, relied: readonly ReliedMember[]): void {
  const refusal = member.record ? refusalOf(member.record, relied) : undefined;
  if (refusal) leave(member, "unverified", refusal);
}

// The package's records as it holds them, or a host's, validated once here: one refused is never
// searched and reads `unverified`, with what the rules found.
function membersFor(deps: ReaderDeps, relied: readonly ReliedMember[]): Member[] {
  if (!deps.records) return membersOf(MEMBER_RECORDS.map(readAlone));
  const members = membersOf(deps.records);
  for (const member of members) refuseInvalid(member, relied);
  return members;
}

function hold(member: Member, value: unknown, notes: readonly string[]): void {
  member.found = true;
  member.value = value;
  member.detail = notes.join("; ") || undefined;
}

// The pages where a hint told another code than the recorded one: no reader gives codes there.
const CONTRADICTED = new WeakSet<Document>();
const isContradicted = ({ document }: ClientScope): boolean =>
  document !== null && CONTRADICTED.has(document);

const recordFor = ({ codesBuilds }: ReadState, build: string | null): CodesBuild | undefined =>
  codesBuilds.find((known) => known.build === build);

function codesCanJoin(state: ReadState, member: Member): boolean {
  // One more read takes back the codes given before another reader met the contradiction.
  if (isContradicted(state.scope)) return state.codes !== null || member.reason === "not-read";
  if (state.codes?.settled) return false;
  return member.found || OPEN.has(member.reason);
}

// A component the client mounts only as its place first shows, which may be long after the plugin
// starts. One with no verified build is never handed out, and so is given up like the others.
const comesLate = ({ record }: Member): boolean =>
  record?.mountsOnShow === true && record.verified.length > 0;

const canJoin =
  (state: ReadState) =>
  (member: Member): boolean => {
    if (member.record === null) return codesCanJoin(state, member);
    const open = !member.found && OPEN.has(member.reason);
    return open && (searchesLeft(member) > 0 || comesLate(member));
  };

// The first line of a failure's detail, cut short; nothing when the detail is no text.
function firstLine(detail: unknown): string {
  if (typeof detail !== "string") return "";
  return (detail.split(/[\r\n]/, 1)[0] ?? "").slice(0, DETAIL_LIMIT);
}

// The members found, as a frozen object per family. A value read from the client takes its type
// here and nowhere else: its record confirmed the props that type names.
function familiesOf({ members, codes }: ReadState): Omit<ClientUiMap, "reportFailure"> {
  const families: Record<string, Record<string, unknown>> = {};
  for (const member of members.filter((held) => held.found)) {
    const [family, name] = member.path.split(".") as [string, string];
    (families[family] ??= {})[name] = member.value;
  }
  if (codes && Object.keys(codes.unconfirmed).length > 0)
    (families.focus ??= {}).unconfirmedCodes = codes.unconfirmed;
  for (const family of Object.values(families)) Object.freeze(family);
  return families as Omit<ClientUiMap, "reportFailure">;
}

// A simulated render within the reader's limit; one standing in for a mounted record reads the
// data its place provides.
function renderFor(
  state: ReadState,
  component: unknown,
  props: Record<string, unknown>,
  standsFor: unknown,
): { ok: true; output: unknown } | { ok: false } {
  const result = simulateRender(component, props, {
    now: state.scope.now,
    renderLimit: RENDER_LIMIT,
    slot: state.slot,
    provided: standsFor ? (context) => dataProvidedAbove(standsFor, context) : undefined,
  });
  return result.ok ? { ok: true, output: result.output } : { ok: false };
}

function contextOver(
  state: ReadState,
  index: MountedIndex,
  roots: readonly unknown[],
): ConfirmationContext {
  const { react, scope, members } = state;
  return {
    valueOf: (capability) => {
      if (capability === "react") return react;
      return members.find((member) => member.found && member.path === capability)?.value;
    },
    render: (component, props, standsFor) => renderFor(state, component, props, standsFor),
    makeElement: () =>
      (react as { createElement?: (type: string, props: object) => unknown }).createElement?.(
        "span",
        { "data-sample": "element" },
      ) ?? null,
    classOf: (document) => classOfDocument(document, scope.document),
    hookStates,
    mounted: () => index,
    members: state.relied,
    mainRoots: roots,
    treeWalkLimit: RECORDS_LIMIT,
  };
}

const textOfCodes = (codes: SortedCodes | null) => JSON.stringify(codes);

// The member stands for the confirmed codes: with none it stays absent, whatever is known beside.
function giveCodes(state: ReadState, member: Member, next: SortedCodes): boolean {
  if (textOfCodes(state.codes) === textOfCodes(next)) return false;
  state.codes = next;
  if (Object.keys(next.confirmed).length === 0)
    leave(member, "unconfirmed-build", tiedOf(state.tied));
  else hold(member, next.confirmed, next.settled ? [] : [tiedOf(state.tied)]);
  return true;
}

// Once a hint tells another code none is given, confirmed or not, and the ones given before go.
function refuseCodes(state: ReadState, member: Member): boolean {
  const { document } = state.scope;
  if (document) CONTRADICTED.add(document);
  const had = state.codes !== null;
  state.codes = null;
  leave(member, "unconfirmed-build", "a control is tied to another code");
  return had;
}

// The codes on a build with no record, by the ties of this read and of the ones before. A client
// that has not told its build yet is not such a build: it gets none.
function* tieCodes(state: ReadState, member: Member, reading: MembersReading): Work<boolean> {
  member.searches++;
  member.searchedAt = reading.started;
  const tied = (yield* mapChecked(reading.index.records, describedCodesOf)).flat();
  if (contradicts(tied)) return refuseCodes(state, member);
  for (const [name] of tied) state.tied.add(name);
  if (buildOf(state.scope) !== null) return giveCodes(state, member, codesTied(state.tied));
  leave(member, "unconfirmed-build", "the client has not told its build");
  return false;
}

function* readCodes(state: ReadState, member: Member, reading: MembersReading): Work<boolean> {
  if (isContradicted(state.scope)) return refuseCodes(state, member);
  const record = recordFor(state, buildOf(state.scope));
  if (record) return giveCodes(state, member, codesOn(record));
  return yield* tieCodes(state, member, reading);
}

function* search(
  state: ReadState,
  member: Member,
  record: CriteriaRecord,
  reading: MembersReading,
): Work<boolean> {
  const { scope } = state;
  const { ctx } = reading;
  const began = scope.now();
  member.searches++;
  member.searchedAt = reading.started;
  const missing = (record.needs ?? []).find((need) => ctx.valueOf(need) == null);
  if (missing !== undefined) {
    leave(member, "not-found", `needs ${missing}`);
    return false;
  }
  reading.types ??= yield* listTypes(reading.index);
  const { outcome, notes } = yield* settling(record, reading.types, ctx, { describe: false });
  member.durationMs = scope.now() - began;
  if (outcome.state === "unavailable") {
    leave(member, outcome.reason, absentDetail(outcome, ...notes));
    return false;
  }
  hold(member, outcome.candidate.value, notes);
  return true;
}

function* readMember(state: ReadState, member: Member, reading: MembersReading): Work<boolean> {
  const record = member.record;
  if (record === null) return yield* readCodes(state, member, reading);
  if (record.withheld !== undefined) leave(member, "withheld", record.withheld);
  else if (state.scope.now() - reading.started > TOTAL_LIMIT) leave(member, "not-reached");
  else {
    yield "fresh";
    return yield* search(state, member, record, reading);
  }
  return false;
}

// Why the React given is not the client's, or null once it passed; its dispatcher slot is found
// when it passes.
function* refusedReact(state: ReadState, roots: readonly unknown[]): Work<string | null> {
  if (state.clients) return null;
  yield "check";
  const judged = clientsReact(state.react, roots, RECORDS_LIMIT);
  if (!judged.ok) return judged.notes.join("; ");
  state.clients = true;
  state.slot = dispatcherSlotOf(state.react as object).slot;
  return null;
}

// One read, which began at `started`.
function* readOnce(state: ReadState, started: number): Work<boolean> {
  const open = state.members.filter(canJoin(state));
  const roots = rootsOf(state.scope);
  if (roots.length === 0) {
    leaveAll(open, "no-tree");
    return false;
  }
  const index = yield* indexing(roots, RECORDS_LIMIT, state.outsidePlugins);
  state.indexed = index.records.length;
  const refused = yield* refusedReact(state, roots);
  if (refused !== null) {
    leaveAll(open, "not-clients-react", refused);
    return false;
  }
  const ctx = contextOver(state, index, roots);
  const reading: MembersReading = { index, ctx, started };
  let changed = false;
  for (const member of open) changed = (yield* readMember(state, member, reading)) || changed;
  return changed;
}

function memberLine(state: ReadState, member: Member): MemberReport {
  const verified = member.record === null ? state.codesBuilds : member.record.verified;
  const open = canJoin(state)(member);
  return {
    path: member.path,
    found: member.found,
    ...(member.found ? {} : { reason: member.reason }),
    ...(member.detail === undefined ? {} : { detail: member.detail }),
    durationMs: member.durationMs,
    verifiedBuilds: buildsOf(verified),
    readsLeft: open ? searchesLeft(member) : 0,
    canJoin: open,
  };
}

function reactVersionOf(react: unknown): string | null {
  if (typeof react !== "object" || react === null) return null;
  const version = readProperty(react, "version");
  return version.ok && typeof version.value === "string" ? version.value : null;
}

function reportOf(state: ReadState): ClientUiReport {
  const { build, from } = identityOf(state.scope);
  const reactVersion = reactVersionOf(state.react);
  const lines = state.members.map((member) => memberLine(state, member));
  return {
    build,
    buildFrom: from,
    unnamedBuild: isUnnamedBuild(build, lines),
    reactVersion,
    clientsReact: state.clients,
    reads: state.reads,
    records: state.indexed,
    durationMs: state.lastDuration,
    members: lines,
  };
}

/**
 * The reader of the client's components, over the React, scope and records given.
 * @category Readers
 */
export function readerOver(deps: ReaderDeps): ClientUi {
  const relied = deps.relied ?? RELIED_PROPS;
  const state: ReadState = {
    react: deps.react,
    scope: deps.scope,
    members: membersFor(deps, relied),
    relied,
    codesBuilds: deps.codesBuilds ?? CODES_BUILDS,
    outsidePlugins: outsideRoots(deps.pluginRoot),
    reads: 0,
    indexed: 0,
    lastDuration: 0,
    clients: false,
    slot: null,
    tied: new Set(),
    codes: null,
  };
  const listeners = new Set<() => void>();
  let nextReport: Promise<ClientUiReport> | null = null;

  const reportFailure = (path: string, detail: string): void => {
    const member = state.members.find((held) => held.path === path);
    if (!member?.found || member.record === null) return;
    leave(member, "failed", firstLine(detail));
    publish();
  };
  const mapOf = (): ClientUiMap => Object.freeze({ ...familiesOf(state), reportFailure });
  let map = mapOf();

  function publish(): void {
    map = mapOf();
    tell(listeners);
  }

  async function read(): Promise<ClientUiReport> {
    const started = state.scope.now();
    const held = state.members.map((member) => member.value);
    state.reads++;
    let changed = false;
    try {
      changed = await perform(readOnce(state, started), timerOf(state.scope, started));
    } catch {
      // A read never throws: what it settled stays, and what it had not stays as it was.
      changed = state.members.some((member, at) => member.value !== held[at]);
    }
    state.lastDuration = state.scope.now() - started;
    if (changed) publish();
    return reportOf(state);
  }

  return {
    get map() {
      return map;
    },
    read: () => {
      if (nextReport) return nextReport;
      const rest = restOf(state.members.filter(canJoin(state)), state.scope.now());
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
