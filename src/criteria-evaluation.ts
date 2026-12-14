// Judging candidates against a criteria record: each criterion by the candidate's shape and by
// where its records sit, the groups without a render first and the renders of the few left, then
// the one candidate that stands.
import type {
  CoreCriterion,
  CriteriaGroup,
  CriteriaRecord,
  Criterion,
  CustomCriterion,
  PropToken,
  PropValue,
  RecordKind,
  RenderExpectation,
} from "./criteria";
import { menuListPasses, namesAppPasses } from "./game-menu";
import {
  type ValueKind,
  descriptorShape,
  innerOf,
  innerSlot,
  isNonArrayObject,
  isObjectOrFunction,
  isPlainObject,
  kindOf,
  parameterCountOf,
  reactMarker,
  readProperty,
  renderSlot,
} from "./inspect";
import {
  type MountedIndex,
  belowPasses,
  childOfPasses,
  firstBelowPasses,
  heldByPasses,
  holdsPasses,
  keyedListPasses,
  memoizedListPasses,
  mountedPasses,
  nodeRefPasses,
  portalChildPasses,
  propsHoldPasses,
  propsPass,
} from "./mounted";

/**
 * A value a record's criteria judge.
 * @category Criteria records
 */
export interface Candidate {
  /** The value itself. */
  readonly value: unknown;
  /** The value's kind. */
  readonly kind: ValueKind;
  /** The mounted record the value was found on. */
  readonly record?: unknown;
  /** The mounted records of a type, for a type found by them. */
  readonly records?: readonly unknown[];
}

/**
 * What the criteria are judged with: the values found so far, a render, the mounted tree.
 * @category Criteria records
 */
export interface EvaluationContext {
  /** The value found for a capability resolved before. */
  valueOf(capability: string): unknown;
  /**
   * Renders a component once outside the client's tree. `standsFor` is a mounted record of the
   * component: the render reads the data contexts its place provides.
   */
  render(
    component: unknown,
    props: Record<string, unknown>,
    standsFor?: unknown,
  ): { ok: true; output: unknown } | { ok: false };
  /** Makes an element to pass where a render's props expect one. */
  makeElement(): unknown;
  /** The class the reader gives a document, for the criteria that name one. */
  classOf(document: Document | null): string | null;
  /** The states of a mounted record's hooks, in order. */
  hookStates(record: unknown): readonly unknown[];
  /** The index of the mounted tree. */
  mounted(): MountedIndex;
  /** Judges a custom criterion; without it every one fails. */
  judge?(criterion: CustomCriterion, candidate: Candidate): boolean;
  /** The elements the caller put in a game menu's list itself. */
  ownElement?(element: unknown): boolean;
}

/**
 * The names of a record's groups a candidate passed and failed.
 * @category Criteria records
 */
export interface GroupResult {
  /** The groups passed. */
  readonly passed: readonly string[];
  /** The groups failed. */
  readonly failed: readonly string[];
}

function kindPasses(criterion: Extract<Criterion, { is: "kind" }>, candidate: Candidate): boolean {
  return criterion.oneOf.includes(candidate.kind);
}

// Whether a count lies within a criterion's bounds, either of them left open.
function countWithin(count: number, min: number | undefined, max: number | undefined): boolean {
  return count >= (min ?? 0) && count <= (max ?? Number.MAX_SAFE_INTEGER);
}

function sameNames(names: readonly string[], wanted: readonly string[]): boolean {
  return names.length === wanted.length && wanted.every((name) => names.includes(name));
}

// Whether each count reaches what a criterion asks of it; a count it does not name asks for none.
function countsReach<K extends string>(
  counts: Readonly<Record<K, number>>,
  wanted: Readonly<Partial<Record<NoInfer<K>, number>>>,
): boolean {
  return (Object.keys(counts) as K[]).every((key) => counts[key] >= (wanted[key] ?? 0));
}

