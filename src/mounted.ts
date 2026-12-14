// The index of the mounted tree (every record below the root containers, the document each one
// draws into, the records of each component type) and the criteria that judge where a record
// sits. Reads only.
import type { Criterion, PropKind, RecordKind } from "./criteria";
import type { Candidate, EvaluationContext } from "./criteria-evaluation";
import { isElement, isNodeLike, isObjectOrFunction, isPlainObject, kindOf } from "./inspect";
import { startWalk, typesOf, walk, walkOn } from "./tree";
import { CHECK_EVERY, type Timer, type Work, perform } from "./work";

interface RecordLike {
  readonly return?: unknown;
  readonly child?: unknown;
  readonly sibling?: unknown;
  readonly stateNode?: unknown;
  readonly memoizedProps?: unknown;
  readonly alternate?: unknown;
}

/**
 * The records of a mounted tree, indexed by type.
 * @category Index of the mounted tree
 */
export interface MountedIndex {
  /** Every record the index holds. */
  readonly records: readonly unknown[];
  /** The records whose declared or resolved type is this one. */
  recordsOf(type: unknown): readonly unknown[];
  /** The component types (functions, classes, memos, forward refs, contexts), each once. */
  readonly types: readonly unknown[];
  /** The document of the nearest portal or root container above the record. */
  documentOf(record: unknown): Document | null;
  /** Whether a record is a portal's. */
  isPortal(record: unknown): boolean;
}

// A portal's or a root's record holds the container node it draws into.
function containerOf(record: unknown): Node | null {
  const node = (record as RecordLike | null)?.stateNode as { containerInfo?: unknown } | undefined;
  const container = typeof node === "object" && node !== null ? node.containerInfo : null;
  return isNodeLike(container) ? container : null;
}

interface IndexParts {
  readonly records: unknown[];
  readonly documents: Map<unknown, Document | null>;
  readonly byType: Map<unknown, unknown[]>;
}

function addByType(byType: Map<unknown, unknown[]>, type: unknown, record: unknown): void {
  if (!isObjectOrFunction(type)) return;
  const list = byType.get(type);
  if (list) list.push(record);
  else byType.set(type, [record]);
}

// The document a record draws into: its own container's, or the one its parent draws into.
function documentOfRecord(parts: IndexParts, record: unknown): Document | null {
  const container = containerOf(record);
  // A record rendered again can point at the other record of its parent's pair.
  const parent = (record as RecordLike).return as RecordLike | null | undefined;
  const inherited = parts.documents.get(parent) ?? parts.documents.get(parent?.alternate) ?? null;
  return container ? container.ownerDocument : inherited;
}

function indexRecord(parts: IndexParts, record: unknown): void {
  parts.records.push(record);
  parts.documents.set(record, documentOfRecord(parts, record));
  const { declared, resolved } = typesOf(record);
  addByType(parts.byType, declared, record);
  if (resolved !== declared) addByType(parts.byType, resolved, record);
}

const emptyParts = (): IndexParts => ({ records: [], documents: new Map(), byType: new Map() });

function indexOver({ records, documents, byType }: IndexParts): MountedIndex {
  return {
    records,
    recordsOf: (type) => byType.get(type) ?? [],
    types: [...byType.keys()],
    documentOf: (record) => documents.get(record) ?? null,
    isPortal: (record) => containerOf(record) !== null && (record as RecordLike).return != null,
  };
}

/**
 * `within` leaves a record out of the index, with everything below it.
 * @category Index of the mounted tree
 */
export function indexMounted(
  roots: readonly unknown[],
  limit: number,
  within: (record: unknown) => boolean = () => true,
): MountedIndex {
  const parts = emptyParts();
  const visit = (record: unknown) => {
    if (within(record)) indexRecord(parts, record);
    return undefined;
  };
  let left = limit;
  for (const root of roots) {
    if (left <= 0) break;
    left -= walk(root, visit, left, within);
  }
  return indexOver(parts);
}

// Indexes a record the walk reaches for the first time and answers whether the walk goes below
// it. The client may render while the index is built, and a record reached again stays as it was.
function indexOnce(
  parts: IndexParts,
  record: unknown,
  within: (record: unknown) => boolean,
): boolean {
  if (parts.documents.has(record) || !within(record)) return false;
  indexRecord(parts, record);
  return true;
}

