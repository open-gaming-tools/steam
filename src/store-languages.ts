// The languages the store lists for a game, with the interface, the audio and the subtitles apart.
// The client asks the store for them, and only when the caller sends it to the network.
import { appIdOf, isAppId } from "./app-id";
import {
  answerOf,
  callOf,
  held,
  memberOf,
  noticesOver,
  numberOf,
  offers,
  textOf,
  wholeListOf,
} from "./client-reads";
import {
  clientLanguageOf,
  gameLanguageOf,
  isNamedLanguage,
  type LanguageSupport,
} from "./game-languages";
import { groupedAsks } from "./grouped-asks";

/**
 * The languages the store lists for a game, as BCP 47 tags such as `pt-BR`. A plain object that
 * can be written as JSON. A language the package has no tag for keeps the store's number, as in
 * `und-x-steam-more-56`.
 * @since 0.7.0
 */
export interface StoreLanguageTable {
  /** When the store gave it, in milliseconds since 1970. */
  readonly at: number;
  /**
   * Whether every language of the store's list was read, and there was one. In a table that is not
   * complete, a language left out is not known to be unsupported.
   */
  readonly complete: boolean;
  /** The languages of the game's menus and texts. */
  readonly interface: readonly string[];
  /** The languages its dialogue is spoken in. */
  readonly audio: readonly string[];
  /** The languages its dialogue is subtitled in. */
  readonly subtitles: readonly string[];
}

/**
 * The tables a reader knows, to be kept as JSON and handed to the next reader.
 * @since 0.7.0
 */
export interface KnownStoreLanguages {
  /** The version of this format; a reader starts with nothing from one it does not know. */
  readonly version: 1;
  /** Each app's table, by the app's id. */
  readonly apps: Readonly<Record<string, StoreLanguageTable>>;
}

/**
 * Whether a game has its interface, its audio and its subtitles in a language.
 * @since 0.7.0
 */
export interface StoreLanguageSupport {
  /** The menus and texts. */
  readonly interface: LanguageSupport;
  /** The spoken dialogue. */
  readonly audio: LanguageSupport;
  /** The subtitles of the dialogue. */
  readonly subtitles: LanguageSupport;
}

/**
 * What a request takes; every option may be left out.
 * @since 0.7.0
 */
export interface StoreLanguagesRequestOptions {
  /** Calls it off: apps not asked for yet are left out, unless another call wants them. */
  readonly signal?: AbortSignal;
  /**
   * Asks again for the apps the store last answered for before this time, in milliseconds since
   * 1970, and for those whose table is from a time still to come.
   */
  readonly olderThan?: number;
}

/**
 * What the reader of the store's languages offers and holds now.
 * @since 0.7.0
 */
export interface StoreLanguagesReport {
  /** Whether the client offers a way to ask the store. */
  readonly request: boolean;
  /** How many apps the reader has a table for. */
  readonly known: number;
  /** How many apps are asked for and still to be answered. */
  readonly asking: number;
}

/**
 * Reads the languages the store lists for a game, in or out of the library. Everything but
 * `requestOverNetwork` answers from memory.
 * @since 0.7.0
 */
export interface StoreLanguages {
  /** An app's table, or undefined while the reader knows none. */
  languages(appId: number): StoreLanguageTable | undefined;
  /**
   * Whether an app has each of the three in a language. Without a table, or in one that does not
   * say, they read `unknown`.
   */
  support(appId: number, language: string): StoreLanguageSupport;
  /**
   * Goes to the network: has the client ask Steam's store for the apps' languages. The one call
   * here that does, so make it only where your user lets you go online. It asks for the apps the
   * reader has no table for, up to 30 at a time, one group after another and no more than one a
   * second; an app another call already asked for is not asked for twice. It settles once every
   * app was asked for and never rejects. When an ask fails every call ends, and the apps
   * without a table stay `unknown`.
   */
  requestOverNetwork(
    appIds: readonly number[],
    options?: StoreLanguagesRequestOptions,
  ): Promise<void>;
  /** Tells which apps have a new table. Subscribing asks for nothing. */
  subscribe(listener: (appIds: readonly number[]) => void): () => void;
  /** Every table the reader knows, to keep and hand to the next reader as `known`. */
  known(): KnownStoreLanguages;
  /** What the client offers and the reader holds now. */
  report(): StoreLanguagesReport;
}

