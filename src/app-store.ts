// The apps the client knows, from its app store: each one's overview as the client keeps it, the
// names of the store's tags and the tags the library carries, the notice the scripting object sends
// when an overview changes, the signed-in user's achievements in an app and the notice of one being
// unlocked. Everything is read anew at each ask and handed out as a frozen copy; nothing the client
// holds is changed.
import { runningAlone } from "./app-lifecycle";
import {
  answerOf,
  callOf,
  flagOf,
  held,
  idOf,
  itemsOf,
  listIn,
  listenWith,
  madeOf,
  memberOf,
  noticesOver,
  numberOf,
  offers,
  type Registration,
  registerWith,
  textOf,
  wholeListOf,
} from "./client-reads";
import { type LibraryTags, libraryTagsOf } from "./library-tags";

/**
 * One copy of an app the client tracks: this device's or another of the account's devices'.
 * @since 0.4.0
 */
export interface AppCopy {
  /** The client's id for the device that holds the copy; `"0"` is this one. */
  readonly clientId?: string;
  /** Whether the copy is installed. */
  readonly installed?: boolean;
  /** The client's number for the copy's state, as its library shows it. */
  readonly displayStatus?: number;
  /** How far the copy's current work has gone, from 0 to 100. */
  readonly statusPercentage?: number;
  /** The bytes the copy's current work still has to download. */
  readonly bytesToDownload?: number;
  /** The bytes it still has to write to the disk. */
  readonly bytesToStage?: number;
  /** Whether the app runs on the system of the device that holds the copy. */
  readonly availableHere?: boolean;
  /** Whether the client marks the copy as built for another system. */
  readonly invalidOsType?: boolean;
}

/**
 * One app as the client's overview tells it. A field the overview does not hold, or holds as
 * another kind, is left out. Times are in seconds since the epoch, as the client keeps them.
 * @since 0.4.0
 */
export interface AppOverview {
  /** The app's id. */
  readonly appId: number;
  /** The name the client shows. */
  readonly name?: string;
  /** The name the client sorts the app by, when it differs. */
  readonly sortAs?: string;
  /** The client's number for the kind of app: a game, a tool, a shortcut… */
  readonly type?: number;
  /** False when the user hid the app from the library's lists. */
  readonly visible?: boolean;
  /**
   * The client's mark that the app is installed, on this device or on another of the account's.
   * {@link AppOverview.installedHere} tells this device alone.
   */
  readonly installed?: boolean;
  /**
   * Whether this device's copy is installed; absent when the client gives no list of copies.
   * @since 0.7.0
   */
  readonly installedHere?: boolean;
  /** Bytes; the client keeps them as a number or as a text. */
  readonly sizeOnDisk?: number;
  /** The minutes played, on every device. */
  readonly minutesPlayed?: number;
  /** The minutes played in the last two weeks. */
  readonly minutesPlayedTwoWeeks?: number;
  /** The last time the app was played, on any device. */
  readonly lastPlayed?: number;
  /** The last time the app was played on this device. */
  readonly lastPlayedHere?: number;
  /** When the account got the app. */
  readonly purchased?: number;
  /** The last time the library shows activity for the app. */
  readonly recentActivity?: number;
  /** When the app first came out. */
  readonly originalRelease?: number;
  /** When the app came out on Steam. */
  readonly steamRelease?: number;
  /** The app's Metacritic score. */
  readonly metacriticScore?: number;
  /** The share of the store's user reviews that are positive. */
  readonly reviewPercentage?: number;
  /** The client's compatibility category for the Steam Deck. */
  readonly deckCompatibility?: number;
  /** The client's compatibility category for SteamOS. */
  readonly steamOsCompatibility?: number;
  /** Every device's compatibility category, two bits each, as the client packs them. */
  readonly compatibilityPacked?: number;
  /** The client's level of controller support. */
  readonly controllerSupport?: number;
  /**
   * The client's number for the app's state as its library shows it, across the account's copies.
   */
  readonly displayStatus?: number;
  /** How far the app's current work has gone, from 0 to 100. */
  readonly statusPercentage?: number;
  /** Whether the client's cloud keeps the app's saves. */
  readonly cloudAvailable?: boolean;
  /** Whether the account plays the app through another account's library. */
  readonly borrowed?: boolean;
  /** The hash the client names the app's icon by. */
  readonly iconHash?: string;
  /** The version of the client's local copies of the app's art; it changes with each fetch. */
  readonly cacheVersion?: string;
  /**
   * Which of the user's own images the client found for the app, as its bits: the first four for
   * a JPEG and the next four for a PNG, of the portrait, the hero, the logo and the header.
   * @since 0.4.0
   */
  readonly customImages?: number;
  /**
   * When the user's own images last changed; the client's own addresses of them carry it.
   * @since 0.4.0
   */
  readonly customImagesTime?: number;
  /**
   * When the store's art of the app last changed; the client's store addresses carry it.
   * @since 0.4.0
   */
  readonly storeArtTime?: number;
  /** The file name of the app's portrait art among the client's copies. */
  readonly capsuleFile?: string;
  /**
   * The store's feature ids, absent when the overview keeps no list and none was asked, or when the
   * list it keeps cannot be read.
   */
  readonly storeCategories?: readonly number[];
  /** The store's tag ids, absent when the client gives no list of them. */
  readonly storeTags?: readonly number[];
  /** The store's content descriptor ids, absent when the client gives no list of them. */
  readonly contentDescriptors?: readonly number[];
  /** The copies the client tracks for this account, this device's among them. */
  readonly copies?: readonly AppCopy[];
  /** The copies on the account's other devices, when the client lists them apart. */
  readonly remoteCopies?: readonly AppCopy[];
}

