import { memberOf } from "./client-reads";
import type { VerifiedBuild } from "./criteria";

/**
 * The client's own names for the physical controls, kept as they are; `OK`, `CANCEL`, `SECONDARY`
 * and `OPTIONS` are A, B, X and Y.
 * @category Client build and button codes
 */
export type ButtonName =
  | "OK"
  | "CANCEL"
  | "SECONDARY"
  | "OPTIONS"
  | "DIR_UP"
  | "DIR_DOWN"
  | "DIR_LEFT"
  | "DIR_RIGHT"
  | "BUMPER_LEFT"
  | "BUMPER_RIGHT"
  | "TRIGGER_LEFT"
  | "TRIGGER_RIGHT"
  | "SELECT"
  | "START";

/**
 * The code the client gives each control, by the control's name.
 * @category Client build and button codes
 */
export type ButtonCodes = Readonly<Partial<Record<ButtonName, number>>>;

/**
 * The client's codes, by its own names.
 * @category Client build and button codes
 */
export const RECORDED_CODES: ButtonCodes = Object.freeze({
  OK: 1,
  CANCEL: 2,
  SECONDARY: 3,
  OPTIONS: 4,
  BUMPER_LEFT: 5,
  BUMPER_RIGHT: 6,
  TRIGGER_LEFT: 7,
  TRIGGER_RIGHT: 8,
  DIR_UP: 9,
  DIR_DOWN: 10,
  DIR_LEFT: 11,
  DIR_RIGHT: 12,
  SELECT: 13,
  START: 14,
});

const ownValue = (holder: object, key: string): unknown =>
  Object.getOwnPropertyDescriptor(holder, key)?.value;

/**
 * A recorded code is handed out only when the client's enumeration holds it both ways, the name
 * under the code and the code under the name; nothing is handed out when it holds none.
 * @category Client build and button codes
 */
export function buttonCodesFrom(
  client: unknown,
  recorded: ButtonCodes = RECORDED_CODES,
): ButtonCodes | undefined {
  if (client === null || typeof client !== "object") return undefined;
  const placed = (Object.entries(recorded) as [ButtonName, number][]).filter(
    ([name, code]) => ownValue(client, String(code)) === name && ownValue(client, name) === code,
  );
  return placed.length > 0 ? Object.freeze(Object.fromEntries(placed)) : undefined;
}

// The props that say what a control does on a focus target, by the control.
const DESCRIPTIONS: Readonly<Record<string, ButtonName>> = {
  onOKActionDescription: "OK",
  onCancelActionDescription: "CANCEL",
  onSecondaryActionDescription: "SECONDARY",
  onOptionsActionDescription: "OPTIONS",
  onMenuActionDescription: "START",
};

type DescribedCode = readonly [name: ButtonName, code: number];

// The one code a description stands under; two controls described alike tell nothing.
function codeUnder(described: object, description: unknown): number | undefined {
  const codes = Object.keys(described).filter((code) => memberOf(described, code) === description);
  return codes.length === 1 ? Number(codes[0]) : undefined;
}

/**
 * The codes a mounted focus target ties to its controls: each description it was given, under the
 * code its navigation node, provided right below it, keeps that description by.
 */
export function describedCodesOf(record: unknown): readonly DescribedCode[] {
  const props = memberOf(record, "memoizedProps");
  const given = Object.entries(DESCRIPTIONS).flatMap(([prop, name]) => {
    const description = memberOf(props, prop);
    return description === undefined || description === null ? [] : [{ name, description }];
  });
  if (given.length === 0) return [];
  const node = memberOf(memberOf(memberOf(record, "child"), "memoizedProps"), "value");
  const described = memberOf(memberOf(node, "m_Properties"), "actionDescriptionMap");
  if (typeof described !== "object" || described === null) return [];
  return given.flatMap(({ name, description }) => {
    const code = codeUnder(described, description);
    return code === undefined ? [] : [[name, code] as const];
  });
}

const HINTED = Object.keys(DESCRIPTIONS).length;
const NAMES = Object.keys(RECORDED_CODES) as ButtonName[];

/**
 * A client build with the button codes on record.
 * @category Member table
 */
export interface CodesBuild extends VerifiedBuild {
  /** The controls whose code is not confirmed on it; none by default. */
  readonly unconfirmed?: readonly ButtonName[];
}

/** The button codes confirmed on this client, and the others as the package knows them. */
export interface SortedCodes {
  readonly confirmed: ButtonCodes;
  readonly unconfirmed: ButtonCodes;
  // Whether nothing more can confirm one of them.
  readonly settled: boolean;
}

const codesOf = (names: readonly ButtonName[]): ButtonCodes =>
  Object.freeze(Object.fromEntries(names.map((name) => [name, RECORDED_CODES[name]])));

const sortedBy = (settled: boolean, isConfirmed: (name: ButtonName) => boolean): SortedCodes => ({
  settled,
  confirmed: codesOf(NAMES.filter(isConfirmed)),
  unconfirmed: codesOf(NAMES.filter((name) => !isConfirmed(name))),
});

export const codesOn = ({ unconfirmed = [] }: CodesBuild): SortedCodes =>
  sortedBy(true, (name) => !unconfirmed.includes(name));

/** On a build with no record a code is confirmed once a hint ties it to its control. */
export const codesTied = (tied: ReadonlySet<ButtonName>): SortedCodes =>
  sortedBy(tied.size === HINTED, (name) => tied.has(name));

export const contradicts = (tied: readonly DescribedCode[]): boolean =>
  tied.some(([name, code]) => RECORDED_CODES[name] !== code);

export const tiedOf = (tied: ReadonlySet<ButtonName>): string =>
  `${tied.size} of the ${HINTED} controls with a hint tied`;
