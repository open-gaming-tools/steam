// The language the client's interface is in, the system's time zone and whether the client shows
// the time on a 12 or a 24 hour clock. The client numbers its languages, and the table here gives
// each number's tag; the clock is one of its friends settings.
import {
  callOf,
  changesOver,
  flagOf,
  itemsOf,
  madeOf,
  memberOf,
  numberOf,
  offers,
  registerWith,
  textOf,
} from "./client-reads";
import { type ClientReturnDeps, followReturn } from "./client-return";

/**
 * What the client offers the reader of its language and the time zone now.
 * @since 0.7.0
 */
export interface ClientLocaleReport {
  /** Whether the client names the language of its interface. */
  readonly language: boolean;
  /** Whether the package knows that language's tag. */
  readonly known: boolean;
  /** Whether the client gives a notice its language's change comes with. */
  readonly languageNotice: boolean;
  /** Whether the client gives a notice of the time zone's change. */
  readonly timeZoneNotice: boolean;
  /** Whether the client holds its choice of clock. @since 0.7.0 */
  readonly timeFormat: boolean;
  /**
   * Whether the client gives a notice of its friends settings' change, which the clock is one of.
   * @since 0.7.0
   */
  readonly timeFormatNotice: boolean;
  /** Whether the reader listens now. */
  readonly listening: boolean;
}

/**
 * Reads the client's language and the system's time zone.
 * @since 0.7.0
 */
export interface ClientLocale {
  /**
   * The language the client's interface is in, as a BCP 47 tag such as `pt-BR`; undefined when the
   * client does not name it or the package does not know the one it names.
   */
  language(): string | undefined;
  /** The system's time zone, as an IANA name such as `Europe/Lisbon`. */
  timeZone(): string | undefined;
  /**
   * Whether the client shows the time on a 12 or a 24 hour clock; undefined when it holds no such
   * choice.
   * @since 0.7.0
   */
  timeFormat(): TimeFormat | undefined;
  /**
   * Tells each time one of them changes, by the client's notices and as the user comes back to the
   * client's main window or wakes the device. The first listener registers, the last one to leave
   * takes every registration off.
   */
  subscribe(listener: () => void): () => void;
  /** What the client offers now. */
  report(): ClientLocaleReport;
}

/**
 * The clock the client shows the time on.
 * @since 0.7.0
 */
export type TimeFormat = "12h" | "24h";

/**
 * What the reader of the client's language and the time zone is made over.
 * @category Language and time zone
 */
export interface ClientLocaleDeps extends ClientReturnDeps {
  /** The time zone the platform's date functions name now. */
  readonly timeZone: () => unknown;
}

/**
 * The tag of each language the client offers, by the client's number for it.
 * @category Language and time zone
 */
export const CLIENT_LANGUAGES: Readonly<Record<number, string>> = Object.freeze({
  0: "en",
  1: "de",
  2: "fr",
  3: "it",
  4: "ko",
  5: "es",
  6: "zh-CN",
  7: "zh-TW",
  8: "ru",
  9: "th",
  10: "ja",
  // Plain `pt` reads as Brazil's to the platform's own functions.
  11: "pt-PT",
  12: "pl",
  13: "da",
  14: "nl",
  15: "fi",
  16: "no",
  17: "sv",
  18: "hu",
  19: "cs",
  20: "ro",
  21: "tr",
  22: "pt-BR",
  23: "bg",
  24: "el",
  25: "ar",
  26: "uk",
  27: "es-419",
  28: "vi",
  // The Simplified Chinese of Steam China.
  29: "zh-CN",
  30: "id",
  31: "ms",
});

const MANAGER = "LocalizationManager";
// The client's languages by the order it looks a text up in: the interface's own comes first.
const LANGUAGES = "GetELanguageFallbackOrder";
const TEXTS_CHANGED = "GetTokensChangedCallbackList";
const SETTINGS = "settingsStore";
const TIME_ZONE = "m_strTimeZoneID";
const FRIEND_SETTINGS = "m_FriendSettings";
const CLOCK = "b24HourClock";
const SCRIPTING = "SteamClient";
const FRIEND_NOTICE_HOLDER = "FriendSettings";
const FRIEND_NOTICE = "RegisterForSettingsChanges";

const managerOf = (global: object) => memberOf(global, MANAGER);
const languageOf = (global: object) => numberOf(itemsOf(callOf(managerOf(global), LANGUAGES))[0]);
const textsOf = (global: object) => callOf(managerOf(global), TEXTS_CHANGED);
const timeZoneOf = (global: object) => memberOf(memberOf(global, SETTINGS), TIME_ZONE);
const clockOf = (global: object) =>
  flagOf(memberOf(memberOf(memberOf(global, SETTINGS), FRIEND_SETTINGS), CLOCK));
const friendNoticesOf = (global: object) =>
  memberOf(memberOf(global, SCRIPTING), FRIEND_NOTICE_HOLDER);

function formatOf(clock: boolean | undefined): TimeFormat | undefined {
  if (clock === undefined) return undefined;
  return clock ? "24h" : "12h";
}

const tagOf = (language: number | undefined) =>
  language === undefined ? undefined : CLIENT_LANGUAGES[language];

/**
 * The time zone the platform's date functions name.
 * @category Language and time zone
 */
export const platformTimeZone = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * The reader of the client's language and the time zone, over what it is given.
 * @category Language and time zone
 */
export function clientLocaleOver(deps: ClientLocaleDeps): ClientLocale {
  const { global } = deps;
  const language = () => tagOf(languageOf(global));
  const timeZone = () => textOf(callOf(deps, "timeZone"));
  const timeFormat = () => formatOf(clockOf(global));
  // The client's own notice may come before the platform names the new zone, so the user's return
  // is followed beside it.
  const changes = changesOver(
    () => `${language()} ${timeZone()} ${timeFormat()}`,
    [
      (check) => madeOf(registerWith(textsOf(global), "Register", check)),
      (check) => madeOf(registerWith(timeZoneOf(global), "Subscribe", check)),
      (check) => madeOf(registerWith(friendNoticesOf(global), FRIEND_NOTICE, check)),
      (check) => followReturn(deps, check),
    ],
  );
  return {
    language,
    timeZone,
    timeFormat,
    subscribe: (listener) => changes.subscribe(() => listener()),
    report: () => ({
      language: languageOf(global) !== undefined,
      known: language() !== undefined,
      languageNotice: offers(textsOf(global), "Register"),
      timeZoneNotice: offers(timeZoneOf(global), "Subscribe"),
      timeFormat: clockOf(global) !== undefined,
      timeFormatNotice: offers(friendNoticesOf(global), FRIEND_NOTICE),
      listening: changes.live(),
    }),
  };
}
