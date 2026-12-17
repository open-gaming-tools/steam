// Resolving one record against the candidates its reader gives: the groups each passes without a
// render, the renders of the few left, the wrappers passed over, then the confirmation of the one
// that stands. Nothing here is handed out unconfirmed or from a record never verified.
import { type ConfirmationContext, type ConfirmationResult, confirm } from "./confirm";
import type { CriteriaRecord, Criterion } from "./criteria";
import {
  type Candidate,
  type GroupResult,
  type Outcome,
  type SearchReason,
  classAritiesOf,
  classMembersOf,
  classStaticsOf,
  evaluateCheap,
  evaluateDeferred,
  outputShape,
  resolveRecord,
} from "./criteria-evaluation";
import { functionMarkers, innerOf, kindOf, parameterCountOf } from "./inspect";
import { type MountedIndex, mountedCount, receivedProps, wrappersAmong } from "./mounted";
import { contextScope } from "./scope";
import { hasAlternate, typesOf } from "./tree";
import { JUDGED_EVERY, type Work, mapChecked, perform, timerOf } from "./work";

// A record's cheap evaluation leaves more candidates than this: several, without any render.
const RENDER_CAP = 32;
const OUTPUTS_DESCRIBED = 8;

/**
 * How many more times a reader looks for a part the client mounts only once it shows its place:
 * within the first few tabs or pages the user opens, or not in this session.
 * @category Resolution
 */
export const RETRIES = 8;

/**
 * How a record is resolved.
 * @category Resolution
 */
export interface ResolveOptions {
  /** A clock in milliseconds. */
  readonly now: () => number;
  /** Says what was left when a record resolves to nothing, as a diagnosis wants. */
  readonly describe: boolean;
  /** Stands in for the record's own confirmation. */
  readonly confirmWith?: typeof confirm;
}

/**
 * What a record resolved to.
 * @category Resolution
 */
export interface Resolution {
  /** The value found, or why none. */
  readonly outcome: Outcome;
  /** The confirmation's answer; null when no candidate reached it. */
  readonly confirmation: ConfirmationResult | null;
  /** What the search and the confirmation noted, in short sentences. */
  readonly notes: readonly string[];
}

const unavailable = (reason: SearchReason, detail?: string): Outcome => ({
  state: "unavailable",
  reason,
  detail,
});

const typeCandidate = (index: MountedIndex, type: unknown): Candidate => ({
  value: type,
  kind: kindOf(type),
  records: index.recordsOf(type),
});

function recordCandidate(record: unknown): Candidate {
  const { declared, resolved } = typesOf(record);
  const type = declared ?? resolved;
  return { value: type, kind: kindOf(type), record };
}

/**
 * The mounted types as candidates, each with its records.
 * @category Resolution
 */
export function mountedTypes(index: MountedIndex): Candidate[] {
  return index.types.map((type) => typeCandidate(index, type));
}

/**
 * The mounted records as candidates, each counting by itself under its type.
 * @category Resolution
 */
export function mountedRecords(index: MountedIndex): Candidate[] {
  return index.records.map(recordCandidate);
}

// The same candidates, listed as a read's work.
export const listTypes = (index: MountedIndex): Work<Candidate[]> =>
  mapChecked(index.types, (type) => typeCandidate(index, type));

export const listRecords = (index: MountedIndex): Work<Candidate[]> =>
  mapChecked(index.records, recordCandidate);

/**
 * A candidate's shape in a few words: its kind and parameters, and a class's own members.
 * @category Resolution
 */
export function shapeOf(candidate: Candidate): string {
  const own = classMembersOf(candidate.value);
  const shape = `${candidate.kind}/${parameterCountOf(candidate.value) ?? "-"}`;
  return own === null
    ? shape
    : `${shape} with ${own} own and ${classStaticsOf(candidate.value)} static`;
}

// A candidate's shape, a class's method parameters, and how often its type is mounted.
function detailOf(candidate: Candidate, ctx: ConfirmationContext): string {
  const arities = classAritiesOf(candidate.value);
  const methods = arities === null ? "" : `, methods of ${arities.join(" and ")} parameters`;
  const mounted = ctx.mounted().recordsOf(candidate.value).length;
  return `${shapeOf(candidate)}${methods}, mounted ${mounted} times`;
}

type Judged = { readonly candidate: Candidate; readonly groups: GroupResult };

