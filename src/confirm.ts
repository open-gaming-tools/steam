// The independent confirmations: a found value passes one before it is handed out, read only.
import {
  type Candidate,
  type CriteriaRecord,
  type EvaluationContext,
  type HostConfirmation,
  criterionPasses,
  elementsIn,
  isElement,
  outputCarries,
  renderPasses,
} from "./criteria";
import { innerOf, kindOf, reactMarker, readProperty } from "./inspect";
import { containerRecordOf, recordOf, typesOf, walk } from "./tree";

// The kind of value a relied prop takes; `node` is anything React draws.
export type ReliedKind = "text" | "number" | "boolean" | "function" | "node" | "list";

// One row of the member table, as the confirmation reads it: the member's path and the
// props its current revision relies on.
export interface ReliedMember {
  readonly path: string;
  readonly revision?: number;
  readonly props?: Readonly<Record<string, ReliedKind>>;
}

export interface ConfirmationContext extends EvaluationContext {
  // The member table, whose rows name each component's relied props.
  readonly members: readonly ReliedMember[];
  // The root records the client's own tree hangs from.
  readonly mainRoots: readonly unknown[];
  readonly treeWalkLimit: number;
  // Makes a host confirmation; without it every one fails.
  confirm?(how: HostConfirmation, candidate: Candidate): ConfirmationResult;
}

