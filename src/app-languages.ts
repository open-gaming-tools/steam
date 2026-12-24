// The languages each app of the library comes in, as its overview lists them: one flag a language,
// on when the app has any of the interface, the audio or the subtitles in it.
import { callOf, idOf, memberOf, offers, textOf } from "./client-reads";
import { clientLanguageOf, isClientLanguage, type LanguageSupport } from "./game-languages";

/**
 * What the client offers the reader of the library's languages now.
 * @since 0.7.0
 */
export interface AppLanguagesReport {
  /** Whether the client holds its app store. */
  readonly store: boolean;
  /** Whether the store finds an app's overview by its id. */
  readonly lookup: boolean;
}

/**
 * Reads the languages the apps of the library come in, from what the client has already loaded.
 * It never goes to the network, and does not tell the interface, the audio and the subtitles apart.
 * @since 0.7.0
 */
export interface AppLanguages {
  /**
   * The languages an app has its interface, its audio or its subtitles in, as BCP 47 tags such as
   * `pt-BR`; undefined when the client does not say, as for a shortcut or an app outside the
   * library.
   */
  languages(appId: number): readonly string[] | undefined;
  /**
   * Whether an app has any of the three in a language: `unsupported` means none of them. A
   * language the client itself does not come in is never listed, so it reads `unknown`.
   */
  support(appId: number, language: string): LanguageSupport;
  /** What the client offers now. */
  report(): AppLanguagesReport;
}

/**
 * What the reader of the library's languages is made over.
 * @category Game languages
 */
export interface AppLanguagesDeps {
  /** The object the client keeps its app store on. */
  readonly global: object;
}

const STORE = "appStore";
const LOOKUP = "GetAppOverviewByAppID";
const FLAGS = "bitfield_supported_languages";
const FLAGS_MOST = 0xffff_ffff;
const NUMBERS = Array.from({ length: 32 }, (_, number) => number);

// A text of a 32-bit number; the client gives 0 for an app it holds no list of.
function flagsOf(raw: unknown): number | undefined {
  const text = textOf(raw);
  const flags = text && /^\d{1,10}$/.test(text) ? Number(text) : 0;
  return flags > 0 && flags <= FLAGS_MOST ? flags : undefined;
}

/**
 * The languages an overview of the client's lists, each once; undefined when it gives no list.
 * @category Game languages
 */
export function appLanguagesOf(overview: unknown): readonly string[] | undefined {
  const flags = flagsOf(memberOf(overview, FLAGS));
  if (flags === undefined) return undefined;
  const listed = NUMBERS.filter((number) => (flags >>> number) & 1).map(clientLanguageOf);
  return Object.freeze([...new Set(listed)]);
}

/**
 * The reader of the library's languages, over the object given rather than the global one.
 * @category Game languages
 */
export function appLanguagesOver(deps: AppLanguagesDeps): AppLanguages {
  const store = () => memberOf(deps.global, STORE);
  const languages = (appId: number) =>
    idOf(appId) === undefined ? undefined : appLanguagesOf(callOf(store(), LOOKUP, appId));
  return {
    languages,
    support: (appId, language) => {
      const listed = languages(appId);
      if (!listed || !isClientLanguage(language)) return "unknown";
      return listed.includes(language) ? "supported" : "unsupported";
    },
    report: () => ({ store: store() !== undefined, lookup: offers(store(), LOOKUP) }),
  };
}
