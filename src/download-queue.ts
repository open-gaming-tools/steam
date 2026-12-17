// This device's download queue, from the client's downloads store, read anew at each ask.
import { callOf, flagOf, held, idOf, listIn, memberOf } from "./client-reads";

/**
 * One app in the download queue.
 * @since 0.4.0
 */
export interface DownloadItem {
  /** The app's id. */
  readonly appId: number;
  /** Whether the client is done with the app's download. */
  readonly completed?: boolean;
}

/**
 * What the client offers the download queue reader now.
 * @since 0.4.0
 */
export interface DownloadQueueReport {
  /** Whether the client holds its downloads store. */
  readonly store: boolean;
  /** Whether the store holds this device's queue. */
  readonly queue: boolean;
}

/**
 * Reads this device's download queue.
 * @since 0.4.0
 */
export interface DownloadQueue {
  /** The apps in the queue, in the client's order; an entry with no app id is left out. */
  items(): readonly DownloadItem[];
  /** What the client offers now. */
  report(): DownloadQueueReport;
}

/**
 * What the reader of this device's download queue is made over.
 * @category Downloads
 */
export interface DownloadQueueDeps {
  /** The object the client keeps its downloads store on. */
  readonly global: object;
}

const STORE = "downloadsStore";
const QUEUES = "m_DownloadItems";
// The store keeps one queue per device of the account; this device's is under "0".
const HERE = "0";

/**
 * An entry of the client's queue as a `DownloadItem`; undefined for one with no app id.
 * @category Downloads
 */
export function downloadItemOf(raw: unknown): DownloadItem | undefined {
  const appId = idOf(memberOf(raw, "appid"));
  if (appId === undefined) return undefined;
  return held({ appId, completed: flagOf(memberOf(raw, "completed")) });
}

/**
 * The reader of this device's download queue, over the object given rather than the global one.
 * @category Downloads
 */
export function downloadQueueOver(deps: DownloadQueueDeps): DownloadQueue {
  const { global } = deps;
  const queue = () => listIn(callOf(memberOf(memberOf(global, STORE), QUEUES), "get", HERE));
  return {
    items: () => Object.freeze((queue() ?? []).flatMap((raw) => downloadItemOf(raw) ?? [])),
    report: () => ({
      store: memberOf(global, STORE) !== undefined,
      queue: queue() !== undefined,
    }),
  };
}