// Of several mounted types that pass, the ones that draw another of them are its wrappers.
function innermost(
  record: CriteriaRecord,
  results: Judged[],
  ctx: ConfirmationContext,
): { results: Judged[]; passedOver: string[] } {
  if (record.innermost !== true) return { results, passedOver: [] };
  const passing = results.filter((r) => r.groups.passed.length >= record.required);
  if (passing.length < 2) return { results, passedOver: [] };
  const wrappers = wrappersAmong(
    passing.map((r) => r.candidate.value),
    ctx.mounted(),
  );
  if (wrappers.size === 0 || wrappers.size === passing.length) return { results, passedOver: [] };
  return {
    results: results.filter((r) => !wrappers.has(r.candidate.value)),
    passedOver: [
      `${wrappers.size} of ${passing.length} types that passed draw another and are passed over`,
    ],
  };
}

// What each candidate that passed a record's renders returned.
function outputsOf(
  record: CriteriaRecord,
  results: readonly Judged[],
  ctx: ConfirmationContext,
): string[] {
  const render = record.groups
    .flatMap((group) => group.criteria)
    .find((c): c is Extract<Criterion, { is: "render" }> => c.is === "render");
  if (!render) return [];
  return results
    .filter((r) => r.groups.passed.length >= record.required)
    .slice(0, OUTPUTS_DESCRIBED)
    .map(({ candidate }) => {
      const output = outputShape(render.props, innerOf(candidate.value) ?? candidate.value, ctx);
      return `a candidate that passed: ${detailOf(candidate, ctx)}, returning ${output}`;
    });
}

interface Evaluated {
  readonly outcome: Outcome;
  readonly passedOver: readonly string[];
  // What was left, described, when nothing was found.
  readonly left: readonly string[];
}

type Provisional = { candidate: Candidate; partial: ReturnType<typeof evaluateCheap> };

// The candidates that may still reach the required groups without any render.
function* cheapPass(
  record: CriteriaRecord,
  pool: readonly Candidate[],
  ctx: ConfirmationContext,
): Work<Provisional[]> {
  const judged = yield* mapChecked(
    pool,
    (candidate) => ({ candidate, partial: evaluateCheap(record, candidate, ctx) }),
    JUDGED_EVERY,
  );
  return judged.filter(
    ({ partial }) => partial.passed.length + partial.deferred.length >= record.required,
  );
}

const renderCap = (record: CriteriaRecord): number => record.renders ?? RENDER_CAP;

// More candidates left before any render than the record may render: several, with what was
// left described when a diagnosis asks.
function tooManyToRender(
  provisional: readonly Provisional[],
  ctx: ConfirmationContext,
  describe: boolean,
): Evaluated {
  return {
    outcome: unavailable("several-candidates", `${provisional.length} before any render`),
    passedOver: [],
    left: describe
      ? provisional
          .slice(0, OUTPUTS_DESCRIBED)
          .map(({ candidate }) => `a candidate left: ${detailOf(candidate, ctx)}`)
      : [],
  };
}

// The groups each candidate left passes. When any is left for a render, each is judged by its
// renders.
function* renderPass(
  record: CriteriaRecord,
  provisional: readonly Provisional[],
  deferred: boolean,
  ctx: ConfirmationContext,
): Work<Judged[]> {
  if (!deferred) return provisional.map((p) => ({ candidate: p.candidate, groups: p.partial }));
  const judged: Judged[] = [];
  for (const { candidate, partial } of provisional) {
    yield "check";
    judged.push({ candidate, groups: evaluateDeferred(record, candidate, ctx, partial) });
  }
  return judged;
}

function* evaluate(
  record: CriteriaRecord,
  pool: readonly Candidate[],
  ctx: ConfirmationContext,
  describe: boolean,
): Work<Evaluated> {
  const provisional = yield* cheapPass(record, pool, ctx);
  const deferred = provisional.some((p) => p.partial.deferred.length > 0);
  if (deferred && provisional.length > renderCap(record))
    return tooManyToRender(provisional, ctx, describe);
  const rendered = yield* renderPass(record, provisional, deferred, ctx);
  yield "check";
  const judged = innermost(record, rendered, ctx);
  const outcome = resolveRecord(record, judged.results);
  const left =
    describe && outcome.state === "unavailable" && deferred
      ? outputsOf(record, judged.results, ctx)
      : [];
  return { outcome, passedOver: judged.passedOver, left };
}

interface Shortfall {
  readonly most: number;
  readonly next: number;
  readonly asked: number;
}

