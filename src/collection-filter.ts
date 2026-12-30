// The filter of a dynamic collection, as the client stores one: nine groups of numbered options.
// Only the options whose apps are known exactly are written; anything else asked is refused.
import { CLIENT_LANGUAGES } from "./client-locale";
import { idOf, memberOf } from "./client-reads";

/**
 * What the user's apps are to them: `installed` on this device; `ready`, installed on this one or
 * on another the client is in touch with; `played`, with time in it; `never-played`.
 * @since 0.7.0
 */
export type CollectionState = "installed" | "ready" | "played" | "never-played";

/**
 * What an app supports: `controller`, a gamepad, in full or in part; `local-multiplayer`; or how
 * Valve rated it for a kind of device. `playable` takes the verified ones too, and
 * `not-unsupported` those and the ones not rated yet.
 * @since 0.7.0
 */
export type CollectionFeature =
  | "controller"
  | "local-multiplayer"
  | "deck-verified"
  | "deck-playable"
  | "deck-not-unsupported"
  | "steamos-compatible"
  | "steamos-not-unsupported"
  | "machine-verified"
  | "machine-playable"
  | "machine-not-unsupported"
  | "frame-verified"
  | "frame-playable"
  | "frame-not-unsupported";

/**
 * Options an app must have, every one of them (`all`) or at least one (`any`).
 * @since 0.7.0
 */
export type CollectionChoice<T> = { readonly all: readonly T[] } | { readonly any: readonly T[] };

/**
 * What fills a dynamic collection: the apps that pass every part given. It looks at every
 * app the client lists in the library, tools, videos and non-Steam games included, and nothing in it
 * narrows that to games.
 * @since 0.7.0
 */
export interface CollectionFilter {
  /** What the apps are to the user, on the device that shows the collection. */
  readonly states?: CollectionChoice<CollectionState>;
  /** What the apps support. */
  readonly features?: CollectionChoice<CollectionFeature>;
  /** The ids of the store's tags. */
  readonly tags?: CollectionChoice<number>;
  /** The languages the apps come in, as BCP 47 tags, such as `pt-BR`. */
  readonly languages?: CollectionChoice<string>;
  /** The ids of the store's categories, such as 22, achievements. */
  readonly categories?: CollectionChoice<number>;
}

/**
 * A filter in the form the client stores.
 * @category Collections
 */
export interface CollectionFilterForm {
  /** The version of the form. */
  readonly nFormatVersion: 2;
  /** A text the apps' names hold; always empty here. */
  readonly strSearchText: "";
  /** The options asked of each group, and whether one of them is enough. */
  readonly filterGroups: readonly {
    readonly rgOptions: readonly number[];
    readonly bAcceptUnion: boolean;
  }[];
  /** The apps the client's search suggested; always none here. */
  readonly setSuggestions: Readonly<Record<string, never>>;
}

const STATES: Readonly<Record<CollectionState, number>> = {
  installed: 1,
  ready: 2,
  played: 3,
  "never-played": 4,
};

const FEATURES: Readonly<Record<CollectionFeature, number>> = {
  controller: 2,
  "local-multiplayer": 27,
  "deck-verified": 12,
  "deck-playable": 13,
  "deck-not-unsupported": 14,
  "steamos-compatible": 24,
  "steamos-not-unsupported": 25,
  "machine-verified": 29,
  "machine-playable": 30,
  "machine-not-unsupported": 31,
  "frame-verified": 32,
  "frame-playable": 33,
  "frame-not-unsupported": 34,
};

// Arabic and the Simplified Chinese of Steam China: games list them, and the filter's options, the
// languages the client's interface comes in, do not.
const GAMES_ONLY: ReadonlySet<number> = new Set([25, 29]);

const LANGUAGES = Object.fromEntries(
  Object.entries(CLIENT_LANGUAGES)
    .map(([number, tag]) => [tag, Number(number)] as const)
    .filter(([, number]) => !GAMES_ONLY.has(number)),
);

const numberIn = (table: Readonly<Record<string, number>>) => (value: unknown) =>
  typeof value === "string" && Object.hasOwn(table, value) ? table[value] : undefined;

interface Part {
  readonly group: number;
  readonly optionOf: (value: unknown) => number | undefined;
}

const PARTS: Readonly<Record<keyof CollectionFilter, Part>> = {
  states: { group: 1, optionOf: numberIn(STATES) },
  features: { group: 2, optionOf: numberIn(FEATURES) },
  tags: { group: 4, optionOf: idOf },
  languages: { group: 7, optionOf: numberIn(LANGUAGES) },
  categories: { group: 8, optionOf: idOf },
};

const GROUPS = 9;

/**
 * Why a filter is not written: `bad-filter`, it asks for nothing or is not in the form of a
 * `CollectionFilter`; `not-exact`, it asks for something no option of the client's is known to
 * choose exactly.
 * @category Collections
 */
export type CollectionFilterRefusal = "bad-filter" | "not-exact";

interface Asked {
  readonly part: Part | undefined;
  readonly values: readonly unknown[];
  readonly isUnion: boolean;
}

const MODES: ReadonlySet<string> = new Set(["all", "any"]);

// A list with something in every place of it.
const isFilled = (values: unknown): values is readonly unknown[] =>
  Array.isArray(values) && values.length > 0 && !values.includes(undefined);

// A choice with one of `all` and `any`, and something in it.
function askedIn(name: string, choice: unknown): Asked | undefined {
  const mode = Object.keys(Object(choice)).join();
  const values = memberOf(choice, mode);
  if (!MODES.has(mode) || !isFilled(values)) return undefined;
  const part = Object.hasOwn(PARTS, name) ? PARTS[name as keyof CollectionFilter] : undefined;
  return { part, values, isUnion: mode === "any" };
}

const isExact = ({ part, values }: Asked) =>
  part !== undefined && values.every((value) => part.optionOf(value) !== undefined);

function groupOf(asked: readonly Asked[], at: number) {
  const one = asked.find(({ part }) => part?.group === at);
  const options = one?.values.map((value) => one.part?.optionOf(value) as number) ?? [];
  // The client keeps the first group open whatever it holds.
  return { rgOptions: [...new Set(options)], bAcceptUnion: at === 0 || one?.isUnion === true };
}

function formOf(filter: unknown): CollectionFilterForm | CollectionFilterRefusal {
  const given = Object.entries(Object(filter)).filter(([, choice]) => choice !== undefined);
  const asked = given.flatMap(([name, choice]) => askedIn(name, choice) ?? []);
  if (asked.length === 0 || asked.length < given.length) return "bad-filter";
  if (!asked.every(isExact)) return "not-exact";
  return {
    nFormatVersion: 2,
    strSearchText: "",
    filterGroups: Array.from({ length: GROUPS }, (_, at) => groupOf(asked, at)),
    setSuggestions: {},
  };
}

/**
 * A filter in the form the client stores, or why it is not written.
 * @category Collections
 */
export function collectionFilterFormOf(
  filter: unknown,
): CollectionFilterForm | CollectionFilterRefusal {
  try {
    return formOf(filter);
  } catch {
    return "bad-filter";
  }
}