function parametersPass(
  criterion: Extract<Criterion, { is: "parameters" }>,
  candidate: Candidate,
): boolean {
  const count = parameterCountOf(candidate.value);
  if (count === null) return false;
  if (criterion.count !== undefined) return count === criterion.count;
  return countWithin(count, criterion.min, criterion.max);
}

function membersPass(
  criterion: Extract<Criterion, { is: "members" }>,
  candidate: Candidate,
): boolean {
  const value = candidate.value;
  if ((typeof value !== "object" && typeof value !== "function") || value === null) return false;
  const wanted: [readonly string[] | undefined, string][] = [
    [criterion.functions, "function"],
    [criterion.texts, "string"],
    [criterion.objects, "object"],
    [criterion.symbols, "symbol"],
  ];
  return wanted.every(([names, type]) =>
    (names ?? []).every((name) => {
      const read = readProperty(value, name);
      return read.ok && typeof read.value === type;
    }),
  );
}

function ownPropertiesPass(
  criterion: Extract<Criterion, { is: "own-properties" }>,
  candidate: Candidate,
): boolean {
  const value = candidate.value;
  if (!isPlainObject(value)) return false;
  const names = Object.getOwnPropertyNames(value);
  if (!countWithin(names.length, criterion.min, criterion.max)) return false;
  if (criterion.keys && !sameNames(names, criterion.keys)) return false;
  return criterion.values !== "text" || names.every((name) => typeof value[name] === "string");
}

const dataOf = (holder: object, name: string): unknown =>
  Object.getOwnPropertyDescriptor(holder, name)?.value;

// An enumeration's member as compiled: the key holds a name that is no number, and the name holds
// the key.
function holdsMember(value: object, key: number): boolean {
  const name = dataOf(value, String(key));
  return typeof name === "string" && !/^\d+$/.test(name) && dataOf(value, name) === key;
}

// Data properties only: an enumeration's members are values, and no getter runs.
function numericEnumPasses(
  criterion: Extract<Criterion, { is: "numeric-enum" }>,
  candidate: Candidate,
): boolean {
  const value = candidate.value;
  if (!isPlainObject(value)) return false;
  const names = Object.getOwnPropertyNames(value);
  if (names.length !== 2 * criterion.members) return false;
  for (let key = 0; key < criterion.members; key++) if (!holdsMember(value, key)) return false;
  return true;
}

function innerSlotPasses(
  criterion: Extract<Criterion, { is: "inner-slot" }>,
  candidate: Candidate,
): boolean {
  const slot =
    candidate.kind === "memo"
      ? innerSlot(candidate.value as object)
      : candidate.kind === "forward-ref"
        ? renderSlot(candidate.value as object)
        : null;
  if (!slot) return false;
  const shape = descriptorShape(slot.descriptor);
  return shape.writable === criterion.writable && shape.configurable === criterion.configurable;
}

/**
 * A class's own prototype members besides the constructor, or null for anything else. Only the
 * names are read: no member runs.
 * @category Criteria records
 */
export function classMembersOf(value: unknown): number | null {
  if (kindOf(value) !== "class") return null;
  const proto = (value as { prototype: object }).prototype;
  return Object.getOwnPropertyNames(proto).filter((name) => name !== "constructor").length;
}

/**
 * The parameter counts of a class's own prototype methods besides the constructor, in order.
 * @category Criteria records
 */
export function classAritiesOf(value: unknown): number[] | null {
  if (kindOf(value) !== "class") return null;
  const proto = (value as { prototype: object }).prototype;
  return Object.getOwnPropertyNames(proto)
    .filter((name) => name !== "constructor")
    .map((name) => Object.getOwnPropertyDescriptor(proto, name)?.value)
    .filter((member): member is (...args: unknown[]) => unknown => typeof member === "function")
    .map((member) => member.length)
    .sort((a, b) => a - b);
}

const CLASS_OWN = new Set(["length", "name", "prototype"]);