/**
 * The name of a field of an {@link AppOverview}.
 * @since 0.7.0
 */
export type AppOverviewField = keyof AppOverview;

/**
 * How far the user is toward an achievement that counts progress, as the client gives it.
 * @since 0.6.0
 */
export interface AppAchievementProgress {
  /** Where the user is now. */
  readonly current: number;
  /** Where the count starts. */
  readonly min: number;
  /** Where the achievement unlocks. */
  readonly max: number;
}

/**
 * One achievement of an app, as the client tells the signed-in user's. Each member past `achieved`
 * is absent when the client's answer lacks it or gives it in another form.
 * @since 0.4.0
 */
export interface AppAchievement {
  /** Whether the user has unlocked it. */
  readonly achieved: boolean;
  /** The app's id for it. From 0.8.0 on the list leaves out one with no id. @since 0.6.0 */
  readonly id?: string;
  /** Its name in the user's language. @since 0.6.0 */
  readonly name?: string;
  /** Its description in the user's language. @since 0.6.0 */
  readonly description?: string;
  /** Its icon, as the client gives it. @since 0.6.0 */
  readonly image?: string;
  /** Whether the app hides it until it is unlocked. @since 0.6.0 */
  readonly hidden?: boolean;
  /** When the user unlocked it, in seconds since 1970; absent while it is locked. @since 0.6.0 */
  readonly unlockedAt?: number;
  /**
   * The share of Steam's players who unlocked it, from 0 to 100. The client gives every
   * achievement of an app a share of 0 until it has fetched the shares, so none is given for an
   * app whose every share is 0. @since 0.6.0
   */
  readonly globalPercent?: number;
  /** The progress toward it, for one that counts progress. @since 0.6.0 */
  readonly progress?: AppAchievementProgress;
}

/**
 * What was read of the signed-in user's achievements in an app: `read`, the app's achievements, at
 * least one; `none`, the client answered that a Steam game has none and the store's features of it
 * name none either; `unread`, neither could be told. An app without achievements is mostly
 * `unread`: the client answers for it as it does when it fails.
 * @since 0.8.0
 */