/**
 * What the reader of the store's languages is made over.
 * @category Game languages
 */
export interface StoreLanguagesDeps {
  /** The object the client keeps its cache of the store's items on. */
  readonly global: object;
  /** The time, in milliseconds since 1970. */
  readonly time: () => number;
  /** Calls a task once the milliseconds given have passed; answers the call that cancels it. */
  readonly after: (ms: number, task: () => void) => () => void;
  /** What an earlier reader's `known()` gave. */
  readonly known?: unknown;
}

const VERSION = 1;
// The store's flag for each.
const KINDS = { interface: "supported", audio: "full_audio", subtitles: "subtitles" } as const;
const FLAGS = Object.values(KINDS);

const CACHE = "StoreItemCache";
const TRANSPORT = "m_serviceTransport";
const REQUEST = "QueueMultipleAppRequests";
// Steam's code for a request that got through.
const DONE = 1;
const TIME_LIMIT = 15_000;
// Shortcuts have ids from here up, and the store knows none of them.
const SHORTCUTS = 0x8000_0000;

const isStoreId = (value: unknown): value is number => isAppId(value) && value < SHORTCUTS;

function languageOf(row: unknown): string | undefined {
  const number = numberOf(memberOf(row, "elanguage")) ?? -1;
  if (number >= 0) return clientLanguageOf(number);
  const more = numberOf(memberOf(row, "eadditionallanguage")) ?? -1;
  return more >= 0 ? gameLanguageOf(more) : undefined;
}

const isWhole = (row: unknown): boolean =>
  isNamedLanguage(languageOf(row) ?? "") &&
  FLAGS.every((flag) => typeof memberOf(row, flag) === "boolean");

const listedWith = (rows: readonly unknown[], flag: string): readonly string[] =>
  Object.freeze([
    ...new Set(
      rows.filter((row) => memberOf(row, flag) === true).flatMap((row) => languageOf(row) ?? []),
    ),
  ]);

const languagesIn = (table: Omit<StoreLanguageTable, "at" | "complete">): readonly string[] => [
  ...table.interface,
  ...table.audio,
  ...table.subtitles,
];

/**
 * The table of one of the client's store items, read at the time given; an item with no languages
 * gives an empty table that is not complete.
 * @category Game languages
 */
export function storeLanguageTableOf(item: unknown, at: number): StoreLanguageTable {
  const rows = wholeListOf(memberOf(item, "m_rgSupportedLanguages")) ?? [];
  const lists = {
    interface: listedWith(rows, KINDS.interface),
    audio: listedWith(rows, KINDS.audio),
    subtitles: listedWith(rows, KINDS.subtitles),
  };
  const complete = languagesIn(lists).length > 0 && rows.every(isWhole);
  return Object.freeze({ at, complete, ...lists });
}

const tagsIn = (raw: unknown): readonly string[] | undefined =>
  Array.isArray(raw) && raw.every((tag) => textOf(tag) !== undefined)
    ? Object.freeze([...raw])
    : undefined;

// What was kept says it is complete only as far as the package can tell the same of it.
function keptTableOf(raw: unknown): StoreLanguageTable | undefined {
  const complete = memberOf(raw, "complete");
  const table = held({
    at: numberOf(memberOf(raw, "at")),
    complete: typeof complete === "boolean" ? complete : undefined,
    interface: tagsIn(memberOf(raw, "interface")),
    audio: tagsIn(memberOf(raw, "audio")),
    subtitles: tagsIn(memberOf(raw, "subtitles")),
  });
  if (Object.keys(table).length < 5) return undefined;
  const kept = table as StoreLanguageTable;
  const languages = languagesIn(kept);
  const whole = languages.length > 0 && languages.every(isNamedLanguage);
  return Object.freeze({ ...kept, complete: kept.complete && whole });
}

// The tables an earlier reader knew; an entry of another form is left out.
function keptTables(raw: unknown): Map<number, StoreLanguageTable> {
  const apps = memberOf(raw, "version") === VERSION ? memberOf(raw, "apps") : undefined;
  const entries = typeof apps === "object" && apps !== null ? Object.entries(apps) : [];
  return new Map(
    entries.flatMap(([key, one]) => {
      const table = keptTableOf(one);
      const appId = appIdOf(key);
      return table && isStoreId(appId) ? [[appId, table] as const] : [];
    }),
  );
}

