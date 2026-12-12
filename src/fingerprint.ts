// A record's fingerprint: a short text that follows what the record searches for, how it confirms
// what it found and what the package's evaluation means, and nothing written only to be read.
import type { ReliedMember } from "./confirm";
import type { Confirmation, CriteriaRecord } from "./criteria";

// A value as text, the same whatever order its keys were written in.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (typeof value !== "object" || value === null) return JSON.stringify(value) ?? "null";
  const held = value as Record<string, unknown>;
  const entries = Object.keys(held)
    .filter((key) => held[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(held[key])}`);
  return `{${entries.join(",")}}`;
}

// FNV-1a over the text's code units, as eight hex digits.
function hashOf(text: string): string {
  let hash = 0x811c9dc5;
  for (let at = 0; at < text.length; at++) hash = Math.imul(hash ^ text.charCodeAt(at), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, "0");
}

// A member's relied props stand in for its path: a renamed member reads the same, and one whose
// props changed does not.
function confirmationOf(confirm: Confirmation, relied: readonly ReliedMember[]): unknown {
  if (confirm.by !== "relied-props") return confirm;
  const { member, ...rest } = confirm;
  return { ...rest, props: relied.find((row) => row.path === member)?.props };
}

// What the package's criteria, groups and confirmations mean. Raised when one of them comes to mean
// something else, so a record verified under the earlier meaning is verified again; a change of
// text, names or builds leaves it as it is.
export const EVALUATION_VERSION = 1;

// The fingerprint under a given evaluation version.
export function fingerprintAt(
  record: CriteriaRecord,
  relied: readonly ReliedMember[],
  evaluation: number,
): string {
  const { capability, verified, fingerprint, withheld, groups, confirm, ...search } = record;
  return hashOf(
    canonical({
      ...search,
      groups: groups.map(({ criteria, essential }) => ({ criteria, essential })),
      confirm: confirmationOf(confirm, relied),
      evaluation,
    }),
  );
}

/**
 * Covers where the candidates come from, the groups' criteria, how many must pass, the rest of the
 * search and the confirmation, with the relied props of the member table it reads, and the
 * evaluation version. Names and reasons are written for people and the verified builds are what
 * it guards, so none of them counts.
 * @category Criteria records
 */
export function fingerprintOf(
  record: CriteriaRecord,
  relied: readonly ReliedMember[] = [],
): string {
  return fingerprintAt(record, relied, EVALUATION_VERSION);
}
