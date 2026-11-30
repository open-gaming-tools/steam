// The index of the mounted tree (every record below the root containers, the document each one
// draws into, the records of each component type) and the criteria that judge where a record
// sits. Reads only.
import type { Candidate, Criterion, EvaluationContext, PropKind, RecordKind } from "./criteria";
import { isElement, isNodeLike, isPlainObject, kindOf } from "./inspect";
import { typesOf, walk } from "./tree";

interface RecordLike {
  readonly return?: unknown;
  readonly child?: unknown;
  readonly sibling?: unknown;
  readonly stateNode?: unknown;
  readonly memoizedProps?: unknown;
  readonly alternate?: unknown;
}

export interface MountedIndex {
  readonly records: readonly unknown[];
  // The records whose declared or resolved type is this one.
  recordsOf(type: unknown): readonly unknown[];
  // The component types (functions, classes, memos, forward refs, contexts), each once.
  readonly types: readonly unknown[];
  // The document of the nearest portal or root container above the record.
  documentOf(record: unknown): Document | null;
  isPortal(record: unknown): boolean;
}

// A portal's or a root's record holds the container node it draws into.
function containerOf(record: unknown): Node | null {
  const node = (record as RecordLike | null)?.stateNode as { containerInfo?: unknown } | undefined;
  const container = typeof node === "object" && node !== null ? node.containerInfo : null;
  return isNodeLike(container) ? container : null;
}

// `within` leaves a record out of the index, with everything below it.
export function indexMounted(
  roots: readonly unknown[],
  limit: number,
  within: (record: unknown) => boolean = () => true,
): MountedIndex {
  const records: unknown[] = [];
  const documents = new Map<unknown, Document | null>();
  const byType = new Map<unknown, unknown[]>();
  const add = (type: unknown, record: unknown) => {
    if ((typeof type !== "function" && typeof type !== "object") || type === null) return;
    const list = byType.get(type);
    if (list) list.push(record);
    else byType.set(type, [record]);
  };
  let left = limit;
  for (const root of roots) {
    if (left <= 0) break;
    left -= walk(
      root,
      (record) => {
        if (!within(record)) return undefined;
        records.push(record);
        const container = containerOf(record);
        // A record rendered again can point at the other record of its parent's pair.
        const parent = (record as RecordLike).return as RecordLike | null | undefined;
        const inherited = documents.get(parent) ?? documents.get(parent?.alternate) ?? null;
        documents.set(record, container ? container.ownerDocument : inherited);
        const { declared, resolved } = typesOf(record);
        add(declared, record);
        if (resolved !== declared) add(resolved, record);
        return undefined;
      },
      left,
      within,
    );
  }
  return {
    records,
    recordsOf: (type) => byType.get(type) ?? [],
    types: [...byType.keys()],
    documentOf: (record) => documents.get(record) ?? null,
    isPortal: (record) => containerOf(record) !== null && (record as RecordLike).return != null,
  };
}

// The record's ancestors, nearest first, up to `depth` links.
export function ancestorsOf(record: unknown, depth: number): unknown[] {
  const out: unknown[] = [];
  let current = (record as RecordLike | null)?.return;
  while (current && out.length < depth) {
    out.push(current);
    current = (current as RecordLike).return;
  }
  return out;
}

export function propsOf(record: unknown): Record<string, unknown> | null {
  const props = (record as RecordLike | null)?.memoizedProps;
  return typeof props === "object" && props !== null ? (props as Record<string, unknown>) : null;
}

const PROVIDER_DEPTH = 512;

const isPrimitive = (value: unknown): boolean =>
  value === null || (typeof value !== "object" && typeof value !== "function");

// What the nearest provider above a record gives a context, when that is data: a primitive, or a
// plain object or an array of primitives. Anything else is one of the client's live objects,
// which a simulated render must not reach.
export function dataProvidedAbove(record: unknown, context: unknown): { value: unknown } | null {
  for (const above of ancestorsOf(record, PROVIDER_DEPTH)) {
    if (typesOf(above).resolved !== context) continue;
    const props = propsOf(above);
    if (!props || !("value" in props)) continue;
    const { value } = props;
    const data =
      isPrimitive(value) ||
      ((Array.isArray(value) || isPlainObject(value)) && Object.values(value).every(isPrimitive));
    return data ? { value } : null;
  }
  return null;
}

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

// The records of the candidate that sit where the criterion says, or none when one is elsewhere.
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

// The record a mounted record hangs from, past the parts of a suspense boundary between them.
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