/**
 * A class's own static members, or null for anything else.
 * @category Criteria records
 */
export function classStaticsOf(value: unknown): number | null {
  if (kindOf(value) !== "class") return null;
  return Object.getOwnPropertyNames(value).filter((name) => !CLASS_OWN.has(name)).length;
}

const SURFACE_LIMIT = 128;

/**
 * A value's prototypes, nearest first, without `Object.prototype`.
 * @category Criteria records
 */
export function prototypesOf(value: object): object[] {
  const chain: object[] = [];
  for (
    let proto = Object.getPrototypeOf(value);
    proto && proto !== Object.prototype;
    proto = Object.getPrototypeOf(proto)
  )
    chain.push(proto);
  return chain;
}

type MemberKind = "getters" | "methods" | "values";

function memberKindOf(descriptor: PropertyDescriptor): MemberKind {
  if (typeof descriptor.get === "function") return "getters";
  return typeof descriptor.value === "function" ? "methods" : "values";
}

function membersOf(value: object): Record<MemberKind, number> {
  const counts = { getters: 0, methods: 0, values: 0 };
  for (const name of Object.getOwnPropertyNames(value).filter((name) => name !== "constructor")) {
    const descriptor = Object.getOwnPropertyDescriptor(value, name);
    if (descriptor) counts[memberKindOf(descriptor)]++;
  }
  return counts;
}

/**
 * Whether a value is an object made by a class or a prototype of its own, not a plain object or a
 * list.
 * @category Criteria records
 */
