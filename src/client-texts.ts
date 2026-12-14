// The client's own texts in the user's language, or in its fallback language, by their tokens.
import { callOf, memberOf, offers } from "./client-reads";

/**
 * What the client offers the texts reader now.
 * @since 0.4.0
 */
export interface ClientTextsReport {
  /** Whether the client holds its localization manager. */
  readonly manager: boolean;
  /** Whether the manager offers a text in the user's language. */
  readonly text: boolean;
  /** Whether the manager offers a text in its fallback language. */
  readonly fallback: boolean;
}

/**
 * Reads the client's own texts.
 * @since 0.4.0
 */
export interface ClientTexts {
  /** The text a token names in the user's language; undefined when the client does not know it. */
  text(token: string): string | undefined;
  /** The text a token names in the client's fallback language, read the same way. */
  fallbackText(token: string): string | undefined;
  /** What the client offers now. */
  report(): ClientTextsReport;
}

/**
 * What the reader of the client's own texts is made over.
 * @category Client texts
 */
export interface ClientTextsDeps {
  /** The object the client keeps its localization manager on. */
  readonly global: object;
}

const MANAGER = "LocalizationManager";
const TEXT = "LocalizeString";
const FALLBACK = "LocalizeStringFromFallback";

/**
 * The client's answer for a token, trimmed; undefined when it is empty or is a token again, as the
 * client answers one it does not know.
 * @category Client texts
 */
export function clientTextOf(answer: unknown): string | undefined {
  if (typeof answer !== "string") return undefined;
  const text = answer.trim();
  return text === "" || text.startsWith("#") ? undefined : text;
}

/**
 * The reader of the client's own texts, over the object given rather than the global one.
 * @category Client texts
 */
export function clientTextsOver(deps: ClientTextsDeps): ClientTexts {
  const { global } = deps;
  const manager = () => memberOf(global, MANAGER);
  const ask = (name: string, token: string) =>
    typeof token === "string" && token !== ""
      ? clientTextOf(callOf(manager(), name, token))
      : undefined;
  return {
    text: (token) => ask(TEXT, token),
    fallbackText: (token) => ask(FALLBACK, token),
    report: () => ({
      manager: manager() !== undefined,
      text: offers(manager(), TEXT),
      fallback: offers(manager(), FALLBACK),
    }),
  };
}
