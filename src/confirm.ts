// The independent confirmations: a found value passes one before it is handed out, read only.
import type { CriteriaRecord, CustomConfirmation } from "./criteria";
import {
  type Candidate,
  type ElementLike,
  type EvaluationContext,
  criterionPasses,
  elementsIn,
  isElement,
  outputCarries,
  renderPasses,
} from "./criteria-evaluation";
import { innerOf, isObjectOrFunction, kindOf, reactMarker, readProperty } from "./inspect";
import { containerRecordOf, recordOf, typesOf, walk } from "./tree";

/**
 * The kind of value a relied prop takes; `node` is anything React draws.
 * @category Confirmation
 */
export type ReliedKind = "text" | "number" | "boolean" | "function" | "node" | "list";

/**
 * What the client calls a relied prop with, one kind per argument: a flag, a number, the option
 * chosen, the button worked, or the event that tells it.
 * @category Confirmation
 */
export type CalledKind = "boolean" | "number" | "option" | "button" | "button-event";

/**
 * One row of the member table, as the confirmation reads it: the member's path and the props a
 * caller relies on it taking.
 * @category Confirmation
 */
export interface ReliedMember {
  /** The member's path in the map, as `controls.ToggleRow`. */
  readonly path: string;
  /** The props a caller relies on, each with the kind of value it takes. */
  readonly props?: Readonly<Record<string, ReliedKind>>;
  /** What the client calls some of those props with. A confirmation does not read it. */
  readonly calls?: Readonly<Record<string, readonly CalledKind[]>>;
}

/**
 * What a found value is confirmed with: the criteria's context, the member table and the client's
 * own roots.
 * @category Confirmation
 */
export interface ConfirmationContext extends EvaluationContext {
  /** The member table, whose rows name each component's relied props. */
  readonly members: readonly ReliedMember[];
  /** The root records the client's own tree hangs from. */
  readonly mainRoots: readonly unknown[];
  /** How many records a confirmation reads below a root, at most. */
  readonly treeWalkLimit: number;
  /** Makes a custom confirmation; without it every one fails. */
  confirm?(how: CustomConfirmation, candidate: Candidate): ConfirmationResult;
}

/**
 * Whether a found value passed its confirmation.
 * @category Confirmation
 */
export interface ConfirmationResult {
  /** Whether it passed. */
  readonly ok: boolean;
  /** The confirmation's name, as reports give it. */
  readonly name: string;
  /** What the confirmation noted, in short sentences. */
  readonly notes: readonly string[];
}

const NODE_SCAN = 5_000;

function markerOf(React: unknown): string | null {
  const create = (React as { createElement?: unknown } | null)?.createElement;
  if (typeof create !== "function") return null;
  try {
    return reactMarker((create as (type: string) => unknown)("span"));
  } catch {
    return null;
  }
}

// The first value `find` answers for a record below the roots, each root walked in turn.
function firstBelowRoots<T>(
  roots: readonly unknown[],
  limit: number,
  find: (record: unknown) => T | null,
): T | null {
  let found: T | null = null;
  for (const root of roots) {
    walk(
      root,
      (record) => {
        found = find(record);
        return found !== null;
      },
      limit,
    );
    if (found !== null) return found;
  }
  return null;
}

function markerInProps(record: unknown): string | null {
  const props = (record as { memoizedProps?: unknown }).memoizedProps;
  const element = elementsIn(
    typeof props === "object" && props !== null ? Object.values(props) : [],
  )[0];
  return element ? reactMarker(element) : null;
}

const liveMarker = (roots: readonly unknown[], limit: number): string | null =>
  firstBelowRoots(roots, limit, markerInProps);

const markerNote = (made: string | null, live: string | null): string =>
  `made ${made ?? "none"}, live ${live ?? "none"}`;

function reactMarkerConfirms(candidate: Candidate, ctx: ConfirmationContext): ConfirmationResult {
  const made = markerOf(candidate.value);
  const live = liveMarker(ctx.mainRoots, ctx.treeWalkLimit);
  const ok = made !== null && made === live;
  return { ok, name: "react-marker", notes: ok ? [] : [markerNote(made, live)] };
}