// Indexes the records below one root and answers how many the walk visited.
function* indexBelow(
  root: unknown,
  parts: IndexParts,
  limit: number,
  within: (record: unknown) => boolean,
): Work<number> {
  const walking = startWalk(root);
  const visit = (record: unknown) => indexOnce(parts, record, within);
  let visited = 0;
  while (walking?.next && visited < limit) {
    yield "check";
    visited += walkOn(walking, Math.min(CHECK_EVERY, limit - visited), visit);
  }
  return visited;
}

// The same index as a read's work: one root after the other, and the walk below each goes on
// from the record it reached.
export function* indexing(
  roots: readonly unknown[],
  limit: number,
  within: (record: unknown) => boolean,
): Work<MountedIndex> {
  const parts = emptyParts();
  let left = limit;
  for (const root of roots) left -= yield* indexBelow(root, parts, left, within);
  return indexOver(parts);
}

// That index, built on a caller's timer.
export function indexTimed(
  roots: readonly unknown[],
  limit: number,
  within: (record: unknown) => boolean,
  timer: Timer,
): Promise<MountedIndex> {
  return perform(indexing(roots, limit, within), timer);
}

/**
 * The record's ancestors, nearest first, up to `depth` links.
 * @category Index of the mounted tree
 */
export function ancestorsOf(record: unknown, depth: number): unknown[] {
  const out: unknown[] = [];
  let current = (record as RecordLike | null)?.return;
  while (current && out.length < depth) {
    out.push(current);
    current = (current as RecordLike).return;
  }
  return out;
}

/**
 * A record's props, when they are an object; null otherwise.
 * @category Index of the mounted tree
 */
export function propsOf(record: unknown): Record<string, unknown> | null {
  const props = (record as RecordLike | null)?.memoizedProps;
  return typeof props === "object" && props !== null ? (props as Record<string, unknown>) : null;
}

const PROVIDER_DEPTH = 512;

const isPrimitive = (value: unknown): boolean =>
  value === null || (typeof value !== "object" && typeof value !== "function");

// Data a simulated render may read: a primitive, or a plain object or an array of primitives.
const isData = (value: unknown): boolean =>
  isPrimitive(value) ||
  ((Array.isArray(value) || isPlainObject(value)) && Object.values(value).every(isPrimitive));

// What a record gives as a provider of `context`: its value prop.
function providedBy(record: unknown, context: unknown): { value: unknown } | null {
  if (typesOf(record).resolved !== context) return null;
  const props = propsOf(record);
  return props && "value" in props ? { value: props.value } : null;
}

function providedAbove(record: unknown, context: unknown): { value: unknown } | null {
  for (const above of ancestorsOf(record, PROVIDER_DEPTH)) {
    const provided = providedBy(above, context);
    if (provided) return provided;
  }
  return null;
}

/**
 * What the nearest provider above a record gives a context, when that is data. Anything else is
 * one of the client's live objects, which a simulated render must not reach.
 * @category Index of the mounted tree
 */
export function dataProvidedAbove(record: unknown, context: unknown): { value: unknown } | null {
  const provided = providedAbove(record, context);
  return provided && isData(provided.value) ? provided : null;
}

/**
 * Whether a record's declared or resolved type is the one given.
 * @category Index of the mounted tree
 */
export function isOfType(record: unknown, type: unknown): boolean {
  const types = typesOf(record);
  return type != null && (types.declared === type || types.resolved === type);
}

// A host element's tag reads "host"; a fragment or a portal, which have no type, read null.
function kindOfRecord(record: unknown): RecordKind | null {
  const { declared, resolved } = typesOf(record);
  const type = declared ?? resolved;
  if (typeof type === "string") return "host";
  return type == null ? null : kindOf(type);
}

function chainMatches(record: unknown, chain: readonly RecordKind[]): boolean {
  let current = record as RecordLike | null;
  for (const kind of chain) {
    current = (current?.child ?? null) as RecordLike | null;
    if (!current || kindOfRecord(current) !== kind) return false;
  }
  return true;
}

const SUBTREE_LIMIT = 2_000;
const ANCESTOR_LIMIT = 256;
const KEYED_DEPTH = 32;
const NODE_REF_SAMPLE = 16;

// Whether `visit` answers true for a record of the subtree, the record itself included.
function inSubtree(record: unknown, visit: (record: unknown) => boolean): boolean {
  let hit = false;
  walk(record, (r) => (visit(r) ? (hit = true) : undefined), SUBTREE_LIMIT);
  return hit;
}

const sameRecord = (a: unknown, b: unknown) => a === b || (a as RecordLike).alternate === b;