// For a record that asks for a minimum of mounted records, how close the best type came when
// none is found.
function* shortfallOf(
  record: CriteriaRecord,
  pool: readonly Candidate[],
  ctx: ConfirmationContext,
): Work<Shortfall | null> {
  if (record.target !== "mounted-type") return null;
  const place = record.groups
    .flatMap((group) => group.criteria)
    .find((c): c is Extract<Criterion, { is: "mounted" }> => c.is === "mounted");
  if (!place?.min) return null;
  const functions = pool.filter((candidate) => candidate.kind === "function");
  const counts = yield* mapChecked(
    functions,
    (candidate) => mountedCount(place, candidate, ctx),
    JUDGED_EVERY,
  );
  return { ...topTwo(counts), asked: place.min };
}

// The largest of these counts and the next one, zero when there are none.
function topTwo(counts: readonly number[]): { most: number; next: number } {
  let most = 0;
  let next = 0;
  for (const count of counts) {
    if (count > most) [most, next] = [count, most];
    else if (count > next) next = count;
  }
  return { most, next };
}

// What a mounted record shows: a wrapper's resolved type, its alternate.
function recordNotes(record: unknown): string[] {
  const notes: string[] = [];
  const types = typesOf(record);
  if (types.declared !== types.resolved)
    notes.push("the resolved type differs from the declared one (a wrapper)");
  if (hasAlternate(record)) notes.push("the record has its alternate");
  return notes;
}

// What the found value shows beyond its record: another party's marks on a function, what a
// mounted type's records receive, a wrapped or paired record.
function notesOn(record: CriteriaRecord, candidate: Candidate, describe: boolean): string[] {
  const notes: string[] = [];
  const marks = functionMarkers(candidate.value);
  if (marks.length > 0)
    notes.push(`extra own properties on 1 of 1 functions: ${marks.length} in all`);
  if (describe && record.target === "mounted-type" && candidate.records)
    notes.push(`its mounted records receive ${receivedProps(candidate.records)}`);
  if (record.target === "mounted" && candidate.record !== undefined)
    notes.push(...recordNotes(candidate.record));
  return notes;
}

// A record that found nothing: what was left, or for a record that asks for a minimum of
// mounted records, how close the best type came.
function nothingFound(
  outcome: Extract<Outcome, { state: "unavailable" }>,
  left: readonly string[],
  shortfall: Shortfall | null,
): Resolution {
  if (shortfall === null) return { outcome, confirmation: null, notes: left };
  // The count reaches the report's one line too.
  const counted = `${shortfall.most} of the ${shortfall.asked} asked`;
  return {
    outcome: outcome.detail !== undefined ? outcome : unavailable(outcome.reason, counted),
    confirmation: null,
    notes: [
      `the most records of one function type in that place: ${counted}, the next ${shortfall.next}`,
    ],
  };
}

// Exactly one candidate that passes the record's groups and its confirmation is found; anything
// else reads unavailable with the reason. A record never verified is searched all the same, so a
// diagnosis counts its candidates, and reads `unverified`.
export function* settling(
  record: CriteriaRecord,
  pool: readonly Candidate[],
  ctx: ConfirmationContext,
  options: Pick<ResolveOptions, "describe" | "confirmWith">,
): Work<Resolution> {
  const evaluated = yield* evaluate(record, pool, ctx, options.describe);
  const { outcome } = evaluated;
  if (outcome.state === "unavailable")
    return nothingFound(outcome, evaluated.left, yield* shortfallOf(record, pool, ctx));
  yield "check";
  const confirmation = (options.confirmWith ?? confirm)(record, outcome.candidate, ctx);
  if (!confirmation.ok)
    return {
      outcome: unavailable("confirmation-failed", confirmation.name),
      confirmation,
      notes: [...confirmation.notes, ...evaluated.passedOver],
    };
  const notes = [
    ...confirmation.notes,
    ...notesOn(record, outcome.candidate, options.describe),
    ...evaluated.passedOver,
  ];
  if (record.verified.length === 0)
    return { outcome: unavailable("unverified"), confirmation, notes };
  return { outcome, confirmation, notes };
}

/**
 * The same, on the package's own timing.
 * @category Resolution
 */
export function settleRecord(
  record: CriteriaRecord,
  pool: readonly Candidate[],
  ctx: ConfirmationContext,
  options: ResolveOptions,
): Promise<Resolution> {
  const timer = timerOf(contextScope({ now: options.now }), options.now());
  return perform(settling(record, pool, ctx, options), timer);
}