const BASE_DEPTH = 16;

// The top of a class's constructor chain: React's component base or its pure base for the
// client's classes.
function baseOf(type: object): object {
  let base = type;
  for (let depth = 0; depth < BASE_DEPTH; depth++) {
    const parent: unknown = Object.getPrototypeOf(base);
    if (typeof parent !== "function" || parent === Function.prototype) break;
    base = parent;
  }
  return base;
}

// The base of a record's class when its state node is an instance of that class: a class
// component of the client's.
function classBaseOf(record: unknown): object | null {
  const { resolved } = typesOf(record);
  const instance = (record as { stateNode?: unknown }).stateNode;
  if (kindOf(resolved) !== "class" || typeof instance !== "object" || instance === null)
    return null;
  const prototype = readProperty(resolved as object, "prototype");
  if (!prototype.ok || Object.getPrototypeOf(instance) !== prototype.value) return null;
  return baseOf(resolved as object);
}

// The base of the first class component below the roots, by position.
const firstMountedBase = (roots: readonly unknown[], limit: number): object | null =>
  firstBelowRoots(roots, limit, classBaseOf);

// The component base and the pure base a React namespace holds.
function basesOf(React: unknown): unknown[] {
  if (typeof React !== "object" || React === null) return [];
  return ["Component", "PureComponent"].map((name) => {
    const read = readProperty(React, name);
    return read.ok ? read.value : undefined;
  });
}

// Why the first class mounted extends no base of this React, or null when it does.
function baseMismatch(React: unknown, roots: readonly unknown[], limit: number): string | null {
  const base = firstMountedBase(roots, limit);
  const bases = basesOf(React);
  if (base === null) return "no mounted class";
  return bases.includes(base) ? null : "another class base";
}

/**
 * Any copy of React 19 makes elements with the live marker; only the client's own namespace holds
 * the bases its mounted classes extend.
 * @category Confirmation
 */
export function clientsReact(
  React: unknown,
  roots: readonly unknown[],
  limit: number,
): ConfirmationResult {
  const made = markerOf(React);
  const live = liveMarker(roots, limit);
  const marked = made !== null && made === live;
  const mismatch = baseMismatch(React, roots, limit);
  const notes = [marked ? null : markerNote(made, live), mismatch].filter(
    (note): note is string => note !== null,
  );
  return { ok: marked && mismatch === null, name: "react-bases", notes };
}

function versionEquals(
  candidate: Candidate,
  capability: string,
  ctx: ConfirmationContext,
): ConfirmationResult {
  const ours = readProperty(candidate.value as object, "version");
  const theirs = readProperty((ctx.valueOf(capability) ?? {}) as object, "version");
  const ok = ours.ok && theirs.ok && typeof ours.value === "string" && ours.value === theirs.value;
  return { ok, name: "version-equals", notes: [] };
}

function jsxMarkerConfirms(candidate: Candidate, ctx: ConfirmationContext): ConfirmationResult {
  const jsx = readProperty(candidate.value as object, "jsx");
  let made: string | null = null;
  try {
    if (jsx.ok && typeof jsx.value === "function")
      made = reactMarker((jsx.value as (t: string, p: object) => unknown)("span", {}));
  } catch {
    made = null;
  }
  const ok = made !== null && made === markerOf(ctx.valueOf("react"));
  return { ok, name: "jsx-marker", notes: [] };
}

/**
 * A node's own record or a root container's counts; only the first nodes are scanned.
 * @category Confirmation
 */
export function documentHasRecord(document: Document): boolean {
  const nodes = Array.from(document.querySelectorAll("*")).slice(0, NODE_SCAN);
  return nodes.some((node) => recordOf(node) !== null || containerRecordOf(node) !== null);
}

const SIGNATURE_DEPTH = 12;
const SIGNATURE_PARTS = 2_000;