function holdsAsProp(record: unknown, value: unknown): boolean {
  const props = propsOf(record);
  return props !== null && !Array.isArray(props) && Object.values(props).includes(value);
}

function recordsOfCandidate(candidate: Candidate, ctx: EvaluationContext): readonly unknown[] {
  if (candidate.records) return candidate.records;
  if (candidate.record !== undefined) return [candidate.record];
  return ctx.mounted().recordsOf(candidate.value);
}

/**
 * The records of the candidate that sit where the criterion says, or none when one is elsewhere.
 * @category Index of the mounted tree
 */
export function mountedCount(
  criterion: Extract<Criterion, { is: "mounted" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): number {
  const records = candidate.records ?? ctx.mounted().recordsOf(candidate.value);
  const index = ctx.mounted();
  if (
    criterion.in !== undefined &&
    !records.every((r) => ctx.classOf(index.documentOf(r)) === criterion.in)
  )
    return 0;
  const chain = criterion.chain;
  return chain ? records.filter((r) => chainMatches(r, chain)).length : records.length;
}

export function mountedPasses(
  criterion: Extract<Criterion, { is: "mounted" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const counted = mountedCount(criterion, candidate, ctx);
  return counted >= (criterion.min ?? 1) && counted <= (criterion.max ?? Number.MAX_SAFE_INTEGER);
}

const SUSPENSE = Symbol.for("react.suspense");

const isSuspense = (record: unknown): boolean => {
  const { declared, resolved } = typesOf(record);
  return declared === SUSPENSE || resolved === SUSPENSE;
};

// A suspense boundary draws its content through a record of its own that has no type.
const boundaryPart = (record: unknown): boolean =>
  isSuspense(record) ||
  (typesOf(record).resolved == null && isSuspense((record as RecordLike | null)?.return));

/**
 * The record a mounted record hangs from, past the parts of a suspense boundary between them.
 * @category Index of the mounted tree
 */
export function placeAbove(record: unknown): unknown {
  let parent = (record as RecordLike | undefined)?.return;
  for (let depth = 0; depth < 2 && boundaryPart(parent); depth++)
    parent = (parent as RecordLike).return;
  return parent;
}

export function portalChildPasses(
  criterion: Extract<Criterion, { is: "portal-child" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const record = candidate.record as RecordLike | undefined;
  const index = ctx.mounted();
  const parent = criterion.boundary ? placeAbove(record) : record?.return;
  return (
    record !== undefined &&
    index.isPortal(parent) &&
    ctx.classOf(index.documentOf(record)) === criterion.in
  );
}

export function holdsPasses(
  criterion: Extract<Criterion, { is: "holds" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const type = ctx.valueOf(criterion.type);
  const record = candidate.record;
  return (
    record !== undefined &&
    type != null &&
    inSubtree(record, (r) => r !== record && isOfType(r, type))
  );
}

export function belowPasses(
  criterion: Extract<Criterion, { is: "below" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const above = ctx.valueOf(criterion.capability);
  return (
    candidate.record !== undefined &&
    above != null &&
    ancestorsOf(candidate.record, ANCESTOR_LIMIT).some((r) => sameRecord(r, above))
  );
}

export function childOfPasses(
  criterion: Extract<Criterion, { is: "child-of" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const parent = ctx.valueOf(criterion.capability);
  const above = (candidate.record as RecordLike | undefined)?.return;
  return parent != null && above != null && sameRecord(above, parent);
}

// Whether a record below another capability's record holds the value as a prop; true when the
// criterion names none.
function heldBelow(capability: string | undefined, value: object, ctx: EvaluationContext): boolean {
  if (capability === undefined) return true;
  const root = ctx.valueOf(capability);
  return root != null && inSubtree(root, (r) => holdsAsProp(r, value));
}

// Whether a record above another capability's record holds the value as a prop; true when the
// criterion names none.
function heldAbove(capability: string | undefined, value: object, ctx: EvaluationContext): boolean {
  if (capability === undefined) return true;
  const from = ctx.valueOf(capability);
  return from != null && ancestorsOf(from, ANCESTOR_LIMIT).some((r) => holdsAsProp(r, value));
}

export function heldByPasses(
  criterion: Extract<Criterion, { is: "held-by" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const value = candidate.value;
  if (!isObjectOrFunction(value)) return false;
  if (criterion.below === undefined && criterion.above === undefined) return false;
  return heldBelow(criterion.below, value, ctx) && heldAbove(criterion.above, value, ctx);
}

export function propsHoldPasses(
  criterion: Extract<Criterion, { is: "props-hold" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const value = ctx.valueOf(criterion.capability);
  return candidate.record !== undefined && value != null && holdsAsProp(candidate.record, value);
}

const PROP_KINDS: Readonly<Record<PropKind, (value: unknown) => boolean>> = {
  text: (value) => typeof value === "string",
  element: isElement,
  function: (value) => typeof value === "function",
  number: (value) => typeof value === "number",
  boolean: (value) => typeof value === "boolean",
  object: isPlainObject,
  list: Array.isArray,
};

export function propsPass(
  criterion: Extract<Criterion, { is: "props" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const records = recordsOfCandidate(candidate, ctx);
  const wanted = Object.entries(criterion.kinds);
  return (
    records.length > 0 &&
    records.every((record) => {
      const props = propsOf(record);
      return props !== null && wanted.every(([name, kind]) => PROP_KINDS[kind](props[name]));
    })
  );
}

const RECEIVED_RECORDS = 32;
const RECEIVED_NAMES = 64;
const ITEM_KEYS = 8;

function valueKind(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "list";
  if (isElement(value)) return "element";
  return typeof value === "string" ? "text" : typeof value;
}

// A prop's kind, and for a list of objects the names and kinds its first item holds.
function receivedKind(value: unknown): string {
  const [first] = Array.isArray(value) ? value : [];
  if (!isPlainObject(first) || isElement(first)) return valueKind(value);
  const held = Object.entries(first)
    .slice(0, ITEM_KEYS)
    .map(([key, item]) => `${key}: ${valueKind(item)}`);
  return `list of {${held.join(", ")}}`;
}

/**
 * What a type's mounted records receive, by name and kind, and for a list of objects the names
 * and kinds its first item holds: never a value.
 * @category Index of the mounted tree
 */
export function receivedProps(records: readonly unknown[]): string {
  const kinds = new Map<string, Set<string>>();
  for (const record of records.slice(0, RECEIVED_RECORDS)) {
    for (const [name, value] of Object.entries(propsOf(record) ?? {})) {
      const seen = kinds.get(name) ?? new Set<string>();
      seen.add(receivedKind(value));
      kinds.set(name, seen);
    }
  }
  return [...kinds]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, RECEIVED_NAMES)
    .map(([name, seen]) => `${name}: ${[...seen].join("|")}`)
    .join(", ");
}

type FirstBelow = Extract<Criterion, { is: "first-below" }>;

// Whether the record below receives the same values for `same` and holds the props `holds` names.
function belowReceives(
  own: Record<string, unknown>,
  given: Record<string, unknown>,
  criterion: FirstBelow,
): boolean {
  return (
    (criterion.same ?? []).every((name) => own[name] === given[name]) &&
    (criterion.holds ?? []).every((name) => Object.prototype.hasOwnProperty.call(given, name))
  );
}

function firstBelowMatches(record: unknown, criterion: FirstBelow): boolean {
  const below = (record as RecordLike).child;
  if (below == null || kindOfRecord(below) !== criterion.kind) return false;
  const own = propsOf(record);
  const given = propsOf(below);
  if (own === null || given === null) return false;
  return belowReceives(own, given, criterion);
}

// Each record's first record below: of the kind asked, receiving the same values for `same` and
// holding the props `holds` names.
export function firstBelowPasses(
  criterion: FirstBelow,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const records = recordsOfCandidate(candidate, ctx);
  return records.length > 0 && records.every((record) => firstBelowMatches(record, criterion));
}

const WRAPPER_DEPTH = 3;
const WRAPPER_RECORDS = 256;

function* childrenOf(level: readonly unknown[]): Generator<unknown> {
  for (const parent of level) {
    let child = (parent as RecordLike).child;
    while (child != null) {
      yield child;
      child = (child as RecordLike).sibling;
    }
  }
}

// The records within a few levels below a record, level by level.
function* recordsBelow(record: unknown): Generator<unknown> {
  let level: unknown[] = [record];
  for (let depth = 1; depth <= WRAPPER_DEPTH && level.length > 0; depth++) {
    const next: unknown[] = [];
    for (const child of childrenOf(level)) {
      yield child;
      next.push(child);
    }
    level = next;
  }
}

// Whether a record draws one of these types within a few records below.
function drawsWithin(record: unknown, types: readonly unknown[]): boolean {
  let left = WRAPPER_RECORDS;
  for (const below of recordsBelow(record)) {
    if (left-- === 0) return false;
    if (types.some((type) => isOfType(below, type))) return true;
  }
  return false;
}

/**
 * Of these mounted types, the ones whose records draw another of them: its wrappers.
 * @category Index of the mounted tree
 */
export function wrappersAmong(types: readonly unknown[], index: MountedIndex): Set<unknown> {
  const wrappers = new Set<unknown>();
  for (const type of types) {
    const others = types.filter((other) => other !== type);
    if (index.recordsOf(type).some((record) => drawsWithin(record, others))) wrappers.add(type);
  }
  return wrappers;
}

// The client's focus target keeps its navigation node in a hook's ref and gives it to the provider
// it renders first.
export function nodeRefPasses(candidate: Candidate, ctx: EvaluationContext): boolean {
  const records = recordsOfCandidate(candidate, ctx)
    .filter((record) => kindOfRecord((record as RecordLike).child) === "context")
    .slice(0, NODE_REF_SAMPLE);
  return (
    records.length > 0 &&
    records.every((record) => {
      const given = propsOf((record as RecordLike).child)?.value;
      return (
        given != null &&
        ctx
          .hookStates(record)
          .some(
            (state) => isPlainObject(state) && (state as { current?: unknown }).current === given,
          )
      );
    })
  );
}

function listsIn(list: readonly unknown[]): unknown[][] {
  const lists: unknown[][] = [];
  for (const item of list) if (Array.isArray(item)) lists.push(item);
  return lists;
}

/**
 * A fragment's props are its children; any other record's arrays sit among its props' values.
 * @category Index of the mounted tree
 */
export function arraysIn(props: unknown): unknown[][] {
  if (Array.isArray(props)) return [props];
  if (typeof props !== "object" || props === null) return [];
  const lists = Object.values(props).filter((value): value is unknown[] => Array.isArray(value));
  return lists.flatMap((list) => [list, ...listsIn(list)]);
}

/**
 * Whether a list holds at least `min` items, every one a keyed element, and `ofType` of them of
 * `type`.
 * @category Index of the mounted tree
 */
export function isKeyedList(list: unknown[], type: unknown, min: number, ofType: number): boolean {
  return (
    list.length >= min &&
    list.every((item) => isElement(item) && (item as { key?: unknown }).key != null) &&
    list.filter((item) => (item as { type?: unknown }).type === type).length >= ofType
  );
}

/**
 * The keyed array of at least `min` elements, `ofType` of them of `type`, among the record's props.
 * @category Index of the mounted tree
 */
export function keyedListOf(
  record: unknown,
  type: unknown,
  min: number,
  ofType: number,
): unknown[] | null {
  return (
    arraysIn((record as RecordLike).memoizedProps).find((list) =>
      isKeyedList(list, type, min, ofType),
    ) ?? null
  );
}

const holdsKeyedList = (record: unknown, type: unknown, min: number, ofType: number) =>
  keyedListOf(record, type, min, ofType) !== null;

export function keyedListPasses(
  criterion: Extract<Criterion, { is: "keyed-list" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const { min, ofType } = criterion;
  if (criterion.type !== undefined) {
    const type = ctx.valueOf(criterion.type);
    const record = candidate.record;
    return (
      record !== undefined &&
      type != null &&
      inSubtree(record, (r) => holdsKeyedList(r, type, min, ofType))
    );
  }
  const [first] = recordsOfCandidate(candidate, ctx);
  return (
    first !== undefined &&
    ancestorsOf(first, KEYED_DEPTH).some((r) => holdsKeyedList(r, candidate.value, min, ofType))
  );
}

// A memo hook's list: the value and the inputs it was computed over.
function memoizedList(state: unknown, inputs: number): unknown[] | null {
  if (!Array.isArray(state) || state.length !== 2) return null;
  const [value, deps] = state as [unknown, unknown];
  return Array.isArray(deps) && deps.length === inputs && Array.isArray(value) ? value : null;
}

/**
 * The list a record holds among its hooks, memoized over exactly this many inputs.
 * @category Index of the mounted tree
 */
export function memoizedListOf(
  record: unknown,
  inputs: number,
  ctx: Pick<EvaluationContext, "hookStates">,
): unknown[] | null {
  for (const state of ctx.hookStates(record)) {
    const list = memoizedList(state, inputs);
    if (list) return list;
  }
  return null;
}

export const memoizedListPasses = (
  criterion: Extract<Criterion, { is: "memoized-list" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean => memoizedListOf(candidate.record, criterion.inputs, ctx) !== null;