export function heldByPasses(
  criterion: Extract<Criterion, { is: "held-by" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const value = candidate.value;
  if (typeof value !== "function" && (typeof value !== "object" || value === null)) return false;
  if (criterion.below === undefined && criterion.above === undefined) return false;
  if (criterion.below !== undefined) {
    const root = ctx.valueOf(criterion.below);
    if (root == null || !inSubtree(root, (r) => holdsAsProp(r, value))) return false;
  }
  if (criterion.above !== undefined) {
    const from = ctx.valueOf(criterion.above);
    if (from == null || !ancestorsOf(from, ANCESTOR_LIMIT).some((r) => holdsAsProp(r, value)))
      return false;
  }
  return true;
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

// What a type's mounted records receive, by name and kind, and for a list of objects the names
// and kinds its first item holds: never a value.
export function receivedProps(records: readonly unknown[]): string {
  const kinds = new Map<string, Set<string>>();
  for (const record of records.slice(0, RECEIVED_RECORDS)) {
    for (const [name, value] of Object.entries(propsOf(record) ?? {})) {
      const seen = kinds.get(name) ?? new Set<string>();
      const [first] = Array.isArray(value) ? value : [];
      seen.add(
        isPlainObject(first) && !isElement(first)
          ? `list of {${Object.entries(first)
              .slice(0, ITEM_KEYS)
              .map(([key, held]) => `${key}: ${valueKind(held)}`)
              .join(", ")}}`
          : valueKind(value),
      );
      kinds.set(name, seen);
    }
  }
  return [...kinds]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, RECEIVED_NAMES)
    .map(([name, seen]) => `${name}: ${[...seen].join("|")}`)
    .join(", ");
}

// Each record's first record below: of the kind asked, receiving the same values for `same` and
// holding the props `holds` names.
export function firstBelowPasses(
  criterion: Extract<Criterion, { is: "first-below" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const records = recordsOfCandidate(candidate, ctx);
  return (
    records.length > 0 &&
    records.every((record) => {
      const below = (record as RecordLike).child;
      if (below == null || kindOfRecord(below) !== criterion.kind) return false;
      const own = propsOf(record);
      const given = propsOf(below);
      if (own === null || given === null) return false;
      return (
        (criterion.same ?? []).every((name) => own[name] === given[name]) &&
        (criterion.holds ?? []).every((name) => Object.prototype.hasOwnProperty.call(given, name))
      );
    })
  );
}

const WRAPPER_DEPTH = 3;
const WRAPPER_RECORDS = 256;

// Whether a record draws one of these types within a few records below.
function drawsWithin(record: unknown, types: readonly unknown[]): boolean {
  let level: unknown[] = [record];
  let seen = 0;
  for (let depth = 1; depth <= WRAPPER_DEPTH && level.length > 0; depth++) {
    const next: unknown[] = [];
    for (const parent of level) {
      let child = (parent as RecordLike).child;
      while (child != null && seen++ < WRAPPER_RECORDS) {
        if (types.some((type) => isOfType(child, type))) return true;
        next.push(child);
        child = (child as RecordLike).sibling;
      }
    }
    level = next;
  }
  return false;
}

// Of these mounted types, the ones whose records draw another of them: its wrappers.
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

// A fragment's props are its children; any other record's arrays sit among its props' values.
export function arraysIn(props: unknown): unknown[][] {
  if (Array.isArray(props)) return [props];
  if (typeof props !== "object" || props === null) return [];
  const out: unknown[][] = [];
  for (const value of Object.values(props)) {
    if (!Array.isArray(value)) continue;
    out.push(value);
    for (const item of value) if (Array.isArray(item)) out.push(item);
  }
  return out;
}

export function isKeyedList(list: unknown[], type: unknown, min: number, ofType: number): boolean {
  return (
    list.length >= min &&
    list.every((item) => isElement(item) && (item as { key?: unknown }).key != null) &&
    list.filter((item) => (item as { type?: unknown }).type === type).length >= ofType
  );
}

// The keyed array of at least `min` elements, `ofType` of them of `type`, among the record's props.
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

// The list a record holds among its hooks, memoized over exactly this many inputs.
export function memoizedListOf(
  record: unknown,
  inputs: number,
  ctx: Pick<EvaluationContext, "hookStates">,
): unknown[] | null {
  for (const state of ctx.hookStates(record)) {
    if (!Array.isArray(state) || state.length !== 2) continue;
    const [value, deps] = state as [unknown, unknown];
    if (Array.isArray(deps) && deps.length === inputs && Array.isArray(value)) return value;
  }
  return null;
}

export const memoizedListPasses = (
  criterion: Extract<Criterion, { is: "memoized-list" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean => memoizedListOf(candidate.record, criterion.inputs, ctx) !== null;