interface Signature {
  readonly parts: string[];
  // Element types numbered as first met, shared by the renders compared.
  readonly types: Map<unknown, number>;
}

function signValue(signature: Signature, value: unknown, depth: number): void {
  if (signature.parts.length >= SIGNATURE_PARTS || depth > SIGNATURE_DEPTH) return;
  if (Array.isArray(value)) signArray(signature, value, depth);
  else if (isElement(value)) signElement(signature, value, depth);
  else signature.parts.push(valueWord(value));
}

function signArray(signature: Signature, array: unknown[], depth: number): void {
  signature.parts.push("[");
  for (const item of array) signValue(signature, item, depth + 1);
  signature.parts.push("]");
}

function signElement(signature: Signature, element: ElementLike, depth: number): void {
  const { parts, types } = signature;
  if (!types.has(element.type)) types.set(element.type, types.size);
  parts.push(`<${types.get(element.type)} ${String(element.key)}`);
  const props = element.props ?? {};
  for (const name of Object.keys(props).sort()) {
    parts.push(name);
    signValue(signature, props[name], depth + 1);
  }
  parts.push(">");
}

// A value that is no array or element: an object's or a function's kind, a primitive itself.
function valueWord(value: unknown): string {
  if (isObjectOrFunction(value)) return typeof value;
  return typeof value === "symbol" ? "symbol" : String(value);
}

// What an output holds, as text: each element's type (numbered as first met), key and props, a
// prop's value when it is a primitive, an element or an array, its kind otherwise. Two renders
// that differ only in the identity of a callback or an object read the same.
function signatureOf(output: unknown, types: Map<unknown, number>): string {
  const signature: Signature = { parts: [], types };
  signValue(signature, output, 0);
  return signature.parts.join(" ");
}

// A list shows when an array the output holds carries every one of its items.
function carriesList(output: unknown, list: readonly unknown[]): boolean {
  if (outputCarries(output, list)) return true;
  return elementsIn(output).some((element) =>
    Object.values(element.props ?? {}).some(
      (value) => Array.isArray(value) && list.every((item) => value.includes(item)),
    ),
  );
}

// A text shows as a prop's whole value or inside one, as a class does among others.
function carriesText(output: unknown, text: string): boolean {
  if (typeof output === "string") return output.includes(text);
  return elementsIn(output).some((element) =>
    Object.values(element.props ?? {}).some(
      (value) =>
        (typeof value === "string" && value.includes(text)) ||
        (Array.isArray(value) && value.includes(text)),
    ),
  );
}

function shows(output: unknown, sample: unknown): boolean {
  if (typeof sample === "string") return carriesText(output, sample);
  return Array.isArray(sample) ? carriesList(output, sample) : outputCarries(output, sample);
}

function sampleOf(kind: ReliedKind, name: string, ctx: ConfirmationContext): unknown {
  if (kind === "text") return `sample-${name}`;
  if (kind === "function") return () => undefined;
  if (kind === "node") return ctx.makeElement();
  if (kind === "list") return [{}, {}];
  return kind === "number" ? 41.5 : false;
}

const reliedFailed = (note: string): ConfirmationResult => ({
  ok: false,
  name: "relied-props",
  notes: [note],
});

// The sample each relied prop is given: the record's own, or one of its kind.
function samplesFor(
  relied: Readonly<Record<string, ReliedKind>>,
  given: Readonly<Record<string, unknown>> | undefined,
  ctx: ConfirmationContext,
): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const [name, kind] of Object.entries(relied))
    props[name] = given?.[name] ?? sampleOf(kind, name, ctx);
  return props;
}

// Renders the candidate with the props given, standing in for its first mounted record.
function rendererOf(candidate: Candidate, ctx: ConfirmationContext) {
  const component = innerOf(candidate.value) ?? candidate.value;
  const [mounted] = candidate.records ?? [];
  return (given: Record<string, unknown>) => ctx.render(component, given, mounted);
}

