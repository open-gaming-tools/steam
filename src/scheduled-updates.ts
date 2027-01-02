import {
  callOf,
  changesOver,
  flagOf,
  idOf,
  madeOf,
  memberOf,
  noticesOver,
  numberOf,
  registerWith,
  wholeListOf,
} from "./client-reads";

/** Tells which apps have an update scheduled on this device. @since 0.8.0 */
export interface ScheduledUpdates {
  /** Whether the app has one; undefined while the client's queue cannot tell, which is not a no. */
  isScheduled(appId: number): boolean | undefined;
  /** Tells when an answer may have changed: one scheduled, begun, dropped or now known. */
  subscribe(listener: () => void): () => void;
}

export interface ScheduledUpdatesDeps {
  readonly global: object;
  readonly after: (ms: number, task: () => void) => () => void;
}

interface OpenItem {
  readonly appId: number | undefined;
  readonly isScheduled: true | undefined;
}

const NOTICE = "RegisterForDownloadItems";
const THIS_DEVICE = "0";
const OUT_OF_QUEUE = -1;
const CHECK_AFTER_MS = 100;
const RETRY_MS = { first: 1_000, most: 60_000 };

function wholeFrom(least: number, value: unknown): number | undefined {
  const number = numberOf(value);
  return Number.isInteger(number) && Number(number) >= least ? number : undefined;
}

function isItemScheduled(item: unknown): boolean | undefined {
  const isCompleted = flagOf(memberOf(item, "completed"));
  if (isCompleted) return false;
  const deferredTime = wholeFrom(0, memberOf(item, "deferred_time"));
  const place = wholeFrom(OUT_OF_QUEUE, memberOf(item, "queue_index"));
  if (isCompleted === undefined || deferredTime === undefined || place === undefined)
    return undefined;
  return deferredTime > 0 && place === OUT_OF_QUEUE;
}

function readQueue(global: object): unknown[] | undefined {
  const queues = memberOf(memberOf(global, "downloadsStore"), "m_DownloadItems");
  return wholeListOf(callOf(queues, "get", THIS_DEVICE));
}

function readOpenItems(global: object): OpenItem[] | undefined {
  return readQueue(global)?.flatMap((item) => {
    const isScheduled = isItemScheduled(item);
    if (isScheduled === false) return [];
    const appId = idOf(memberOf(item, "appid"));
    return { appId, isScheduled: appId === undefined ? undefined : isScheduled };
  });
}

function answerFor(items: readonly OpenItem[], appId: number | undefined): boolean | undefined {
  const own = items.filter((item) => item.appId === appId);
  if (own.some((item) => item.isScheduled)) return true;
  const isUnsure = own.length > 0 || items.some((item) => item.appId === undefined);
  return isUnsure ? undefined : false;
}

function summarize(items: readonly OpenItem[]): string {
  const appIds = new Set(items.map((item) => item.appId));
  return Array.from(appIds, (appId) => `${appId}:${answerFor(items, appId)}`)
    .sort()
    .join();
}

export function scheduledUpdatesOver({ global, after }: ScheduledUpdatesDeps): ScheduledUpdates {
  const notices = noticesOver<void>((tell) => {
    const downloads = memberOf(memberOf(global, "SteamClient"), "Downloads");
    return madeOf(registerWith(downloads, NOTICE, () => tell()));
  });

  const followNotices = (check: () => void) => {
    let isCheckDue = false;
    let isHeardSince = false;
    let cancelRetry = () => {};
    const checkAfterNotice = () => {
      isHeardSince = isCheckDue;
      if (isCheckDue) return;
      isCheckDue = true;
      after(CHECK_AFTER_MS, () => {
        isCheckDue = false;
        if (isHeardSince) checkAfterNotice();
        check();
      });
    };
    const retryIn = (ms: number) => {
      if (notices.live() > 0) return;
      cancelRetry = after(ms, () => {
        notices.retry();
        if (notices.live() > 0) return checkAfterNotice();
        retryIn(Math.min(ms * 2, RETRY_MS.most));
      });
    };
    const leave = notices.subscribe(checkAfterNotice);
    retryIn(RETRY_MS.first);
    return [
      {
        removable: true,
        off: () => {
          cancelRetry();
          leave();
        },
      },
    ];
  };

  const readSummary = () => {
    const items = readOpenItems(global);
    return items && summarize(items);
  };
  const changes = changesOver(readSummary, [followNotices]);
  return {
    isScheduled: (appId) => {
      const items = idOf(appId) === undefined ? undefined : readOpenItems(global);
      return items && answerFor(items, appId);
    },
    subscribe: (listener) => changes.subscribe(() => listener()),
  };
}
