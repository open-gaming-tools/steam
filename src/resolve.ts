// Resolving one record against the candidates its reader gives: the groups each passes without a
// render, the renders of the few left, the wrappers passed over, then the confirmation of the one
// that stands. Nothing here is handed out unconfirmed or from a record never verified.
import { type ConfirmationContext, type ConfirmationResult, confirm } from "./confirm";
import {
  type Candidate,
  type CriteriaRecord,
  type Criterion,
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
} from "./criteria";
import { functionMarkers, innerOf, kindOf, parameterCountOf } from "./inspect";
import { type MountedIndex, mountedCount, receivedProps, wrappersAmong } from "./mounted";
import { hasAlternate, typesOf } from "./tree";

// A record's cheap evaluation leaves more candidates than this: several, without any render.
const RENDER_CAP = 32;
const OUTPUTS_DESCRIBED = 8;
const JUDGED_EVERY = 2_000;

// How often a reader looks again for a part the client mounts only once it shows its place: within
// the first few tabs or pages the user opens, or not in this session.
export const LATER_READS = 8;

export interface ResolveOptions {
  readonly now: () => number;
  // The longest the resolver keeps the client busy at once.
  readonly busyMs: number;
  readonly later: () => Promise<void>;
  // Says what was left when a record resolves to nothing, as a diagnosis wants.
  readonly describe: boolean;
  // Stands in for the record's own confirmation.
  readonly confirmWith?: typeof confirm;
}

export interface Resolution {
  readonly outcome: Outcome;
  readonly confirmation: ConfirmationResult | null;
  readonly notes: readonly string[];
}

const unavailable = (reason: SearchReason, detail?: string): Outcome => ({
  state: "unavailable",
  reason,
  detail,
});

// The mounted types as candidates, each with its records.
export function mountedTypes(index: MountedIndex): Candidate[] {
  return index.types.map((type) => ({
    value: type,
    kind: kindOf(type),
    records: index.recordsOf(type),
  }));
}

// The mounted records as candidates, each counting by itself under its type.
export function mountedRecords(index: MountedIndex): Candidate[] {
  return index.records.map((record) => {
    const { declared, resolved } = typesOf(record);
    const type = declared ?? resolved;
    return { value: type, kind: kindOf(type), record };
  });
}

// A candidate's shape in a few words: its kind and parameters, and a class's own members.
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
    .map(
      ({ candidate }) =>
        `a candidate that passed: ${detailOf(candidate, ctx)}, returning ${outputShape(render.props, innerOf(candidate.value) ?? candidate.value, ctx)}`,
    );
}

interface Evaluated {
  readonly outcome: Outcome;
  readonly passedOver: readonly string[];
  // What was left, described, when nothing was found.
  readonly left: readonly string[];
}

async function evaluate(
  record: CriteriaRecord,
  pool: readonly Candidate[],
  ctx: ConfirmationContext,
  options: ResolveOptions,
): Promise<Evaluated> {
  const provisional: { candidate: Candidate; partial: ReturnType<typeof evaluateCheap> }[] = [];
  for (let at = 0; at < pool.length; at += JUDGED_EVERY) {
    const since = options.now();
    for (const candidate of pool.slice(at, at + JUDGED_EVERY)) {
      const partial = evaluateCheap(record, candidate, ctx);
      if (partial.passed.length + partial.deferred.length >= record.required)
        provisional.push({ candidate, partial });
    }
    if (options.now() - since > options.busyMs) await options.later();
  }
  const deferred = provisional.some((p) => p.partial.deferred.length > 0);
  if (deferred && provisional.length > (record.renders ?? RENDER_CAP))
    return {
      outcome: unavailable("several-candidates", `${provisional.length} before any render`),
      passedOver: [],
      left: options.describe
        ? provisional
            .slice(0, OUTPUTS_DESCRIBED)
            .map(({ candidate }) => `a candidate left: ${detailOf(candidate, ctx)}`)
        : [],
    };
  const judged = innermost(
    record,
    provisional.map((p) => ({
      candidate: p.candidate,
      groups: deferred
        ? evaluateDeferred(record, p.candidate, ctx, p.partial)
        : (p.partial as GroupResult),
    })),
    ctx,
  );
  const outcome = resolveRecord(record, judged.results);
  const left =
    options.describe && outcome.state === "unavailable" && deferred
      ? outputsOf(record, judged.results, ctx)
      : [];
  return { outcome, passedOver: judged.passedOver, left };
}

// For a record that asks for a minimum of mounted records, how close the best type came when
// none is found.
function shortfallOf(
  record: CriteriaRecord,
  ctx: ConfirmationContext,
): { readonly most: number; readonly next: number; readonly asked: number } | null {
  if (record.target !== "mounted-type") return null;
  const place = record.groups
    .flatMap((group) => group.criteria)
    .find((c): c is Extract<Criterion, { is: "mounted" }> => c.is === "mounted");
  if (!place?.min) return null;
  let most = 0;
  let next = 0;
  for (const candidate of mountedTypes(ctx.mounted())) {
    if (candidate.kind !== "function") continue;
    const count = mountedCount(place, candidate, ctx);
    if (count > most) [most, next] = [count, most];
    else if (count > next) next = count;
  }
  return { most, next, asked: place.min };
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
  if (record.target === "mounted" && candidate.record !== undefined) {
    const types = typesOf(candidate.record);
    if (types.declared !== types.resolved)
      notes.push("the resolved type differs from the declared one (a wrapper)");
    if (hasAlternate(candidate.record)) notes.push("the record has its alternate");
  }
  return notes;
}

// Exactly one candidate that passes the record's groups and its confirmation is found; anything
// else reads unavailable with the reason. A record never verified is searched all the same, so a
// diagnosis counts its candidates, and reads `unverified`.
export async function settleRecord(
  record: CriteriaRecord,
  pool: readonly Candidate[],
  ctx: ConfirmationContext,
  options: ResolveOptions,
): Promise<Resolution> {
  const evaluated = await evaluate(record, pool, ctx, options);
  const { outcome } = evaluated;
  if (outcome.state === "unavailable") {
    const shortfall = shortfallOf(record, ctx);
    if (shortfall === null) return { outcome, confirmation: null, notes: evaluated.left };
    // The count reaches the report's one line too.
    return {
      outcome:
        outcome.detail !== undefined
          ? outcome
          : unavailable(outcome.reason, `${shortfall.most} of the ${shortfall.asked} asked`),
      confirmation: null,
      notes: [
        `the most records of one function type in that place: ${shortfall.most} of the ${shortfall.asked} asked, the next ${shortfall.next}`,
      ],
    };
  }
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
