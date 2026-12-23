// Where an app's art loads from, in the order the client's own library tries it: the user's own
// images the client says it found, then the client's copies, then the store's. Built from the
// overview and the loaded details, read anew at each ask; and the notice that one app's art
// changed, told once the fields it is built from have settled after the client's own notice.
import type { AppAssets } from "./app-details";
import type { AppOverview } from "./app-store";
import { held, quietly } from "./client-reads";

/**
 * The kinds of an app's library art.
 * @since 0.4.0
 */
export type ArtKind = "portrait" | "header" | "header2x" | "hero" | "logo" | "icon";

/**
 * The addresses of an app's art, each kind's in the order to try them, frozen.
 * @since 0.4.0
 */
export type AppArt = Readonly<Record<ArtKind, readonly string[]>>;

/**
 * Reads where an app's art loads from.
 * @since 0.4.0
 */
export interface AppArtReader {
  /**
   * The art of an app the client's library knows; a kind the client knows nothing of for the app
   * holds only the store's. An item the client shows from the store, outside the library, carries
   * its own art addresses, which these are not.
   */
  art(appId: number): AppArt;
  /**
   * Tells once each time the client changes the app's art, the user's own images or its copies,
   * when the fields the art is built from have settled, so {@link AppArtReader.art} gives the new
   * art by then. The first listener registers with the client and the last one to leave ends
   * every read still due. The client gives no way to take its overview notice off, so the
   * registration stays until the client restarts; once the last listener left it reaches nothing.
   */
  subscribe(appId: number, listener: () => void): () => void;
}

/**
 * What the art reader is made over.
 * @category App art
 */
export interface AppArtDeps {
  /** One app's overview as the client keeps it now. */
  readonly overview: (appId: number) => AppOverview | undefined;
  /** The details the client has loaded for one app. */
  readonly assets: (appId: number) => AppAssets | undefined;
  /**
   * Tells each time the client says an overview changed; calls `registered` when it made a new
   * registration with the client. The client tells once at each new registration, with every
   * overview: the first notice after it is taken as the art the listeners start from, with no
   * reads after it, unless the art moved or the last listener left before it.
   */
  readonly overviewChanges: (listener: () => void, registered: () => void) => () => void;
  /** Calls a task after the current one. */
  readonly later: (task: () => void) => void;
  /** Calls `task` after `ms` milliseconds; answers the call that cancels it. */
  readonly after: (ms: number, task: () => void) => () => void;
}

const CLIENT = "https://steamloopback.host";
const SHARED = "https://shared.steamstatic.com";
const AKAMAI = "https://cdn.akamai.steamstatic.com";
const STORE = `${SHARED}/store_item_assets/steam/apps`;
const MIRROR = `${AKAMAI}/steam/apps`;
const COMMUNITY = `${AKAMAI}/steamcommunity/public/images/apps`;

/**
 * The origins an app's art loads from, frozen: the client's own, for the user's images and the
 * client's copies, and the store's, its mirror last. Every address {@link AppArtReader.art}
 * builds starts with one of them.
 * @since 0.6.0
 */
export const APP_ART_ORIGINS: {
  /** The client's own origin. */
  readonly client: string;
  /** The store's origin, then its mirror's. */
  readonly store: readonly string[];
} = Object.freeze({ client: CLIENT, store: Object.freeze([SHARED, AKAMAI]) });

// The client's app type of a shortcut the user added, which the store knows nothing of.
const SHORTCUT = 0x40000000;
const STEAM_IDS = 0x80000000;

// The user's own image of each kind, by the client's bits for the images it found: the first four
// for a JPEG, the next four for a PNG, one per kind.
const OWN = [
  ["portrait", "p", 0],
  ["hero", "_hero", 1],
  ["logo", "_logo", 2],
  ["header", "", 3],
] as const;

type OwnKind = (typeof OWN)[number][0];

interface Files {
  readonly appId: number;
  readonly overview: AppOverview | undefined;
  readonly assets: AppAssets | undefined;
  readonly fromStore: boolean;
}

