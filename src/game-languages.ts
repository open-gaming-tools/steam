// The languages the store lists for a game, as tags. The store numbers them in two lists: the
// client's own languages, and more that only games come in.
import { CLIENT_LANGUAGES } from "./client-locale";

/**
 * Whether a game comes in a language: `unknown` when what was read does not say, which is never a
 * no.
 * @since 0.7.0
 */
export type LanguageSupport = "supported" | "unsupported" | "unknown";

/**
 * The tag of each language games come in beside the client's own, by the store's number for it.
 * @category Game languages
 */
export const GAME_LANGUAGES: Readonly<Record<number, string>> = Object.freeze({
  0: "af",
  1: "sq",
  2: "am",
  3: "hy",
  4: "as",
  5: "az",
  6: "bn",
  7: "eu",
  8: "be",
  9: "bs",
  10: "ca",
  11: "chr",
  12: "hr",
  13: "fa-AF",
  14: "et",
  15: "fil",
  16: "gl",
  17: "ka",
  18: "gu",
  19: "pa-Guru",
  20: "ha",
  21: "he",
  22: "hi",
  23: "is",
  24: "ig",
  25: "id",
  26: "ga",
  27: "kn",
  28: "kk",
  29: "km",
  30: "quc",
  31: "rw",
  32: "kok",
  33: "ky",
  34: "lv",
  35: "lt",
  36: "lb",
  37: "mk",
  38: "ms",
  39: "ml",
  40: "mt",
  41: "mi",
  42: "mr",
  43: "mn",
  44: "ne",
  45: "or",
  46: "fa",
  47: "qu",
  48: "sco",
  49: "sr",
  50: "pa-Arab",
  51: "sd",
  52: "si",
  53: "sk",
  54: "sl",
  55: "ckb",
  // 56 is Sotho, which the store does not say is the northern or the southern one.
  57: "sw",
  58: "tg",
  59: "ta",
  60: "tt",
  61: "te",
  62: "ti",
  63: "tn",
  64: "tk",
  65: "ur",
  66: "ug",
  67: "uz",
  68: "ca-ES-valencia",
  69: "cy",
  70: "wo",
  71: "xh",
  72: "yo",
  73: "zu",
});

const CLIENT_TAGS = new Set(Object.values(CLIENT_LANGUAGES));
const TAGS = new Set([...CLIENT_TAGS, ...Object.values(GAME_LANGUAGES)]);

/** The tag of one of the client's languages; an unknown number stays in the tag. */
export const clientLanguageOf = (number: number): string =>
  CLIENT_LANGUAGES[number] ?? `und-x-steam-${number}`;

/** The tag of one of the languages only games come in, an unknown number kept the same way. */
export const gameLanguageOf = (number: number): string =>
  GAME_LANGUAGES[number] ?? `und-x-steam-more-${number}`;

export const isClientLanguage = (language: string): boolean => CLIENT_TAGS.has(language);

export const isNamedLanguage = (language: string): boolean => TAGS.has(language);
