// The rules a criteria record must keep before it is searched: known criteria with the keys they
// allow, groups a candidate can pass, and the fingerprint it was verified with.
import type { ReliedMember } from "./confirm";
import type { CoreCriterion, CriteriaGroup, CriteriaRecord, Criterion } from "./criteria";
import { fingerprintOf } from "./fingerprint";

const CRITERION_KEYS: Readonly<Record<CoreCriterion["is"], readonly string[]>> = {
  kind: ["oneOf"],
  parameters: ["count", "min", "max"],
  members: ["functions", "texts", "objects", "symbols"],
  "own-properties": ["min", "max", "keys", "values"],
  "numeric-enum": ["members"],
  extensible: [],
  "inner-slot": ["writable", "configurable"],
  render: ["props", "expect"],
  "class-members": ["own"],
  instance: [],
  "own-members": ["getters", "methods", "values"],
  "prototype-members": ["getters", "methods"],
  "own-data": ["arrays", "collections", "arity"],
  mounted: ["min", "max", "chain", "in"],
  "portal-child": ["in", "boundary"],
  holds: ["type"],
  below: ["capability"],
  "child-of": ["capability"],
  "held-by": ["below", "above"],
  "props-hold": ["capability"],
  props: ["kinds"],
  "node-ref": [],
  "first-below": ["kind", "same", "holds"],
  "keyed-list": ["type", "min", "ofType"],
  "memoized-list": ["inputs"],
  "names-app": ["prop", "id"],
  "menu-list": ["overview", "id", "apps"],
};

/**
 * The keys each custom criterion may carry besides its name; the caller gives them when it
 * validates.
 * @category Criteria records
 */
export type CustomCriterionKeys = Readonly<Record<string, readonly string[]>>;

function criterionProblems(
  criterion: Criterion,
  library: boolean,
  customKeys: CustomCriterionKeys,
): string[] {
  const custom = criterion.is === "custom";
  const name = custom ? criterion.name : criterion.is;
  const allowed = custom ? customKeys[criterion.name] : CRITERION_KEYS[criterion.is];
  if (!allowed) return [`unknown criterion: ${String(name)}`];
  const problems = Object.keys(criterion)
    .filter((key) => key !== "is" && !(custom && key === "name") && !allowed.includes(key))
    .map((key) => `criterion ${name} carries a key the rules forbid: ${key}`);
  if (criterion.is === "members" && !library)
    problems.push("members name an API; only a public library's record may");
  return problems;
}

// The rules on the record's groups as a whole, each a problem while its test holds.
function groupsProblems(record: CriteriaRecord): string[] {
  const { groups, required } = record;
  const essential = groups.filter((group) => group.essential).length;
  const rules: [boolean, string][] = [
    [groups.length === 0, "the record has no criteria group"],
    [
      required < 1 || required > groups.length,
      `required ${required} is outside 1 to ${groups.length}`,
    ],
    [essential > required, `${essential} essential groups are more than the ${required} required`],
    [
      record.target === "member" && record.of === undefined,
      "a member record names no capability whose members it reads",
    ],
  ];
  return rules.filter(([broken]) => broken).map(([, problem]) => problem);
}

function groupProblems(
  group: CriteriaGroup,
  record: CriteriaRecord,
  customKeys: CustomCriterionKeys,
): string[] {
  const empty = group.criteria.length === 0 ? [`group ${group.name} has no criterion`] : [];
  return [
    ...empty,
    ...group.criteria.flatMap((criterion) =>
      criterionProblems(criterion, record.library === true, customKeys),
    ),
  ];
}

// A searched record carries the fingerprint it was verified with.
function fingerprintProblems(record: CriteriaRecord, relied: readonly ReliedMember[]): string[] {
  const reads = fingerprintOf(record, relied);
  if (record.fingerprint === undefined)
    return [`the record carries no fingerprint; it reads ${reads}`];
  if (record.fingerprint === reads) return [];
  return [`the record changed since it was verified: its fingerprint reads ${reads}`];
}

/**
 * `relied` is the member table a record's confirmation reads, whose props its fingerprint covers.
 * @category Criteria records
 */
export function validateCriteriaRecord(
  record: CriteriaRecord,
  customKeys: CustomCriterionKeys = {},
  relied: readonly ReliedMember[] = [],
): readonly string[] {
  if (record.withheld !== undefined)
    return record.withheld.trim() === "" ? ["a withheld record names no reason"] : [];
  const confirmCriteria = record.confirm.by === "criteria" ? record.confirm.criteria : [];
  return [
    ...groupsProblems(record),
    ...confirmCriteria.flatMap((criterion) =>
      criterionProblems(criterion, record.library === true, customKeys),
    ),
    ...record.groups.flatMap((group) => groupProblems(group, record, customKeys)),
    ...fingerprintProblems(record, relied),
  ];
}