export type AppAchievementsRead =
  | { readonly state: "read"; readonly achievements: readonly AppAchievement[] }
  | { readonly state: "none" }
  | { readonly state: "unread" };

/**
 * What the client offers the app store reader now.
 * @since 0.4.0
 */
export interface AppStoreReport {
  /** Whether the client holds its app store. */
  readonly store: boolean;
  /** How many apps the store lists now. */
  readonly listed: number;
  /** Whether the store offers the overview of one app by its id. */
  readonly lookup: boolean;
  /** Whether the store offers the names of the store's tags. */
  readonly tagNames: boolean;
  /** Whether the scripting object offers the notice of an overview changing. */
  readonly notices: boolean;
  /** Whether the scripting object offers the user's achievements in an app. */
  readonly achievements: boolean;
  /**
   * Whether the client has the account's list of private apps, without which none is known to be.
   * @since 0.7.0
   */
  readonly privateApps: boolean;
  /**
   * Whether the scripting object offers the notice of an achievement being unlocked.
   * @since 0.7.0
   */
  readonly unlockNotice: boolean;
}

/**
 * Reads the apps the client knows.
 * @since 0.4.0
 */
export interface AppStore {
  /** The overview of one app, or undefined when the client does not know it. */
  overview(appId: number): AppOverview | undefined;
  /**
   * The same with the fields named alone, and the app's id. The client is read for nothing else.
   * @since 0.7.0
   */
  overview<F extends AppOverviewField>(
    appId: number,
    fields: readonly F[],
  ): Pick<AppOverview, F | "appId"> | undefined;
  /** Every app the store lists, in its order; an entry with no id is left out. */
  overviews(): readonly AppOverview[];
  /**
   * The same with the fields named alone, and each app's id; an empty list of fields gives the
   * ids. It costs what its fields cost, so name the ones you use when the library is large.
   * @since 0.7.0
   */
  overviews<F extends AppOverviewField>(
    fields: readonly F[],
  ): readonly Pick<AppOverview, F | "appId">[];
  /** A store tag's name in the user's language. */
  tagName(tag: number): string | undefined;
  /**
   * The store's tags the library's apps carry, read from every app at each ask; undefined while the
   * client lists no app, since a library it has not loaded yet looks like an empty one.
   * @since 0.7.0
   */
  libraryTags(): LibraryTags | undefined;
  /**
   * The signed-in user's achievements in an app; undefined when the client offers none or does
   * not answer.
   */
  achievements(appId: number): Promise<readonly AppAchievement[] | undefined>;
  /**
   * The same, with an app known to have no achievements told from one whose achievements were not
   * read. An `unread` may never change, and asking again right away gives the same: ask once a
   * session, again only after an unlock notice or a play of that game, and do not show it as an app
   * without achievements. It has no time limit: set your own and accept an answer that comes late.
   * @since 0.8.0
   */
  achievementsRead(appId: number): Promise<AppAchievementsRead>;
  /**
   * Whether the user marked an app as private; undefined while the client does not have the
   * account's list of them, which is not a no: treat such an app as private wherever others see it.
   * @since 0.7.0
   */
  isPrivate(appId: number): boolean | undefined;
  /**
   * Tells each time the client says an overview changed, or its list of private apps did. The first
   * listener registers with the client, the last one to leave takes the registration off where the
   * client lets it. The client
   * tells once as it registers; `registered` is called when this call made a new registration,
   * and never for a registration the client kept from before.
   */
  subscribe(listener: () => void, registered?: () => void): () => void;
  /**
   * Tells each time the client announces that the user unlocked an achievement, as it does in a
   * running game; read the app's achievements again to see which. From 0.8.0 on the listener is
   * given the app running then, left out when the client lists none or several. That id comes from
   * the list of running apps, not from the notice, so the achievement may be another app's, as
   * when the notice comes late. The first listener registers with the client, the last one to
   * leave takes the registration off.
   * @since 0.7.0
   */
  subscribeUnlocks(listener: (appId?: number) => void): () => void;
  /** What the client offers now. */
  report(): AppStoreReport;
}

