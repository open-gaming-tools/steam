import { type AccountStore, accountStoreOver } from "./account-store";
import { type AppArtReader, appArtOver } from "./app-art";
import { type AppDetailsStore, appDetailsOver } from "./app-details";
import { type AppFront, appFrontOver } from "./app-front";
import { type AppLanguages, appLanguagesOver } from "./app-languages";
import { type AppLifecycle, type LifecycleNotice, lifecycleOver } from "./app-lifecycle";
import { type AppStore, appStoreOver } from "./app-store";
import { type Battery, batteryOver } from "./battery";
import { type ClientAddresses, clientAddressesOver } from "./client-addresses";
import { type ClientClasses, classesOver } from "./client-classes";
import { type ClientLocale, clientLocaleOver, platformTimeZone } from "./client-locale";
import { type ClientLookReader, lookOver } from "./client-look";
import { type ClientMounts, clientMountsOver } from "./client-mounts";
import { type ClientPages, type ClientPagesDeps, clientPagesOver } from "./client-pages";
import { type ClientPlaces, placesOver } from "./client-places";
import { type ClientReact, clientReactOver } from "./client-react";
import { documentIn } from "./client-router";
import { type ClientScreens, clientScreensOver } from "./client-screens";
import { type ClientSettings, settingsOver } from "./client-settings";
import { type ClientTexts, clientTextsOver } from "./client-texts";
import { type ClientUi, type PluginRoot, readerOver } from "./client-ui";
import {
  COLLECTION_EDITOR_BUILDS,
  type CollectionEditor,
  collectionEditorOver,
  DYNAMIC_COLLECTION_BUILDS,
} from "./collection-editor";
import { type CollectionStore, collectionStoreOver } from "./collection-store";
import { type CompatibilityMark, compatibilityMarkOver } from "./compatibility-mark";
import { type Controllers, controllersOver } from "./controllers";
import { type DownloadQueue, downloadQueueOver } from "./download-queue";
import { type FriendStore, friendStoreOver } from "./friend-store";
import type { OwnElement } from "./game-menu";
import { type GameMenuNotice, gameMenuNoticeOver } from "./game-menu-notice";
import { type GameMenuOpener, gameMenuOpenerOver } from "./game-menu-opener";
import { type HomeSections, homeSectionsOver } from "./home-sections";
import { type InstallFolders, installFoldersOver } from "./install-folders";
import { type MainWindow, focusAppRoot, mainWindowOver } from "./main-window";
import { type NativeFocus, nativeFocusOver } from "./native-focus";
import {
  type CurrentPlayers,
  type CurrentPlayersFetch,
  currentPlayersOver,
} from "./current-players";
import { type NativeToasts, nativeToastsOver } from "./native-toasts";
import { type NativeToaster, nativeToasterOver } from "./native-toaster";
import { type OnScreenKeyboard, onScreenKeyboardOver } from "./on-screen-keyboard";
import { type QuickAccessSections, sectionsOver } from "./quick-access-sections";
import { type QuickAccessSides, followMenu, sidesOver } from "./quick-access-sides";
import { type QuickAccessFold, foldOver } from "./quick-access-fold";
import { type QuickAccessSpace, followSpace, spaceOver } from "./quick-access-space";
import { type QuickAccessTab, followDocument, quickAccessTabOver } from "./quick-access-tab";
import { type ReducedMotion, reducedMotionOver } from "./reduced-motion";
import { type RoamingKeys, namedRoamingKeysOver, roamingKeysOver } from "./roaming-keys";
import { type RoamingStorage, roamingStorageOver } from "./roaming-storage";
import { type ScheduledUpdates, scheduledUpdatesOver } from "./scheduled-updates";
import { contextScope, globalObject, timerAfter } from "./scope";
import { type Screenshots, screenshotsOver } from "./screenshots";
import { type SideMenus, sideMenusOver } from "./side-menus";
import { type StoreLanguages, storeLanguagesOver } from "./store-languages";
import { usingUpPageStray } from "./stray-press";
import { type SystemInfoReader, systemInfoOver } from "./system-info";
import { type ThemePresence, themePresenceOver } from "./theme-presence";
import type { NativeToasterClasses } from "./toast-drawing";
import { TOAST_OPENING, toastWindowOf } from "./toast-window";
import { rootContainersOf } from "./tree";
import { type Wishlist, type WishlistFetch, wishlistOver } from "./wishlist";

