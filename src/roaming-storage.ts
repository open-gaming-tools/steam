// The texts the client keeps for the account in its cloud, by key. Only read here;
// roaming-keys.ts writes a caller's own.
import { answerOf, callOf, memberOf, offers, textOf } from "./client-reads";

/**
 * What the client offers the roaming storage reader now.
 * @since 0.4.0
 */
export interface RoamingStorageReport {
  /** Whether the scripting object offers the read of a key. */
  readonly read: boolean;
}

/**
 * Reads the texts the client keeps for the account in its cloud.
 * @since 0.4.0
 */
export interface RoamingStorage {
  /**
   * The text kept under a key, as the client gives it; undefined when it gives no text. Never
   * rejects.
   */
  read(key: string): Promise<string | undefined>;
  /** What the client offers now. */
  report(): RoamingStorageReport;
}

/**
 * What the reader of the account's roaming storage is made over.
 * @category Roaming storage
 */
export interface RoamingStorageDeps {
  /** The object the client keeps its scripting object on. */
  readonly global: object;
}

const READ = "GetString";

/**
 * The reader of the account's roaming storage, over the object given rather than the global one.
 * @category Roaming storage
 */
export function roamingStorageOver(deps: RoamingStorageDeps): RoamingStorage {
  const { global } = deps;
  const part = () => memberOf(memberOf(global, "SteamClient"), "RoamingStorage");
  return {
    read: (key) =>
      textOf(key) === undefined
        ? Promise.resolve(undefined)
        : answerOf(() => callOf(part(), READ, key)).then((text) =>
            typeof text === "string" ? text : undefined,
          ),
    report: () => ({ read: offers(part(), READ) }),
  };
}