const typesFound = (found: number, bit: number) =>
  [found & (1 << (bit + 4)) ? "png" : [], found & (1 << bit) ? "jpg" : []].flat();

function own(files: Files, kind: OwnKind): string[] {
  const { appId, overview } = files;
  const time = overview?.customImagesTime;
  const [, suffix, bit] = OWN.find(([name]) => name === kind) ?? OWN[0];
  if (time === undefined) return [];
  return typesFound(overview?.customImages ?? 0, bit).map(
    (type) => `${CLIENT}/customimages/${appId}${suffix}.${type}?v=${time}`,
  );
}

// The client's copies of the files given, none for an app it never fetched art for.
function copies(files: Files, names: readonly (string | undefined)[]): string[] {
  const version = files.overview?.cacheVersion;
  if (version === undefined) return [];
  const named = names.filter((name) => name !== undefined);
  return named.map((name) => `${CLIENT}/assets/${files.appId}/${name}?c=${version}`);
}

function store(files: Files, names: readonly (string | undefined)[], mirror = false): string[] {
  if (!files.fromStore) return [];
  const time = files.overview?.storeArtTime;
  const at = (name: string) =>
    `${STORE}/${files.appId}/${name}${time === undefined ? "" : `?t=${time}`}`;
  const named = names.filter((name) => name !== undefined);
  return [
    ...named.map(at),
    ...(mirror ? named.map((name) => `${MIRROR}/${files.appId}/${name}`) : []),
  ];
}

function portrait(files: Files): string[] {
  const capsule = files.overview?.capsuleFile;
  return [
    ...own(files, "portrait"),
    ...copies(files, [capsule, "library_600x900.jpg"]),
    ...store(files, [capsule]),
    // The store's portrait made from its other art, which the client tries after its own.
    ...(files.fromStore ? [`${STORE}/${files.appId}/portrait.png?v=2`] : []),
    ...store(files, ["library_600x900.jpg", "library_600x900_2x.jpg", "header.jpg"], true),
  ];
}

function hero(files: Files): string[] {
  const address = files.assets?.heroAddress;
  return [
    ...own(files, "hero"),
    ...(address === undefined ? [] : [address]),
    ...copies(files, [files.assets?.hero, "library_hero.jpg"]),
    ...store(files, ["library_hero.jpg"], true),
  ];
}

function header(files: Files): string[] {
  const named = files.assets?.header;
  return [
    ...own(files, "header"),
    ...copies(files, [named, "library_header.jpg", "header.jpg"]),
    ...store(files, [named]),
    ...store(files, ["header.jpg", "library_header.jpg"], true),
  ];
}

// The header drawn large: the store's file at twice the size first, as the client tries it.
const header2x = (files: Files): string[] => [
  ...own(files, "header"),
  ...store(files, [files.assets?.header2x]),
  ...header(files),
];

function logo(files: Files): string[] {
  return [
    ...own(files, "logo"),
    ...copies(files, [files.assets?.logo, "logo.png"]),
    ...store(files, ["logo.png"]),
  ];
}

// The client keeps an icon under its hash, which never changes, so its copies need no version.
function icon(files: Files): string[] {
  const hash = files.overview?.iconHash;
  if (hash === undefined) return store(files, ["icon.jpg"]);
  const community = files.fromStore
    ? [`${COMMUNITY}/${files.appId}/${hash}.jpg`, `${COMMUNITY}/${files.appId}/${hash}.png`]
    : [];
  return [...copies(files, [`${hash}.jpg`]), ...community, ...store(files, ["icon.jpg"])];
}

const unique = (addresses: readonly string[]) => Object.freeze(Array.from(new Set(addresses)));

/**
 * The addresses of an app's art, from its overview and the assets its loaded details name. A
 * shortcut the user added gets no store addresses.
 * @category App art
 */