export type { AppLanguages, AppLanguagesReport } from "./app-languages";
export type { LanguageSupport } from "./game-languages";
export type {
  KnownStoreLanguages,
  StoreLanguages,
  StoreLanguagesReport,
  StoreLanguagesRequestOptions,
  StoreLanguageSupport,
  StoreLanguageTable,
} from "./store-languages";
export type { ClientBuildSource } from "./build";
export type {
  AbsentReason,
  ClientUi,
  ClientUiMap,
  ClientUiReport,
  MemberReport,
  PluginRoot,
} from "./client-ui";
export type { ClientButton, ClientComponent, ClientOption, MemberProps } from "./member-types";
export type {
  CompatibilityMark,
  CompatibilityMarkProps,
  CompatibilityMarkReason,
  CompatibilityMarkReport,
} from "./compatibility-mark";
export type { ButtonCodes, ButtonName } from "./button-codes";
export type {
  ClientPlaces,
  ClientPlacesReport,
  GameMenu,
  PlaceName,
  PlaceReason,
  PlaceReport,
  QuickAccessBox,
  QuickAccessMeasure,
} from "./client-places";
export type {
  QuickAccessAnchor,
  QuickAccessAnchorPoint,
  QuickAccessContext,
  QuickAccessNavigation,
  QuickAccessTabMiss,
  QuickAccessTabName,
  QuickAccessTabRows,
  QuickAccessTabs,
} from "./quick-access-tabs";
export type {
  QuickAccessSectionMiss,
  QuickAccessSectionOptions,
  QuickAccessSections,
} from "./quick-access-sections";
export type {
  QuickAccessSide,
  QuickAccessSideArea,
  QuickAccessSideChange,
  QuickAccessSideState,
  QuickAccessSides,
} from "./quick-access-sides";
export type {
  QuickAccessTab,
  QuickAccessTabContent,
  QuickAccessTabState,
} from "./quick-access-tab";
export type {
  QuickAccessFold,
  QuickAccessFolding,
  QuickAccessFoldRefusal,
} from "./quick-access-fold";
export type {
  QuickAccessArea,
  QuickAccessSpace,
  QuickAccessSpaceState,
  SpaceOpening,
  SpaceRefusal,
} from "./quick-access-space";
export type { MenuList, OwnElement } from "./game-menu";
export type { GameMenuNotice, GameMenuNoticeReport } from "./game-menu-notice";
export type {
  GameMenuCheck,
  GameMenuMiss,
  GameMenuOpener,
  GameMenuOpening,
  GameMenuRefusal,
} from "./game-menu-opener";
export type { HomeBlocks, HomePlace } from "./home-column";
export type { HomeCardSize, HomeCardSizes } from "./home-cards";
export type {
  HomeBlockState,
  HomeSectionMiss,
  HomeSectionOptions,
  HomeSections,
} from "./home-sections";
export type {
  AppLifecycle,
  AppLifecycleEvent,
  AppLifecycleKind,
  AppLifecycleReport,
  LifecycleNotice,
  RunningApp,
} from "./app-lifecycle";
export type {
  AppFront,
  AppFrontAnswer,
  AppFrontCheck,
  AppFrontMiss,
  AppFrontRefusal,
} from "./app-front";
export type { AppLaunch, AppLaunchRefusal } from "./app-launch";
export type {
  AppAchievement,
  AppAchievementProgress,
  AppAchievementsRead,
  AppCopy,
  AppOverview,
  AppOverviewField,
  AppStore,
  AppStoreReport,
} from "./app-store";
export type { LibraryTag, LibraryTags } from "./library-tags";
export type {
  CurrentPlayers,
  CurrentPlayersAnswer,
  CurrentPlayersFetch,
  CurrentPlayersRead,
  CurrentPlayersReadOptions,
  CurrentPlayersRefusal,
  CurrentPlayersReport,
} from "./current-players";
export type {
  AccountStore,
  AccountStoreReport,
  KnownAccount,
  SignedInUser,
} from "./account-store";
export type { Battery, BatteryReport, BatteryStateReport } from "./battery";
export type {
  CollectionChange,
  CollectionEditor,
  CollectionEditorReport,
  CollectionRefusal,
} from "./collection-editor";
export type {
  CollectionChoice,
  CollectionFeature,
  CollectionFilter,
  CollectionState,
} from "./collection-filter";
export type {
  Collection,
  CollectionStore,
  CollectionStoreReport,
} from "./collection-store";
export type {
  AppAssets,
  AppDescriptions,
  AppDetails,
  AppDetailsReport,
  AppDetailsStore,
} from "./app-details";
export { APP_ART_ORIGINS, type AppArt, type AppArtReader, type ArtKind } from "./app-art";
export type {
  DownloadItem,
  DownloadProgress,
  DownloadQueue,
  DownloadQueueReport,
} from "./download-queue";
export type { ScheduledUpdates } from "./scheduled-updates";
export type { InstallFolder, InstallFolders, InstallFoldersReport } from "./install-folders";
export type {
  Wishlist,
  WishlistAnswer,
  WishlistFetch,
  WishlistItem,
  WishlistRead,
  WishlistReadOptions,
  WishlistRefusal,
  WishlistReport,
} from "./wishlist";
export type {
  Friend,
  FriendGroup,
  FriendStore,
  FriendStoreReport,
  PersonaState,
} from "./friend-store";
export type {
  QuickAccessOpening,
  QuickAccessOpeningRefusal,
  SideMenu,
  SideMenus,
  SideMenusReport,
} from "./side-menus";
export type {
  NativeToast,
  NativeToastOutcome,
  NativeToastRefusal,
  NativeToastSend,
  NativeToasts,
  NativeToastsReport,
  ToastDraw,
  ToastFrame,
} from "./native-toasts";
export type {
  NativeToaster,
  NativeToasterClicks,
  NativeToasterInput,
  NativeToasterOutcome,
  NativeToasterRefusal,
  NativeToasterReport,
  NativeToasterSend,
  NativeToasterTicket,
} from "./native-toaster";
export type { NativeToasterClasses, NativeToasterLook } from "./toast-drawing";
export type {
  KeyboardInput,
  KeyboardOpening,
  KeyboardRefusal,
  OnScreenKeyboard,
  OnScreenKeyboardReport,
} from "./on-screen-keyboard";
export type { Screenshot, Screenshots, ScreenshotsReport } from "./screenshots";
export type { ClientTexts, ClientTextsReport } from "./client-texts";
export type { ClientLocale, ClientLocaleReport, TimeFormat } from "./client-locale";
export type { ReducedMotion, ReducedMotionReport } from "./reduced-motion";
export type { ClientAddresses, ClientAddressesReport } from "./client-addresses";
export type { SystemInfo, SystemInfoReader, SystemInfoReport } from "./system-info";
export type { ControllerCounts, Controllers, ControllersReport } from "./controllers";
export type {
  MainWindow,
  MainWindowReport,
  WindowMove,
  WindowMoveRefusal,
} from "./main-window";
export {
  CLIENT_SCREEN_PAGES,
  type ClientScreen,
  type ClientScreenName,
  type ClientScreens,
  type ClientScreensReport,
} from "./client-screens";
export type {
  NativeFocus,
  NativeFocusMove,
  NativeFocusMoveOptions,
  NativeFocusRefusal,
  NativeFocusReport,
} from "./native-focus";
export type {
  ClientReact,
  ClientReactDom,
  ClientReactMiss,
  ClientReactReport,
  ClientRoot,
} from "./client-react";
export type {
  ClassGroupMiss,
  ClassGroupName,
  ClassGroupSource,
  ClientClasses,
  ClientClassesReport,
} from "./client-classes";
export type {
  ClientButtonLook,
  ClientFocusLook,
  ClientFocusRingLook,
  ClientLook,
  ClientLookReader,
  ClientNewBadgeLook,
  ClientToggleLook,
} from "./client-look";
export type { ThemePresence, ThemePresenceReport } from "./theme-presence";
export {
  type RoamingKeys,
  type RoamingKeysError,
  type RoamingKeysRefusal,
  type RoamingKeysReport,
  isClientRoamingKey,
} from "./roaming-keys";
export type { RoamingStorage, RoamingStorageReport } from "./roaming-storage";
export type {
  ClientPage,
  ClientPageState,
  ClientPages,
  ClientPagesReport,
  ClientPageFrame,
} from "./client-pages";
export type {
  ClientMount,
  ClientMountState,
  ClientMounts,
  ClientMountsReport,
} from "./client-mounts";
export type {
  ClientSettings,
  ClientSettingsReport,
  IdleTimeouts,
  PowerSource,
  SettingsRefusal,
  SettingsWrite,
} from "./client-settings";

