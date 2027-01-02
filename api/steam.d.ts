type AbsentReason = "not-read" | "not-found" | "several-candidates" | "confirmation-failed" | "unverified" | "unconfirmed-build" | "not-clients-react" | "no-tree" | "withheld" | "failed" | "not-reached";
interface AccountStore {
    user(): SignedInUser | undefined;
    clientCountryCode(): string | undefined;
    connectionCountry(): Promise<string | undefined>;
    country(): Promise<string | undefined>;
    accounts(): readonly KnownAccount[] | undefined;
    subscribe(listener: () => void): () => void;
    report(): AccountStoreReport;
}
interface AccountStoreReport {
    readonly state: boolean;
    readonly signedIn: boolean;
    readonly accounts: boolean;
    readonly notice: boolean;
    readonly registered: boolean;
    readonly connectionCountry: boolean;
}
declare const APP_ART_ORIGINS: {
    readonly client: string;
    readonly store: readonly string[];
};
interface AppAchievement {
    readonly achieved: boolean;
    readonly id?: string;
    readonly name?: string;
    readonly description?: string;
    readonly image?: string;
    readonly hidden?: boolean;
    readonly unlockedAt?: number;
    readonly globalPercent?: number;
    readonly progress?: AppAchievementProgress;
}
interface AppAchievementProgress {
    readonly current: number;
    readonly min: number;
    readonly max: number;
}
type AppAchievementsRead = {
    readonly state: "read";
    readonly achievements: readonly AppAchievement[];
} | {
    readonly state: "none";
} | {
    readonly state: "unread";
};
type AppArt = Readonly<Record<ArtKind, readonly string[]>>;
interface AppArtOptions extends ClientStoreOptions {
    readonly later?: (task: () => void) => void;
}
interface AppArtReader {
    art(appId: number): AppArt;
    subscribe(appId: number, listener: () => void): () => void;
}
interface AppAssets {
    readonly header?: string;
    readonly header2x?: string;
    readonly hero?: string;
    readonly heroAddress?: string;
    readonly heroBlurAddress?: string;
    readonly logo?: string;
}
interface AppCopy {
    readonly clientId?: string;
    readonly installed?: boolean;
    readonly displayStatus?: number;
    readonly statusPercentage?: number;
    readonly bytesToDownload?: number;
    readonly bytesToStage?: number;
    readonly availableHere?: boolean;
    readonly invalidOsType?: boolean;
}
interface AppDescriptions {
    readonly short?: string;
    readonly full?: string;
}
interface AppDetails {
    readonly developer?: string;
    readonly publisher?: string;
    readonly assets?: AppAssets;
}
interface AppDetailsReport {
    readonly store: boolean;
    readonly loaded: boolean;
    readonly descriptions: boolean;
    readonly detailsRequest: boolean;
    readonly descriptionsRequest: boolean;
}
interface AppDetailsStore {
    details(appId: number): AppDetails | undefined;
    descriptions(appId: number): AppDescriptions | undefined;
    requestDetails(appId: number): Promise<void>;
    requestDescriptions(appId: number): Promise<void>;
    report(): AppDetailsReport;
}
interface AppFront {
    offered(): boolean;
    check(appId: number): AppFrontCheck;
    bring(appId: number): Promise<AppFrontAnswer>;
}
type AppFrontAnswer = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: AppFrontRefusal;
};
type AppFrontCheck = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: AppFrontMiss;
};
type AppFrontMiss = "not-game-mode" | "not-offered" | "not-running" | "several-running" | "shortcut" | "closing" | "not-ready" | "several-windows";
interface AppFrontOptions extends ClientStoreOptions {
    readonly isGameMode?: () => boolean;
}
type AppFrontRefusal = AppFrontMiss | "refused" | "not-in-front";
interface AppLanguages {
    languages(appId: number): readonly string[] | undefined;
    support(appId: number, language: string): LanguageSupport;
    report(): AppLanguagesReport;
}
interface AppLanguagesReport {
    readonly store: boolean;
    readonly lookup: boolean;
}
type AppLaunch = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: AppLaunchRefusal;
};
type AppLaunchRefusal = "unknown-app" | "not-offered" | "refused";
interface AppLifecycle {
    subscribe(listener: (event: AppLifecycleEvent) => void): () => void;
    running(): readonly RunningApp[];
    launch(appId: number): AppLaunch;
    report(): AppLifecycleReport;
}
interface AppLifecycleEvent {
    readonly kind: AppLifecycleKind;
    readonly appId?: number;
    readonly name?: string;
    readonly at: number;
    readonly exact: boolean;
}
type AppLifecycleKind = "app.start" | "app.stop" | "suspend" | "resume" | "active" | "idle";
interface AppLifecycleOptions {
    readonly global?: object;
    readonly wall?: () => number;
    readonly now?: () => number;
    readonly later?: (task: () => void) => void;
    readonly notices?: readonly LifecycleNotice[];
}
interface AppLifecycleReport {
    readonly notices: readonly LifecycleNotice[];
    readonly registered?: readonly LifecycleNotice[];
    readonly runningList: boolean;
    readonly launch: boolean;
}
interface AppOverview {
    readonly appId: number;
    readonly name?: string;
    readonly sortAs?: string;
    readonly type?: number;
    readonly visible?: boolean;
    readonly installed?: boolean;
    readonly installedHere?: boolean;
    readonly sizeOnDisk?: number;
    readonly minutesPlayed?: number;
    readonly minutesPlayedTwoWeeks?: number;
    readonly lastPlayed?: number;
    readonly lastPlayedHere?: number;
    readonly purchased?: number;
    readonly recentActivity?: number;
    readonly originalRelease?: number;
    readonly steamRelease?: number;
    readonly metacriticScore?: number;
    readonly reviewPercentage?: number;
    readonly deckCompatibility?: number;
    readonly steamOsCompatibility?: number;
    readonly compatibilityPacked?: number;
    readonly controllerSupport?: number;
    readonly displayStatus?: number;
    readonly statusPercentage?: number;
    readonly cloudAvailable?: boolean;
    readonly borrowed?: boolean;
    readonly iconHash?: string;
    readonly cacheVersion?: string;
    readonly customImages?: number;
    readonly customImagesTime?: number;
    readonly storeArtTime?: number;
    readonly capsuleFile?: string;
    readonly storeCategories?: readonly number[];
    readonly storeTags?: readonly number[];
    readonly contentDescriptors?: readonly number[];
    readonly copies?: readonly AppCopy[];
    readonly remoteCopies?: readonly AppCopy[];
}
type AppOverviewField = keyof AppOverview;
interface AppStore {
    overview(appId: number): AppOverview | undefined;
    overview<F extends AppOverviewField>(appId: number, fields: readonly F[]): Pick<AppOverview, F | "appId"> | undefined;
    overviews(): readonly AppOverview[];
    overviews<F extends AppOverviewField>(fields: readonly F[]): readonly Pick<AppOverview, F | "appId">[];
    tagName(tag: number): string | undefined;
    libraryTags(): LibraryTags | undefined;
    achievements(appId: number): Promise<readonly AppAchievement[] | undefined>;
    achievementsRead(appId: number): Promise<AppAchievementsRead>;
    isPrivate(appId: number): boolean | undefined;
    subscribe(listener: () => void, registered?: () => void): () => void;
    subscribeUnlocks(listener: (appId?: number) => void): () => void;
    report(): AppStoreReport;
}
interface AppStoreOptions extends ClientStoreOptions {
    readonly storeCategories?: readonly number[];
}
interface AppStoreReport {
    readonly store: boolean;
    readonly listed: number;
    readonly lookup: boolean;
    readonly tagNames: boolean;
    readonly notices: boolean;
    readonly achievements: boolean;
    readonly privateApps: boolean;
    readonly unlockNotice: boolean;
}
type ArgumentsOf<Kinds> = Kinds extends readonly CalledKind[] ? {
    readonly [At in keyof Kinds]: CalledValues[Kinds[At] & CalledKind];
} : [
];
type ArtKind = "portrait" | "header" | "header2x" | "hero" | "logo" | "icon";
interface Battery {
    last(): BatteryReport | undefined;
    subscribe(listener: (report: BatteryReport) => void): () => void;
    report(): BatteryStateReport;
}
interface BatteryReport {
    readonly hasBattery: boolean;
    readonly state?: number;
    readonly power?: number;
    readonly level?: number;
    readonly secondsLeft?: number;
}
interface BatteryStateReport {
    readonly notice: boolean;
    readonly registered: boolean;
}
type ButtonCodes = Readonly<Partial<Record<ButtonName, number>>>;
type ButtonName = "OK" | "CANCEL" | "SECONDARY" | "OPTIONS" | "DIR_UP" | "DIR_DOWN" | "DIR_LEFT" | "DIR_RIGHT" | "BUMPER_LEFT" | "BUMPER_RIGHT" | "TRIGGER_LEFT" | "TRIGGER_RIGHT" | "SELECT" | "START";
type Called<Kinds> = (...args: [
    ...ArgumentsOf<Kinds>,
    ...unknown[]
]) => void;
type CalledKind = "boolean" | "number" | "option" | "button" | "button-event";
interface CalledValues {
    readonly boolean: boolean;
    readonly number: number;
    readonly option: ClientOption;
    readonly button: ClientButton;
    readonly "button-event": CustomEvent<ClientButton>;
}
type CallsOf<Path extends string> = RowOf<Path> extends {
    readonly calls: infer Calls;
} ? Calls : Record<never, never>;
type ClassGroupMiss = "not-found" | "ambiguous" | "not-in-page";
type ClassGroupName = "libraryItem" | "gameRow" | "settingRow" | "toggle" | "dialogButton" | "focus";
type ClassGroupSource = "given" | "recorded";
declare const CLIENT_SCREEN_PAGES: Readonly<{
    downloads: "/library/downloads";
    friends: "/chat";
    screenshots: "/media";
    storage: "/settings/storage";
    power: "/settings/power";
}>;
interface ClientAddresses {
    address(name: string): string | undefined;
    report(): ClientAddressesReport;
}
interface ClientAddressesReport {
    readonly store: boolean;
    readonly addresses: boolean;
}
type ClientBuildSource = "user-agent" | "system" | "none";
interface ClientButton {
    readonly button: number;
    readonly source: number;
    readonly is_repeat: boolean;
}
interface ClientButtonLook {
    readonly background?: string;
    readonly text?: string;
    readonly focusBackground?: string;
    readonly focusText?: string;
}
interface ClientClasses {
    group(name: ClassGroupName): Readonly<Record<string, string>> | undefined;
    className(group: ClassGroupName, key: string): string | undefined;
    keyOf(className: string): {
        readonly group: ClassGroupName;
        readonly key: string;
    } | undefined;
    subscribe(listener: () => void): () => void;
    report(): ClientClassesReport;
}
interface ClientClassesOptions {
    readonly maps?: () => Iterable<unknown>;
    readonly document?: Document;
    readonly later?: (task: () => void) => void;
}
interface ClientClassesReport {
    readonly maps: number;
    readonly groups: Readonly<Record<ClassGroupName, ClassGroupSource | ClassGroupMiss>>;
}
type ClientComponent<Props> = (props: Props) => null;
interface ClientFocusLook {
    readonly rowBackground?: string;
    readonly duration?: string;
    readonly text?: string;
    readonly mutedText?: string;
    readonly track?: string;
    readonly ring?: string;
    readonly thumbBorder?: string;
}
interface ClientFocusRingLook {
    readonly color?: string;
    readonly width: string;
}
interface ClientLocale {
    language(): string | undefined;
    timeZone(): string | undefined;
    timeFormat(): TimeFormat | undefined;
    subscribe(listener: () => void): () => void;
    report(): ClientLocaleReport;
}
interface ClientLocaleReport {
    readonly language: boolean;
    readonly known: boolean;
    readonly languageNotice: boolean;
    readonly timeZoneNotice: boolean;
    readonly timeFormat: boolean;
    readonly timeFormatNotice: boolean;
    readonly listening: boolean;
}
interface ClientLook {
    readonly accent?: string;
    readonly accentImage?: string;
    readonly text?: string;
    readonly mutedText?: string;
    readonly fontFamily?: string;
    readonly fontSize?: string;
    readonly surface?: string;
    readonly radius?: string;
    readonly button?: ClientButtonLook;
    readonly toggle?: ClientToggleLook;
    readonly focus?: ClientFocusLook;
    readonly focusRing?: ClientFocusRingLook;
    readonly newBadge?: ClientNewBadgeLook;
}
interface ClientLookOptions extends ClientStoreOptions {
    readonly document?: Document;
    readonly maps?: () => Iterable<unknown>;
    readonly later?: (task: () => void) => void;
}
interface ClientLookReader {
    read(): ClientLook;
    subscribe(listener: (look: ClientLook) => void): () => void;
}
interface ClientMount {
    readonly name: string;
    state(): ClientMountState;
    remove(): void;
}
interface ClientMounts {
    keep(name: string, component: () => unknown): ClientMount;
    subscribe(listener: () => void): () => void;
    report(): ClientMountsReport;
    stop(): void;
}
interface ClientMountsReport {
    readonly root: boolean;
    readonly mounts: readonly {
        readonly name: string;
        readonly state: ClientMountState;
    }[];
}
type ClientMountState = "waiting" | "mounted" | "taken" | "failed";
interface ClientNewBadgeLook {
    readonly radius?: string;
}
interface ClientOption {
    readonly data: unknown;
    readonly label: unknown;
}
interface ClientPage {
    readonly path: string;
    state(): ClientPageState;
    remove(): void;
}
type ClientPageFrame = (page: unknown, path: string) => unknown;
interface ClientPages {
    page(path: string, page: () => unknown): ClientPage;
    frame(path: string, frame: ClientPageFrame): ClientPage;
    subscribe(listener: () => void): () => void;
    report(): ClientPagesReport;
    stop(): void;
}
interface ClientPagesReport {
    readonly router: boolean;
    readonly pages: readonly {
        readonly path: string;
        readonly state: ClientPageState;
    }[];
}
type ClientPageState = "waiting" | "added" | "taken" | "bad-path" | "failed";
interface ClientPlaces {
    readonly quickAccess: QuickAccessBox | null;
    readonly gameMenu: GameMenu | null;
    readonly quickAccessTabs: QuickAccessTabs | null;
    read(): Promise<ClientPlacesReport>;
    report(): ClientPlacesReport;
    subscribe(listener: () => void): () => void;
}
interface ClientPlacesOptions {
    readonly document?: Document;
    readonly now?: () => number;
    readonly later?: (task: () => void) => void;
    readonly pluginRoot?: PluginRoot;
    readonly ownElement?: OwnElement;
}
interface ClientPlacesReport {
    readonly build: string | null;
    readonly unnamedBuild: boolean;
    readonly reads: number;
    readonly records: number;
    readonly durationMs: number;
    readonly places: readonly PlaceReport[];
}
interface ClientReact {
    react(): object | undefined;
    dom(): ClientReactDom | undefined;
    report(): ClientReactReport;
}
interface ClientReactDom {
    createPortal(children: unknown, container: Element): unknown;
    readonly createRoot?: (container: Element) => ClientRoot;
}
type ClientReactMiss = "not-held" | "no-tree" | "not-clients-react" | "other-version";
interface ClientReactOptions extends ClientStoreOptions {
    readonly document?: Document;
}
interface ClientReactReport {
    readonly react: "found" | ClientReactMiss;
    readonly dom: "found" | ClientReactMiss;
    readonly roots: boolean;
    readonly version: string | null;
}
interface ClientRoot {
    render(children: unknown): void;
    unmount(): void;
}
type ClientScreen = {
    readonly screen: "downloads" | "friends" | "screenshots" | "storage" | "power";
} | {
    readonly screen: "achievements";
    readonly appId: number;
} | {
    readonly screen: "store";
    readonly appId: number;
} | {
    readonly screen: "store";
    readonly list: "wishlist" | "specials";
};
type ClientScreenName = "downloads" | "friends" | "screenshots" | "storage" | "power" | "achievements" | "store";
interface ClientScreens {
    screens(): readonly ClientScreenName[];
    addressOf(screen: ClientScreen): string | undefined;
    open(screen: ClientScreen): WindowMove;
    report(): ClientScreensReport;
}
interface ClientScreensReport {
    readonly pages: boolean;
    readonly store: boolean;
}
interface ClientSettings {
    screensaverTimeouts(): IdleTimeouts | undefined;
    setScreensaverTimeouts(timeouts: IdleTimeouts): SettingsWrite;
    suspendTimeouts(): IdleTimeouts | undefined;
    setSuspendTimeouts(timeouts: IdleTimeouts): SettingsWrite;
    screensaverShown(): boolean | undefined;
    slideshowScreenshots(): string | undefined;
    report(): ClientSettingsReport;
}
interface ClientSettingsOptions {
    readonly global?: object;
}
interface ClientSettingsReport {
    readonly store: boolean;
    readonly screensaverTimeouts: readonly PowerSource[];
    readonly suspendTimeouts: readonly PowerSource[];
    readonly writer: boolean;
    readonly navigation: boolean;
    readonly screensaverSettings: boolean;
}
interface ClientStoreOptions {
    readonly global?: object;
}
interface ClientTexts {
    text(token: string): string | undefined;
    fallbackText(token: string): string | undefined;
    report(): ClientTextsReport;
}
interface ClientTextsReport {
    readonly manager: boolean;
    readonly text: boolean;
    readonly fallback: boolean;
}
interface ClientToggleLook {
    readonly track?: string;
    readonly trackOn?: string;
    readonly thumb?: string;
    readonly thumbOn?: string;
    readonly fill?: string;
    readonly fillImage?: string;
}
interface ClientTreeOptions {
    readonly react: unknown;
    readonly global?: object;
}
interface ClientUi {
    readonly map: ClientUiMap;
    read(): Promise<ClientUiReport>;
    report(): ClientUiReport;
    subscribe(listener: () => void): () => void;
}
interface ClientUiMap {
    readonly focus?: {
        readonly FocusTarget?: Component<"focus.FocusTarget">;
        readonly buttonCodes?: ButtonCodes;
        readonly unconfirmedCodes?: ButtonCodes;
    };
    readonly choice?: {
        readonly PickerRow?: Component<"choice.PickerRow">;
    };
    readonly controls?: {
        readonly ActionButton?: Component<"controls.ActionButton">;
        readonly LabeledRow?: Component<"controls.LabeledRow">;
        readonly ToggleRow?: Component<"controls.ToggleRow">;
        readonly SliderRow?: Component<"controls.SliderRow">;
        readonly TextInput?: Component<"controls.TextInput">;
    };
    readonly page?: {
        readonly ControlGroup?: unknown;
    };
    readonly text?: {
        readonly RichText?: unknown;
    };
    readonly reportFailure: (path: string, detail: string) => void;
}
interface ClientUiOptions {
    readonly react: unknown;
    readonly pluginRoot?: PluginRoot;
    readonly document?: Document;
    readonly now?: () => number;
    readonly later?: (task: () => void) => void;
}
interface ClientUiReport {
    readonly build: string | null;
    readonly buildFrom: ClientBuildSource;
    readonly unnamedBuild: boolean;
    readonly reactVersion: string | null;
    readonly clientsReact: boolean;
    readonly reads: number;
    readonly records: number;
    readonly durationMs: number;
    readonly members: readonly MemberReport[];
}
interface Collection {
    readonly id: string;
    readonly name?: string;
    readonly dynamic: boolean;
    readonly appIds?: readonly number[];
    readonly visibleAppIds?: readonly number[];
}
type CollectionChange = {
    readonly ok: true;
    readonly result: "done" | "no-effect";
    readonly id: string;
} | {
    readonly ok: true;
    readonly result: "partial";
    readonly id: string;
    readonly left: readonly number[];
} | {
    readonly ok: false;
    readonly reason: CollectionRefusal;
};
type CollectionChoice<T> = {
    readonly all: readonly T[];
} | {
    readonly any: readonly T[];
};
interface CollectionEditor {
    create(name: string, appIds?: readonly number[]): Promise<CollectionChange>;
    createDynamic(name: string, filter: CollectionFilter): Promise<CollectionChange>;
    rename(id: string, name: string): Promise<CollectionChange>;
    add(id: string, appIds: readonly number[]): Promise<CollectionChange>;
    remove(id: string, appIds: readonly number[]): Promise<CollectionChange>;
    delete(id: string): Promise<CollectionChange>;
    report(): CollectionEditorReport;
}
interface CollectionEditorReport {
    readonly store: boolean;
    readonly ready: boolean;
    readonly confirmed?: boolean;
    readonly confirmedDynamic?: boolean;
    readonly create: boolean;
    readonly createDynamic: boolean;
    readonly rename: boolean;
    readonly add: boolean;
    readonly remove: boolean;
    readonly delete: boolean;
}
type CollectionFeature = "controller" | "local-multiplayer" | "deck-verified" | "deck-playable" | "deck-not-unsupported" | "steamos-compatible" | "steamos-not-unsupported" | "machine-verified" | "machine-playable" | "machine-not-unsupported" | "frame-verified" | "frame-playable" | "frame-not-unsupported";
interface CollectionFilter {
    readonly states?: CollectionChoice<CollectionState>;
    readonly features?: CollectionChoice<CollectionFeature>;
    readonly tags?: CollectionChoice<number>;
    readonly languages?: CollectionChoice<string>;
    readonly categories?: CollectionChoice<number>;
}
type CollectionFilterRefusal = "bad-filter" | "not-exact";
type CollectionRefusal = "unconfirmed-build" | "account-changed" | "not-offered" | "not-ready" | "not-found" | "clients" | "partners" | "dynamic" | "not-editable" | "bad-name" | "name-taken" | "bad-apps" | CollectionFilterRefusal | "failed";
type CollectionState = "installed" | "ready" | "played" | "never-played";
interface CollectionStore {
    ready(): boolean;
    collections(): readonly Collection[];
    collection(id: string): Collection | undefined;
    hidden(appId: number): boolean | undefined;
    subscribe(listener: () => void): () => void;
    report(): CollectionStoreReport;
}
interface CollectionStoreReport {
    readonly store: boolean;
    readonly stored: boolean;
    readonly lookup: boolean;
    readonly hidden: boolean;
    readonly notices: boolean;
    readonly registered: boolean;
}
interface CompatibilityMark {
    readonly component: ClientComponent<CompatibilityMarkProps> | undefined;
    read(): Promise<CompatibilityMarkReport>;
    report(): CompatibilityMarkReport;
    subscribe(listener: () => void): () => void;
}
interface CompatibilityMarkOptions {
    readonly document?: Document;
    readonly now?: () => number;
    readonly later?: (task: () => void) => void;
    readonly pluginRoot?: PluginRoot;
}
interface CompatibilityMarkProps {
    readonly category?: number;
    readonly className?: string;
}
type CompatibilityMarkReason = "not-read" | "no-tree" | "not-found" | "several-candidates" | "confirmation-failed";
interface CompatibilityMarkReport {
    readonly found: boolean;
    readonly reason?: CompatibilityMarkReason;
    readonly reads: number;
    readonly records: number;
    readonly durationMs: number;
}
type Component<Path extends string> = ClientComponent<MemberProps<Path>>;
interface ControllerCounts {
    readonly bound: number;
    readonly unbound?: number;
}
interface Controllers {
    counts(): ControllerCounts | undefined;
    subscribe(listener: () => void): () => void;
    report(): ControllersReport;
}
interface ControllersReport {
    readonly store: boolean;
    readonly bound: boolean;
    readonly unbound: boolean;
    readonly notices: number;
    readonly registered: number;
}
declare function createAccountStore(options?: ClientStoreOptions): AccountStore;
declare function createAppArt(options?: AppArtOptions): AppArtReader;
declare function createAppDetailsStore(options?: ClientStoreOptions): AppDetailsStore;
declare function createAppFront(options?: AppFrontOptions): AppFront;
declare function createAppLanguages(options?: ClientStoreOptions): AppLanguages;
declare function createAppLifecycle(options?: AppLifecycleOptions): AppLifecycle;
declare function createAppStore(options?: AppStoreOptions): AppStore;
declare function createBattery(options?: ClientStoreOptions): Battery;
declare function createClientAddresses(options?: ClientStoreOptions): ClientAddresses;
declare function createClientClasses(options?: ClientClassesOptions): ClientClasses;
declare function createClientLocale(options?: ClientStoreOptions): ClientLocale;
declare function createClientLook(options?: ClientLookOptions): ClientLookReader;
declare function createClientMounts(options: ClientTreeOptions): ClientMounts;
declare function createClientPages(options: ClientTreeOptions): ClientPages;
declare function createClientPlaces(options?: ClientPlacesOptions): ClientPlaces;
declare function createClientReact(options?: ClientReactOptions): ClientReact;
declare function createClientScreens(options?: ClientStoreOptions): ClientScreens;
declare function createClientSettings(options?: ClientSettingsOptions): ClientSettings;
declare function createClientTexts(options?: ClientStoreOptions): ClientTexts;
declare function createClientUi(options: ClientUiOptions): ClientUi;
declare function createCollectionEditor(options?: ClientStoreOptions): CollectionEditor;
declare function createCollectionStore(options?: ClientStoreOptions): CollectionStore;
declare function createCompatibilityMark(options?: CompatibilityMarkOptions): CompatibilityMark;
declare function createControllers(options?: ClientStoreOptions): Controllers;
declare function createCurrentPlayers(options?: CurrentPlayersOptions): CurrentPlayers;
declare function createDownloadQueue(options?: ClientStoreOptions): DownloadQueue;
declare function createFriendStore(options?: ClientStoreOptions): FriendStore;
declare function createGameMenu(options?: SideMenusOptions): GameMenuNotice;
declare function createGameMenuOpener(options: GameMenuOpenerOptions): GameMenuOpener;
declare function createHomeSections(options: HomeSectionsOptions): HomeSections;
declare function createInstallFolders(options?: ClientStoreOptions): InstallFolders;
declare function createMainWindow(options?: ClientStoreOptions): MainWindow;
declare function createNamedRoamingKeys(options: NamedRoamingKeysOptions): RoamingKeys;
declare function createNativeFocus(options?: ClientStoreOptions): NativeFocus;
declare function createNativeToaster(options?: NativeToasterOptions): NativeToaster;
declare function createNativeToasts(options?: NativeToastsOptions): NativeToasts;
declare function createOnScreenKeyboard(options?: ClientStoreOptions): OnScreenKeyboard;
declare function createQuickAccessFold(options: QuickAccessFoldOptions): QuickAccessFold;
declare function createQuickAccessSections(options: QuickAccessSectionsOptions): QuickAccessSections;
declare function createQuickAccessSides(options: QuickAccessSidesOptions): QuickAccessSides;
declare function createQuickAccessSpace(options: QuickAccessSpaceOptions): QuickAccessSpace;
declare function createQuickAccessTab(options: QuickAccessTabOptions): QuickAccessTab;
declare function createReducedMotion(options?: ClientStoreOptions): ReducedMotion;
declare function createRoamingKeys(options: RoamingKeysOptions): RoamingKeys;
declare function createRoamingStorage(options?: ClientStoreOptions): RoamingStorage;
declare function createScheduledUpdates(options?: ClientStoreOptions): ScheduledUpdates;
declare function createScreenshots(options?: ClientStoreOptions): Screenshots;
declare function createSideMenus(options?: SideMenusOptions): SideMenus;
declare function createStoreLanguages(options?: StoreLanguagesOptions): StoreLanguages;
declare function createSystemInfo(options?: ClientStoreOptions): SystemInfoReader;
declare function createThemePresence(options?: ThemePresenceOptions): ThemePresence;
declare function createWishlist(options?: WishlistOptions): Wishlist;
interface CurrentPlayers {
    read(appId: number, options?: CurrentPlayersReadOptions): Promise<CurrentPlayersRead>;
    address(appId: number): string | undefined;
    report(): CurrentPlayersReport;
}
interface CurrentPlayersAnswer {
    readonly ok: boolean;
    json(): Promise<unknown>;
}
type CurrentPlayersFetch = (address: string, init?: {
    readonly signal?: AbortSignal;
}) => Promise<CurrentPlayersAnswer>;
interface CurrentPlayersOptions {
    readonly fetch?: CurrentPlayersFetch;
}
type CurrentPlayersRead = {
    readonly ok: true;
    readonly count: number;
} | {
    readonly ok: false;
    readonly reason: CurrentPlayersRefusal;
};
interface CurrentPlayersReadOptions {
    readonly signal?: AbortSignal;
}
type CurrentPlayersRefusal = "bad-app" | "unreachable" | "refused" | "no-count";
interface CurrentPlayersReport {
    readonly fetch: boolean;
}
interface DownloadItem {
    readonly appId: number;
    readonly completed?: boolean;
    readonly active?: boolean;
    readonly paused?: boolean;
    readonly queueIndex?: number;
    readonly completedAt?: number;
}
interface DownloadProgress {
    readonly appId?: number;
    readonly percent?: number;
    readonly secondsLeft?: number;
    readonly bytesPerSecond?: number;
    readonly paused?: boolean;
}
interface DownloadQueue {
    items(): readonly DownloadItem[];
    progress(): DownloadProgress | undefined;
    subscribe(listener: () => void): () => void;
    report(): DownloadQueueReport;
}
interface DownloadQueueReport {
    readonly store: boolean;
    readonly queue: boolean;
    readonly overview: boolean;
    readonly notice: boolean;
}
interface Friend {
    readonly steamId?: string;
    readonly name?: string;
    readonly nickname?: string;
    readonly state?: PersonaState;
    readonly inGame?: boolean;
    readonly avatarUrl?: string;
    readonly avatarHash?: string;
    readonly playingAppId?: number;
    readonly lastSeenPlayingAppId?: number;
    readonly lastSeenPlayingAt?: number;
}
interface FriendGroup {
    readonly id: number;
    readonly name?: string;
    readonly memberIds: readonly string[];
}
interface FriendStore {
    friends(): readonly Friend[] | undefined;
    self(): Friend | undefined;
    groups(): readonly FriendGroup[] | undefined;
    subscribe(listener: () => void): () => void;
    report(): FriendStoreReport;
}
interface FriendStoreReport {
    readonly store: boolean;
    readonly list: boolean;
    readonly self: boolean;
    readonly groups: boolean;
    readonly notice: boolean;
    readonly registered: boolean;
}
interface GameMenu {
    readonly menu: unknown;
    readonly entry: unknown;
    readonly submenu: unknown;
    readonly initialItem: Readonly<Record<string, unknown>>;
    topLevelOf(output: unknown): MenuList | null;
}
type GameMenuCheck = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: GameMenuMiss;
};
type GameMenuMiss = "no-menu-yet" | "not-offered" | "unknown-app" | "detached" | "other-window" | "side-menu-open" | "hidden" | "not-focused" | "no-manager";
interface GameMenuNotice {
    subscribe(listener: () => void): () => void;
    report(): GameMenuNoticeReport;
}
interface GameMenuNoticeReport {
    readonly manager: boolean;
    readonly listening: boolean;
}
interface GameMenuOpener {
    offered(): boolean;
    check(appId: number, anchor: Element): GameMenuCheck;
    open(appId: number, anchor: Element, onClosed?: () => void): GameMenuOpening;
    subscribe(listener: () => void): () => void;
}
interface GameMenuOpenerOptions extends SideMenusOptions {
    readonly places: ClientPlaces;
    readonly react: unknown;
}
type GameMenuOpening = {
    readonly ok: true;
    readonly close: () => void;
} | {
    readonly ok: false;
    readonly reason: GameMenuRefusal;
};
type GameMenuRefusal = GameMenuMiss | "refused";
interface HomeBlocks {
    readonly recents: Element | null;
    readonly tabs: Element | null;
}
type HomeBlockState = "shown" | "hidden" | HomeSectionMiss;
interface HomeCardSize {
    readonly width: number;
    readonly height: number;
}
interface HomeCardSizes {
    readonly portrait: HomeCardSize;
    readonly wide: HomeCardSize | null;
    readonly gap: number;
}
type HomePlace = "top" | "before-recents" | "after-recents" | "end";
type HomeSectionMiss = "pending" | "unsupported" | "not-found";
interface HomeSectionOptions {
    readonly order?: number;
}
interface HomeSections {
    offer(place: HomePlace): true | HomeSectionMiss;
    subscribe(listener: () => void): () => void;
    draw(place: HomePlace, node: unknown, options?: HomeSectionOptions): void;
    blocks(): HomeBlocks;
    setHidden(block: keyof HomeBlocks, hidden: boolean): void;
    hiding(block: keyof HomeBlocks): HomeBlockState;
    stopNear(element: Element, side: "above" | "below"): Element | null;
    cardSizes(): HomeCardSizes | null;
    subscribeCardSizes(listener: (sizes: HomeCardSizes | null) => void): () => void;
    stop(): void;
}
interface HomeSectionsOptions extends ClientStoreOptions {
    readonly react: unknown;
    readonly root: (element: Element) => unknown;
}
interface IdleTimeouts {
    readonly onPower?: number;
    readonly onBattery?: number;
}
declare function ignoreStrayPress(page: Document): () => void;
interface InstallFolder {
    readonly index: number;
    readonly path?: string;
    readonly label?: string;
    readonly drive?: string;
    readonly isDefault: boolean;
    readonly mounted?: boolean;
    readonly fixed?: boolean;
    readonly capacityBytes?: number;
    readonly freeBytes?: number;
    readonly usedBytes?: number;
    readonly apps?: number;
}
interface InstallFolders {
    list(): readonly InstallFolder[] | undefined;
    defaultFolder(): InstallFolder | undefined;
    subscribe(listener: () => void): () => void;
    report(): InstallFoldersReport;
}
interface InstallFoldersReport {
    readonly store: boolean;
    readonly listed: number;
    readonly notice: boolean;
}
declare function isClientRoamingKey(name: string): boolean;
interface KeyboardInput {
    onKey(key: string): void;
    onEnter?(): void;
    onClose?(): void;
}
type KeyboardOpening = {
    readonly ok: true;
    close(): void;
} | {
    readonly ok: false;
    readonly reason: KeyboardRefusal;
};
type KeyboardRefusal = "not-connected" | "no-keyboard" | "refused";
interface KindValues {
    readonly text: string;
    readonly number: number;
    readonly boolean: boolean;
    readonly function: (...args: unknown[]) => void;
    readonly node: unknown;
    readonly list: readonly unknown[];
}
interface KnownAccount {
    readonly steamId: string;
    readonly personaName?: string;
}
interface KnownStoreLanguages {
    readonly version: 1;
    readonly apps: Readonly<Record<string, StoreLanguageTable>>;
}
type LanguageSupport = "supported" | "unsupported" | "unknown";
interface LibraryTag {
    readonly id: number;
    readonly name?: string;
    readonly apps: number;
}
interface LibraryTags {
    readonly tags: readonly LibraryTag[];
    readonly apps: number;
    readonly tagged: number;
    readonly untagged: number;
    readonly unread: number;
    readonly unnamed: number;
}
type LifecycleNotice = "lifetime" | "suspend" | "resume" | "activity";
interface MainWindow {
    view(): Window | undefined;
    path(): string | undefined;
    sideMenu(): number | undefined;
    subscribe(listener: () => void): () => void;
    open(path: string): WindowMove;
    openApp(appId: number): WindowMove;
    openCollection(id: string): WindowMove;
    openWeb(address: string): WindowMove;
    back(): WindowMove;
    closeSideMenus(): WindowMove;
    focusOn(element: Element): WindowMove;
    report(): MainWindowReport;
}
interface MainWindowReport {
    readonly instance: boolean;
    readonly view: boolean;
    readonly history: boolean;
    readonly menus: boolean;
    readonly open: boolean;
    readonly back: boolean;
    readonly openWeb: boolean;
    readonly closeSideMenus: boolean;
    readonly focus: boolean;
}
type MemberProps<Path extends string> = {
    readonly [Name in keyof ReliedOf<Path>]?: Name extends keyof CallsOf<Path> ? Called<CallsOf<Path>[Name]> : KindValues[Extract<ReliedOf<Path>[Name], ReliedKind>];
} & {
    readonly [prop: string]: unknown;
};
interface MemberReport {
    readonly path: string;
    readonly found: boolean;
    readonly reason?: AbsentReason;
    readonly detail?: string;
    readonly durationMs: number;
    readonly verifiedBuilds: readonly string[];
    readonly readsLeft: number;
    readonly canJoin: boolean;
}
interface MenuList {
    readonly list: readonly unknown[];
    readonly appId: number;
    readonly own: number;
    readonly others: number;
}
interface NamedRoamingKeysOptions extends ClientStoreOptions {
    readonly names: readonly string[];
}
interface NativeFocus {
    focus(element: Element, options?: NativeFocusMoveOptions): NativeFocusMove;
    holds(element: Element): boolean;
    current(document: Document): Element | null;
    report(): NativeFocusReport;
}
type NativeFocusMove = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: NativeFocusRefusal;
};
interface NativeFocusMoveOptions {
    readonly by?: "application" | "controller";
}
type NativeFocusRefusal = "detached" | "not-focusable" | "refused" | "not-held";
interface NativeFocusReport {
    readonly controller: boolean;
}
interface NativeToast {
    readonly title: string;
    readonly durationMs?: number;
    readonly key?: string;
}
interface NativeToaster {
    toast(input: NativeToasterInput): NativeToasterSend;
    report(): NativeToasterReport;
    stop(): void;
}
interface NativeToasterClasses {
    readonly panel: string;
    readonly logo?: string;
    readonly title?: string;
    readonly body?: string;
}
type NativeToasterClicks = "untried" | "unconfirmed" | "reached";
interface NativeToasterInput {
    readonly title: string;
    readonly body?: string;
    readonly logo?: string;
    readonly durationMs?: number;
    readonly key?: string;
    readonly onClick?: () => void;
    readonly draw?: ToastDraw;
}
type NativeToasterLook = "given" | "client" | "fallback";
interface NativeToasterOptions extends NativeToastsOptions {
    readonly toasts?: NativeToasts;
    readonly waitingMax?: number;
    readonly classes?: NativeToasterClasses;
}
type NativeToasterOutcome = NativeToastOutcome | "dropped";
type NativeToasterRefusal = "unsupported" | "duplicate" | "empty" | "failed" | "stopped";
interface NativeToasterReport {
    readonly toasts: NativeToastsReport;
    readonly waiting: number;
    readonly dropped: number;
    readonly lastRefusal: NativeToasterRefusal | null;
    readonly look: NativeToasterLook | null;
    readonly clicks: NativeToasterClicks;
    readonly stopped: boolean;
}
type NativeToasterSend = NativeToasterTicket | {
    readonly ok: false;
    readonly reason: NativeToasterRefusal;
};
interface NativeToasterTicket {
    readonly ok: true;
    readonly outcome: Promise<NativeToasterOutcome>;
    end(): void;
}
type NativeToastOutcome = "shown" | "unknown" | "failed";
type NativeToastRefusal = "unsupported" | "busy" | "duplicate" | "empty" | "failed";
interface NativeToasts {
    show(toast: NativeToast, draw: ToastDraw): NativeToastSend;
    ready(): boolean;
    subscribe(listener: () => void): () => void;
    report(): NativeToastsReport;
}
type NativeToastSend = {
    readonly ok: true;
    readonly outcome: Promise<NativeToastOutcome>;
    end(): void;
} | {
    readonly ok: false;
    readonly reason: NativeToastRefusal;
};
interface NativeToastsOptions extends ClientStoreOptions {
    readonly document?: Document;
    readonly userAgent?: string;
}
interface NativeToastsReport {
    readonly window: boolean;
    readonly opening: boolean;
    readonly unnamedBuild: boolean;
    readonly busy: boolean;
    readonly off: boolean;
}
interface OnScreenKeyboard {
    open(field: Element, input: KeyboardInput): KeyboardOpening;
    shown(): boolean | undefined;
    report(): OnScreenKeyboardReport;
}
interface OnScreenKeyboardReport {
    readonly keyboard: boolean;
    readonly showing: boolean;
    readonly open: boolean;
}
type OwnElement = (element: unknown) => boolean;
type PersonaState = "offline" | "online" | "busy" | "away" | "snooze" | "looking-to-trade" | "looking-to-play" | "invisible";
type PlaceName = "quickAccess" | "gameMenu" | "quickAccessTabs";
type PlaceReason = "not-read" | "not-found" | "several-candidates" | "confirmation-failed" | "unverified" | "no-tree" | "not-reached";
interface PlaceReport {
    readonly name: PlaceName;
    readonly found: boolean;
    readonly reason?: PlaceReason;
    readonly detail?: string;
    readonly durationMs: number;
    readonly verifiedBuilds: readonly string[];
    readonly readsLeft: number;
    readonly canJoin: boolean;
}
type PluginRoot = (element: Element) => boolean;
type PowerSource = keyof IdleTimeouts;
type QuickAccessAnchor = "top" | "end" | "before-overlay-level" | "after-overlay-level";
interface QuickAccessAnchorPoint {
    readonly holder: Element;
    readonly before: Element | null;
    readonly navigation: QuickAccessNavigation;
    readonly contexts: readonly QuickAccessContext[];
}
interface QuickAccessArea {
    readonly document: Document;
    readonly left: number;
    readonly width: number;
    readonly height: number;
}
interface QuickAccessBox {
    element(): Element | null;
    panelDocument(): Document | null;
    measure(): QuickAccessMeasure | null;
}
interface QuickAccessContext {
    readonly context: object;
    readonly value: unknown;
}
interface QuickAccessFold {
    fold(layer: HTMLElement, onUnfold: () => void): Promise<QuickAccessFolding>;
    unfold(): void;
}
type QuickAccessFolding = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: QuickAccessFoldRefusal;
};
interface QuickAccessFoldOptions extends ClientStoreOptions {
    readonly places: ClientPlaces;
}
type QuickAccessFoldRefusal = "not-found" | "not-ready" | "closed" | "wide" | "taken" | "no-layer" | "no-focus" | "not-moved" | "ended";
interface QuickAccessMeasure {
    readonly shown: boolean;
    readonly wide: boolean;
    readonly narrow: number | null;
    readonly window: {
        readonly width: number;
        readonly height: number;
    };
}
interface QuickAccessNavigation {
    readonly context: object;
    readonly value: object;
}
type QuickAccessOpening = {
    readonly ok: true;
    readonly wasOpen: boolean;
} | {
    readonly ok: false;
    readonly reason: QuickAccessOpeningRefusal;
};
type QuickAccessOpeningRefusal = "no-window" | "not-offered" | "other-menu" | "closing" | "refused" | "not-opened";
type QuickAccessSectionMiss = "not-read" | "unverified" | "not-found" | "gone" | "not-in-strip" | "not-mounted" | "no-level-control" | "lost";
interface QuickAccessSectionOptions {
    readonly order?: number;
}
interface QuickAccessSections {
    offer(tab: QuickAccessTabName, anchor: QuickAccessAnchor): true | QuickAccessSectionMiss;
    subscribe(listener: () => void): () => void;
    draw(tab: QuickAccessTabName, anchor: QuickAccessAnchor, node: unknown, options?: QuickAccessSectionOptions): void;
    stop(): void;
}
interface QuickAccessSectionsOptions {
    readonly places: ClientPlaces;
    readonly react: unknown;
    readonly root: (element: Element) => unknown;
}
type QuickAccessSide = "left" | "right";
interface QuickAccessSideArea {
    readonly element: Element;
    readonly node: unknown;
}
interface QuickAccessSideChange {
    readonly side: QuickAccessSide;
    readonly state: QuickAccessSideState;
}
interface QuickAccessSides {
    draw(side: QuickAccessSide, area: QuickAccessSideArea | null): void;
    enter(side: QuickAccessSide): boolean;
    back(): boolean;
    state(side: QuickAccessSide): QuickAccessSideState;
    subscribe(listener: (change: QuickAccessSideChange) => void): () => void;
    subscribeAsks(listener: (side: QuickAccessSide) => void): () => void;
    stop(): void;
}
interface QuickAccessSidesOptions extends ClientStoreOptions {
    readonly places: ClientPlaces;
    readonly react: unknown;
    readonly root: (element: Element) => unknown;
}
type QuickAccessSideState = "off" | "closed" | "not-found" | "no-focus-target" | "ready";
interface QuickAccessSpace {
    open(): SpaceOpening;
    area(): QuickAccessArea | null;
    state(): QuickAccessSpaceState;
    subscribe(listener: () => void): () => void;
}
interface QuickAccessSpaceOptions {
    readonly places: ClientPlaces;
    readonly minWidth?: number;
}
type QuickAccessSpaceState = "closed" | "opening" | "open";
interface QuickAccessTab {
    readonly key: number;
    show(content: QuickAccessTabContent): QuickAccessTabState;
    remove(): void;
    state(): QuickAccessTabState;
    subscribe(onState: (state: QuickAccessTabState) => void): () => void;
}
interface QuickAccessTabContent {
    readonly icon: unknown;
    readonly label: string;
    readonly panel: unknown;
    readonly title?: unknown;
}
type QuickAccessTabMiss = "gone" | "not-in-strip" | "not-mounted" | "no-rows" | "no-level-control" | "no-navigation";
type QuickAccessTabName = "notifications" | "friends" | "quick-settings" | "performance" | "soundtrack" | "help";
interface QuickAccessTabOptions {
    readonly places: ClientPlaces;
    readonly id: string;
    readonly key?: number;
    readonly order?: number;
}
interface QuickAccessTabRows {
    readonly holder: Element;
    readonly rows: readonly Element[];
}
interface QuickAccessTabs {
    inStrip(): readonly QuickAccessTabName[];
    rows(tab: QuickAccessTabName): QuickAccessTabRows | QuickAccessTabMiss;
    overlayLevel(): Element | QuickAccessTabMiss;
    anchor(tab: QuickAccessTabName, anchor: QuickAccessAnchor): QuickAccessAnchorPoint | QuickAccessTabMiss;
}
type QuickAccessTabState = "off" | "not-found" | "shown" | "key-taken" | "newer-copy";
interface ReducedMotion {
    reduced(): boolean | undefined;
    subscribe(listener: (reduced: boolean | undefined) => void): () => void;
    report(): ReducedMotionReport;
}
interface ReducedMotionReport {
    readonly client?: boolean;
    readonly system?: boolean;
    readonly clientNotice: boolean;
    readonly systemNotice: boolean;
    readonly listening: boolean;
}
declare const RELIED_PROPS: readonly [
    {
        readonly path: "focus.FocusTarget";
        readonly props: {
            readonly onActivate: "function";
            readonly onOKButton: "function";
            readonly onCancelButton: "function";
            readonly onCancel: "function";
            readonly onButtonDown: "function";
            readonly onSecondaryButton: "function";
            readonly onOptionsButton: "function";
            readonly onMenuButton: "function";
            readonly onContextMenu: "function";
            readonly onGamepadDirection: "function";
            readonly onMoveUp: "function";
            readonly onMoveDown: "function";
            readonly onMoveLeft: "function";
            readonly onMoveRight: "function";
            readonly onGamepadFocus: "function";
            readonly onFocus: "function";
            readonly onFocusWithin: "function";
            readonly focusable: "boolean";
            readonly preferredFocus: "boolean";
            readonly autoFocus: "boolean";
            readonly noFocusRing: "boolean";
            readonly childFocusDisabled: "boolean";
            readonly focusableIfEmpty: "boolean";
            readonly fnCanTakeFocus: "function";
            readonly navEntryPreferPosition: "number";
            readonly "flow-children": "text";
            readonly focusClassName: "text";
            readonly onOKActionDescription: "text";
            readonly onSecondaryActionDescription: "text";
            readonly onOptionsActionDescription: "text";
            readonly onMenuActionDescription: "text";
        };
        readonly calls: {
            readonly onActivate: readonly [
                "button-event"
            ];
            readonly onOKButton: readonly [
                "button-event"
            ];
            readonly onCancelButton: readonly [
                "button-event"
            ];
            readonly onCancel: readonly [
                "button-event"
            ];
            readonly onButtonDown: readonly [
                "button-event"
            ];
            readonly onSecondaryButton: readonly [
                "button-event"
            ];
            readonly onOptionsButton: readonly [
                "button-event"
            ];
            readonly onMenuButton: readonly [
                "button-event"
            ];
            readonly onGamepadDirection: readonly [
                "button-event"
            ];
            readonly onMoveUp: readonly [
                "button"
            ];
            readonly onMoveDown: readonly [
                "button"
            ];
            readonly onMoveLeft: readonly [
                "button"
            ];
            readonly onMoveRight: readonly [
                "button"
            ];
            readonly onFocusWithin: readonly [
                "boolean"
            ];
        };
    },
    {
        readonly path: "choice.PickerRow";
        readonly props: {
            readonly label: "text";
            readonly rgOptions: "list";
            readonly selectedOption: "text";
            readonly onChange: "function";
            readonly disabled: "boolean";
        };
        readonly calls: {
            readonly onChange: readonly [
                "option"
            ];
        };
    },
    {
        readonly path: "controls.ActionButton";
        readonly props: {
            readonly onClick: "function";
            readonly disabled: "boolean";
            readonly children: "node";
        };
    },
    {
        readonly path: "controls.LabeledRow";
        readonly props: {
            readonly label: "text";
            readonly description: "text";
            readonly children: "node";
        };
    },
    {
        readonly path: "controls.ToggleRow";
        readonly props: {
            readonly label: "text";
            readonly description: "text";
            readonly checked: "boolean";
            readonly disabled: "boolean";
            readonly onChange: "function";
        };
        readonly calls: {
            readonly onChange: readonly [
                "boolean"
            ];
        };
    },
    {
        readonly path: "controls.SliderRow";
        readonly props: {
            readonly label: "text";
            readonly description: "text";
            readonly icon: "node";
            readonly value: "number";
            readonly min: "number";
            readonly max: "number";
            readonly step: "number";
            readonly disabled: "boolean";
            readonly onChange: "function";
        };
        readonly calls: {
            readonly onChange: readonly [
                "number"
            ];
        };
    },
    {
        readonly path: "controls.TextInput";
        readonly props: {
            readonly value: "text";
            readonly placeholder: "text";
            readonly className: "text";
            readonly onChange: "function";
        };
    },
    {
        readonly path: "page.ControlGroup";
        readonly props: {
            readonly title: "text";
            readonly children: "node";
        };
    },
    {
        readonly path: "text.RichText";
        readonly props: {
            readonly text: "text";
        };
    }
];
type ReliedKind = "text" | "number" | "boolean" | "function" | "node" | "list";
type ReliedOf<Path extends string> = [
    RowOf<Path>
] extends [
    never
] ? Record<never, never> : RowOf<Path>["props"];
interface RoamingKeys {
    read(key: string): Promise<string | undefined>;
    write(key: string, text: string): Promise<void>;
    readonly remove: ((key: string) => Promise<void>) | undefined;
    report(): RoamingKeysReport;
}
interface RoamingKeysError extends Error {
    readonly reason: RoamingKeysRefusal;
    readonly cause?: unknown;
}
interface RoamingKeysOptions extends ClientStoreOptions {
    readonly prefix: string;
}
type RoamingKeysRefusal = "bad-key" | "bad-text" | "not-offered" | "account-changed" | "refused" | "unconfirmed";
interface RoamingKeysReport {
    readonly read: boolean;
    readonly write: boolean;
    readonly remove: boolean;
}
interface RoamingStorage {
    read(key: string): Promise<string | undefined>;
    report(): RoamingStorageReport;
}
interface RoamingStorageReport {
    readonly read: boolean;
}
type Row = (typeof RELIED_PROPS)[number];
type RowOf<Path extends string> = Extract<Row, {
    readonly path: Path;
}>;
interface RunningApp {
    readonly appId: number;
    readonly name?: string;
    readonly since?: number;
}
interface ScheduledUpdates {
    isScheduled(appId: number): boolean | undefined;
    subscribe(listener: () => void): () => void;
}
interface Screenshot {
    readonly appId: number;
    readonly path: string;
    readonly address?: string;
    readonly thumbnail?: string;
    readonly takenAt?: number;
    readonly width?: number;
    readonly height?: number;
}
interface Screenshots {
    count(): Promise<number | undefined>;
    range(start: number, end: number): Promise<readonly Screenshot[] | undefined>;
    last(): Promise<Screenshot | undefined>;
    subscribe(listener: () => void): () => void;
    report(): ScreenshotsReport;
}
interface ScreenshotsReport {
    readonly count: boolean;
    readonly range: boolean;
    readonly last: boolean;
    readonly notice: boolean;
}
type SettingsRefusal = "nothing-given" | "out-of-range" | "unknown-setting" | "no-writer" | "refused";
type SettingsWrite = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: SettingsRefusal;
};
type SideMenu = "main-menu" | "quick-access";
interface SideMenus {
    open(): SideMenu | null | undefined;
    shown(menu: SideMenu): boolean | undefined;
    openQuickAccess(): Promise<QuickAccessOpening>;
    subscribe(listener: () => void): () => void;
    report(): SideMenusReport;
}
interface SideMenusOptions extends ClientStoreOptions {
    readonly document?: Document;
}
interface SideMenusReport {
    readonly store: boolean;
    readonly windows: readonly SideMenu[];
    readonly listening: boolean;
    readonly opensQuickAccess: boolean;
}
interface SignedInUser {
    readonly steamId: string;
    readonly countryCode?: string;
}
type SpaceOpening = {
    readonly ok: true;
    undo(): void;
} | {
    readonly ok: false;
    readonly reason: SpaceRefusal;
};
type SpaceRefusal = "not-found" | "closed" | "taken" | "too-narrow" | "no-writer" | "refused";
interface StoreLanguages {
    languages(appId: number): StoreLanguageTable | undefined;
    support(appId: number, language: string): StoreLanguageSupport;
    requestOverNetwork(appIds: readonly number[], options?: StoreLanguagesRequestOptions): Promise<void>;
    subscribe(listener: (appIds: readonly number[]) => void): () => void;
    known(): KnownStoreLanguages;
    report(): StoreLanguagesReport;
}
interface StoreLanguagesOptions extends ClientStoreOptions {
    readonly known?: unknown;
}
interface StoreLanguagesReport {
    readonly request: boolean;
    readonly known: number;
    readonly asking: number;
}
interface StoreLanguagesRequestOptions {
    readonly signal?: AbortSignal;
    readonly olderThan?: number;
}
interface StoreLanguageSupport {
    readonly interface: LanguageSupport;
    readonly audio: LanguageSupport;
    readonly subtitles: LanguageSupport;
}
interface StoreLanguageTable {
    readonly at: number;
    readonly complete: boolean;
    readonly interface: readonly string[];
    readonly audio: readonly string[];
    readonly subtitles: readonly string[];
}
interface SystemInfo {
    readonly osVariantId?: string;
    readonly steamUiVersion?: string;
    readonly steamVersion?: number;
    readonly clientVersion?: string;
}
interface SystemInfoReader {
    info(): Promise<SystemInfo | undefined>;
    subscribeDisplay(listener: () => void): () => void;
    report(): SystemInfoReport;
}
interface SystemInfoReport {
    readonly info: boolean;
    readonly displayNotice: boolean;
    readonly displayRegistered: boolean;
}
interface ThemePresence {
    present(): boolean | undefined;
    subscribe(listener: (present: boolean | undefined) => void): () => void;
    report(): ThemePresenceReport;
}
interface ThemePresenceOptions extends ClientStoreOptions {
    readonly document?: Document;
    readonly later?: (task: () => void) => void;
}
interface ThemePresenceReport {
    readonly clientSheets: number;
    readonly knownClasses: number;
    readonly otherSheets: number;
    readonly restyling: number;
    readonly unreadable: number;
    readonly following: boolean;
}
type TimeFormat = "12h" | "24h";
type ToastDraw = (frame: ToastFrame) => (() => void) | undefined;
interface ToastFrame {
    readonly document: Document;
    readonly element: HTMLElement;
    readonly width: number;
    readonly height: number;
    readonly clientToast?: Element;
}
type WindowMove = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: WindowMoveRefusal;
};
type WindowMoveRefusal = "no-window" | "bad-path" | "not-focusable" | "not-offered" | "refused";
interface Wishlist {
    session(options?: WishlistReadOptions): Promise<WishlistRead>;
    account(steamId: string, options?: WishlistReadOptions): Promise<WishlistRead>;
    report(): WishlistReport;
}
interface WishlistAnswer {
    readonly ok: boolean;
    json(): Promise<unknown>;
}
type WishlistFetch = (address: string, init?: {
    readonly signal?: AbortSignal;
    readonly credentials?: "include";
}) => Promise<WishlistAnswer>;
interface WishlistItem {
    readonly appId: number;
    readonly addedAt?: number;
}
interface WishlistOptions {
    readonly fetch?: WishlistFetch;
}
type WishlistRead = {
    readonly ok: true;
    readonly items: readonly WishlistItem[];
} | {
    readonly ok: false;
    readonly reason: WishlistRefusal;
};
interface WishlistReadOptions {
    readonly signal?: AbortSignal;
}
type WishlistRefusal = "bad-account" | "unreachable" | "refused" | "no-list";
interface WishlistReport {
    readonly fetch: boolean;
}
export {
  APP_ART_ORIGINS,
  AbsentReason,
  AccountStore,
  AccountStoreReport,
  AppAchievement,
  AppAchievementProgress,
  AppAchievementsRead,
  AppArt,
  AppArtOptions,
  AppArtReader,
  AppAssets,
  AppCopy,
  AppDescriptions,
  AppDetails,
  AppDetailsReport,
  AppDetailsStore,
  AppFront,
  AppFrontAnswer,
  AppFrontCheck,
  AppFrontMiss,
  AppFrontOptions,
  AppFrontRefusal,
  AppLanguages,
  AppLanguagesReport,
  AppLaunch,
  AppLaunchRefusal,
  AppLifecycle,
  AppLifecycleEvent,
  AppLifecycleKind,
  AppLifecycleOptions,
  AppLifecycleReport,
  AppOverview,
  AppOverviewField,
  AppStore,
  AppStoreOptions,
  AppStoreReport,
  ArtKind,
  Battery,
  BatteryReport,
  BatteryStateReport,
  ButtonCodes,
  ButtonName,
  CLIENT_SCREEN_PAGES,
  ClassGroupMiss,
  ClassGroupName,
  ClassGroupSource,
  ClientAddresses,
  ClientAddressesReport,
  ClientBuildSource,
  ClientButton,
  ClientButtonLook,
  ClientClasses,
  ClientClassesOptions,
  ClientClassesReport,
  ClientComponent,
  ClientFocusLook,
  ClientFocusRingLook,
  ClientLocale,
  ClientLocaleReport,
  ClientLook,
  ClientLookOptions,
  ClientLookReader,
  ClientMount,
  ClientMountState,
  ClientMounts,
  ClientMountsReport,
  ClientNewBadgeLook,
  ClientOption,
  ClientPage,
  ClientPageFrame,
  ClientPageState,
  ClientPages,
  ClientPagesReport,
  ClientPlaces,
  ClientPlacesOptions,
  ClientPlacesReport,
  ClientReact,
  ClientReactDom,
  ClientReactMiss,
  ClientReactOptions,
  ClientReactReport,
  ClientRoot,
  ClientScreen,
  ClientScreenName,
  ClientScreens,
  ClientScreensReport,
  ClientSettings,
  ClientSettingsOptions,
  ClientSettingsReport,
  ClientStoreOptions,
  ClientTexts,
  ClientTextsReport,
  ClientToggleLook,
  ClientTreeOptions,
  ClientUi,
  ClientUiMap,
  ClientUiOptions,
  ClientUiReport,
  Collection,
  CollectionChange,
  CollectionChoice,
  CollectionEditor,
  CollectionEditorReport,
  CollectionFeature,
  CollectionFilter,
  CollectionRefusal,
  CollectionState,
  CollectionStore,
  CollectionStoreReport,
  CompatibilityMark,
  CompatibilityMarkOptions,
  CompatibilityMarkProps,
  CompatibilityMarkReason,
  CompatibilityMarkReport,
  ControllerCounts,
  Controllers,
  ControllersReport,
  CurrentPlayers,
  CurrentPlayersAnswer,
  CurrentPlayersFetch,
  CurrentPlayersOptions,
  CurrentPlayersRead,
  CurrentPlayersReadOptions,
  CurrentPlayersRefusal,
  CurrentPlayersReport,
  DownloadItem,
  DownloadProgress,
  DownloadQueue,
  DownloadQueueReport,
  Friend,
  FriendGroup,
  FriendStore,
  FriendStoreReport,
  GameMenu,
  GameMenuCheck,
  GameMenuMiss,
  GameMenuNotice,
  GameMenuNoticeReport,
  GameMenuOpener,
  GameMenuOpenerOptions,
  GameMenuOpening,
  GameMenuRefusal,
  HomeBlockState,
  HomeBlocks,
  HomeCardSize,
  HomeCardSizes,
  HomePlace,
  HomeSectionMiss,
  HomeSectionOptions,
  HomeSections,
  HomeSectionsOptions,
  IdleTimeouts,
  InstallFolder,
  InstallFolders,
  InstallFoldersReport,
  KeyboardInput,
  KeyboardOpening,
  KeyboardRefusal,
  KnownAccount,
  KnownStoreLanguages,
  LanguageSupport,
  LibraryTag,
  LibraryTags,
  LifecycleNotice,
  MainWindow,
  MainWindowReport,
  MemberProps,
  MemberReport,
  MenuList,
  NamedRoamingKeysOptions,
  NativeFocus,
  NativeFocusMove,
  NativeFocusMoveOptions,
  NativeFocusRefusal,
  NativeFocusReport,
  NativeToast,
  NativeToastOutcome,
  NativeToastRefusal,
  NativeToastSend,
  NativeToaster,
  NativeToasterClasses,
  NativeToasterClicks,
  NativeToasterInput,
  NativeToasterLook,
  NativeToasterOptions,
  NativeToasterOutcome,
  NativeToasterRefusal,
  NativeToasterReport,
  NativeToasterSend,
  NativeToasterTicket,
  NativeToasts,
  NativeToastsOptions,
  NativeToastsReport,
  OnScreenKeyboard,
  OnScreenKeyboardReport,
  OwnElement,
  PersonaState,
  PlaceName,
  PlaceReason,
  PlaceReport,
  PluginRoot,
  PowerSource,
  QuickAccessAnchor,
  QuickAccessAnchorPoint,
  QuickAccessArea,
  QuickAccessBox,
  QuickAccessContext,
  QuickAccessFold,
  QuickAccessFoldOptions,
  QuickAccessFoldRefusal,
  QuickAccessFolding,
  QuickAccessMeasure,
  QuickAccessNavigation,
  QuickAccessOpening,
  QuickAccessOpeningRefusal,
  QuickAccessSectionMiss,
  QuickAccessSectionOptions,
  QuickAccessSections,
  QuickAccessSectionsOptions,
  QuickAccessSide,
  QuickAccessSideArea,
  QuickAccessSideChange,
  QuickAccessSideState,
  QuickAccessSides,
  QuickAccessSidesOptions,
  QuickAccessSpace,
  QuickAccessSpaceOptions,
  QuickAccessSpaceState,
  QuickAccessTab,
  QuickAccessTabContent,
  QuickAccessTabMiss,
  QuickAccessTabName,
  QuickAccessTabOptions,
  QuickAccessTabRows,
  QuickAccessTabState,
  QuickAccessTabs,
  ReducedMotion,
  ReducedMotionReport,
  RoamingKeys,
  RoamingKeysError,
  RoamingKeysOptions,
  RoamingKeysRefusal,
  RoamingKeysReport,
  RoamingStorage,
  RoamingStorageReport,
  RunningApp,
  ScheduledUpdates,
  Screenshot,
  Screenshots,
  ScreenshotsReport,
  SettingsRefusal,
  SettingsWrite,
  SideMenu,
  SideMenus,
  SideMenusOptions,
  SideMenusReport,
  SignedInUser,
  SpaceOpening,
  SpaceRefusal,
  StoreLanguageSupport,
  StoreLanguageTable,
  StoreLanguages,
  StoreLanguagesOptions,
  StoreLanguagesReport,
  StoreLanguagesRequestOptions,
  SystemInfo,
  SystemInfoReader,
  SystemInfoReport,
  ThemePresence,
  ThemePresenceOptions,
  ThemePresenceReport,
  TimeFormat,
  ToastDraw,
  ToastFrame,
  WindowMove,
  WindowMoveRefusal,
  Wishlist,
  WishlistAnswer,
  WishlistFetch,
  WishlistItem,
  WishlistOptions,
  WishlistRead,
  WishlistReadOptions,
  WishlistRefusal,
  WishlistReport,
  createAccountStore,
  createAppArt,
  createAppDetailsStore,
  createAppFront,
  createAppLanguages,
  createAppLifecycle,
  createAppStore,
  createBattery,
  createClientAddresses,
  createClientClasses,
  createClientLocale,
  createClientLook,
  createClientMounts,
  createClientPages,
  createClientPlaces,
  createClientReact,
  createClientScreens,
  createClientSettings,
  createClientTexts,
  createClientUi,
  createCollectionEditor,
  createCollectionStore,
  createCompatibilityMark,
  createControllers,
  createCurrentPlayers,
  createDownloadQueue,
  createFriendStore,
  createGameMenu,
  createGameMenuOpener,
  createHomeSections,
  createInstallFolders,
  createMainWindow,
  createNamedRoamingKeys,
  createNativeFocus,
  createNativeToaster,
  createNativeToasts,
  createOnScreenKeyboard,
  createQuickAccessFold,
  createQuickAccessSections,
  createQuickAccessSides,
  createQuickAccessSpace,
  createQuickAccessTab,
  createReducedMotion,
  createRoamingKeys,
  createRoamingStorage,
  createScheduledUpdates,
  createScreenshots,
  createSideMenus,
  createStoreLanguages,
  createSystemInfo,
  createThemePresence,
  createWishlist,
  ignoreStrayPress,
  isClientRoamingKey,
};