/**
 * What the reader of the apps the client knows is made over.
 * @category App store
 */
export interface AppStoreDeps {
  /** The object the client keeps its app store and scripting object on. */
  readonly global: object;
  /** The store features an overview that keeps no list of them is asked for, one at a time. */
  readonly storeCategories?: readonly number[];
}

const STORE = "appStore";
const LISTED = "m_mapApps";
const LOOKUP = "GetAppOverviewByAppID";
const TAG_NAME = "GetLocalizationForStoreTag";
const SCRIPTING = "SteamClient";
const APPS = "Apps";
const NOTICE = "RegisterForAppOverviewChanges";
const ACHIEVEMENTS = "GetMyAchievementsForApp";
// The client's result of an answer that went well.
const DONE = 1;
// The client's app type of a Steam game, and the store's feature id of achievements.
const GAME = 1;
const HAS_ACHIEVEMENTS = 22;
const SESSIONS = "GameSessions";
const UNLOCK_NOTICE = "RegisterForAchievementNotification";
const PRIVATE = "BIsAppPrivate";
const PRIVATE_LIST = "m_privateAppsObserver";
// The client has kept whether its cloud holds the app's saves under each of these names.
const CLOUD = ["bCloudAvailable", "cloud_available", "b_cloud_available"];

const NUMBERS = {
  type: "app_type",
  minutesPlayed: "minutes_playtime_forever",
  minutesPlayedTwoWeeks: "minutes_playtime_last_two_weeks",
  lastPlayed: "rt_last_time_played",
  lastPlayedHere: "rt_last_time_locally_played",
  purchased: "rt_purchased_time",
  recentActivity: "rt_recent_activity_time",
  originalRelease: "rt_original_release_date",
  steamRelease: "rt_steam_release_date",
  metacriticScore: "metacritic_score",
  reviewPercentage: "review_percentage",
  deckCompatibility: "steam_deck_compat_category",
  steamOsCompatibility: "steam_os_compat_category",
  compatibilityPacked: "steam_hw_compat_category_packed",
  controllerSupport: "xbox_controller_support",
  displayStatus: "display_status",
  statusPercentage: "status_percentage",
  customImages: "custom_images_found",
  customImagesTime: "rt_custom_image_mtime",
  storeArtTime: "rt_store_asset_mtime",
} as const;

const TEXTS = {
  name: "display_name",
  sortAs: "sort_as",
  iconHash: "icon_hash",
  capsuleFile: "library_capsule_filename",
} as const;

const COPY_NUMBERS = {
  displayStatus: "display_status",
  statusPercentage: "status_percentage",
  bytesToDownload: "bytes_to_download",
  bytesToStage: "bytes_to_stage",
} as const;

const COPY_FLAGS = {
  installed: "installed",
  availableHere: "is_available_on_current_platform",
  invalidOsType: "is_invalid_os_type",
} as const;

const readAll = <T>(
  raw: unknown,
  names: Readonly<Record<string, string>>,
  read: (v: unknown) => T,
) =>
  Object.fromEntries(
    Object.entries(names).map(([field, name]) => [field, read(memberOf(raw, name))]),
  );

const versionOf = (value: unknown) => textOf(value) ?? numberOf(value)?.toString();

function sizeOf(value: unknown): number | undefined {
  const size = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return numberOf(size);
}

function numbersIn(value: unknown): readonly number[] | undefined {
  const list = wholeListOf(value);
  return list && Object.freeze(list.flatMap((item) => numberOf(item) ?? []));
}

function copyOf(raw: unknown): AppCopy {
  const id = memberOf(raw, "clientid");
  return held({
    clientId: typeof id === "string" || typeof id === "number" ? String(id) : undefined,
    ...readAll(raw, COPY_NUMBERS, numberOf),
    ...readAll(raw, COPY_FLAGS, flagOf),
  });
}

