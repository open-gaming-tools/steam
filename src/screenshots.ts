// The screenshots kept on this device, of every app, from the client's scripting object. Each ask
// goes to the client; an answer that never comes or rejects settles to undefined. The client names
// each picture by a path under the page it serves, its thumbnail in a folder beside it.
import {
  answerOf,
  callOf,
  held,
  idOf,
  listIn,
  madeOf,
  memberOf,
  noticesOver,
  numberOf,
  offers,
  registerWith,
  textOf,
} from "./client-reads";

/**
 * One screenshot kept on this device.
 * @since 0.4.0
 */
export interface Screenshot {
  /** The app it was taken in. */
  readonly appId: number;
  /** The path the client serves the picture at, under the address of its page. */
  readonly path: string;
  /** The whole address of the picture, which an image of the client's page loads. @since 0.7.0 */
  readonly address?: string;
  /** The whole address of the client's smaller copy of it. @since 0.7.0 */
  readonly thumbnail?: string;
  /** When it was taken, in seconds since 1970. @since 0.7.0 */
  readonly takenAt?: number;
  /** Its width in pixels. @since 0.7.0 */
  readonly width?: number;
  /** Its height in pixels. @since 0.7.0 */
  readonly height?: number;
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
  /** Whether the scripting object offers the last one taken. @since 0.7.0 */
  readonly last: boolean;
  /** Whether the scripting object offers the notice of a new one. @since 0.7.0 */
  readonly notice: boolean;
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
  /**
   * The last screenshot taken; undefined when the client answers with none.
   * @since 0.7.0
   */
  last(): Promise<Screenshot | undefined>;
  /**
   * Tells each time the client says a screenshot was taken. The first listener registers with the
   * client, the last one to leave takes the registration off.
   * @since 0.7.0
   */
  subscribe(listener: () => void): () => void;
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
const LAST = "GetLastScreenshotTaken";
const SESSIONS = "GameSessions";
const NOTICE = "RegisterForScreenshotNotification";
// The folder of a picture, and the one its thumbnail sits in.
const FOLDER = "/screenshots/";
const THUMBNAILS = "/screenshots/thumbnails/";

const isIndex = (value: unknown): value is number => {
  const number = numberOf(value);
  return number !== undefined && Number.isInteger(number) && number >= 0;
};

/**
 * A screenshot of the client's as a `Screenshot`, its whole addresses under `page`, the root of the
 * client's page, when one is given; undefined for one without an app or an address.
 * @category Screenshots
 */
export function screenshotOf(raw: unknown, page?: string): Screenshot | undefined {
  const appId = idOf(memberOf(raw, "nAppID"));
  const path = textOf(memberOf(raw, "strUrl"));
  if (appId === undefined || path === undefined) return undefined;
  return held({
    appId,
    path,
    address: addressOf(path, page),
    thumbnail: addressOf(thumbnailOf(path), page),
    takenAt: idOf(memberOf(raw, "nCreated")),
    width: idOf(memberOf(raw, "nWidth")),
    height: idOf(memberOf(raw, "nHeight")),
  });
}

function addressOf(path: string | undefined, page: string | undefined): string | undefined {
  if (path === undefined || page === undefined) return undefined;
  try {
    return new URL(path, page).href;
  } catch {
    return undefined;
  }
}

function thumbnailOf(path: string): string | undefined {
  const at = path.lastIndexOf(FOLDER);
  return at < 0 ? undefined : path.slice(0, at) + THUMBNAILS + path.slice(at + FOLDER.length);
}

const screenshotsOf = (answer: unknown, page: string | undefined) => {
  const list = listIn(answer);
  return list && Object.freeze(list.flatMap((raw) => screenshotOf(raw, page) ?? []));
};

// The root of the origin the client serves its pictures from; a page of another scheme serves
// none.
function pageOf(global: object): string | undefined {
  const origin = textOf(memberOf(memberOf(global, "location"), "origin"));
  return origin?.startsWith("https:") ? `${origin}/` : undefined;
}

/**
 * The reader of the screenshots kept on this device, over the object given rather than
 * the global one.
 * @category Screenshots
 */
export function screenshotsOver(deps: ScreenshotsDeps): Screenshots {
  const { global } = deps;
  const scripting = () => memberOf(global, "SteamClient");
  const part = () => memberOf(scripting(), "Screenshots");
  const sessions = () => memberOf(scripting(), SESSIONS);
  const notices = noticesOver<void>((tell) =>
    madeOf(registerWith(sessions(), NOTICE, () => tell())),
  );
  return {
    count: () => answerOf(() => callOf(part(), COUNT)).then((n) => (isIndex(n) ? n : undefined)),
    range: (start, end) =>
      isIndex(start) && isIndex(end) && start <= end
        ? answerOf(() => callOf(part(), RANGE, start, end)).then((answer) =>
            screenshotsOf(answer, pageOf(global)),
          )
        : Promise.resolve(undefined),
    last: () =>
      answerOf(() => callOf(part(), LAST)).then((raw) => screenshotOf(raw, pageOf(global))),
    subscribe: (listener) => notices.subscribe(() => listener()),
    report: () => ({
      count: offers(part(), COUNT),
      range: offers(part(), RANGE),
      last: offers(part(), LAST),
      notice: offers(sessions(), NOTICE),
    }),
  };
}