// The member's relied props, as the member table names them: a text, a number, a callback,
// a node or a list given as a sample must reach the output, and a flag must change what the
// output holds.
function reliedPropsConfirm(
  how: Extract<CriteriaRecord["confirm"], { by: "relied-props" }>,
  candidate: Candidate,
  ctx: ConfirmationContext,
): ConfirmationResult {
  const relied = ctx.members.find((member) => member.path === how.member)?.props;
  if (!relied) return reliedFailed("the member table names no props for it");
  const props = samplesFor(relied, how.samples, ctx);
  const render = rendererOf(candidate, ctx);
  const types = new Map<unknown, number>();
  const drawn = (given: Record<string, unknown>): string | null => {
    const result = render(given);
    return result.ok ? signatureOf(result.output, types) : null;
  };
  const first = render(props);
  if (!first.ok) return reliedFailed("the render threw with the relied props");
  const base = signatureOf(first.output, types);
  const missing = Object.entries(relied)
    .filter(([name, kind]) => kind !== "boolean" && !shows(first.output, props[name]))
    .map(([name]) => name);
  const flags = Object.keys(relied).filter((name) => relied[name] === "boolean");
  // A flag is judged by what it changes, so two renders of the same props must read the same.
  if (flags.length > 0 && drawn(props) !== base)
    return reliedFailed("two renders of the same props differ");
  missing.push(...flags.filter((flag) => drawn({ ...props, [flag]: true }) === base));
  return missing.length === 0
    ? { ok: true, name: "relied-props", notes: [] }
    : reliedFailed(`relied props the output does not show: ${missing.join(", ")}`);
}

type Confirmer = (
  how: CriteriaRecord["confirm"],
  candidate: Candidate,
  ctx: ConfirmationContext,
) => ConfirmationResult;

type CoreConfirmation = Exclude<CriteriaRecord["confirm"], CustomConfirmation>;

const CONFIRMERS: Readonly<Record<CoreConfirmation["by"], Confirmer>> = {
  "react-marker": (_how, candidate, ctx) => reactMarkerConfirms(candidate, ctx),
  "react-bases": (_how, candidate, ctx) =>
    clientsReact(candidate.value, ctx.mainRoots, ctx.treeWalkLimit),
  "version-equals": (how, candidate, ctx) =>
    versionEquals(candidate, how.by === "version-equals" ? how.capability : "", ctx),
  "jsx-marker": (_how, candidate, ctx) => jsxMarkerConfirms(candidate, ctx),
  render: (how, candidate, ctx) => ({
    ok:
      how.by === "render" &&
      renderPasses(how.props, how.expect, innerOf(candidate.value) ?? candidate.value, ctx),
    name: "render",
    notes: [],
  }),
  "relied-props": (how, candidate, ctx) =>
    how.by === "relied-props"
      ? reliedPropsConfirm(how, candidate, ctx)
      : { ok: false, name: "relied-props", notes: [] },
  criteria: (how, candidate, ctx) => ({
    ok:
      how.by === "criteria" &&
      how.criteria.every((criterion) => criterionPasses(criterion, candidate, ctx)),
    name: "criteria",
    notes: [],
  }),
  // The groups themselves are the confirmation: kind, arity and place, or the one mounted instance.
  "kind-and-place": () => ({ ok: true, name: "kind-and-place", notes: [] }),
  mounted: () => ({ ok: true, name: "mounted", notes: [] }),
};

/**
 * Only ever run on the one candidate that passed its groups.
 * @category Confirmation
 */
export function confirm(
  record: CriteriaRecord,
  candidate: Candidate,
  ctx: ConfirmationContext,
): ConfirmationResult {
  const how = record.confirm;
  if (how.by === "custom")
    return ctx.confirm?.(how, candidate) ?? { ok: false, name: how.name, notes: [] };
  const confirmer = CONFIRMERS[how.by];
  return confirmer ? confirmer(how, candidate, ctx) : { ok: false, name: "unknown", notes: [] };
}
