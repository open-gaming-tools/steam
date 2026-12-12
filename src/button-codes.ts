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
