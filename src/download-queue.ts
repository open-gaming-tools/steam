// This device's download queue and the current download, from the client's downloads store,
// read anew at each ask; the store tells when its queue changes.
import {
  callOf,
  flagOf,
  held,
  idOf,
  listIn,
  madeOf,
  memberOf,
  noticesOver,
  numberOf,
  offers,
  registerWith,
} from "./client-reads";

/**
 * One app in the download queue.
 * @since 0.4.0
 */
export interface DownloadItem {
  /** The app's id. */
  readonly appId: number;
  /** Whether the client is done with the app's download. */
  readonly completed?: boolean;
  /** Whether it is the client's current download. @since 0.7.0 */
  readonly active?: boolean;
  /** Whether the user paused it. @since 0.7.0 */
  readonly paused?: boolean;
  /**
   * Its place in the queue, from 0; absent for one out of the queue, a finished one included.
   * @since 0.7.0
   */
  readonly queueIndex?: number;
  /** When the client finished it, in seconds since 1970. @since 0.7.0 */
  readonly completedAt?: number;
}

/**
 * The client's current download, as its downloads overview tells it.
 * @since 0.7.0
 */
export interface DownloadProgress {
  /** The app being downloaded; absent while none is. */
  readonly appId?: number;
  /** How far the whole download is, from 0 to 100. */
  readonly percent?: number;
  /** The seconds the client expects it to take still; absent while it gives no estimate. */
  readonly secondsLeft?: number;
  /** The bytes a second it reads from the network now. */
  readonly bytesPerSecond?: number;
  /** Whether the user paused the downloads. */
  readonly paused?: boolean;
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
  /** Whether the store holds the overview of the current download. @since 0.7.0 */
  readonly overview: boolean;
  /** Whether the store offers the notice of its queue changing. @since 0.7.0 */
  readonly notice: boolean;
}

/**
 * Reads this device's download queue.
 * @since 0.4.0
 */
export interface DownloadQueue {
  /** The apps in the queue, in the client's order; an entry with no app id is left out. */
  items(): readonly DownloadItem[];
  /**
   * The client's current download; undefined while the store holds no overview.
   * @since 0.7.0
   */
  progress(): DownloadProgress | undefined;
  /**
   * Tells each time the store says its queue changed; read it again with `items()`. The first
   * listener registers with the store, the last one to leave takes the registration off.
   * @since 0.7.0
   */
  subscribe(listener: () => void): () => void;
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
const OVERVIEW = "LocalDownloadOverview";
const NOTICE = "RegisterForDownloadItemsUpdate";
// The store keeps one queue per device of the account; this device's is under "0".
const HERE = "0";

/**
 * An entry of the client's queue as a `DownloadItem`; undefined for one with no app id.
 * @category Downloads
 */
export function downloadItemOf(raw: unknown): DownloadItem | undefined {
  const appId = idOf(memberOf(raw, "appid"));
  if (appId === undefined) return undefined;
  return held({
    appId,
    completed: flagOf(memberOf(raw, "completed")),
    active: flagOf(memberOf(raw, "active")),
    paused: flagOf(memberOf(raw, "paused")),
    queueIndex: placeOf(memberOf(raw, "queue_index")),
    completedAt: idOf(memberOf(raw, "completed_time")),
  });
}

// A whole number from 0; the client gives -1 for an item out of the queue and for no estimate.
function placeOf(value: unknown): number | undefined {
  const number = numberOf(value);
  return number !== undefined && Number.isInteger(number) && number >= 0 ? number : undefined;
}

const percentOf = (value: unknown) => {
  const number = numberOf(value);
  return number !== undefined && number >= 0 && number <= 100 ? number : undefined;
};

/**
 * The client's downloads overview as a `DownloadProgress`; undefined for one that is no object.
 * @category Downloads
 */
export function downloadProgressOf(raw: unknown): DownloadProgress | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  return held({
    appId: idOf(memberOf(raw, "update_appid")),
    percent: percentOf(memberOf(raw, "overall_percent_complete")),
    secondsLeft: placeOf(memberOf(raw, "overall_estimated_time_remaining_sec")),
    bytesPerSecond: placeOf(memberOf(raw, "update_network_bytes_per_second")),
    paused: flagOf(memberOf(raw, "paused")),
  });
}

/**
 * The reader of this device's download queue, over the object given rather than the global one.
 * @category Downloads
 */
export function downloadQueueOver(deps: DownloadQueueDeps): DownloadQueue {
  const { global } = deps;
  const store = () => memberOf(global, STORE);
  const queue = () => listIn(callOf(memberOf(store(), QUEUES), "get", HERE));
  const overview = () => memberOf(store(), OVERVIEW);
  const notices = noticesOver<void>((tell) => madeOf(registerWith(store(), NOTICE, () => tell())));
  return {
    items: () => Object.freeze((queue() ?? []).flatMap((raw) => downloadItemOf(raw) ?? [])),
    progress: () => downloadProgressOf(overview()),
    subscribe: (listener) => notices.subscribe(() => listener()),
    report: () => ({
      store: store() !== undefined,
      queue: queue() !== undefined,
      overview: downloadProgressOf(overview()) !== undefined,
      notice: offers(store(), NOTICE),
    }),
  };
}