export interface ConfirmationResult {
  readonly ok: boolean;
  readonly name: string;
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

function liveMarker(roots: readonly unknown[], limit: number): string | null {
  let marker: string | null = null;
  for (const root of roots) {
    walk(
      root,
      (record) => {
        const props = (record as { memoizedProps?: unknown }).memoizedProps;
        const element = elementsIn(
          typeof props === "object" && props !== null ? Object.values(props) : [],
        )[0];
        marker = element ? reactMarker(element) : null;
        return marker !== null;
      },
      limit,
    );
    if (marker) return marker;
  }
  return null;
}

function reactMarkerConfirms(candidate: Candidate, ctx: ConfirmationContext): ConfirmationResult {
  const made = markerOf(candidate.value);
  const live = liveMarker(ctx.mainRoots, ctx.treeWalkLimit);
  const ok = made !== null && made === live;
  return {
    ok,
    name: "react-marker",
    notes: ok ? [] : [`made ${made ?? "none"}, live ${live ?? "none"}`],
  };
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

// The first record below the roots whose state node is an instance of its class: a class
// component of the client's, by position.
function firstMountedBase(roots: readonly unknown[], limit: number): object | null {
  let base: object | null = null;
  for (const root of roots) {
    walk(
      root,
      (record) => {
        const { resolved } = typesOf(record);
        const instance = (record as { stateNode?: unknown }).stateNode;
        if (kindOf(resolved) !== "class" || typeof instance !== "object" || instance === null)
          return undefined;
        const prototype = readProperty(resolved as object, "prototype");
        if (!prototype.ok || Object.getPrototypeOf(instance) !== prototype.value) return undefined;
        base = baseOf(resolved as object);
        return true;
      },
      limit,
    );
    if (base) return base;
  }
  return null;
}

// Any copy of React 19 makes elements with the live marker; only the client's own namespace holds
// the bases its mounted classes extend.
export function clientsReact(
  React: unknown,
  roots: readonly unknown[],
  limit: number,
): ConfirmationResult {
  const made = markerOf(React);
  const live = liveMarker(roots, limit);
  const marked = made !== null && made === live;
  const base = firstMountedBase(roots, limit);
  const own = ["Component", "PureComponent"].map((name) => {
    const read =
      typeof React === "object" && React !== null ? readProperty(React, name) : { ok: false };
    return read.ok ? (read as { value: unknown }).value : undefined;
  });
  const extended = base !== null && own.includes(base);
  const notes = marked ? [] : [`made ${made ?? "none"}, live ${live ?? "none"}`];
  if (!extended) notes.push(base === null ? "no mounted class" : "another class base");
  return { ok: marked && extended, name: "react-bases", notes };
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

// A node's own record or a root container's counts; only the first nodes are scanned.
export function documentHasRecord(document: Document): boolean {
  const nodes = Array.from(document.querySelectorAll("*")).slice(0, NODE_SCAN);
  return nodes.some((node) => recordOf(node) !== null || containerRecordOf(node) !== null);
}

const SIGNATURE_DEPTH = 12;
const SIGNATURE_PARTS = 2_000;

// What an output holds, as text: each element's type (numbered as first met), key and props, a
// prop's value when it is a primitive, an element or an array, its kind otherwise. Two renders
// that differ only in the identity of a callback or an object read the same.
function signatureOf(output: unknown, types: Map<unknown, number>): string {
  const parts: string[] = [];
  const visit = (value: unknown, depth: number): void => {
    if (parts.length >= SIGNATURE_PARTS || depth > SIGNATURE_DEPTH) return;
    if (Array.isArray(value)) {
      parts.push("[");
      for (const item of value) visit(item, depth + 1);
      parts.push("]");
    } else if (isElement(value)) {
      if (!types.has(value.type)) types.set(value.type, types.size);
      parts.push(`<${types.get(value.type)} ${String(value.key)}`);
      const props = value.props ?? {};
      for (const name of Object.keys(props).sort()) {
        parts.push(name);
        visit(props[name], depth + 1);
      }
      parts.push(">");
    } else if (typeof value === "function" || (typeof value === "object" && value !== null))
      parts.push(typeof value);
    else parts.push(typeof value === "symbol" ? "symbol" : String(value));
  };
  visit(output, 0);
  return parts.join(" ");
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

// The member's relied props, as the member table names them: a text, a number, a callback,
// a node or a list given as a sample must reach the output, and a flag must change what the
// output holds.
function reliedPropsConfirm(
  how: Extract<CriteriaRecord["confirm"], { by: "relied-props" }>,
  candidate: Candidate,
  ctx: ConfirmationContext,
): ConfirmationResult {
  const failed = (note: string) => ({ ok: false, name: "relied-props", notes: [note] });
  const relied = ctx.members.find((member) => member.path === how.member)?.props;
  if (!relied) return failed("the member table names no props for it");
  const props: Record<string, unknown> = {};
  for (const [name, kind] of Object.entries(relied))
    props[name] = how.samples?.[name] ?? sampleOf(kind, name, ctx);
  const component = innerOf(candidate.value) ?? candidate.value;
  const [mounted] = candidate.records ?? [];
  const types = new Map<unknown, number>();
  const drawn = (given: Record<string, unknown>): string | null => {
    const result = ctx.render(component, given, mounted);
    return result.ok ? signatureOf(result.output, types) : null;
  };
  const first = ctx.render(component, props, mounted);
  if (!first.ok) return failed("the render threw with the relied props");
  const base = signatureOf(first.output, types);
  const missing = Object.entries(relied)
    .filter(([name, kind]) => kind !== "boolean" && !shows(first.output, props[name]))
    .map(([name]) => name);
  const flags = Object.keys(relied).filter((name) => relied[name] === "boolean");
  // A flag is judged by what it changes, so two renders of the same props must read the same.
  if (flags.length > 0 && drawn(props) !== base)
    return failed("two renders of the same props differ");
  for (const flag of flags) if (drawn({ ...props, [flag]: true }) === base) missing.push(flag);
  return missing.length === 0
    ? { ok: true, name: "relied-props", notes: [] }
    : failed(`relied props the output does not show: ${missing.join(", ")}`);
}

type Confirmer = (
  how: CriteriaRecord["confirm"],
  candidate: Candidate,
  ctx: ConfirmationContext,
) => ConfirmationResult;

type CoreConfirmation = Exclude<CriteriaRecord["confirm"], HostConfirmation>;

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

// Only ever run on the one candidate that passed its groups.
export function confirm(
  record: CriteriaRecord,
  candidate: Candidate,
  ctx: ConfirmationContext,
): ConfirmationResult {
  const how = record.confirm;
  if (how.by === "host")
    return ctx.confirm?.(how, candidate) ?? { ok: false, name: how.name, notes: [] };
  const confirmer = CONFIRMERS[how.by];
  return confirmer ? confirmer(how, candidate, ctx) : { ok: false, name: "unknown", notes: [] };
}