/** What `createClientUi` takes. */
export interface ClientUiOptions {
  /**
   * The React you draw with. It has to be the client's own, the one the client's plugins draw with:
   * with any other copy the map stays empty.
   */
  readonly react: unknown;
  /**
   * Tells the element your drawing hangs from, so your own components are never taken for the
   * client's. Without it every element counts as the client's.
   */
  readonly pluginRoot?: PluginRoot;
  /** The document of the client's shared context; the global one by default. */
  readonly document?: Document;
  /** A clock in milliseconds; `performance.now` by default. */
  readonly now?: () => number;
  /** Calls a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
}

/**
 * Makes a reader of the client's own UI components. Nothing is read until you call
 * {@link ClientUi.read}; then draw each member found in {@link ClientUi.map}, or your own piece
 * where it is absent.
 *
 * @example
 * ```tsx
 * const client = createClientUi({
 *   react: React,
 *   pluginRoot: (element) => element.hasAttribute("data-my-plugin"),
 * });
 * await client.read();
 * const Row = client.map.controls?.ToggleRow;
 * return Row ? <Row label="Enabled" checked={on} onChange={toggle} /> : <MyToggle />;
 * ```
 */
export function createClientUi(options: ClientUiOptions): ClientUi {
  return readerOver({
    react: options.react,
    scope: contextScope(options),
    pluginRoot: options.pluginRoot,
  });
}

/** What `createClientPlaces` takes; every option may be left out. */
export interface ClientPlacesOptions {
  /** The document of the client's shared context; the global one by default. */
  readonly document?: Document;
  /** A clock in milliseconds; `performance.now` by default. */
  readonly now?: () => number;
  /** Calls a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
  /** Tells the element your drawing hangs from, so nothing you draw is taken for the client's. */
  readonly pluginRoot?: PluginRoot;
  /** Tells the elements you put in a game menu's list yourself, so they are not counted. */
  readonly ownElement?: OwnElement;
}

/**
 * Makes a reader of where the client holds the Quick Access panel's window and its own tabs, and
 * the parts of its game menu. Nothing is read until you call {@link ClientPlaces.read}.
 */
export function createClientPlaces(options: ClientPlacesOptions = {}): ClientPlaces {
  return placesOver({
    scope: contextScope(options),
    pluginRoot: options.pluginRoot,
    ownElement: options.ownElement,
  });
}

/** What `createAppLifecycle` takes; every option may be left out. */
export interface AppLifecycleOptions {
  /** The object the client keeps its scripting object on; the global one by default. */
  readonly global?: object;
  /** The wall clock in milliseconds; `Date.now` by default. */
  readonly wall?: () => number;
  /** A clock in milliseconds that stops while the device sleeps; `performance.now` by default. */
  readonly now?: () => number;
  /** Calls a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
  /**
   * The notices the lifecycle registers for, all four by default. Leave `activity` out when you
   * have no use for `active` and `idle`: the client keeps one listener for the user's activity,
   * and a lifecycle without it never takes that listener from whoever holds it.
   * @since 0.2.0
   */
  readonly notices?: readonly LifecycleNotice[];
}

/**
 * Makes a reader of the apps' lifecycle: their starts and stops, the system's sleeps and wakes and
 * the user's activity. Nothing registers with the client until the first listener subscribes,
 * through {@link AppLifecycle.subscribe}.
 *
 * @example
 * ```ts
 * const lifecycle = createAppLifecycle({ notices: ["lifetime", "suspend", "resume"] });
 * const stop = lifecycle.subscribe((event) => {
 *   if (event.kind === "app.start") console.log(event.appId, event.name);
 * });
 * stop();
 * ```
 */
export function createAppLifecycle(options: AppLifecycleOptions = {}): AppLifecycle {
  return lifecycleOver({
    global: options.global ?? globalObject(),
    scope: contextScope(options),
    wall: options.wall ?? (() => Date.now()),
    notices: options.notices,
  });
}

/**
 * What `createAppFront` takes; every option may be left out.
 * @since 0.8.0
 */
export interface AppFrontOptions extends ClientStoreOptions {
  /**
   * Whether the device is in SteamOS's game mode, and not in VR, asked each time. The package does
   * not tell it by itself: left out, nothing is offered.
   */
  readonly isGameMode?: () => boolean;
}

/**
 * Makes what brings a running app back to the front of SteamOS's game mode, as the client's resume
 * button does. For one app running at a time, of the store's and with one overlay window at most.
 *
 * @example
 * ```ts
 * const front = createAppFront({ isGameMode: () => true }); // you know where your code runs
 * front.check(620); // { ok: true }, or why it cannot be brought
 * await front.bring(620); // { ok: true } once it is in front
 * ```
 * @since 0.8.0
 */
export function createAppFront(options: AppFrontOptions = {}): AppFront {
  const { isGameMode = () => false } = options;
  return appFrontOver({
    global: options.global ?? globalObject(),
    scope: contextScope({}),
    isGameMode,
  });
}

/** What `createClientSettings` takes; every option may be left out. */
export interface ClientSettingsOptions {
  /**
   * The object the client keeps its settings store, scripting object and gamepad navigation on; the
   * global one by default.
   */
  readonly global?: object;
}

/**
 * Makes a reader of the client's idle timeouts: how long the client waits without input before its
 * own screensaver shows and before it suspends the device, plugged in and on battery. It also
 * tells whether the screensaver shows now. Nothing is read until you ask, and nothing is written
 * but what you send.
 *
 * @example
 * ```ts
 * const settings = createClientSettings();
 * const before = settings.screensaverTimeouts(); // { onPower: 300, onBattery: 120 }
 * const sent = settings.setScreensaverTimeouts({ onPower: 0, onBattery: 0 });
 * if (!sent.ok) console.log(sent.reason);
 * ```
 * @since 0.3.0
 */
export function createClientSettings(options: ClientSettingsOptions = {}): ClientSettings {
  return settingsOver({ global: options.global ?? globalObject() });
}

/**
 * What the readers of the client's stores and state take; every option may be left out.
 * @since 0.4.0
 */
export interface ClientStoreOptions {
  /** The object the client keeps its stores and scripting object on; the global one by default. */
  readonly global?: object;
}

/**
 * What `createAppStore` takes; every option may be left out.
 * @since 0.4.0
 */
export interface AppStoreOptions extends ClientStoreOptions {
  /**
   * The store features to ask an overview that keeps no list of them, one at a time; without
   * them such an overview gives no `storeCategories`.
   */
  readonly storeCategories?: readonly number[];
}

/**
 * Makes a reader of the apps the client knows: each app's overview, the names of the store's tags,
 * the tags the library carries, the signed-in user's achievements in an app and the notice of an
 * overview changing. Each ask reads the client anew and answers a frozen copy.
 *
 * @example
 * ```ts
 * const apps = createAppStore();
 * apps.overview(620)?.name; // "Portal 2"
 * const stop = apps.subscribe(() => console.log("an overview changed"));
 * stop();
 * ```
 * @since 0.4.0
 */
export function createAppStore(options: AppStoreOptions = {}): AppStore {
  return appStoreOver({
    global: options.global ?? globalObject(),
    storeCategories: options.storeCategories,
  });
}

/**
 * Makes a reader of the signed-in account, its SteamID64 and country, and of the accounts the
 * client keeps on this device, read anew at each ask.
 *
 * @example
 * ```ts
 * const account = createAccountStore();
 * account.user()?.steamId; // "76561198000000000"
 * account.accounts(); // [{ steamId: "76561198000000000", personaName: "Ana" }]
 * const stop = account.subscribe(() => account.accounts());
 * ```
 * @since 0.4.0
 */
export function createAccountStore(options: ClientStoreOptions = {}): AccountStore {
  return accountStoreOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the battery, from the client's notice of each change. Nothing registers with
 * the client until the first listener subscribes.
 *
 * @example
 * ```ts
 * const battery = createBattery();
 * const stop = battery.subscribe((report) => console.log(report.level));
 * battery.last(); // { hasBattery: true, state: 1, power: 1, level: 0.82 }
 * ```
 * @since 0.4.0
 */
export function createBattery(options: ClientStoreOptions = {}): Battery {
  return batteryOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the user's collections: the ones the user keeps and the one of the apps
 * installed here, with the apps each holds, and whether the user hid an app. Each ask reads the
 * client anew; nothing listens to the client until the first listener subscribes.
 *
 * @example
 * ```ts
 * const collections = createCollectionStore();
 * if (collections.ready()) collections.collections().map((one) => one.name);
 * const stop = collections.subscribe(() => console.log("the collections changed"));
 * stop();
 * ```
 * @since 0.4.0
 */
export function createCollectionStore(options: ClientStoreOptions = {}): CollectionStore {
  return collectionStoreOver({ global: options.global ?? globalObject() });
}

/**
 * Makes an editor of the static collections the user made: it makes one, renames it, puts apps in,
 * takes them out and deletes it, each only when asked; and it makes dynamic ones. The client syncs
 * collections with the account, so a change reaches every device of the user's: ask the user before
 * each. On a client build the package has no record of, every change answers `unconfirmed-build`.
 *
 * @example
 * ```ts
 * const editor = createCollectionEditor();
 * const made = await editor.create("Rainy days", [620, 400]);
 * if (made.ok) await editor.remove(made.id, [400]);
 * else console.log(made.reason); // "name-taken", "unconfirmed-build", …
 * ```
 * @since 0.7.0
 */
export function createCollectionEditor(options: ClientStoreOptions = {}): CollectionEditor {
  const { userAgent, now } = contextScope();
  return collectionEditorOver({
    global: options.global ?? globalObject(),
    userAgent,
    builds: COLLECTION_EDITOR_BUILDS,
    dynamicBuilds: DYNAMIC_COLLECTION_BUILDS,
    now,
    after: timerAfter,
  });
}

/**
 * Makes a reader of the details and descriptions the client has loaded for an app, and the asks
 * that make it load them.
 *
 * @example
 * ```ts
 * const details = createAppDetailsStore();
 * await details.requestDetails(620);
 * details.details(620)?.developer; // "Valve"
 * ```
 * @since 0.4.0
 */
export function createAppDetailsStore(options: ClientStoreOptions = {}): AppDetailsStore {
  return appDetailsOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the languages the apps of the library come in, from what the client has
 * already loaded. It does not tell the interface, the audio and the subtitles apart; for that see
 * {@link createStoreLanguages}.
 *
 * @example
 * ```ts
 * const languages = createAppLanguages();
 * languages.languages(620); // ["en", "de", "fr", …]
 * languages.support(620, "pt-BR"); // "supported"
 * ```
 * @since 0.7.0
 */
export function createAppLanguages(options: ClientStoreOptions = {}): AppLanguages {
  return appLanguagesOver({ global: options.global ?? globalObject() });
}

/**
 * What `createStoreLanguages` takes; every option may be left out.
 * @since 0.7.0
 */
export interface StoreLanguagesOptions extends ClientStoreOptions {
  /**
   * What an earlier reader's `known()` gave, read back from where you kept it. Anything of another
   * form is left out.
   */
  readonly known?: unknown;
}

/**
 * Makes a reader of the languages Steam's store lists for a game, with the interface, the audio
 * and the subtitles apart. Only its `requestOverNetwork` goes to the network.
 *
 * @example
 * ```ts
 * const languages = createStoreLanguages({ known: saved });
 * if (online) await languages.requestOverNetwork([620]);
 * languages.support(620, "pt-BR").audio; // "unsupported"
 * saved = languages.known();
 * ```
 * @since 0.7.0
 */
export function createStoreLanguages(options: StoreLanguagesOptions = {}): StoreLanguages {
  return storeLanguagesOver({
    global: options.global ?? globalObject(),
    known: options.known,
    time: Date.now,
    after: timerAfter,
  });
}

/**
 * What `createAppArt` takes; every option may be left out.
 * @since 0.4.0
 */
export interface AppArtOptions extends ClientStoreOptions {
  /** Calls a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
}

/**
 * Makes a reader of where an app's art loads from, in the order the client's library tries it,
 * and of the notice that one app's art changed, told once the art's fields have settled.
 *
 * @example
 * ```ts
 * const art = createAppArt();
 * art.art(620).hero; // ["https://steamloopback.host/customimages/620_hero.png?v=…", …]
 * const stop = art.subscribe(620, () => console.log("the art of 620 changed"));
 * stop();
 * ```
 * @since 0.4.0
 */
export function createAppArt(options: AppArtOptions = {}): AppArtReader {
  const global = options.global ?? globalObject();
  const apps = appStoreOver({ global });
  const details = appDetailsOver({ global });
  return appArtOver({
    overview: apps.overview,
    assets: (appId) => details.details(appId)?.assets,
    overviewChanges: apps.subscribe,
    later: contextScope(options).later,
    after: timerAfter,
  });
}

/**
 * Makes a reader of this device's download queue.
 *
 * @example
 * ```ts
 * const queue = createDownloadQueue();
 * queue.items(); // [{ appId: 620, completed: false }]
 * ```
 * @since 0.4.0
 */
export function createDownloadQueue(options: ClientStoreOptions = {}): DownloadQueue {
  return downloadQueueOver({ global: options.global ?? globalObject() });
}

/** Makes a reader of the updates scheduled on this device. @since 0.8.0 */
export function createScheduledUpdates(options: ClientStoreOptions = {}): ScheduledUpdates {
  return scheduledUpdatesOver({ global: options.global ?? globalObject(), after: timerAfter });
}

/**
 * Makes a reader of the user's friends: who they are, how they show to others and what they play,
 * the user's own presence and the groups the user made. It only reads.
 *
 * @example
 * ```ts
 * const friends = createFriendStore();
 * friends.friends()?.filter((friend) => friend.state !== "offline").length;
 * friends.self()?.state; // "online"
 * const stop = friends.subscribe(() => console.log("a presence changed"));
 * ```
 * @since 0.4.0
 */
export function createFriendStore(options: ClientStoreOptions = {}): FriendStore {
  return friendStoreOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the screenshots kept on this device, of every app.
 *
 * @example
 * ```ts
 * const screenshots = createScreenshots();
 * const count = (await screenshots.count()) ?? 0;
 * const latest = await screenshots.range(0, Math.min(count, 10) - 1);
 * ```
 * @since 0.4.0
 */
export function createScreenshots(options: ClientStoreOptions = {}): Screenshots {
  return screenshotsOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the folders the client installs apps into: each one's drive, its free space as
 * the client last read it, how many apps it holds and which one new apps go to.
 *
 * @example
 * ```ts
 * const folders = createInstallFolders();
 * const drive = folders.defaultFolder();
 * const free = drive?.freeBytes;
 * const freeShare = free && drive.capacityBytes ? free / drive.capacityBytes : undefined;
 * const stop = folders.subscribe(() => console.log(folders.list()?.length));
 * ```
 * @since 0.7.0
 */
export function createInstallFolders(options: ClientStoreOptions = {}): InstallFolders {
  return installFoldersOver({ global: options.global ?? globalObject() });
}

/**
 * Makes an opener of the client's own screens: its downloads, friends, the screenshots on the
 * device, the storage and power sections of its settings, an app's achievements and the store.
 *
 * @example
 * ```ts
 * const screens = createClientScreens();
 * screens.screens(); // ["downloads", "friends", ..., "store"]
 * screens.open({ screen: "downloads" }); // { ok: true }
 * screens.open({ screen: "store", list: "wishlist" });
 * ```
 * @since 0.7.0
 */
export function createClientScreens(options: ClientStoreOptions = {}): ClientScreens {
  return clientScreensOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the client's own texts by their tokens, in the user's language or in the
 * client's fallback one.
 *
 * @example
 * ```ts
 * const texts = createClientTexts();
 * texts.text("#Settings_Title") ?? "Settings";
 * ```
 * @since 0.4.0
 */
export function createClientTexts(options: ClientStoreOptions = {}): ClientTexts {
  return clientTextsOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the addresses the client keeps by name for its own pages.
 *
 * @example
 * ```ts
 * const addresses = createClientAddresses();
 * addresses.address("StoreFrontPage"); // "https://store.steampowered.com/"
 * ```
 * @since 0.4.0
 */
export function createClientAddresses(options: ClientStoreOptions = {}): ClientAddresses {
  return clientAddressesOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the system and the client's versions, and of the display's changes. Nothing
 * registers with the client until the first listener subscribes.
 *
 * @example
 * ```ts
 * const system = createSystemInfo();
 * (await system.info())?.osVariantId; // "steamdeck"
 * const stop = system.subscribeDisplay(() => console.log("the display changed"));
 * stop();
 * ```
 * @since 0.4.0
 */
export function createSystemInfo(options: ClientStoreOptions = {}): SystemInfoReader {
  return systemInfoOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the controllers the client knows. Nothing registers with the client until the
 * first listener subscribes.
 *
 * @example
 * ```ts
 * const controllers = createControllers();
 * controllers.counts(); // { bound: 1, unbound: 0 }
 * const stop = controllers.subscribe(() => console.log(controllers.counts()));
 * stop();
 * ```
 * @since 0.4.0
 */
export function createControllers(options: ClientStoreOptions = {}): Controllers {
  return controllersOver({ global: options.global ?? globalObject() });
}

/**
 * Makes a reader of the client's main window: the window, the page it shows and the side menu
 * open, and the window's own moves to a page, back, and closing its side menus. Each ask reads the
 * client anew, since the client may make the window again.
 *
 * @example
 * ```ts
 * const main = createMainWindow();
 * main.path(); // "/library/home"
 * const stop = main.subscribe(() => console.log(main.path()));
 * main.closeSideMenus();
 * main.open("/library"); // { ok: true }
 * main.back();
 * stop();
 * ```
 * @since 0.4.0
 */
export function createMainWindow(options: ClientStoreOptions = {}): MainWindow {
  return mainWindowOver({ global: options.global ?? globalObject() });
}

/**
 * Makes the controller's native focus: it moves the focus to an element in any of the client's
 * documents through the navigation node the client keeps for it, tells whether an element has the
 * focus and which element has it. Only the mechanism: when and where to move the focus, a memory of
 * where it was and the scrolling are the caller's. A move answers `{ ok: true }` only when the focus
 * is then on the element; otherwise it says why (`detached`, `not-focusable`, `refused`,
 * `not-held`).
 *
 * @example
 * ```ts
 * const focus = createNativeFocus();
 * focus.focus(button); // { ok: true }
 * focus.holds(button); // true
 * focus.current(button.ownerDocument); // button
 * ```
 * @since 0.6.0
 */
export function createNativeFocus(options: ClientStoreOptions = {}): NativeFocus {
  return nativeFocusOver({ global: options.global ?? globalObject() });
}

/**
 * What `createCurrentPlayers` takes; every option may be left out.
 * @since 0.6.0
 */
export interface CurrentPlayersOptions {
  /** The function that asks Steam; the global `fetch` by default. A host whose page cannot ask
   *  Steam across origins passes one that asks from outside the page. */
  readonly fetch?: CurrentPlayersFetch;
}

/**
 * Makes a reader of how many people play an app on Steam right now, from Steam's public Web API
 * (`ISteamUserStats/GetNumberOfCurrentPlayers`, no key). Each read is one ask; it keeps nothing
 * between reads and asks nothing by itself, so how often to ask and what to keep are yours. A read
 * answers `{ ok: true, count }` or why there is no count (`bad-app`, `unreachable`, `refused`,
 * `no-count`). It counts Steam apps only.
 *
 * @example
 * ```ts
 * const players = createCurrentPlayers();
 * await players.read(620); // { ok: true, count: 4512 }
 * ```
 * @since 0.6.0
 */
export function createCurrentPlayers(options: CurrentPlayersOptions = {}): CurrentPlayers {
  const global = globalObject() as { fetch?: CurrentPlayersFetch };
  const fetch =
    options.fetch ?? (typeof global.fetch === "function" ? global.fetch.bind(global) : undefined);
  return currentPlayersOver({ fetch });
}

/**
 * What `createWishlist` takes; every option may be left out.
 * @since 0.7.0
 */
export interface WishlistOptions {
  /** The function that asks Steam; the global `fetch` by default. */
  readonly fetch?: WishlistFetch;
}

/**
 * Makes a reader of wishlists: the signed-in user's, as the store gives it to the session the
 * client keeps, and any account's with the day each app was added, from Steam's public Web API.
 * Each read is one ask; it keeps nothing between reads. Prices are not here.
 *
 * @example
 * ```ts
 * const wishlist = createWishlist();
 * await wishlist.session(); // { ok: true, items: [{ appId: 620 }, ...] }
 * const user = createAccountStore().user();
 * if (user) await wishlist.account(user.steamId);
 * // { ok: true, items: [{ appId: 620, addedAt: 1765000000 }] }
 * ```
 * @since 0.7.0
 */
export function createWishlist(options: WishlistOptions = {}): Wishlist {
  const global = globalObject() as { fetch?: WishlistFetch };
  const fetch =
    options.fetch ?? (typeof global.fetch === "function" ? global.fetch.bind(global) : undefined);
  return wishlistOver({ fetch });
}

/**
 * What `createSideMenus` takes; every option may be left out.
 * @since 0.4.0
 */
export interface SideMenusOptions extends ClientStoreOptions {
  /** The document of the client's shared context, whose tree draws the menus' windows. */
  readonly document?: Document;
}

/**
 * Makes a reader of whether the client's main menu or its Quick Access shows, which also opens the
 * Quick Access. It reads the main window's menu store at each ask, and listens to the two menus'
 * windows only while you do.
 *
 * @example
 * ```ts
 * const menus = createSideMenus();
 * menus.open(); // null, "main-menu" or "quick-access"
 * const stop = menus.subscribe(() => console.log(menus.shown("quick-access")));
 * await menus.openQuickAccess(); // { ok: true, wasOpen: false }
 * ```
 * @since 0.4.0
 */
export function createSideMenus(options: SideMenusOptions = {}): SideMenus {
  return sideMenusOver({ global: options.global ?? globalObject(), scope: contextScope(options) });
}

/**
 * Makes the notice that a game menu may be showing. A game menu is found only by a read made while
 * one shows: ask the places reader for one each time this tells.
 *
 * @example
 * ```ts
 * const menus = createGameMenu();
 * const stop = menus.subscribe(() => void places.read());
 * menus.report(); // { manager: true, listening: true }
 * stop();
 * ```
 * @since 0.7.0
 */
export function createGameMenu(options: SideMenusOptions = {}): GameMenuNotice {
  const main = mainWindowOver({ global: options.global ?? globalObject() });
  return gameMenuNoticeOver({
    document: contextScope(options).document,
    main: () => main.view()?.document,
  });
}

/**
 * What `createGameMenuOpener` takes.
 * @since 0.8.0
 */
export interface GameMenuOpenerOptions extends SideMenusOptions {
  /** The places reader whose `gameMenu` is opened. */
  readonly places: ClientPlaces;
  /** The client's React, which makes the menu's element. */
  readonly react: unknown;
}

/**
 * Makes what opens the client's own menu of an app's options from an element you draw in the main
 * window. It offers nothing until the user has opened a game menu of the client's, which is where
 * the menu is read from.
 *
 * @example
 * ```ts
 * const opener = createGameMenuOpener({ places, react: React });
 * const stop = opener.subscribe(() => showOption(opener.offered()));
 * const opened = opener.open(620, card, () => console.log("closed"));
 * if (!opened.ok) console.log(opened.reason);
 * ```
 * @since 0.8.0
 */
export function createGameMenuOpener(options: GameMenuOpenerOptions): GameMenuOpener {
  return gameMenuOpenerOver({
    global: options.global ?? globalObject(),
    react: options.react,
    places: options.places,
    notice: createGameMenu(options),
  });
}

/**
 * Makes the client's own on-screen keyboard for a field you draw. Opening it, after the user's
 * press on the field, shows the keyboard and hands you each key; it closes when you ask, when the
 * user closes it or when the focus moves from the field to another element. Nothing is held in the
 * client while it is closed.
 *
 * @example
 * ```ts
 * const keyboard = createOnScreenKeyboard();
 * const opened = keyboard.open(field, {
 *   onKey: (key) => setText((text) => (key === "Backspace" ? text.slice(0, -1) : text + key)),
 *   onClose: () => setTyping(false),
 * });
 * if (!opened.ok) console.log(opened.reason);
 * ```
 * @since 0.4.0
 */
export function createOnScreenKeyboard(options: ClientStoreOptions = {}): OnScreenKeyboard {
  return onScreenKeyboardOver({ global: options.global ?? globalObject() });
}

/**
 * What `createNativeToasts` takes; every option may be left out.
 * @since 0.4.0
 */
export interface NativeToastsOptions extends ClientStoreOptions {
  /** The document of the client's shared context, whose tree draws the toast window. */
  readonly document?: Document;
  /** The client's user agent, which names its build and device; the global one by default. When
   *  it names neither, the system's details the client gives name them. */
  readonly userAgent?: string;
}

/**
 * Makes the toasts drawn in the client's own toast window. A toast hands the client one
 * notification of a kind that opens its toast window with nothing drawn in it; once the client
 * shows the window for that notification, when its own queue decides, you draw in a frame laid
 * over the client's toast. Nothing is asked of the client until you show a toast.
 *
 * @example
 * ```ts
 * const toasts = createNativeToasts();
 * const sent = toasts.show({ title: "Library synced" }, (frame) => {
 *   frame.element.textContent = "Library synced";
 *   return undefined;
 * });
 * if (sent.ok) console.log(await sent.outcome); // "shown", "unknown" or "failed"
 * ```
 * @since 0.4.0
 */
export function createNativeToasts(options: NativeToastsOptions = {}): NativeToasts {
  const global = options.global ?? globalObject();
  const scope = contextScope(options);
  const roots = () =>
    scope.document ? rootContainersOf(scope.document).map((root) => root.record) : [];
  return nativeToastsOver({
    scope,
    window: () => toastWindowOf(global, roots(), scope.document),
    after: timerAfter,
    start: Math.floor(Math.random() * TOAST_OPENING.ids.size),
  });
}

/**
 * What `createNativeToaster` takes; every option may be left out.
 * @since 0.6.0
 */
export interface NativeToasterOptions extends NativeToastsOptions {
  /**
   * The native toasts to hand each toast to; made over the other options by default. Give the
   * ones you already show toasts with, so that they and the toaster take turns.
   */
  readonly toasts?: NativeToasts;
  /** At most this many toasts wait their turn; the oldest goes when one more comes. Five by default. */
  readonly waitingMax?: number;
  /**
   * Class names of the client's own toast to draw with first, when you know them; used only once
   * the toast window's stylesheets name them all and they paint a panel there.
   */
  readonly classes?: NativeToasterClasses;
}

/**
 * Makes a toaster that draws a plugin's toast for it in the client's own toast window: a title, a
 * body under it and a logo, in the client's look when its class names are found there and in a
 * close look otherwise, with a press that calls you back. Toasts wait their turn in a short queue
 * and are handed to the client one at a time, in order, once its toast window is idle. Nothing is
 * asked of the client until the first toast.
 *
 * @example
 * ```ts
 * const toaster = createNativeToaster();
 * const sent = toaster.toast({
 *   title: "Library synced",
 *   body: "12 games updated",
 *   logo: "https://example.com/logo.png",
 *   onClick: () => openMyPage(),
 * });
 * if (sent.ok) console.log(await sent.outcome); // "shown", "unknown", "failed" or "dropped"
 * else console.log(sent.reason);
 * toaster.stop(); // when the plugin unloads
 * ```
 * @since 0.6.0
 */
export function createNativeToaster(options: NativeToasterOptions = {}): NativeToaster {
  return nativeToasterOver({
    toasts: options.toasts ?? createNativeToasts(options),
    after: timerAfter,
    waitingMax: options.waitingMax,
    classes: options.classes,
  });
}

/**
 * What `createClientReact` takes; every option may be left out.
 * @since 0.4.0
 */
export interface ClientReactOptions extends ClientStoreOptions {
  /**
   * The document of the client's shared context, whose tree confirms the React; the global one by
   * default.
   */
  readonly document?: Document;
}

/**
 * Makes a reader of the client's own React and React DOM, for drawing with the copy the client
 * draws with when you have none at hand. React is handed out once the client's mounted tree
 * confirms it; React DOM once it goes with that React.
 *
 * @example
 * ```ts
 * const client = createClientReact();
 * const React = client.react() as typeof import("react") | undefined;
 * const portal = React && client.dom()?.createPortal(React.createElement(MyPanel), element);
 * ```
 * @since 0.4.0
 */
export function createClientReact(options: ClientReactOptions = {}): ClientReact {
  return clientReactOver({
    global: options.global ?? globalObject(),
    document: contextScope(options).document,
  });
}

/**
 * Makes a reader of the language the client's interface is in and of the system's time zone, for
 * dates and texts of your own that go beside the client's, and of when either changes.
 *
 * @example
 * ```ts
 * const locale = createClientLocale();
 * const date = () =>
 *   new Date().toLocaleDateString(locale.language(), { timeZone: locale.timeZone() });
 * const stop = locale.subscribe(() => console.log(date()));
 * stop();
 * ```
 * @since 0.7.0
 */
export function createClientLocale(options: ClientStoreOptions = {}): ClientLocale {
  return clientLocaleOver({
    global: options.global ?? globalObject(),
    scope: contextScope(),
    timeZone: platformTimeZone,
  });
}

/**
 * Makes a reader of whether the user asked for less motion, in the client's settings or in the
 * system's, and of when that changes. It moves and stops nothing: what you do with it is yours.
 *
 * @example
 * ```ts
 * const motion = createReducedMotion();
 * const dress = (reduced = false) => panel.classList.toggle("still", reduced);
 * dress(motion.reduced());
 * const stop = motion.subscribe(dress);
 * stop();
 * ```
 * @since 0.7.0
 */
export function createReducedMotion(options: ClientStoreOptions = {}): ReducedMotion {
  return reducedMotionOver({ global: options.global ?? globalObject(), scope: contextScope() });
}

/**
 * What `createClientClasses` takes; every option may be left out.
 * @since 0.4.0
 */
export interface ClientClassesOptions {
  /**
   * Values that may be the client's class maps, such as the exports of its style modules, asked
   * again while a group is missing. Without it only the names recorded for the client's builds
   * are given.
   */
  readonly maps?: () => Iterable<unknown>;
  /**
   * The document of the client's window whose stylesheets hold its classes; the global one by
   * default.
   */
  readonly document?: Document;
  /**
   * Calls a task after the current one, for {@link ClientClasses.subscribe}; a zero timeout by
   * default.
   * @since 0.7.0
   */
  readonly later?: (task: () => void) => void;
}

/**
 * Makes a reader of the client's class names by the client's own keys, in the groups the package
 * names. A group comes from the maps you give, or from the names recorded for the client's
 * builds once the page's stylesheets hold every one of them.
 *
 * @example
 * ```ts
 * const classes = createClientClasses({ document: mainWindow.view()?.document });
 * const card = classes.className("libraryItem", "LibraryItemBox");
 * ```
 * @since 0.4.0
 */
export function createClientClasses(options: ClientClassesOptions = {}): ClientClasses {
  const { document, later } = contextScope(options);
  return classesOver({ maps: options.maps, document, later });
}

// The document given, or the main window's as it is at each ask.
function documentGiven(options: ClientStoreOptions & { readonly document?: Document }) {
  const main = mainWindowOver({ global: options.global ?? globalObject() });
  return () => options.document ?? main.view()?.document ?? null;
}

/**
 * What `createClientLook` takes; every option may be left out.
 * @since 0.5.0
 */
export interface ClientLookOptions extends ClientStoreOptions {
  /** The document of the window you draw in, whose look is read; the main window's by default. */
  readonly document?: Document;
  /**
   * Values that may be the client's class maps, as {@link ClientClassesOptions.maps} takes them.
   * Without them the names the package records for the client's builds are used.
   */
  readonly maps?: () => Iterable<unknown>;
  /** Calls a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
}

/**
 * Makes a reader of the client's look: its highlight, its text and dimmer text, its font, a row's
 * background, its corner radius, its button and its switch off and on, and how it shows the
 * controller's focus, as CSS values to dress your own pieces like the client's. Each read draws
 * samples with the client's own classes in the document, out of sight, reads their computed
 * styles and takes them out, so any stylesheet the document holds counts, with or without such
 * an element of the client's on screen. Only the corner of the badge on a game new to the library
 * is read from the client's own badge, while the document shows one.
 * {@link ClientLookReader.subscribe} tells the new look after the document's stylesheets change.
 *
 * @example
 * ```ts
 * const look = createClientLook({ document: panel.ownerDocument });
 * const dress = (value: ClientLook) => {
 *   if (value.accent) panel.style.setProperty("--my-accent", value.accent);
 * };
 * dress(look.read());
 * const stop = look.subscribe(dress);
 * stop();
 * ```
 * @since 0.5.0
 */
export function createClientLook(options: ClientLookOptions = {}): ClientLookReader {
  return lookOver({
    document: documentGiven(options),
    maps: options.maps,
    later: contextScope(options).later,
  });
}

/**
 * What `createThemePresence` takes; every option may be left out.
 * @since 0.7.0
 */
export interface ThemePresenceOptions extends ClientStoreOptions {
  /** The document of the client's window to read; the main window's by default. */
  readonly document?: Document;
  /** Calls a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
}

/**
 * Makes a reader of whether another party's visual theme is on in a document of the client's, and
 * of when that changes with the client running. A theme may dress one window and not another, so
 * each reader is of one document.
 *
 * @example
 * ```ts
 * const theme = createThemePresence({ document: panel.ownerDocument });
 * theme.present(); // false
 * const stop = theme.subscribe((present) => console.log(present));
 * stop();
 * ```
 * @since 0.7.0
 */
export function createThemePresence(options: ThemePresenceOptions = {}): ThemePresence {
  return themePresenceOver({
    document: documentGiven(options),
    later: contextScope(options).later,
  });
}

/**
 * Makes a reader of the texts the client keeps for the account in its cloud, by key. It never
 * writes; {@link createRoamingKeys} does, for keys of yours.
 *
 * @example
 * ```ts
 * const storage = createRoamingStorage();
 * const kept = await storage.read("my-plugin.settings");
 * ```
 * @since 0.4.0
 */
export function createRoamingStorage(options: ClientStoreOptions = {}): RoamingStorage {
  return roamingStorageOver({ global: options.global ?? globalObject() });
}

/**
 * What `createRoamingKeys` takes.
 * @since 0.8.0
 */
export interface RoamingKeysOptions extends ClientStoreOptions {
  /**
   * What every key of yours starts with. Every plugin of the user's shares the account's keys, so
   * name yours and end with a separator, as in `my-plugin.`: `my-plugin` alone would also reach the
   * keys of a `my-plugin-2`. Under one that reaches the client's own keys, every key is refused.
   */
  readonly prefix: string;
}

/**
 * Makes a reader and writer of texts of yours the client keeps for the signed-in account. No key
 * outside the prefix is read, written or removed. Another device's change may not be here yet:
 * {@link RoamingKeys} tells what that means for a read and a write.
 *
 * @example
 * ```ts
 * const keys = createRoamingKeys({ prefix: "my-plugin." });
 * const saved = await keys.read("my-plugin.settings"); // undefined when this client has none
 * if (keys.report().write) await keys.write("my-plugin.settings", '{"rows":3}');
 * await keys.remove?.("my-plugin.settings");
 * ```
 * @since 0.8.0
 */
export function createRoamingKeys(options: RoamingKeysOptions): RoamingKeys {
  return roamingKeysOver({ global: options.global ?? globalObject(), prefix: options.prefix });
}

/**
 * What `createNamedRoamingKeys` takes.
 * @since 0.8.0
 */
export interface NamedRoamingKeysOptions extends ClientStoreOptions {
  /**
   * Your keys, whole. A key is asked for exactly as written here, its case and spaces included;
   * any other is refused, and so is one here that is blank or that `isClientRoamingKey` tells.
   * The list is read once.
   */
  readonly names: readonly string[];
}

/**
 * Makes a reader and writer of texts the client keeps for the signed-in account at the exact names
 * given: for keys that share no prefix of yours. Everything else is as with
 * {@link createRoamingKeys}.
 *
 * @example
 * ```ts
 * const keys = createNamedRoamingKeys({ names: ["my-plugin", "my-plugin-layout"] });
 * const layout = await keys.read("my-plugin-layout"); // undefined when this client has none
 * if (keys.report().write) await keys.write("my-plugin-layout", '{"rows":3}');
 * ```
 * @since 0.8.0
 */
export function createNamedRoamingKeys(options: NamedRoamingKeysOptions): RoamingKeys {
  return namedRoamingKeysOver({ global: options.global ?? globalObject(), names: options.names });
}

/**
 * What `createQuickAccessSections` takes.
 * @since 0.4.0
 */
export interface QuickAccessSectionsOptions {
  /** The places reader whose tabs place gives each anchor's point. */
  readonly places: ClientPlaces;
  /** The client's React: the nodes are drawn inside a provider of a tab's navigation. */
  readonly react: unknown;
  /** Makes a React root of the client's in an element: an object with `render` and `unmount`. */
  readonly root: (element: Element) => unknown;
}

/**
 * Places nodes of your own at the anchors of the client's Quick Access tabs: at the top of a tab's
 * rows, after its last row, or after the performance overlay's level control. A node shows only
 * while the open panel shows its tab, inside the tab's gamepad navigation, and nothing stays in the
 * client's tabs while the panel is closed. Nothing is read until the first call. Nodes that
 * plugins draw at the same anchor, each with its own copy of the package, keep one order: a lower
 * `order` first, then the one drawn earlier.
 *
 * @example
 * ```tsx
 * const sections = createQuickAccessSections({
 *   places: createClientPlaces(),
 *   react: React,
 *   root: (element) => ReactDOM.createRoot(element),
 * });
 * if (sections.offer("quick-settings", "top") === true)
 *   sections.draw("quick-settings", "top", <MyRows />, { order: 10 });
 * sections.draw("quick-settings", "top", null);
 * ```
 * @since 0.4.0
 */
export function createQuickAccessSections(
  options: QuickAccessSectionsOptions,
): QuickAccessSections {
  return sectionsOver(options);
}

/**
 * What `createQuickAccessSides` takes.
 * @since 0.8.0
 */
export interface QuickAccessSidesOptions extends ClientStoreOptions {
  /** The places reader whose box holds the menu's window. */
  readonly places: ClientPlaces;
  /** The client's React: the areas are drawn inside a provider of the menu's navigation. */
  readonly react: unknown;
  /** Makes a React root of the client's in an element: an object with `render` and `unmount`. */
  readonly root: (element: Element) => unknown;
}

/**
 * Areas of your own beside the Quick Access that the controller goes to from any tab: left from the
 * column of tabs, right from the shown tab's content, only when nothing there used that press and
 * never for a button held down or on a slider. The way back, or B, returns the focus to where it
 * was and leaves the menu open, and so does the area's content when it leaves with the focus. You
 * need no tab of your own. One reader holds one area at each side: which plugin gets a side is
 * yours to settle. Draw several focus targets inside one with `focusable={false}` and
 * `flow-children`, or up and down do not move between them.
 *
 * @example
 * ```tsx
 * const sides = createQuickAccessSides({
 *   places: createClientPlaces(),
 *   react: React,
 *   root: (element) => portalRoot(element),
 * });
 * sides.draw("left", { element, node: <MyCards /> }); // drawn with the client's focus targets
 * sides.state("left"); // "ready" once the menu is open and the focus can go there
 * sides.draw("left", null);
 * ```
 * @since 0.8.0
 */
export function createQuickAccessSides(options: QuickAccessSidesOptions): QuickAccessSides {
  return sidesOver({
    places: options.places,
    react: options.react,
    root: options.root,
    focus: nativeFocusOver({ global: options.global ?? globalObject() }),
    follow: followMenu,
  });
}

/**
 * What `createHomeSections` takes.
 * @since 0.7.0
 */
export interface HomeSectionsOptions extends ClientStoreOptions {
  /** The client's React: the nodes are drawn inside a provider of the Home's navigation. */
  readonly react: unknown;
  /** Makes a React root of the client's in an element: an object with `render` and `unmount`. */
  readonly root: (element: Element) => unknown;
}

/**
 * Places nodes of your own in the column of the client's gamepad Home: at its top, right before or
 * right after the recent games, or after its last block. A node shows while the Home is on screen,
 * inside its gamepad navigation, and the client's blocks are not mounted again. Either of them can
 * be hidden with `setHidden`.
 * While another page shows only the main window's moves and its closing are heard, and nothing at
 * all while no node is drawn and nobody listens. Nothing is read until the first call. It also
 * gives the sizes of the client's cards in the row of the recent games. Nodes that
 * plugins draw at the same place, each with its own copy of the package, keep one order: a lower
 * `order` first, then the one drawn earlier.
 *
 * @example
 * ```tsx
 * const home = createHomeSections({ react: React, root: (element) => portalRoot(element) });
 * const stop = home.subscribe(() => console.log(home.offer("after-recents"))); // true
 * home.draw("after-recents", <MyRow />);
 * const stopAbove = home.stopNear(row, "above"); // where the focus goes before the row leaves
 * home.draw("after-recents", null);
 * stop();
 * ```
 * @since 0.7.0
 */
export function createHomeSections(options: HomeSectionsOptions): HomeSections {
  const global = options.global ?? globalObject();
  const scope = contextScope({ document: documentIn(global) });
  return homeSectionsOver({
    react: options.react,
    root: options.root,
    document: scope.document,
    main: mainWindowOver({ global }),
    after: timerAfter,
    now: scope.now,
  });
}

/**
 * What `createQuickAccessTab` takes.
 * @since 0.4.0
 */
export interface QuickAccessTabOptions {
  /** The places reader whose tabs place holds the panel's root. */
  readonly places: ClientPlaces;
  /**
   * Names the tab and gives its key, the same in every start. Copies of a plugin that give the
   * same id share one tab: the one shown last.
   */
  readonly id: string;
  /**
   * The tab's key in the client's list, in place of the one its id gives. An entry that already
   * has it keeps the tab out, as for the id's key. Left out, or not a whole number, the id's key.
   */
  readonly key?: number;
  /**
   * Where the tab goes in the block of the package's tabs, from any plugin: a lower order first,
   * then the one made earlier. Left out, or not a finite number, it counts as 0.
   */
  readonly order?: number;
}

/**
 * Makes a tab of your own in the Quick Access strip, after the performance tab. The client
 * draws it as one of its own: the strip's button and its focus, the panel while it is selected,
 * back to leave. The tabs made with the package, by any plugin, stay in one block there, behind
 * the entries other parties keep right after the performance tab, a lower `order` first, then the
 * one made earlier. It stays through the lists the client makes anew;
 * once the panel's root mounts again it returns when the places reader finds the root, which the
 * tab asks for itself. `subscribe` tells each change of where it stands. Take it off with `remove`,
 * when the plugin stops too: nothing of it then stays in the client's list. Nothing is read until
 * the first `show`.
 *
 * @example
 * ```tsx
 * const tab = createQuickAccessTab({ places: createClientPlaces(), id: "my-plugin" });
 * const stop = tab.subscribe((state) => console.log(state));
 * tab.show({ icon: <MyIcon />, label: "My plugin", panel: <MyPanel /> }); // "shown"
 * tab.remove();
 * stop();
 * ```
 * @since 0.4.0
 */
export function createQuickAccessTab(options: QuickAccessTabOptions): QuickAccessTab {
  const order = options.order;
  return quickAccessTabOver({
    places: options.places,
    id: options.id,
    key: options.key,
    order: typeof order === "number" && Number.isFinite(order) ? order : 0,
    arrival: Date.now() + Math.random(),
    follow: followDocument,
  });
}

/** What `createQuickAccessFold` takes. @since 0.8.0 */
export interface QuickAccessFoldOptions extends ClientStoreOptions {
  /** The places reader whose box holds the menu. */
  readonly places: ClientPlaces;
}

/** Folds the Quick Access to its column of tabs, for a layer of your own. @since 0.8.0 */
export function createQuickAccessFold(options: QuickAccessFoldOptions): QuickAccessFold {
  const global = options.global ?? globalObject();
  const motion = reducedMotionOver({ global, scope: contextScope() });
  return foldOver({
    places: options.places,
    focus: nativeFocusOver({ global }),
    isMotionReduced: () => motion.reduced() === true,
    after: timerAfter,
  });
}

/**
 * What `createQuickAccessSpace` takes.
 * @since 0.4.0
 */
export interface QuickAccessSpaceOptions {
  /** The places reader whose box holds the panel's root. */
  readonly places: ClientPlaces;
  /**
   * The narrowest room the space opens in and stays open in, in CSS pixels of the panel's window;
   * any room by default.
   */
  readonly minWidth?: number;
}

/**
 * Makes the room beside the Quick Access panel, which the panel's window holds and the client
 * shows while the panel is wide. {@link QuickAccessSpace.open} asks the client for the wide state
 * and answers the call that gives it back; the area says where to draw, in the panel window's
 * document, and `subscribe` tells when the space opens, changes or ends, whether you ended it or
 * the client did. Nothing is asked and nothing is followed until the first `open`.
 *
 * @example
 * ```ts
 * const space = createQuickAccessSpace({ places });
 * const opened = space.open(); // from your panel, after the user's press
 * const stop = space.subscribe(() => draw(space.area())); // null once it ended
 * if (opened.ok) opened.undo();
 * stop();
 * ```
 * @since 0.4.0
 */
export function createQuickAccessSpace(options: QuickAccessSpaceOptions): QuickAccessSpace {
  return spaceOver({
    places: options.places,
    minWidth: options.minWidth ?? 0,
    follow: followSpace,
    focusMain: () => focusAppRoot(globalObject()),
  });
}

/**
 * What `createCompatibilityMark` takes; every option may be left out.
 * @since 0.4.0
 */
export interface CompatibilityMarkOptions {
  /** The document of the client's shared context; the global one by default. */
  readonly document?: Document;
  /** A clock in milliseconds; `performance.now` by default. */
  readonly now?: () => number;
  /** Calls a task after the current one; a zero timeout by default. */
  readonly later?: (task: () => void) => void;
  /** Tells the element your drawing hangs from, so nothing you draw is taken for the client's. */
  readonly pluginRoot?: PluginRoot;
}

/**
 * Makes a reader of the client's own compatibility mark: the pill the client draws on a game's
 * art with the device's logo beside the verdict of how well the game runs on it. The client mounts
 * it only where it shows game art, so call {@link CompatibilityMark.read} while it does; once found
 * the component stays, and you draw it for any game with its verdict, or your own mark until then.
 *
 * @example
 * ```tsx
 * const marks = createCompatibilityMark({
 *   pluginRoot: (element) => element.hasAttribute("data-my-plugin"),
 * });
 * await marks.read();
 * const Mark = marks.component;
 * return Mark ? <Mark category={3} className="my-mark" /> : <MyMark verdict="verified" />;
 * ```
 * @since 0.4.0
 */
export function createCompatibilityMark(options: CompatibilityMarkOptions = {}): CompatibilityMark {
  return compatibilityMarkOver({ scope: contextScope(options), pluginRoot: options.pluginRoot });
}

/**
 * What `createClientPages` and `createClientMounts` take.
 * @since 0.6.0
 */
export interface ClientTreeOptions {
  /**
   * The React your pages and components are drawn with. It has to be the client's own, the one
   * the client draws with: with any other copy React refuses the elements in the client's tree.
   */
  readonly react: unknown;
  /**
   * The object the client keeps its main window and its document on; the global one by default.
   */
  readonly global?: object;
}

function treeDeps(options: ClientTreeOptions): ClientPagesDeps {
  const global = options.global ?? globalObject();
  const scope = contextScope({ document: documentIn(global) });
  const main = mainWindowOver({ global });
  return {
    react: options.react,
    document: scope.document,
    main: () => main.view()?.document,
    moves: main.subscribe,
    follow: followDocument,
    after: timerAfter,
    later: scope.later,
    now: scope.now,
    clock: () => Date.now(),
    tie: Math.random(),
  };
}

/**
 * Makes pages of your own on the client's router, and frames around the client's own pages. A page
 * goes on a path the client does not have, drawn with the client's React, and
 * `createMainWindow().open(path)` then shows it; a frame gets the page the client draws at one of
 * its paths and answers the page to draw in its place. Both wait for the router when it is not
 * found yet, come back when the client makes its list of routes anew, and leave the client as it
 * was once taken off. Nothing is read until the first `page`, `frame` or `report`.
 *
 * @example
 * ```tsx
 * const pages = createClientPages({ react: React });
 * const page = pages.page("/my-plugin", () => <MyPage />); // "added", or "waiting" for the router
 * createMainWindow().open("/my-plugin");
 * const home = pages.frame("/library/home", (page) => <MyHome>{page as React.ReactNode}</MyHome>);
 * const stop = pages.subscribe(() => console.log(page.state(), home.state()));
 * pages.stop(); // every page and frame off
 * stop();
 * ```
 * @since 0.6.0
 */
export function createClientPages(options: ClientTreeOptions): ClientPages {
  return clientPagesOver(treeDeps(options));
}

/**
 * Keeps the A that opened a page from acting on the page's first control, for a page that
 * `createClientPages` does not draw, or one that shows something else at the same path. Call it
 * with the page's document as the page mounts, or as it changes: the first A is used up when it
 * comes at once, before any other button, with what it repeats while held; every other press goes
 * through. Answers the remover; call it as the page leaves.
 *
 * @example
 * ```ts
 * const stop = ignoreStrayPress(element.ownerDocument); // as the page mounts, or as it changes
 * stop(); // as it leaves
 * ```
 * @since 0.8.0
 */
export function ignoreStrayPress(page: Document): () => void {
  return usingUpPageStray(page, () => Date.now());
}

/**
 * Makes components of your own kept mounted in the client's main tree while your plugin runs,
 * drawn with the client's React. From there a component can carry portals to elements of the
 * client's in any of its documents, where the client's React DOM makes no roots. A mount waits for
 * its place when it is not found yet, comes back when the client makes that place's list anew, and
 * leaves nothing once taken off. Nothing is read until the first `keep` or `report`.
 *
 * @example
 * ```tsx
 * const mounts = createClientMounts({ react: React });
 * const portals = mounts.keep("my-plugin.portals", () => <MyPortals />);
 * const stop = mounts.subscribe(() => console.log(portals.state())); // "waiting", then "mounted"
 * mounts.stop();
 * stop();
 * ```
 * @since 0.6.0
 */
export function createClientMounts(options: ClientTreeOptions): ClientMounts {
  return clientMountsOver(treeDeps(options));
}