function copiesOf(raw: unknown, name: string): readonly AppCopy[] | undefined {
  const list = memberOf(raw, name);
  return list === undefined ? undefined : Object.freeze(itemsOf(list).map(copyOf));
}

// The client's id for this device among an app's copies.
const HERE = "0";

const installedHereOf = (copies: readonly AppCopy[] | undefined) =>
  copies?.some((copy) => copy.clientId === HERE && copy.installed === true);

function categoriesOf(raw: unknown, asked: readonly number[]): readonly number[] | undefined {
  const listed = memberOf(raw, "m_setStoreCategories");
  if (listed !== undefined) return numbersIn(listed);
  const has = memberOf(raw, "BHasStoreCategory");
  if (asked.length === 0 || typeof has !== "function") return undefined;
  // One answer the overview cannot give leaves every category unknown, not absent.
  try {
    return Object.freeze(asked.filter((id) => has.call(raw, id) === true));
  } catch {
    return undefined;
  }
}

const cloudOf = (raw: unknown) =>
  CLOUD.map((name) => flagOf(memberOf(raw, name))).find((flag) => flag !== undefined);

type FieldReader<F extends AppOverviewField> = (
  raw: unknown,
  storeCategories: readonly number[],
) => AppOverview[F];

const readersOf = <N extends Readonly<Record<string, string>>, T>(
  names: N,
  read: (value: unknown) => T,
) =>
  Object.fromEntries(
    Object.entries(names).map(([field, name]) => [
      field,
      (raw: unknown) => read(memberOf(raw, name)),
    ]),
  ) as { readonly [F in keyof N]: (raw: unknown) => T };

const copiesHere = (raw: unknown) => copiesOf(raw, "per_client_data");

const READERS: { readonly [F in AppOverviewField]-?: FieldReader<F> } = {
  appId: (raw) => idOf(memberOf(raw, "appid")) as number,
  ...readersOf(TEXTS, textOf),
  ...readersOf(NUMBERS, numberOf),
  visible: (raw) => flagOf(memberOf(raw, "visible_in_game_list")),
  installed: (raw) => flagOf(memberOf(raw, "installed")),
  installedHere: (raw) => installedHereOf(copiesHere(raw)),
  sizeOnDisk: (raw) => sizeOf(memberOf(raw, "size_on_disk")),
  cloudAvailable: cloudOf,
  borrowed: (raw) => flagOf(callOf(raw, "BIsBorrowed")),
  cacheVersion: (raw) => versionOf(memberOf(raw, "local_cache_version")),
  storeCategories: categoriesOf,
  storeTags: (raw) => numbersIn(callOf(raw, "GetStoreTags")),
  contentDescriptors: (raw) => numbersIn(memberOf(raw, "m_setContentDescriptors")),
  copies: copiesHere,
  remoteCopies: (raw) => copiesOf(raw, "remote_per_client_data"),
};

const ALL_FIELDS = Object.keys(READERS) as AppOverviewField[];

/**
 * An overview of the client's as an `AppOverview`, with every field or the ones given; undefined
 * for one with no app id.
 * @category App store
 */
export function appOverviewOf(
  raw: unknown,
  storeCategories: readonly number[] = [],
  fields: readonly AppOverviewField[] = ALL_FIELDS,
): AppOverview | undefined {
  const appId = idOf(memberOf(raw, "appid"));
  if (appId === undefined) return undefined;
  const read = fields
    .filter((field) => Object.hasOwn(READERS, field))
    .map((field) => [field, READERS[field](raw, storeCategories)]);
  return held({ appId, ...Object.fromEntries(read) });
}

// A whole number of seconds above zero, as the client gives an unlock time; zero means locked.
function secondsOf(value: unknown): number | undefined {
  const seconds = numberOf(value);
  return seconds !== undefined && Number.isInteger(seconds) && seconds > 0 ? seconds : undefined;
}

function percentOf(value: unknown): number | undefined {
  const percent = numberOf(value);
  return percent !== undefined && percent >= 0 && percent <= 100 ? percent : undefined;
}

