// An app id as the client gives it: a whole number the size of its unsigned 32-bit ids.
const APP_ID_MOST = 4_294_967_295;

/**
 * Whether a value is an app id as the client gives it: a whole number from 1 to 4,294,967,295.
 * @category App lifecycle
 */
export const isAppId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= APP_ID_MOST;

/**
 * An app id as the client gives it, a number or its decimal text; undefined for anything else.
 * @category App lifecycle
 */
export function appIdOf(value: unknown): number | undefined {
  const id = typeof value === "string" && /^\d{1,10}$/.test(value) ? Number(value) : value;
  return isAppId(id) ? id : undefined;
}