const offersRequest = (global: object): boolean => {
  const shared = memberOf(global, CACHE);
  return memberOf(shared, TRANSPORT) !== undefined && offers(shared, REQUEST);
};

// A cache of the store's items made as the client makes its own. The client's own one drops the
// items it holds when an ask that names them fails, and its pages would lose them.
function ownCache(global: object): unknown {
  if (!offersRequest(global)) return undefined;
  const shared = memberOf(global, CACHE);
  const transport = memberOf(shared, TRANSPORT);
  try {
    const cache: unknown = Reflect.construct(memberOf(shared, "constructor") as () => void, []);
    if (cache === shared) return undefined;
    callOf(cache, "SetServiceTransport", transport);
    return memberOf(cache, TRANSPORT) === transport ? cache : undefined;
  } catch {
    return undefined;
  }
}

const UNKNOWN: StoreLanguageSupport = Object.freeze({
  interface: "unknown",
  audio: "unknown",
  subtitles: "unknown",
});

function supportIn(table: StoreLanguageTable, language: string): StoreLanguageSupport {
  const absent = table.complete && isNamedLanguage(language) ? "unsupported" : "unknown";
  const inList = (tags: readonly string[]) => (tags.includes(language) ? "supported" : absent);
  return Object.freeze({
    interface: inList(table.interface),
    audio: inList(table.audio),
    subtitles: inList(table.subtitles),
  });
}

/**
 * The reader of the store's languages, over what it is given.
 * @category Game languages
 */
export function storeLanguagesOver(deps: StoreLanguagesDeps): StoreLanguages {
  const { global } = deps;
  const tables = keptTables(deps.known);
  // When the store last answered for an app, also where it gave nothing and the table stayed.
  const answeredAt = new Map([...tables].map(([appId, { at }]) => [appId, at]));
  let tell: (appIds: readonly number[]) => void = () => {};
  const notices = noticesOver<readonly number[]>((toAll) => {
    tell = toAll;
    return [];
  });

  function answered(cache: unknown, ask: () => unknown): Promise<unknown> {
    if (cache === undefined) return Promise.resolve();
    return new Promise((resolve) => {
      const cancel = deps.after(TIME_LIMIT, () => resolve(undefined));
      void answerOf(ask).then((answer) => {
        cancel();
        resolve(answer);
      });
    });
  }

  // An answer with no languages does not take the place of a table that has some.
  function renew(appId: number, table: StoreLanguageTable): boolean {
    answeredAt.set(appId, table.at);
    const before = tables.get(appId);
    if (before && languagesIn(before).length > 0 && languagesIn(table).length === 0) return false;
    tables.set(appId, table);
    return true;
  }

  async function ask(group: readonly number[]): Promise<boolean> {
    const cache = ownCache(global);
    const request = { include_supported_languages: true };
    const code = await answered(cache, () => callOf(cache, REQUEST, [...group], request));
    if (code !== DONE) return false;
    const at = deps.time();
    const renewed = group.filter((appId) =>
      renew(appId, storeLanguageTableOf(callOf(cache, "GetApp", appId), at)),
    );
    if (renewed.length > 0) tell(renewed);
    return true;
  }

  const asks = groupedAsks({ ask, after: deps.after });
  // A time still to come is of a clock that was wrong, and would never grow old.
  const isOld = (at: number, olderThan: number) => at < olderThan || at > deps.time();
  function isDue(appId: number, olderThan?: number): boolean {
    const at = answeredAt.get(appId);
    if (at === undefined) return isStoreId(appId);
    return olderThan !== undefined && isOld(at, olderThan);
  }

  return {
    languages: (appId) => tables.get(appId),
    support: (appId, language) => {
      const table = tables.get(appId);
      return table ? supportIn(table, language) : UNKNOWN;
    },
    requestOverNetwork: (appIds, { signal, olderThan } = {}) =>
      asks.request(
        appIds.filter((appId) => isDue(appId, olderThan)),
        signal,
      ),
    subscribe: (listener) => notices.subscribe(listener),
    known: () =>
      Object.freeze({ version: VERSION, apps: Object.freeze(Object.fromEntries(tables)) }),
    report: () => ({
      request: offersRequest(global),
      known: tables.size,
      asking: asks.asking(),
    }),
  };
}