// Progress counts only where it has room to move.
function progressOf(one: unknown): AppAchievementProgress | undefined {
  const min = numberOf(memberOf(one, "flMinProgress"));
  const max = numberOf(memberOf(one, "flMaxProgress"));
  const current = numberOf(memberOf(one, "flCurrentProgress"));
  if (min === undefined || max === undefined || current === undefined || max <= min)
    return undefined;
  return Object.freeze({ current, min, max });
}

const achievementOf = (one: unknown, shares: boolean): AppAchievement =>
  held({
    achieved: memberOf(one, "bAchieved") === true,
    id: textOf(memberOf(one, "strID")),
    name: textOf(memberOf(one, "strName")),
    description: textOf(memberOf(one, "strDescription")),
    image: textOf(memberOf(one, "strImage")),
    hidden: flagOf(memberOf(one, "bHidden")),
    unlockedAt: secondsOf(memberOf(one, "rtUnlocked")),
    globalPercent: shares ? percentOf(memberOf(one, "flAchieved")) : undefined,
    progress: progressOf(one),
  });

/**
 * The achievements in the client's answer for one app.
 * @category App store
 */
export function achievementsOf(answer: unknown): readonly AppAchievement[] | undefined {
  const list = memberOf(memberOf(answer, "data"), "rgAchievements");
  if (list === undefined) return undefined;
  const items = itemsOf(list).filter((one) => textOf(memberOf(one, "strID")) !== undefined);
  const shares = items.some((one) => numberOf(memberOf(one, "flAchieved")) !== 0);
  return Object.freeze(items.map((one) => achievementOf(one, shares)));
}

const tagNameOf = (store: unknown, tag: number) => textOf(callOf(store, TAG_NAME, tag));

function libraryTags(store: unknown): LibraryTags | undefined {
  return libraryTagsOf(itemsOf(memberOf(store, LISTED)), (tag) => tagNameOf(store, tag));
}

const appsOf = (global: object) => memberOf(memberOf(global, SCRIPTING), APPS);
const sessionsOf = (global: object) => memberOf(memberOf(global, SCRIPTING), SESSIONS);

const askedOf = async (global: object, appId: number): Promise<unknown> =>
  idOf(appId) === undefined
    ? undefined
    : answerOf(() => callOf(appsOf(global), ACHIEVEMENTS, String(appId)));

const NONE: AppAchievementsRead = Object.freeze({ state: "none" });
const UNREAD: AppAchievementsRead = Object.freeze({ state: "unread" });

// Whether the client's answer is a good one with an empty list, rather than one without a list.
function isEmpty(answer: unknown): boolean {
  const list = wholeListOf(memberOf(memberOf(answer, "data"), "rgAchievements"));
  return memberOf(answer, "result") === DONE && list?.length === 0;
}

// Whether the store's features of a Steam game, as the client keeps them, name no achievements. An
// empty list of them says nothing, nor does one with a member that cannot be read. Some games that
// have achievements lack the feature, so this alone never tells that a game has none.
function lacksAchievements(raw: unknown): boolean {
  const features = wholeListOf(memberOf(raw, "m_setStoreCategories")) ?? [];
  if (features.length === 0 || memberOf(raw, NUMBERS.type) !== GAME) return false;
  return features.every((id) => numberOf(id) !== undefined && id !== HAS_ACHIEVEMENTS);
}

async function achievementsRead(global: object, appId: number): Promise<AppAchievementsRead> {
  const answer = await askedOf(global, appId);
  const list = achievementsOf(answer);
  if (list?.length) return Object.freeze({ state: "read", achievements: list });
  if (!isEmpty(answer)) return UNREAD;
  return lacksAchievements(callOf(memberOf(global, STORE), LOOKUP, appId)) ? NONE : UNREAD;
}

