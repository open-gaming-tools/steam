// The user's collections, from the client's collection store: the ones the user keeps, the one of
// the apps installed here, which apps each holds and which the user hid. Read anew at each ask and
// handed out as frozen copies; the store's own notice, where it offers one, tells when they change.
import {
  callOf,
  flagOf,
  held,
  idOf,
  listIn,
  listenOn,
  listenWith,
  madeOf,
  memberOf,
  noticesOver,
  offers,
  type Registration,
  textOf,
} from "./client-reads";

/**
 * One collection as the client keeps it.
 * @since 0.4.0
 */
export interface Collection {
  /** The client's id for the collection. */
  readonly id: string;
  /** The name the client shows. */
  readonly name?: string;
  /** Whether the client fills the collection from rules rather than from a list the user keeps. */
  readonly dynamic: boolean;
  /** The ids of every app the collection holds, in the client's order. */
  readonly appIds?: readonly number[];
  /** The ids of the apps the collection shows, without the hidden ones. */
  readonly visibleAppIds?: readonly number[];
}

/**
 * What the client offers the collection reader now.
 * @since 0.4.0
 */
export interface CollectionStoreReport {
  /** Whether the client holds its collection store. */
  readonly store: boolean;
  /** Whether the store holds the collections the user keeps. */
  readonly stored: boolean;
  /** Whether the store offers one collection by its id. */
  readonly lookup: boolean;
  /** Whether the store offers whether an app is hidden. */
  readonly hidden: boolean;
  /** Whether the store offers its notice of a change. */
  readonly notices: boolean;
  /**
   * Whether the reader listens to that notice now. False while a listener is subscribed means the
   * listener is never told.
   */
  readonly registered: boolean;
}

/**
 * Reads the user's collections.
 * @since 0.4.0
 */
export interface CollectionStore {
  /** Whether the client has filled its list of every app, which the collections are drawn from. */
  ready(): boolean;
  /**
   * The collections the user keeps, then the one of the apps installed here, each once, in the
   * client's order; empty until {@link CollectionStore.ready}.
   */
  collections(): readonly Collection[];
  /** One collection by its id, or undefined when the client does not know it. */
  collection(id: string): Collection | undefined;
  /** Whether the user hid an app; undefined when the client does not say. */
  hidden(appId: number): boolean | undefined;
  /**
   * Tells each time one of the user's collections is made, changed or deleted, here or on another
   * device, as the client takes it in; one change may tell more than once. The apps installed here
   * change with no notice of this one: the app store's tells them. The first listener listens to
   * the store, the last one to leave stops. A store that offers no notice tells nothing, and the
   * report says `notices: false`.
   */
  subscribe(listener: () => void): () => void;
  /** What the client offers now. */
  report(): CollectionStoreReport;
}

/**
 * What the reader of the user's collections is made over.
 * @category Collections
 */
export interface CollectionStoreDeps {
  /** The object the client keeps its collection store on. */
  readonly global: object;
}

const STORE = "collectionStore";
const ALL = ["allAppsCollection", "allGamesCollection"];
export const STORED = "m_mapCollectionsFromStorage";
const LOCAL = "localGamesCollection";
const LOOKUP = "GetCollection";
const HIDDEN = "BIsHidden";

// The client's list of the user's collections tells each change of its own; a store with a notice
// is heard through it instead.
function followChanges(store: unknown, tell: () => void): Registration[] {
  const said = listenOn(store, "change", tell);
  return madeOf(said ?? listenWith(memberOf(store, STORED), "observe_", tell));
}

const offersChanges = (store: unknown): boolean =>
  (offers(store, "on") && offers(store, "off")) || offers(memberOf(store, STORED), "observe_");

const appIdOfItem = (item: unknown) => idOf(item) ?? idOf(memberOf(item, "appid"));

/**
 * The app ids a collection's list holds, each an app or its id: whole numbers above zero, each
 * once, in the list's order. Undefined for a value that is no list.
 * @category Collections
 */
export function collectionAppIdsOf(list: unknown): readonly number[] | undefined {
  const items = listIn(list);
  if (items === undefined) return undefined;
  const ids = new Set(items.flatMap((item) => appIdOfItem(item) ?? []));
  return Object.freeze([...ids]);
}

/**
 * A collection of the client's as a `Collection`; undefined for one with no id.
 * @category Collections
 */
export function collectionOf(raw: unknown): Collection | undefined {
  const id = textOf(memberOf(raw, "id"));
  if (id === undefined) return undefined;
  return held({
    id,
    name: textOf(memberOf(raw, "displayName")),
    dynamic: memberOf(raw, "bIsDynamic") === true,
    appIds: collectionAppIdsOf(memberOf(raw, "allApps")),
    visibleAppIds: collectionAppIdsOf(memberOf(raw, "visibleApps")),
  });
}

export function isReady(store: unknown): boolean {
  const all = ALL.map((name) => memberOf(store, name)).find((one) => one !== undefined);
  return memberOf(all, "apps") !== undefined;
}

function collectionsIn(store: unknown): readonly Collection[] {
  const stored = listIn(memberOf(store, STORED)) ?? [];
  const read = [...stored, memberOf(store, LOCAL)].flatMap((raw) => collectionOf(raw) ?? []);
  const seen = new Set<string>();
  return Object.freeze(read.filter((one) => !seen.has(one.id) && seen.add(one.id)));
}

/**
 * The reader of the user's collections, over the object given rather than the global one.
 * @category Collections
 */
export function collectionStoreOver(deps: CollectionStoreDeps): CollectionStore {
  const { global } = deps;
  const store = () => memberOf(global, STORE);
  const notices = noticesOver<void>((tell) => followChanges(store(), () => tell()));
  return {
    ready: () => isReady(store()),
    collections: () => (isReady(store()) ? collectionsIn(store()) : Object.freeze([])),
    collection: (id) =>
      textOf(id) === undefined ? undefined : collectionOf(callOf(store(), LOOKUP, id)),
    hidden: (appId) =>
      idOf(appId) === undefined ? undefined : flagOf(callOf(store(), HIDDEN, appId)),
    subscribe: notices.subscribe,
    report: () => ({
      store: store() !== undefined,
      stored: listIn(memberOf(store(), STORED)) !== undefined,
      lookup: offers(store(), LOOKUP),
      hidden: offers(store(), HIDDEN),
      notices: offersChanges(store()),
      registered: notices.live() > 0,
    }),
  };
}