export function isInstance(value: unknown): value is object {
  if (!isNonArrayObject(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto !== null && proto !== Object.prototype;
}

function ownMembersPass(
  criterion: Extract<Criterion, { is: "own-members" }>,
  candidate: Candidate,
): boolean {
  if (typeof candidate.value !== "object" || candidate.value === null) return false;
  return countsReach(membersOf(candidate.value), criterion);
}

function prototypeMembersPass(
  criterion: Extract<Criterion, { is: "prototype-members" }>,
  candidate: Candidate,
): boolean {
  if (typeof candidate.value !== "object" || candidate.value === null) return false;
  const counts = { getters: 0, methods: 0 };
  for (const proto of prototypesOf(candidate.value)) {
    const own = membersOf(proto);
    counts.getters += own.getters;
    counts.methods += own.methods;
  }
  return countsReach(counts, criterion);
}

const OWN_DATA_LIMIT = 512;

interface OwnData {
  arrays: number;
  collections: number;
  arity: boolean;
}

// Counts one own data value where the criterion looks: an array, a map or a set, or a function of
// the arity it asks for.
function countDataValue(data: OwnData, held: unknown, arity: number | undefined): void {
  if (Array.isArray(held)) data.arrays++;
  else if (held instanceof Map || held instanceof Set) data.collections++;
  else if (typeof held === "function" && held.length === arity) data.arity = true;
}

// Own data values only: no getter of the candidate runs.
function ownDataPasses(
  criterion: Extract<Criterion, { is: "own-data" }>,
  candidate: Candidate,
): boolean {
  const value = candidate.value;
  if (typeof value !== "object" || value === null) return false;
  const data = { arrays: 0, collections: 0, arity: criterion.arity === undefined };
  for (const name of Object.getOwnPropertyNames(value).slice(0, OWN_DATA_LIMIT))
    countDataValue(data, dataOf(value, name), criterion.arity);
  const { arrays, collections, arity } = data;
  return countsReach({ arrays, collections }, criterion) && arity;
}

/**
 * An object's own values, its own accessors read under a guard unless only data is asked for;
 * nothing of an object with more own names than a store has (a window's thousand are never
 * walked).
 * @category Criteria records
 */
export function ownValuesOf(holder: object, dataOnly = false): unknown[] {
  const names = Object.getOwnPropertyNames(holder);
  if (names.length > SURFACE_LIMIT) return [];
  const accessorValue = (name: string): unknown[] => {
    if (dataOnly) return [];
    const read = readProperty(holder, name);
    return read.ok ? [read.value] : [];
  };
  return names.flatMap((name) => {
    const descriptor = Object.getOwnPropertyDescriptor(holder, name);
    return descriptor && "value" in descriptor ? [descriptor.value] : accessorValue(name);
  });
}

type Judge<K extends CoreCriterion["is"]> = (
  criterion: Extract<CoreCriterion, { is: K }>,
  candidate: Candidate,
  ctx: EvaluationContext,
) => boolean;

const JUDGES: { readonly [K in Exclude<CoreCriterion["is"], "render">]: Judge<K> } = {
  kind: kindPasses,
  parameters: parametersPass,
  members: membersPass,
  "own-properties": ownPropertiesPass,
  "numeric-enum": numericEnumPasses,
  extensible: (_c, candidate) =>
    candidate.kind === "object" && Object.isExtensible(candidate.value as object),
  "inner-slot": innerSlotPasses,
  "class-members": (criterion, candidate) => classMembersOf(candidate.value) === criterion.own,
  instance: (_c, candidate) => isInstance(candidate.value),
  "own-members": ownMembersPass,
  "prototype-members": prototypeMembersPass,
  "own-data": ownDataPasses,
  mounted: mountedPasses,
  "portal-child": portalChildPasses,
  holds: holdsPasses,
  below: belowPasses,
  "child-of": childOfPasses,
  "held-by": heldByPasses,
  "props-hold": propsHoldPasses,
  props: propsPass,
  "node-ref": (_c, candidate, ctx) => nodeRefPasses(candidate, ctx),
  "first-below": firstBelowPasses,
  "keyed-list": keyedListPasses,
  "memoized-list": memoizedListPasses,
  "names-app": namesAppPasses,
  "menu-list": menuListPasses,
};

/**
 * Whether a candidate meets one criterion; a custom one passes only when the context judges it
 * so, and a render criterion never passes here.
 * @category Criteria records
 */
export function criterionPasses(
  criterion: Criterion,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  if (criterion.is === "custom") return ctx.judge?.(criterion, candidate) === true;
  if (criterion.is === "render") return false;
  const judge = JUDGES[criterion.is] as Judge<typeof criterion.is> | undefined;
  return judge ? judge(criterion as never, candidate, ctx) : false;
}

// A fresh sample for a token: a text no output holds by chance, an element, a callback, a number.
function sampleFor(token: PropToken, ctx: EvaluationContext): unknown {
  if (token === "$text") return `sample-${Math.random().toString(36).slice(2, 10)}`;
  if (token === "$element") return ctx.makeElement();
  return token === "$callback" ? () => undefined : 7;
}

// The value a prop is given: as written, or the sample of its token, made once per render so the
// output can be searched for it by identity.
function propValue(
  given: PropValue,
  tokens: Map<PropToken, unknown>,
  ctx: EvaluationContext,
): unknown {
  if (typeof given !== "string" || !given.startsWith("$")) return given;
  const token = given as PropToken;
  if (!tokens.has(token)) tokens.set(token, sampleFor(token, ctx));
  return tokens.get(token);
}

function materializeProps(
  spec: Readonly<Record<string, PropValue>>,
  ctx: EvaluationContext,
): { props: Record<string, unknown>; tokens: Map<PropToken, unknown> } {
  const tokens = new Map<PropToken, unknown>();
  const props: Record<string, unknown> = {};
  for (const [name, given] of Object.entries(spec)) props[name] = propValue(given, tokens, ctx);
  return { props, tokens };
}

const WALK_DEPTH = 12;
const WALK_NODES = 500;

export interface ElementLike {
  readonly type?: unknown;
  readonly key?: unknown;
  readonly props?: Record<string, unknown> | null;
  readonly children?: unknown;
}

export function isElement(value: unknown): value is ElementLike {
  const marker = reactMarker(value);
  return marker === "react.element" || marker === "react.transitional.element";
}

function isPortal(value: unknown): value is ElementLike {
  return reactMarker(value) === "react.portal";
}

interface ElementWalk {
  readonly out: ElementLike[];
  // Props may hold arrays that lead back to themselves, so each array is read once.
  readonly arrays: Set<unknown>;
}

function collectElements(walk: ElementWalk, value: unknown, depth: number): void {
  if (walk.out.length >= WALK_NODES || depth > WALK_DEPTH) return;
  if (Array.isArray(value)) collectInArray(walk, value, depth);
  else if (isPortal(value)) collectElements(walk, value.children, depth + 1);
  else if (isElement(value)) collectInElement(walk, value, depth);
}

function collectInArray(walk: ElementWalk, array: unknown[], depth: number): void {
  if (walk.arrays.has(array)) return;
  walk.arrays.add(array);
  for (const item of array) collectElements(walk, item, depth + 1);
}

function collectInElement(walk: ElementWalk, element: ElementLike, depth: number): void {
  walk.out.push(element);
  for (const child of Object.values(element.props ?? {})) collectElements(walk, child, depth + 1);
}

/**
 * The elements a render's output holds, the root first, through their props and lists.
 * @category Criteria records
 */
export function elementsIn(output: unknown): ElementLike[] {
  const walk: ElementWalk = { out: [], arrays: new Set() };
  collectElements(walk, output, 0);
  return walk.out;
}

// Whether an element is the value, or holds it as a prop or in a list among its props.
function elementCarries(element: ElementLike, wanted: unknown): boolean {
  return (
    element === wanted ||
    Object.values(element.props ?? {}).some(
      (value) => value === wanted || (Array.isArray(value) && value.includes(wanted)),
    )
  );
}

/**
 * Whether a render's output is the value, or holds an element that is it or holds it as a prop.
 * @category Criteria records
 */
export function outputCarries(output: unknown, wanted: unknown): boolean {
  return output === wanted || elementsIn(output).some((element) => elementCarries(element, wanted));
}

function rootElement(output: unknown): ElementLike | null {
  if (isElement(output)) return output;
  if (isPortal(output)) return rootElement(output.children);
  if (Array.isArray(output) && output.length === 1) return rootElement(output[0]);
  return null;
}

function typeWanted(typeIs: string, ctx: EvaluationContext): unknown {
  return typeIs.startsWith("host:")
    ? typeIs.slice(5)
    : ctx.valueOf(typeIs.replace(/^capability:/, ""));
}

function holdsClassPass(names: readonly string[], output: unknown): boolean {
  return elementsIn(output).some(
    (element) =>
      kindOf(element.type) === "class" &&
      names.every((name) => Object.prototype.hasOwnProperty.call(element.props ?? {}, name)),
  );
}

function returnsPass(returns: RenderExpectation["returns"], output: unknown): boolean {
  if (returns === "nothing") return output === null || output === undefined;
  return returns !== "element" || rootElement(output) !== null;
}

function typePass(typeIs: string | undefined, output: unknown, ctx: EvaluationContext): boolean {
  if (typeIs === undefined) return true;
  const wanted = typeWanted(typeIs, ctx);
  return wanted !== undefined && wanted !== null && rootElement(output)?.type === wanted;
}

function rootKindPass(rootKind: RecordKind | undefined, output: unknown): boolean {
  if (rootKind === undefined) return true;
  const type = rootElement(output)?.type;
  return (typeof type === "string" ? "host" : kindOf(type)) === rootKind;
}

function rootPropsPass(names: readonly string[] | undefined, output: unknown): boolean {
  if (names === undefined) return true;
  return sameNames(Object.keys(rootElement(output)?.props ?? {}), names);
}

function outputMeets(
  expect: RenderExpectation,
  output: unknown,
  tokens: Map<PropToken, unknown>,
  ctx: EvaluationContext,
): boolean {
  return (
    returnsPass(expect.returns, output) &&
    typePass(expect.typeIs, output, ctx) &&
    rootKindPass(expect.rootKind, output) &&
    rootPropsPass(expect.rootProps, output) &&
    (expect.carries ?? []).every((token) => outputCarries(output, tokens.get(token))) &&
    (expect.holdsClass === undefined || holdsClassPass(expect.holdsClass, output))
  );
}

/**
 * What a render with these props returns, in a few words, for the diagnostic report: the root's
 * tag or kind, the names of its props and how many elements the output holds.
 * @category Criteria records
 */
export function outputShape(
  props: Readonly<Record<string, PropValue>>,
  component: unknown,
  ctx: EvaluationContext,
): string {
  const result = ctx.render(component, materializeProps(props, ctx).props);
  if (!result.ok) return "throws";
  const root = rootElement(result.output);
  if (!root) return result.output == null ? "nothing" : typeof result.output;
  return `${rootShape(root)}; ${elementsIn(result.output).length} elements`;
}

// A root element in a few words: its tag or its type's kind, and the names of its props.
function rootShape(root: ElementLike): string {
  const type = typeof root.type === "string" ? root.type : kindOf(root.type);
  const names = Object.keys(root.props ?? {}).sort();
  return `${type} with ${names.join(", ") || "no props"}`;
}

/**
 * Whether a component, rendered once with the given props, returns what the expectation names.
 * @category Criteria records
 */
export function renderPasses(
  props: Readonly<Record<string, PropValue>>,
  expect: RenderExpectation,
  component: unknown,
  ctx: EvaluationContext,
): boolean {
  const made = materializeProps(props, ctx);
  const result = ctx.render(component, made.props);
  return result.ok && outputMeets(expect, result.output, made.tokens, ctx);
}

const isRenderCriterion = (
  criterion: Criterion,
): criterion is Extract<Criterion, { is: "render" }> => criterion.is === "render";

// What a group says of a candidate; an essential group that fails fails the whole record.
type GroupVerdict = "passed" | "failed" | "deferred" | "fails-record";

const failedVerdict = (group: CriteriaGroup | undefined): "failed" | "fails-record" =>
  group?.essential ? "fails-record" : "failed";

// A group judged without any render: one whose other criteria pass is left for its render.
function cheapVerdict(
  group: CriteriaGroup,
  candidate: Candidate,
  ctx: EvaluationContext,
): GroupVerdict {
  const cheap = group.criteria.filter((c) => !isRenderCriterion(c));
  if (!cheap.every((c) => criterionPasses(c, candidate, ctx))) return failedVerdict(group);
  return cheap.length === group.criteria.length ? "passed" : "deferred";
}

function renderVerdict(
  group: CriteriaGroup | undefined,
  component: unknown,
  ctx: EvaluationContext,
): Exclude<GroupVerdict, "deferred"> {
  const renders = group?.criteria.filter(isRenderCriterion) ?? [];
  if (renders.every((c) => renderPasses(c.props, c.expect, component, ctx))) return "passed";
  return failedVerdict(group);
}

/**
 * The groups a candidate passes without any render; a group with a render criterion is kept for
 * the deferred phase when its other criteria pass. Once the candidate can no longer reach the
 * required number the rest is not judged, so a costly group runs only for the few that might.
 * @category Criteria records
 */
export function evaluateCheap(
  record: CriteriaRecord,
  candidate: Candidate,
  ctx: EvaluationContext,
): { passed: string[]; failed: string[]; deferred: string[] } {
  const judged = { passed: [] as string[], failed: [] as string[], deferred: [] as string[] };
  const spare = record.groups.length - record.required;
  for (const group of record.groups) {
    if (judged.failed.length > spare) break;
    const verdict = cheapVerdict(group, candidate, ctx);
    if (verdict === "fails-record") return { ...failedAll(record), deferred: [] };
    judged[verdict].push(group.name);
  }
  return judged;
}

function failedAll(record: CriteriaRecord): { passed: string[]; failed: string[] } {
  return { passed: [], failed: record.groups.map((group) => group.name) };
}

/**
 * Judges the groups of a record that need a render, and joins them to the verdicts already
 * reached for the candidate. An essential group that fails fails the whole record.
 * @category Criteria records
 */
export function evaluateDeferred(
  record: CriteriaRecord,
  candidate: Candidate,
  ctx: EvaluationContext,
  partial: { passed: string[]; failed: string[]; deferred: string[] },
): GroupResult {
  const judged = { passed: [...partial.passed], failed: [...partial.failed] };
  const component = innerOf(candidate.value) ?? candidate.value;
  for (const name of partial.deferred) {
    const group = record.groups.find((g) => g.name === name);
    const verdict = renderVerdict(group, component, ctx);
    if (verdict === "fails-record") return failedAll(record);
    judged[verdict].push(name);
  }
  return judged;
}

/**
 * Why a search found nothing to hand out. A reader adds its own reasons to these.
 * @category Criteria records
 */
export type SearchReason =
  | "not-found"
  | "several-candidates"
  | "confirmation-failed"
  | "unverified";

/**
 * What a search came to: the candidate found, with the groups it failed, or why none.
 * @category Criteria records
 */
export type Outcome<R extends string = SearchReason> =
  | {
      readonly state: "found" | "degraded";
      readonly candidate: Candidate;
      readonly failedGroups: readonly string[];
    }
  | {
      readonly state: "unavailable";
      readonly reason: R;
      readonly count?: number;
      readonly detail?: string;
    };

/**
 * The numeric keys an enumeration holds, in order.
 * @category Criteria records
 */
export function enumKeys(value: unknown): number[] {
  if (typeof value !== "object" || value === null) return [];
  return Object.getOwnPropertyNames(value)
    .filter((name) => /^\d+$/.test(name))
    .map(Number)
    .sort((a, b) => a - b);
}

type Judged = { readonly candidate: Candidate; readonly groups: GroupResult };

// A value several modules export (an index module re-exporting its build) is one candidate; a
// mounted record counts by itself, whatever its type. With `sameByKeys`, values naming the same
// keys are one candidate, the one passing the most groups kept.
function distinct<T extends Judged>(record: CriteriaRecord, matches: T[]): T[] {
  if (record.target === "mounted") return matches;
  return record.sameByKeys ? distinctByKeys(matches) : distinctValues(matches);
}

function distinctByKeys<T extends Judged>(matches: T[]): T[] {
  const byKeys = new Map<string, T>();
  for (const match of matches) {
    const keys = enumKeys(match.candidate.value).join(",");
    const kept = byKeys.get(keys);
    if (!kept || match.groups.passed.length > kept.groups.passed.length) byKeys.set(keys, match);
  }
  return [...byKeys.values()];
}

function distinctValues<T extends Judged>(matches: T[]): T[] {
  const seen = new Set<unknown>();
  return matches.filter(({ candidate: { value } }) => {
    if (!isObjectOrFunction(value)) return true;
    if (seen.has(value)) return false;
    seen.add(value);
    return true;
  });
}

/**
 * Exactly one candidate reaching the required number of groups is found or degraded; zero or
 * several are unavailable with the count.
 * @category Criteria records
 */
export function resolveRecord(
  record: CriteriaRecord,
  results: readonly { candidate: Candidate; groups: GroupResult }[],
): Outcome {
  const matches = distinct(
    record,
    results.filter((r) => r.groups.passed.length >= record.required),
  );
  if (matches.length === 0) return { state: "unavailable", reason: "not-found", count: 0 };
  if (matches.length > 1)
    return { state: "unavailable", reason: "several-candidates", count: matches.length };
  const [match] = matches;
  const failedGroups = match.groups.failed;
  return {
    state: failedGroups.length === 0 ? "found" : "degraded",
    candidate: match.candidate,
    failedGroups,
  };
}