// The account's list of private apps as the client got it; undefined until it did, while the
// client's own lookup says no of every app. A list that only stands for the one still to come, or
// that holds anything but ids, tells nothing.
function privateListOf(store: unknown): readonly number[] | undefined {
  const answer = callOf(memberOf(store, PRIVATE_LIST), "getCurrentResult");
  if (memberOf(answer, "isPlaceholderData") === true) return undefined;
  const list = listIn(memberOf(answer, "data"));
  return list?.every((one): one is number => idOf(one) !== undefined) ? list : undefined;
}

// Private when either the list or the lookup says so: one may be ahead of the other.
function isPrivate(store: unknown, appId: number): boolean | undefined {
  const list = privateListOf(store);
  const answer = flagOf(callOf(store, PRIVATE, appId));
  if (idOf(appId) === undefined || list === undefined || answer === undefined) return undefined;
  return answer || list.includes(appId);
}

// The list tells only an object the client itself listens to already: the first listener of one
// would make it ask for the list.
function followPrivate(store: unknown, tell: () => void): Registration[] {
  const list = memberOf(store, PRIVATE_LIST);
  if (callOf(list, "hasListeners") !== true) return [];
  let last = privateListOf(store)?.join();
  return madeOf(
    listenWith(list, "subscribe", () => {
      const now = privateListOf(store)?.join();
      if (now === last) return;
      last = now;
      tell();
    }),
  );
}

/**
 * The reader of the apps the client knows, over the object given rather than the global one.
 * @category App store
 */
export function appStoreOver(deps: AppStoreDeps): AppStore {
  const { global, storeCategories = [] } = deps;
  const store = () => memberOf(global, STORE);
  const privacy = noticesOver<void>((tell) => followPrivate(store(), () => tell()));
  // The client may make its store, or follow the list, after the first listener came.
  const heard = (tell: () => void) => () => {
    privacy.retry();
    tell();
  };
  const notices = noticesOver<void>((tell) =>
    madeOf(registerWith(appsOf(global), NOTICE, heard(tell))),
  );
  const unlocks = noticesOver<number | undefined>((tell) =>
    madeOf(registerWith(sessionsOf(global), UNLOCK_NOTICE, () => tell(runningAlone(global)))),
  );
  // Anything but a list, as the index a list's own calls hand over, asks for every field.
  const read = (raw: unknown, fields: unknown) =>
    appOverviewOf(raw, storeCategories, Array.isArray(fields) ? fields : undefined);
  return {
    overview: (appId: number, fields?: unknown) =>
      idOf(appId) === undefined ? undefined : read(callOf(store(), LOOKUP, appId), fields),
    overviews: (fields?: unknown) =>
      Object.freeze(itemsOf(memberOf(store(), LISTED)).flatMap((raw) => read(raw, fields) ?? [])),
    tagName: (tag) => (numberOf(tag) === undefined ? undefined : tagNameOf(store(), tag)),
    libraryTags: () => libraryTags(store()),
    achievements: async (appId) => achievementsOf(await askedOf(global, appId)),
    achievementsRead: (appId) => achievementsRead(global, appId),
    isPrivate: (appId) => isPrivate(store(), appId),
    subscribe: (listener, registered) => {
      const leave = notices.subscribe(listener, registered);
      const leavePrivacy = privacy.subscribe(listener);
      return () => {
        leave();
        leavePrivacy();
      };
    },
    subscribeUnlocks: (listener) => unlocks.subscribe((appId) => listener(appId)),
    report: () => ({
      store: memberOf(global, STORE) !== undefined,
      listed: itemsOf(memberOf(store(), LISTED)).length,
      lookup: offers(store(), LOOKUP),
      tagNames: offers(store(), TAG_NAME),
      notices: offers(appsOf(global), NOTICE),
      achievements: offers(appsOf(global), ACHIEVEMENTS),
      privateApps: offers(store(), PRIVATE) && privateListOf(store()) !== undefined,
      unlockNotice: offers(sessionsOf(global), UNLOCK_NOTICE),
    }),
  };
}