export function appArtOf(appId: number, overview?: AppOverview, assets?: AppAssets): AppArt {
  const fromStore = appId < STEAM_IDS && overview?.type !== SHORTCUT;
  const files: Files = { appId, overview, assets, fromStore };
  return Object.freeze({
    portrait: unique(portrait(files)),
    header: unique(header(files)),
    header2x: unique(header2x(files)),
    hero: unique(hero(files)),
    logo: unique(logo(files)),
    icon: unique(icon(files)),
  });
}

// What an app's art is made from; a change in any of it changes some address.
function artKeyOf(overview: AppOverview | undefined, assets: AppAssets | undefined): string {
  const fields = held({
    found: overview?.customImages,
    own: overview?.customImagesTime,
    copies: overview?.cacheVersion,
    store: overview?.storeArtTime,
    capsule: overview?.capsuleFile,
    icon: overview?.iconHash,
    ...assets,
  });
  return JSON.stringify(fields);
}

// The client may write an app's art fields a moment after it tells an overview changed, and tells
// nothing once they are written: the milliseconds the fields are given to settle after a notice.
const SETTLING = [50, 100, 200, 400, 800];

// Fields that never settle are left to the client's next notice.
const MOST_READS = 20;

interface Followed {
  // The key of the art the listeners know, and of the art last read.
  told: string;
  seen: string;
  readonly listeners: Set<() => void>;
}

/**
 * The reader of where an app's art loads from, over the reads given.
 * @category App art
 */
export function appArtOver(deps: AppArtDeps): AppArtReader {
  const followed = new Map<number, Followed>();
  // From a new registration with the client until the client's call at it is heard, or until
  // nobody is left to hear it.
  let registering = false;
  let stop: (() => void) | undefined;
  let cancel: (() => void) | undefined;
  const keyOf = (appId: number) => artKeyOf(deps.overview(appId), deps.assets(appId));
  // Whether the app's fields moved since the last read; fields that held are told, once.
  const moved = (appId: number, one: Followed): boolean => {
    const key = keyOf(appId);
    const changed = key !== one.seen;
    one.seen = key;
    if (changed || key === one.told) return changed;
    one.told = key;
    for (const listener of Array.from(one.listeners)) quietly(listener);
    return false;
  };
  // Reads every followed app; whether the fields of one of them moved.
  const read = (): boolean => {
    let some = false;
    for (const [appId, one] of Array.from(followed)) some = moved(appId, one) || some;
    return some;
  };
  const readAgain = (at: number, left: number) => {
    const ms = SETTLING[at];
    cancel = undefined;
    if (ms === undefined || left === 0 || followed.size === 0) return;
    cancel = deps.after(ms, () => readAgain(read() ? 0 : at + 1, left - 1));
  };
  const heard = () => {
    cancel?.();
    const first = registering;
    registering = false;
    // The first call brings no reads after it, unless the art moved since the listeners came.
    if (!read() && first) return;
    // A change the overview already holds at the notice is told right after the notice's task.
    deps.later(read);
    readAgain(0, MOST_READS);
  };
  const register = () =>
    deps.overviewChanges(heard, () => {
      registering = true;
    });
  const end = () => {
    stop?.();
    cancel?.();
    stop = undefined;
    cancel = undefined;
    registering = false;
  };
  const leave = (appId: number, listener: () => void) => {
    const one = followed.get(appId);
    if (!one?.listeners.delete(listener) || one.listeners.size > 0) return;
    followed.delete(appId);
    if (followed.size === 0) end();
  };
  const follow = (appId: number): Followed => {
    const key = keyOf(appId);
    return { told: key, seen: key, listeners: new Set() };
  };
  return {
    art: (appId) => appArtOf(appId, deps.overview(appId), deps.assets(appId)),
    subscribe: (appId, listener) => {
      const one = followed.get(appId) ?? follow(appId);
      one.listeners.add(listener);
      followed.set(appId, one);
      stop ??= register();
      return () => leave(appId, listener);
    },
  };
}
