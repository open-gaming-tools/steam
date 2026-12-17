// The screenshots kept on this device, of every app, from the client's scripting object. Each ask
// goes to the client; an answer that never comes or rejects settles to undefined.
import {
  answerOf,
  callOf,
  held,
  idOf,
  listIn,
  memberOf,
  numberOf,
  offers,
  textOf,
} from "./client-reads";

/**
 * One screenshot kept on this device.
 * @since 0.4.0
 */
export interface Screenshot {
  /** The app it was taken in. */
  readonly appId: number;
  /** The address the client serves the picture at. */
  readonly path: string;
}

/**
 * What the client offers the screenshots reader now.
 * @since 0.4.0
 */
export interface ScreenshotsReport {
  /** Whether the scripting object offers how many screenshots there are. */
  readonly count: boolean;
  /** Whether the scripting object offers a range of them. */
  readonly range: boolean;
}

/**
 * Reads the screenshots kept on this device.
 * @since 0.4.0
 */
export interface Screenshots {
  /** How many there are; undefined when the client does not answer with a count. */
  count(): Promise<number | undefined>;
  /**
   * The screenshots from `start` to `end`, both included, as the client numbers them; the client
   * stops at its last one. One without an app or an address is left out. Undefined when the client
   * does not answer with a list, or the range is no range of whole numbers from 0.
   */
  range(start: number, end: number): Promise<readonly Screenshot[] | undefined>;
  /** What the client offers now. */
  report(): ScreenshotsReport;
}

/**
 * What the reader of the screenshots kept on this device is made over.
 * @category Screenshots
 */
export interface ScreenshotsDeps {
  /** The object the client keeps its scripting object on. */
  readonly global: object;
}

const COUNT = "GetAllAppsLocalScreenshotsCount";
const RANGE = "GetAllAppsLocalScreenshotsRange";

const isIndex = (value: unknown): value is number => {
  const number = numberOf(value);
  return number !== undefined && Number.isInteger(number) && number >= 0;
};

/**
 * A screenshot of the client's as a `Screenshot`; undefined for one without an app or an address.
 * @category Screenshots
 */
export function screenshotOf(raw: unknown): Screenshot | undefined {
  const appId = idOf(memberOf(raw, "nAppID"));
  const path = textOf(memberOf(raw, "strUrl"));
  return appId === undefined || path === undefined ? undefined : held({ appId, path });
}

const screenshotsOf = (answer: unknown) => {
  const list = listIn(answer);
  return list && Object.freeze(list.flatMap((raw) => screenshotOf(raw) ?? []));
};

/**
 * The reader of the screenshots kept on this device, over the object given rather than
 * the global one.
 * @category Screenshots
 */
export function screenshotsOver(deps: ScreenshotsDeps): Screenshots {
  const { global } = deps;
  const part = () => memberOf(memberOf(global, "SteamClient"), "Screenshots");
  return {
    count: () => answerOf(() => callOf(part(), COUNT)).then((n) => (isIndex(n) ? n : undefined)),
    range: (start, end) =>
      isIndex(start) && isIndex(end) && start <= end
        ? answerOf(() => callOf(part(), RANGE, start, end)).then(screenshotsOf)
        : Promise.resolve(undefined),
    report: () => ({ count: offers(part(), COUNT), range: offers(part(), RANGE) }),
  };
}
