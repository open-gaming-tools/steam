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
interface AccountStoreDeps {
    readonly global: object;
}
declare function accountStoreOver(deps: AccountStoreDeps): AccountStore;
interface AccountStoreReport {
    readonly state: boolean;
    readonly signedIn: boolean;
    readonly accounts: boolean;
    readonly notice: boolean;
    readonly registered: boolean;
    readonly connectionCountry: boolean;
}
declare function accountWishlistOf(body: unknown): WishlistItem[] | undefined;
declare function achievementsOf(answer: unknown): readonly AppAchievement[] | undefined;
declare function ancestorsOf(record: unknown, depth: number): unknown[];
type AnchorPlace = Omit<QuickAccessAnchorPoint, "navigation" | "contexts">;
declare function anchorPlaceOf(rows: QuickAccessTabRows, anchor: QuickAccessAnchor): AnchorPlace | null;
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
interface AppArtDeps {
    readonly overview: (appId: number) => AppOverview | undefined;
    readonly assets: (appId: number) => AppAssets | undefined;
    readonly overviewChanges: (listener: () => void, registered: () => void) => () => void;
    readonly later: (task: () => void) => void;
    readonly after: (ms: number, task: () => void) => () => void;
}
declare function appArtOf(appId: number, overview?: AppOverview, assets?: AppAssets): AppArt;
declare function appArtOver(deps: AppArtDeps): AppArtReader;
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
declare function appDescriptionsOf(raw: unknown): AppDescriptions | undefined;
interface AppDetails {
    readonly developer?: string;
    readonly publisher?: string;
    readonly assets?: AppAssets;
}
interface AppDetailsDeps {
    readonly global: object;
}
declare function appDetailsOf(raw: unknown): AppDetails | undefined;
declare function appDetailsOver(deps: AppDetailsDeps): AppDetailsStore;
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
interface AppFrontDeps {
    readonly global: object;
    readonly isGameMode: () => boolean;
    readonly scope: Pick<ClientScope, "now">;
    readonly after?: (ms: number, task: () => void) => () => void;
}
type AppFrontMiss = "not-game-mode" | "not-offered" | "not-running" | "several-running" | "shortcut" | "closing" | "not-ready" | "several-windows";
declare function appFrontOver(deps: AppFrontDeps): AppFront;
type AppFrontRefusal = AppFrontMiss | "refused" | "not-in-front";
declare function appIdOf(value: unknown): number | undefined;
interface AppLanguages {
    languages(appId: number): readonly string[] | undefined;
    support(appId: number, language: string): LanguageSupport;
    report(): AppLanguagesReport;
}
interface AppLanguagesDeps {
    readonly global: object;
}
declare function appLanguagesOf(overview: unknown): readonly string[] | undefined;
declare function appLanguagesOver(deps: AppLanguagesDeps): AppLanguages;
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
declare function appOfOverview(overview: unknown, props?: GameMenuProps): number | null;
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
declare function appOverviewOf(raw: unknown, storeCategories?: readonly number[], fields?: readonly AppOverviewField[]): AppOverview | undefined;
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
interface AppStoreDeps {
    readonly global: object;
    readonly storeCategories?: readonly number[];
}
declare function appStoreOver(deps: AppStoreDeps): AppStore;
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
declare function arrayInElements(props: unknown, test: (array: unknown[]) => boolean, limit: number): unknown[] | null;
declare function arraysIn(props: unknown): unknown[][];
type ArtKind = "portrait" | "header" | "header2x" | "hero" | "logo" | "icon";
declare const asRecord: (value: unknown) => RecordLike | null;
interface Battery {
    last(): BatteryReport | undefined;
    subscribe(listener: (report: BatteryReport) => void): () => void;
    report(): BatteryStateReport;
}
interface BatteryDeps {
    readonly global: object;
}
declare function batteryOver(deps: BatteryDeps): Battery;
interface BatteryReport {
    readonly hasBattery: boolean;
    readonly state?: number;
    readonly power?: number;
    readonly level?: number;
    readonly secondsLeft?: number;
}
declare function batteryReportOf(notice: unknown): BatteryReport | undefined;
interface BatteryStateReport {
    readonly notice: boolean;
    readonly registered: boolean;
}
interface BoundaryProps {
    readonly draw: () => unknown;
    readonly fallback?: unknown;
    readonly onMounted?: () => unknown;
    readonly onFailed?: () => void;
    readonly onUnmounted?: () => void;
}
declare const boxRootOf: (box: QuickAccessBox) => unknown;
type ButtonCodes = Readonly<Partial<Record<ButtonName, number>>>;
declare function buttonCodesFrom(client: unknown, recorded?: ButtonCodes): ButtonCodes | undefined;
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
interface Candidate {
    readonly value: unknown;
    readonly kind: ValueKind;
    readonly record?: unknown;
    readonly records?: readonly unknown[];
}
declare function clashes(ours: string, theirs: string): boolean;
declare const CLASS_GROUPS: Readonly<Record<ClassGroupName, readonly string[]>>;
declare function classAritiesOf(value: unknown): number[] | null;
interface ClassesDeps {
    readonly maps?: () => Iterable<unknown>;
    readonly document: Document | null;
    readonly recorded?: readonly RecordedClasses[];
    readonly later?: (task: () => void) => void;
}
declare function classesOver(deps: ClassesDeps): ClientClasses;
type ClassGroupMiss = "not-found" | "ambiguous" | "not-in-page";
type ClassGroupName = "libraryItem" | "gameRow" | "settingRow" | "toggle" | "dialogButton" | "focus";
type ClassGroupSource = "given" | "recorded";
interface ClassMap {
    readonly prefix: string;
    readonly order: number;
    readonly classes: Readonly<Record<string, string>>;
}
declare function classMapOf(value: unknown): Omit<ClassMap, "order"> | undefined;
declare function classMapsOf(values: Iterable<unknown>): readonly ClassMap[];
declare function classMembersOf(value: unknown): number | null;
declare function classStaticsOf(value: unknown): number | null;
declare const CLIENT_KEYBOARD: Readonly<{
    manager: readonly string[];
    makeTarget: "CreateVirtualKeyboardRef";
    showing: "IsShowingVirtualKeyboard";
    current: "m_currentVirtualKeyboardRef";
    show: "ShowVirtualKeyboard";
    hide: "HideVirtualKeyboard";
    props: Readonly<{
        field: "current";
        key: "onTextEntered";
        enter: "onEnterKeyPress";
        valid: "BIsElementValidForInput";
    }>;
}>;
declare const CLIENT_LANGUAGES: Readonly<Record<number, string>>;
declare const CLIENT_MOUNT_MARK = "clientMount";
declare const CLIENT_PAGE_FRAME_MARK = "clientPageFrame";
declare const CLIENT_PAGE_MARK = "clientPage";
interface ClientAddresses {
    address(name: string): string | undefined;
    report(): ClientAddressesReport;
}
interface ClientAddressesDeps {
    readonly global: object;
}
declare function clientAddressesOver(deps: ClientAddressesDeps): ClientAddresses;
interface ClientAddressesReport {
    readonly store: boolean;
    readonly addresses: boolean;
}
declare function clientBuildOf(userAgent: string): string | null;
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
interface ClientLocaleDeps extends ClientReturnDeps {
    readonly timeZone: () => unknown;
}
declare function clientLocaleOver(deps: ClientLocaleDeps): ClientLocale;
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
interface ClientLookDeps {
    readonly document: () => Document | null;
    readonly maps?: () => Iterable<unknown>;
    readonly later: (task: () => void) => void;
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
type ClientMountsDeps = ClientPagesDeps;
declare function clientMountsOver(deps: ClientMountsDeps): ClientMounts;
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
interface ClientPagesDeps extends Pick<KeeperDeps, "follow" | "moves" | "after" | "later" | "now"> {
    readonly react: unknown;
    readonly document: Document | null;
    readonly main: () => Document | undefined;
    readonly clock: () => number;
    readonly tie: number;
}
declare function clientPagesOver(deps: ClientPagesDeps): ClientPages;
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
interface ClientReactDeps {
    readonly global: object;
    readonly document: Document | null;
}
interface ClientReactDom {
    createPortal(children: unknown, container: Element): unknown;
    readonly createRoot?: (container: Element) => ClientRoot;
}
type ClientReactMiss = "not-held" | "no-tree" | "not-clients-react" | "other-version";
declare function clientReactOver(deps: ClientReactDeps): ClientReact;
interface ClientReactReport {
    readonly react: "found" | ClientReactMiss;
    readonly dom: "found" | ClientReactMiss;
    readonly roots: boolean;
    readonly version: string | null;
}
interface ClientReturnDeps {
    readonly global: object;
    readonly scope: Pick<ClientScope, "now" | "later">;
}
interface ClientRoot {
    render(children: unknown): void;
    unmount(): void;
}
interface ClientScope {
    readonly document: Document | null;
    readonly userAgent: string;
    readonly system?: () => SystemInfo | undefined;
    now(): number;
    later(task: () => void): void;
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
interface ClientScreensDeps {
    readonly global: object;
}
declare function clientScreensOver(deps: ClientScreensDeps): ClientScreens;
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
interface ClientSettingsReport {
    readonly store: boolean;
    readonly screensaverTimeouts: readonly PowerSource[];
    readonly suspendTimeouts: readonly PowerSource[];
    readonly writer: boolean;
    readonly navigation: boolean;
    readonly screensaverSettings: boolean;
}
declare function clientsReact(React: unknown, roots: readonly unknown[], limit: number): ConfirmationResult;
declare function clientTextOf(answer: unknown): string | undefined;
interface ClientTexts {
    text(token: string): string | undefined;
    fallbackText(token: string): string | undefined;
    report(): ClientTextsReport;
}
interface ClientTextsDeps {
    readonly global: object;
}
declare function clientTextsOver(deps: ClientTextsDeps): ClientTexts;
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
declare const CODES_BUILDS: readonly CodesBuild[];
interface CodesBuild extends VerifiedBuild {
    readonly unconfirmed?: readonly ButtonName[];
}
interface Collection {
    readonly id: string;
    readonly name?: string;
    readonly dynamic: boolean;
    readonly appIds?: readonly number[];
    readonly visibleAppIds?: readonly number[];
}
declare const COLLECTION_EDITOR_BUILDS: readonly CollectionEditorBuild[];
declare function collectionAppIdsOf(list: unknown): readonly number[] | undefined;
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
interface CollectionEditorBuild extends VerifiedBuild {
    readonly system: "deck" | "macos";
}
interface CollectionEditorDeps {
    readonly global: object;
    readonly userAgent: string;
    readonly builds: readonly CollectionEditorBuild[];
    readonly dynamicBuilds: readonly CollectionEditorBuild[];
    now(): number;
    after(ms: number, task: () => void): () => void;
}
declare function collectionEditorOver(deps: CollectionEditorDeps): CollectionEditor;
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
interface CollectionFilterForm {
    readonly nFormatVersion: 2;
    readonly strSearchText: "";
    readonly filterGroups: readonly {
        readonly rgOptions: readonly number[];
        readonly bAcceptUnion: boolean;
    }[];
    readonly setSuggestions: Readonly<Record<string, never>>;
}
declare function collectionFilterFormOf(filter: unknown): CollectionFilterForm | CollectionFilterRefusal;
type CollectionFilterRefusal = "bad-filter" | "not-exact";
type CollectionKind = "static" | "dynamic" | "clients" | "partners";
declare function collectionKindOf(store: unknown, id: string): CollectionKind | undefined;
declare function collectionOf(raw: unknown): Collection | undefined;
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
interface CollectionStoreDeps {
    readonly global: object;
}
declare function collectionStoreOver(deps: CollectionStoreDeps): CollectionStore;
interface CollectionStoreReport {
    readonly store: boolean;
    readonly stored: boolean;
    readonly lookup: boolean;
    readonly hidden: boolean;
    readonly notices: boolean;
    readonly registered: boolean;
}
declare const committedRoot: (panelRoot: unknown) => RecordLike | null;
type Component<Path extends string> = ClientComponent<MemberProps<Path>>;
declare function confirm(record: CriteriaRecord, candidate: Candidate, ctx: ConfirmationContext): ConfirmationResult;
type Confirmation = {
    readonly by: "react-marker";
} | {
    readonly by: "react-bases";
} | {
    readonly by: "version-equals";
    readonly capability: string;
} | {
    readonly by: "jsx-marker";
} | {
    readonly by: "render";
    readonly props: Readonly<Record<string, PropValue>>;
    readonly expect: RenderExpectation;
} | {
    readonly by: "criteria";
    readonly criteria: readonly Criterion[];
} | {
    readonly by: "relied-props";
    readonly member: string;
    readonly samples?: Readonly<Record<string, unknown>>;
} | {
    readonly by: "kind-and-place";
} | {
    readonly by: "mounted";
} | CustomConfirmation;
interface ConfirmationContext extends EvaluationContext {
    readonly members: readonly ReliedMember[];
    readonly mainRoots: readonly unknown[];
    readonly treeWalkLimit: number;
    confirm?(how: CustomConfirmation, candidate: Candidate): ConfirmationResult;
}
interface ConfirmationResult {
    readonly ok: boolean;
    readonly name: string;
    readonly notes: readonly string[];
}
declare function containerRecordOf(node: Node): unknown;
declare const contextsAbove: (element: Element) => readonly QuickAccessContext[];
declare function contextScope(given?: Partial<ClientScope>): ClientScope;
interface ControllerCounts {
    readonly bound: number;
    readonly unbound?: number;
}
interface Controllers {
    counts(): ControllerCounts | undefined;
    subscribe(listener: () => void): () => void;
    report(): ControllersReport;
}
interface ControllersDeps {
    readonly global: object;
}
declare function controllersOver(deps: ControllersDeps): Controllers;
interface ControllersReport {
    readonly store: boolean;
    readonly bound: boolean;
    readonly unbound: boolean;
    readonly notices: number;
    readonly registered: number;
}
interface CriteriaGroup {
    readonly name: string;
    readonly criteria: readonly Criterion[];
    readonly verified: readonly VerifiedBuild[];
    readonly essential?: boolean;
}
interface CriteriaRecord {
    readonly capability: string;
    readonly target: string;
    readonly library?: boolean;
    readonly needs?: readonly string[];
    readonly of?: string;
    readonly groups: readonly CriteriaGroup[];
    readonly required: number;
    readonly confirm: Confirmation;
    readonly verified: readonly VerifiedBuild[];
    readonly fingerprint?: string;
    readonly optional?: boolean;
    readonly withheld?: string;
    readonly renders?: number;
    readonly sameByKeys?: boolean;
    readonly mountsOnShow?: boolean;
    readonly innermost?: boolean;
}
type Criterion = {
    readonly is: "kind";
    readonly oneOf: readonly ValueKind[];
} | {
    readonly is: "parameters";
    readonly count?: number;
    readonly min?: number;
    readonly max?: number;
} | {
    readonly is: "members";
    readonly functions?: readonly string[];
    readonly texts?: readonly string[];
    readonly objects?: readonly string[];
    readonly symbols?: readonly string[];
} | {
    readonly is: "own-properties";
    readonly min?: number;
    readonly max?: number;
    readonly keys?: readonly string[];
    readonly values?: "text";
} | {
    readonly is: "numeric-enum";
    readonly members: number;
} | {
    readonly is: "extensible";
} | {
    readonly is: "inner-slot";
    readonly writable: boolean;
    readonly configurable: boolean;
} | {
    readonly is: "render";
    readonly props: Readonly<Record<string, PropValue>>;
    readonly expect: RenderExpectation;
} | {
    readonly is: "class-members";
    readonly own: number;
} | {
    readonly is: "instance";
} | {
    readonly is: "own-members";
    readonly getters?: number;
    readonly methods?: number;
    readonly values?: number;
} | {
    readonly is: "prototype-members";
    readonly getters?: number;
    readonly methods?: number;
} | {
    readonly is: "own-data";
    readonly arrays?: number;
    readonly collections?: number;
    readonly arity?: number;
} | {
    readonly is: "mounted";
    readonly min?: number;
    readonly max?: number;
    readonly chain?: readonly RecordKind[];
    readonly in?: string;
} | {
    readonly is: "portal-child";
    readonly in: string;
    readonly boundary?: boolean;
} | {
    readonly is: "holds";
    readonly type: string;
} | {
    readonly is: "below";
    readonly capability: string;
} | {
    readonly is: "child-of";
    readonly capability: string;
} | {
    readonly is: "held-by";
    readonly below?: string;
    readonly above?: string;
} | {
    readonly is: "props-hold";
    readonly capability: string;
} | {
    readonly is: "props";
    readonly kinds: Readonly<Record<string, PropKind>>;
} | {
    readonly is: "node-ref";
} | {
    readonly is: "first-below";
    readonly kind: RecordKind;
    readonly same?: readonly string[];
    readonly holds?: readonly string[];
} | {
    readonly is: "keyed-list";
    readonly type?: string;
    readonly min: number;
    readonly ofType: number;
} | {
    readonly is: "memoized-list";
    readonly inputs: number;
} | {
    readonly is: "names-app";
    readonly prop: string;
    readonly id: string;
} | {
    readonly is: "menu-list";
    readonly overview: string;
    readonly id: string;
    readonly apps: string;
} | CustomCriterion;
declare function criterionPasses(criterion: Criterion, candidate: Candidate, ctx: EvaluationContext): boolean;
interface CurrentPlayers {
    read(appId: number, options?: CurrentPlayersReadOptions): Promise<CurrentPlayersRead>;
    address(appId: number): string | undefined;
    report(): CurrentPlayersReport;
}
interface CurrentPlayersAnswer {
    readonly ok: boolean;
    json(): Promise<unknown>;
}
interface CurrentPlayersDeps {
    readonly fetch?: CurrentPlayersFetch;
}
type CurrentPlayersFetch = (address: string, init?: {
    readonly signal?: AbortSignal;
}) => Promise<CurrentPlayersAnswer>;
declare function currentPlayersOf(body: unknown): number | undefined;
declare function currentPlayersOver(deps: CurrentPlayersDeps): CurrentPlayers;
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
interface CustomConfirmation {
    readonly by: "custom";
    readonly name: string;
    readonly [key: string]: unknown;
}
interface CustomCriterion {
    readonly is: "custom";
    readonly name: string;
    readonly [key: string]: unknown;
}
type CustomCriterionKeys = Readonly<Record<string, readonly string[]>>;
declare function dataProvidedAbove(record: unknown, context: unknown): {
    value: unknown;
} | null;
declare function descriptorCode(shape: DescriptorShape): string;
declare function descriptorShape(descriptor: PropertyDescriptor): DescriptorShape;
interface DescriptorShape {
    readonly getter: boolean;
    readonly setter: boolean;
    readonly writable: boolean;
    readonly enumerable: boolean;
    readonly configurable: boolean;
}
interface DispatcherSlot {
    readonly holder: object;
    readonly key: string;
}
declare function dispatcherSlotOf(React: object): SlotFound;
declare function documentHasRecord(document: Document): boolean;
interface DownloadItem {
    readonly appId: number;
    readonly completed?: boolean;
    readonly active?: boolean;
    readonly paused?: boolean;
    readonly queueIndex?: number;
    readonly completedAt?: number;
}
declare function downloadItemOf(raw: unknown): DownloadItem | undefined;
interface DownloadProgress {
    readonly appId?: number;
    readonly percent?: number;
    readonly secondsLeft?: number;
    readonly bytesPerSecond?: number;
    readonly paused?: boolean;
}
declare function downloadProgressOf(raw: unknown): DownloadProgress | undefined;
interface DownloadQueue {
    items(): readonly DownloadItem[];
    progress(): DownloadProgress | undefined;
    subscribe(listener: () => void): () => void;
    report(): DownloadQueueReport;
}
interface DownloadQueueDeps {
    readonly global: object;
}
declare function downloadQueueOver(deps: DownloadQueueDeps): DownloadQueue;
interface DownloadQueueReport {
    readonly store: boolean;
    readonly queue: boolean;
    readonly overview: boolean;
    readonly notice: boolean;
}
interface Drawing {
    readonly createElement: (type: unknown, props: object) => unknown;
    readonly Boundary: unknown;
}
declare function drawingOf(react: unknown): Drawing | null;
interface DrawnToast {
    readonly look: NativeToasterLook;
    readonly cleanup: () => void;
}
declare function drawToast(frame: ToastFrame, content: ToastContent, classes?: NativeToasterClasses): DrawnToast;
declare const DYNAMIC_COLLECTION_BUILDS: readonly CollectionEditorBuild[];
interface ElementLike {
    readonly type?: unknown;
    readonly key?: unknown;
    readonly props?: Record<string, unknown> | null;
    readonly children?: unknown;
}
declare function elementsIn(output: unknown): ElementLike[];
type Entry = (...args: unknown[]) => unknown;
declare function enumKeys(value: unknown): number[];
declare function evaluateCheap(record: CriteriaRecord, candidate: Candidate, ctx: EvaluationContext): {
    passed: string[];
    failed: string[];
    deferred: string[];
};
declare function evaluateDeferred(record: CriteriaRecord, candidate: Candidate, ctx: EvaluationContext, partial: {
    passed: string[];
    failed: string[];
    deferred: string[];
}): GroupResult;
interface EvaluationContext {
    valueOf(capability: string): unknown;
    render(component: unknown, props: Record<string, unknown>, standsFor?: unknown): {
        ok: true;
        output: unknown;
    } | {
        ok: false;
    };
    makeElement(): unknown;
    classOf(document: Document | null): string | null;
    hookStates(record: unknown): readonly unknown[];
    mounted(): MountedIndex;
    judge?(criterion: CustomCriterion, candidate: Candidate): boolean;
    ownElement?(element: unknown): boolean;
}
declare function fingerprintOf(record: CriteriaRecord, relied?: readonly ReliedMember[]): string;
declare function firstHostNode(record: unknown, limit: number): Node | null;
declare function focusAppRoot(global: object): void;
declare function focusNodeOf(element: Element): object | null;
declare function followDocument(document: Document, changed: () => void): () => void;
declare const followMenu: (document: Document, changed: () => void) => (() => void);
declare function followSpace(box: Element, panel: Document, changed: () => void): () => void;
declare function followStylesheets(document: Document, changed: () => void): () => void;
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
declare function friendGroupOf(raw: unknown): FriendGroup | undefined;
declare function friendOf(raw: unknown): Friend;
interface FriendStore {
    friends(): readonly Friend[] | undefined;
    self(): Friend | undefined;
    groups(): readonly FriendGroup[] | undefined;
    subscribe(listener: () => void): () => void;
    report(): FriendStoreReport;
}
interface FriendStoreDeps {
    readonly global: object;
}
declare function friendStoreOver(deps: FriendStoreDeps): FriendStore;
interface FriendStoreReport {
    readonly store: boolean;
    readonly list: boolean;
    readonly self: boolean;
    readonly groups: boolean;
    readonly notice: boolean;
    readonly registered: boolean;
}
declare function functionMarkers(fn: unknown): string[];
declare const GAME_LANGUAGES: Readonly<Record<number, string>>;
declare const GAME_MENU_PROPS: Readonly<{
    overview: "overview";
    appId: "appid";
    apps: "rgApps";
}>;
declare const GAME_MENU_RECORD: Readonly<CriteriaRecord>;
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
interface GameMenuNoticeDeps {
    readonly document: Document | null;
    readonly main: () => Document | undefined;
}
declare function gameMenuNoticeOver(deps: GameMenuNoticeDeps): GameMenuNotice;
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
interface GameMenuOpenerDeps {
    readonly global: object;
    readonly react: unknown;
    readonly places: Pick<ClientPlaces, "gameMenu" | "read" | "subscribe">;
    readonly notice: Pick<GameMenuNotice, "subscribe">;
}
declare function gameMenuOpenerOver(deps: GameMenuOpenerDeps): GameMenuOpener;
type GameMenuOpening = {
    readonly ok: true;
    readonly close: () => void;
} | {
    readonly ok: false;
    readonly reason: GameMenuRefusal;
};
interface GameMenuProps {
    readonly overview: string;
    readonly appId: string;
    readonly apps: string;
}
type GameMenuRefusal = GameMenuMiss | "refused";
interface GroupResult {
    readonly passed: readonly string[];
    readonly failed: readonly string[];
}
declare function hasAlternate(record: unknown): boolean;
interface HeldList {
    readonly record: object;
    readonly list: unknown[];
    readonly again: () => void;
}
declare const holdsKeys: (map: ClassMap, keys: readonly string[]) => boolean;
declare const HOME_PATH = "/library/home";
declare const HOME_PLACES: readonly HomePlace[];
declare const HOME_SECTION_MARK = "data-home-section";
declare function homeAgain(column: Element): HomeColumn | null;
interface HomeBlocks {
    readonly recents: Element | null;
    readonly tabs: Element | null;
}
declare function homeBlocksOf(column: Element): HomeBlocks;
type HomeBlockState = "shown" | "hidden" | HomeSectionMiss;
interface HomeCards {
    sizes(): HomeCardSizes | null;
    read(recents: Element | null): void;
    follow(recents: Element | null): void;
    rest(): void;
    heard(): boolean;
    subscribe(listener: (sizes: HomeCardSizes | null) => void): () => void;
    stop(): void;
}
interface HomeCardsDeps {
    readonly after: (ms: number, task: () => void) => () => void;
    readonly changed: () => void;
}
interface HomeCardSize {
    readonly width: number;
    readonly height: number;
}
interface HomeCardSizes {
    readonly portrait: HomeCardSize;
    readonly wide: HomeCardSize | null;
    readonly gap: number;
}
declare function homeCardSizesIn(recents: Element | null): HomeCardSizes | null;
declare function homeCardsOver({ after, changed }: HomeCardsDeps): HomeCards;
interface HomeColumn {
    readonly column: Element;
    readonly navigation: QuickAccessNavigation;
}
declare function homeColumnAt(column: Element): HomeColumn | null;
declare function homeColumnIn(router: HeldList): HomeColumn | null;
type HomePlace = "top" | "before-recents" | "after-recents" | "end";
declare function homePointOf(home: HomeColumn, place: HomePlace): SectionPoint | null;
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
interface HomeSectionsDeps {
    readonly react: unknown;
    readonly root: (element: Element) => unknown;
    readonly document: Document | null;
    readonly main: Pick<MainWindow, "view" | "path" | "subscribe">;
    readonly after: (ms: number, task: () => void) => () => void;
    readonly now: () => number;
}
declare function homeSectionsOver(deps: HomeSectionsDeps): HomeSections;
declare function homeStopNear(home: HomeColumn, element: Element, side: "above" | "below"): Element | null;
declare function hookStates(record: unknown): unknown[];
interface IdleTimeouts {
    readonly onPower?: number;
    readonly onBattery?: number;
}
declare function idleTimeoutsMessage(timer: IdleTimer, timeouts: IdleTimeouts): string;
declare function idleTimeoutsOf(settings: unknown, timer: IdleTimer): IdleTimeouts | undefined;
type IdleTimer = "screensaver" | "suspend";
declare function indexMounted(roots: readonly unknown[], limit: number, within?: (record: unknown) => boolean): MountedIndex;
declare function innerOf(value: unknown): unknown;
declare function innerSlot(memo: object): {
    name: string;
    descriptor: PropertyDescriptor;
    value: unknown;
} | null;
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
declare function installFolderOf(raw: unknown): InstallFolder | undefined;
interface InstallFolders {
    list(): readonly InstallFolder[] | undefined;
    defaultFolder(): InstallFolder | undefined;
    subscribe(listener: () => void): () => void;
    report(): InstallFoldersReport;
}
interface InstallFoldersDeps {
    readonly global: object;
}
declare function installFoldersOver(deps: InstallFoldersDeps): InstallFolders;
interface InstallFoldersReport {
    readonly store: boolean;
    readonly listed: number;
    readonly notice: boolean;
}
declare const isAppId: (value: unknown) => value is number;
declare const isClientPath: (path: unknown) => path is string;
declare function isDocumentLike(value: unknown): value is Document;
declare function isElement(value: unknown): boolean;
declare function isInstance(value: unknown): value is object;
declare function isInstanceOf(record: unknown, type: unknown): boolean;
declare function isKeyedList(list: unknown[], type: unknown, min: number, ofType: number): boolean;
declare function isNodeLike(value: unknown): value is Node;
declare function isOfType(record: unknown, type: unknown): boolean;
declare function isPlainObject(value: unknown): value is Record<string, unknown>;
declare function isWindowLike(value: unknown): value is {
    document: Document;
    location?: {
        href?: unknown;
    };
};
interface Keeper {
    held(): HeldList | null;
    settle(): void;
    soon(): void;
}
interface KeeperDeps {
    readonly document: Document | null;
    readonly find: () => HeldList | null;
    readonly refresh: (held: HeldList) => HeldList | null;
    readonly apply: (held: HeldList | null) => boolean;
    readonly active: () => boolean;
    readonly follow: (document: Document, changed: () => void) => () => void;
    readonly moves: (listener: () => void) => () => void;
    readonly after: (ms: number, task: () => void) => () => void;
    readonly later: (task: () => void) => void;
    readonly now: () => number;
}
declare function keeperOver(deps: KeeperDeps): Keeper;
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
declare function keyedListOf(record: unknown, type: unknown, min: number, ofType: number): unknown[] | null;
declare function kindOf(value: unknown): ValueKind;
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
declare function knownAccountOf(raw: unknown): KnownAccount | undefined;
interface KnownStoreLanguages {
    readonly version: 1;
    readonly apps: Readonly<Record<string, StoreLanguageTable>>;
}
type LanguageSupport = "supported" | "unsupported" | "unknown";
declare function launchApp(global: object, appId: number): AppLaunch;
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
interface Lifetime {
    readonly appId: number;
    readonly running: boolean;
}
declare function lifetimeOf(notice: unknown): Lifetime | undefined;
declare function lookOver(deps: ClientLookDeps): ClientLookReader;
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
interface MainWindowDeps {
    readonly global: object;
}
declare function mainWindowOver(deps: MainWindowDeps): MainWindow;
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
interface Mark {
    readonly id: string;
    readonly order: number;
    readonly arrival: number;
}
declare const MEMBER_RECORDS: readonly CriteriaRecord[];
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
declare function memoizedListOf(record: unknown, inputs: number, ctx: Pick<EvaluationContext, "hookStates">): unknown[] | null;
declare const MENU_INITIAL_ITEM: Readonly<Record<string, unknown>>;
interface MenuList {
    readonly list: readonly unknown[];
    readonly appId: number;
    readonly own: number;
    readonly others: number;
}
declare function menuListOf(record: unknown, props?: GameMenuProps, own?: OwnElement): (MenuList & {
    readonly parts: MenuParts;
}) | string;
interface MenuParts {
    readonly entry: unknown;
    readonly submenu: unknown;
}
declare function menuPartsOf(list: readonly unknown[], own?: OwnElement): MenuParts | string;
declare function mountedCount(criterion: Extract<Criterion, {
    is: "mounted";
}>, candidate: Candidate, ctx: EvaluationContext): number;
interface MountedIndex {
    readonly records: readonly unknown[];
    recordsOf(type: unknown): readonly unknown[];
    readonly types: readonly unknown[];
    documentOf(record: unknown): Document | null;
    isPortal(record: unknown): boolean;
}
declare function mountedRecords(index: MountedIndex): Candidate[];
declare function mountedTypes(index: MountedIndex): Candidate[];
declare const mountRootAbove: (router: HeldList) => HeldList | null;
declare function mountRootsAbove(router: HeldList): HeldList[];
interface NamedRoamingKeysDeps {
    readonly global: object;
    readonly names: readonly string[];
}
declare function namedRoamingKeysOver({ global, names }: NamedRoamingKeysDeps): RoamingKeys;
declare const NATIVE_TOASTER: Readonly<{
    waitingMax: 5;
    retryMs: 1000;
}>;
interface NativeFocus {
    focus(element: Element, options?: NativeFocusMoveOptions): NativeFocusMove;
    holds(element: Element): boolean;
    current(document: Document): Element | null;
    report(): NativeFocusReport;
}
interface NativeFocusDeps {
    readonly global: object;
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
declare function nativeFocusOver(deps: NativeFocusDeps): NativeFocus;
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
interface NativeToasterDeps {
    readonly toasts: NativeToasts;
    readonly after: (ms: number, task: () => void) => () => void;
    readonly waitingMax?: number;
    readonly classes?: NativeToasterClasses;
}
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
type NativeToasterOutcome = NativeToastOutcome | "dropped";
declare function nativeToasterOver(deps: NativeToasterDeps): NativeToaster;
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
interface NativeToastsDeps {
    readonly scope: ClientScope;
    readonly window: () => ToastWindow | null;
    readonly after: (ms: number, task: () => void) => () => void;
    readonly start: number;
}
type NativeToastSend = {
    readonly ok: true;
    readonly outcome: Promise<NativeToastOutcome>;
    end(): void;
} | {
    readonly ok: false;
    readonly reason: NativeToastRefusal;
};
declare function nativeToastsOver(deps: NativeToastsDeps): NativeToasts;
interface NativeToastsReport {
    readonly window: boolean;
    readonly opening: boolean;
    readonly unnamedBuild: boolean;
    readonly busy: boolean;
    readonly off: boolean;
}
declare function navigationNodeOf(element: Element): object | null;
declare function notificationStoreOf(global: object): object | null;
declare const offersLaunch: (global: object) => boolean;
interface OnScreenKeyboard {
    open(field: Element, input: KeyboardInput): KeyboardOpening;
    shown(): boolean | undefined;
    report(): OnScreenKeyboardReport;
}
interface OnScreenKeyboardDeps {
    readonly global: object;
}
declare function onScreenKeyboardOver(deps: OnScreenKeyboardDeps): OnScreenKeyboard;
interface OnScreenKeyboardReport {
    readonly keyboard: boolean;
    readonly showing: boolean;
    readonly open: boolean;
}
declare function openingMessage(description: string): Uint8Array;
declare function orderStops(home: HomeColumn): void;
type Outcome<R extends string = SearchReason> = {
    readonly state: "found" | "degraded";
    readonly candidate: Candidate;
    readonly failedGroups: readonly string[];
} | {
    readonly state: "unavailable";
    readonly reason: R;
    readonly count?: number;
    readonly detail?: string;
};
declare function outputCarries(output: unknown, wanted: unknown): boolean;
declare function outputShape(props: Readonly<Record<string, PropValue>>, component: unknown, ctx: EvaluationContext): string;
declare function outsideRoots(pluginRoot?: PluginRoot): (record: unknown) => boolean;
declare const overlayLevelOf: (rows: QuickAccessTabRows) => Element | null;
type OwnElement = (element: unknown) => boolean;
declare function ownNames(value: object, limit: number): {
    names: string[];
    beyond: number;
};
declare function ownValuesOf(holder: object, dataOnly?: boolean): unknown[];
declare const PANEL_CONTAINER: Readonly<{
    links: 5;
    props: Readonly<{
        active: "active";
        modals: "ModalManager";
    }>;
    flags: 3;
    header: 1;
    wide: 2;
}>;
declare const PANEL_LIST_INPUTS = 12;
declare const PANEL_MENUS: Readonly<{
    active: "ActiveMenu";
    changed: "OnMenusChanged";
    register: "Register";
}>;
declare const PANEL_ROOT: Readonly<{
    shown: "active";
    wide: "expanded";
    header: "showHeaderAndFooter";
}>;
declare const PANEL_ROOT_RECORD: Readonly<CriteriaRecord>;
declare function panelChain(panelRoot: unknown, count: number): PanelChain | string;
interface PanelChain {
    readonly rootProps: Record<string, unknown>;
    readonly links: readonly RecordLike[];
    readonly host: Element | null;
}
declare function panelDocumentOf(panelRoot: unknown): Document | null;
declare function panelMenusOf(panelRoot: unknown): object | null;
interface PanelRead {
    readonly wide: boolean;
    readonly narrow: number | null;
    readonly window: {
        readonly width: number;
        readonly height: number;
    };
}
declare const panelRootOf: (tabs: QuickAccessTabs) => unknown;
declare function parameterCountOf(value: unknown): number | null;
type PersonaState = "offline" | "online" | "busy" | "away" | "snooze" | "looking-to-trade" | "looking-to-play" | "invisible";
declare function placeAbove(record: unknown): unknown;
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
declare const PLACES_READ_ALONE: Readonly<Record<PlaceName, readonly VerifiedBuild[]>>;
interface PlacesDeps {
    readonly scope: ClientScope;
    readonly pluginRoot?: PluginRoot;
    readonly ownElement?: OwnElement;
    readonly records?: {
        readonly quickAccess: CriteriaRecord;
        readonly gameMenu: CriteriaRecord;
        readonly quickAccessTabs?: CriteriaRecord;
    };
    readonly after?: (ms: number, task: () => void) => () => void;
}
declare function placesOver(deps: PlacesDeps): ClientPlaces;
declare const platformTimeZone: () => string;
type PluginRoot = (element: Element) => boolean;
declare function portalContainerOf(record: unknown): Element | null;
type PowerSource = keyof IdleTimeouts;
type PropKind = "text" | "element" | "function" | "number" | "boolean" | "object" | "list";
declare function propsOf(record: unknown): Record<string, unknown> | null;
type PropToken = "$text" | "$element" | "$callback" | "$number";
type PropValue = PropToken | string | number | boolean | null;
declare function prototypesOf(value: object): object[];
interface Provided {
    readonly context: object;
    readonly value: unknown;
}
type Provided = (context: unknown) => {
    readonly value: unknown;
} | null;
declare const QUICK_ACCESS_TAB_KEYS: Readonly<Record<QuickAccessTabName, number>>;
declare const QUICK_ACCESS_TAB_MARK = "quickAccessTab";
declare const QUICK_ACCESS_TABS_RECORD: Readonly<CriteriaRecord>;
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
interface QuickAccessMeasure {
    readonly shown: boolean;
    readonly wide: boolean;
    readonly narrow: number | null;
    readonly window: {
        readonly width: number;
        readonly height: number;
    };
}
interface QuickAccessMenuRoot {
    readonly element: Element;
    readonly navigation: QuickAccessNavigation;
    readonly contexts: readonly Provided[];
}
declare function quickAccessMenuRootOf(page: Document): QuickAccessMenuRoot | null;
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
interface QuickAccessSidesDeps {
    readonly places: ClientPlaces;
    readonly react: unknown;
    readonly root: (element: Element) => unknown;
    readonly focus: Pick<NativeFocus, "focus">;
    readonly follow: (document: Document, changed: () => void) => () => void;
}
type QuickAccessSideState = "off" | "closed" | "not-found" | "no-focus-target" | "ready";
interface QuickAccessSpace {
    open(): SpaceOpening;
    area(): QuickAccessArea | null;
    state(): QuickAccessSpaceState;
    subscribe(listener: () => void): () => void;
}
interface QuickAccessSpaceDeps {
    readonly places: ClientPlaces;
    readonly minWidth: number;
    readonly follow: (box: Element, panel: Document, changed: () => void) => () => void;
    readonly focusMain: () => void;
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
interface QuickAccessTabDeps {
    readonly places: ClientPlaces;
    readonly id: string;
    readonly key?: number;
    readonly order: number;
    readonly arrival: number;
    readonly follow: (document: Document, changed: () => void) => () => void;
}
type QuickAccessTabMiss = "gone" | "not-in-strip" | "not-mounted" | "no-rows" | "no-level-control" | "no-navigation";
type QuickAccessTabName = "notifications" | "friends" | "quick-settings" | "performance" | "soundtrack" | "help";
declare function quickAccessTabOver(deps: QuickAccessTabDeps): QuickAccessTab;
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
declare function reactMarker(value: unknown): string | null;
declare const READ_ALONE: Readonly<Record<string, readonly VerifiedBuild[]>>;
interface ReaderDeps {
    readonly react: unknown;
    readonly scope: ClientScope;
    readonly pluginRoot?: PluginRoot;
    readonly records?: readonly CriteriaRecord[];
    readonly relied?: readonly ReliedMember[];
    readonly codesBuilds?: readonly CodesBuild[];
    readonly after?: (ms: number, task: () => void) => () => void;
}
declare function readerOver(deps: ReaderDeps): ClientUi;
declare function readPanel(host: Element, panel: Document | null): PanelRead | string;
declare function readProperty(holder: object, name: string): {
    ok: true;
    value: unknown;
} | {
    ok: false;
};
declare function receivedProps(records: readonly unknown[]): string;
declare const RECORDED_CLASSES: readonly RecordedClasses[];
declare const RECORDED_CODES: ButtonCodes;
interface RecordedClasses {
    readonly builds: readonly VerifiedBuild[];
    readonly groups: Readonly<Partial<Record<ClassGroupName, Readonly<Record<string, string>>>>>;
}
type RecordKind = ValueKind | "host";
interface RecordLike {
    readonly return?: unknown;
    readonly child?: unknown;
    readonly sibling?: unknown;
    readonly alternate?: unknown;
    readonly stateNode?: unknown;
    readonly memoizedProps?: unknown;
    readonly memoizedState?: unknown;
}
declare function recordOf(node: object): unknown;
interface ReducedMotion {
    reduced(): boolean | undefined;
    subscribe(listener: (reduced: boolean | undefined) => void): () => void;
    report(): ReducedMotionReport;
}
interface ReducedMotionDeps extends ClientReturnDeps {
}
declare function reducedMotionOver(deps: ReducedMotionDeps): ReducedMotion;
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
interface ReliedMember {
    readonly path: string;
    readonly props?: Readonly<Record<string, ReliedKind>>;
    readonly calls?: Readonly<Record<string, readonly CalledKind[]>>;
}
type ReliedOf<Path extends string> = [
    RowOf<Path>
] extends [
    never
] ? Record<never, never> : RowOf<Path>["props"];
interface RenderExpectation {
    readonly returns?: "element" | "nothing";
    readonly typeIs?: string;
    readonly rootKind?: RecordKind;
    readonly rootProps?: readonly string[];
    readonly carries?: readonly PropToken[];
    readonly holdsClass?: readonly string[];
}
declare function renderPasses(props: Readonly<Record<string, PropValue>>, expect: RenderExpectation, component: unknown, ctx: EvaluationContext): boolean;
declare function renderSlot(ref: object): {
    name: string;
    descriptor: PropertyDescriptor;
    value: unknown;
} | null;
interface Resolution {
    readonly outcome: Outcome;
    readonly confirmation: ConfirmationResult | null;
    readonly notes: readonly string[];
}
interface ResolveOptions {
    readonly now: () => number;
    readonly describe: boolean;
    readonly confirmWith?: typeof confirm;
}
declare function resolveRecord(record: CriteriaRecord, results: readonly {
    candidate: Candidate;
    groups: GroupResult;
}[]): Outcome;
declare const RETRIES = 8;
interface RoamingKeys {
    read(key: string): Promise<string | undefined>;
    write(key: string, text: string): Promise<void>;
    readonly remove: ((key: string) => Promise<void>) | undefined;
    report(): RoamingKeysReport;
}
interface RoamingKeysDeps {
    readonly global: object;
    readonly prefix: string;
}
declare const roamingKeysOver: ({ global, prefix }: RoamingKeysDeps) => RoamingKeys;
interface RoamingKeysReport {
    readonly read: boolean;
    readonly write: boolean;
    readonly remove: boolean;
}
interface RoamingStorage {
    read(key: string): Promise<string | undefined>;
    report(): RoamingStorageReport;
}
interface RoamingStorageDeps {
    readonly global: object;
}
declare function roamingStorageOver(deps: RoamingStorageDeps): RoamingStorage;
interface RoamingStorageReport {
    readonly read: boolean;
}
declare const rootCommitted: (panelRoot: unknown) => boolean;
interface RootContainer {
    readonly node: Node;
    readonly record: unknown;
}
declare function rootContainersOf(document: Document): RootContainer[];
declare function routerIn(search: RouterSearch): HeldList | null;
interface RouterSearch {
    readonly document: Document | null;
    readonly main: Document | undefined;
}
type Row = (typeof RELIED_PROPS)[number];
type RowOf<Path extends string> = Extract<Row, {
    readonly path: Path;
}>;
interface Screenshot {
    readonly appId: number;
    readonly path: string;
    readonly address?: string;
    readonly thumbnail?: string;
    readonly takenAt?: number;
    readonly width?: number;
    readonly height?: number;
}
declare function screenshotOf(raw: unknown, page?: string): Screenshot | undefined;
interface Screenshots {
    count(): Promise<number | undefined>;
    range(start: number, end: number): Promise<readonly Screenshot[] | undefined>;
    last(): Promise<Screenshot | undefined>;
    subscribe(listener: () => void): () => void;
    report(): ScreenshotsReport;
}
interface ScreenshotsDeps {
    readonly global: object;
}
declare function screenshotsOver(deps: ScreenshotsDeps): Screenshots;
interface ScreenshotsReport {
    readonly count: boolean;
    readonly range: boolean;
    readonly last: boolean;
    readonly notice: boolean;
}
type SearchReason = "not-found" | "several-candidates" | "confirmation-failed" | "unverified";
interface SectionPoint {
    readonly holder: Element;
    readonly before: Element | null;
    readonly navigation: Provided;
    readonly contexts?: readonly Provided[];
}
declare const sessionWishlistOf: (body: unknown) => WishlistItem[] | undefined;
interface SettingsDeps {
    readonly global: object;
}
declare function settingsOver(deps: SettingsDeps): ClientSettings;
type SettingsRefusal = "nothing-given" | "out-of-range" | "unknown-setting" | "no-writer" | "refused";
type SettingsWrite = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: SettingsRefusal;
};
declare function settleRecord(record: CriteriaRecord, pool: readonly Candidate[], ctx: ConfirmationContext, options: ResolveOptions): Promise<Resolution>;
declare function shapeOf(candidate: Candidate): string;
type SideMenu = "main-menu" | "quick-access";
declare function sideMenuDocuments(roots: readonly unknown[]): Map<SideMenu, Document>;
interface SideMenus {
    open(): SideMenu | null | undefined;
    shown(menu: SideMenu): boolean | undefined;
    openQuickAccess(): Promise<QuickAccessOpening>;
    subscribe(listener: () => void): () => void;
    report(): SideMenusReport;
}
interface SideMenusDeps {
    readonly global: object;
    readonly scope: ClientScope;
    readonly after?: (ms: number, task: () => void) => () => void;
}
declare function sideMenusOver(deps: SideMenusDeps): SideMenus;
interface SideMenusReport {
    readonly store: boolean;
    readonly windows: readonly SideMenu[];
    readonly listening: boolean;
    readonly opensQuickAccess: boolean;
}
declare function sidesOver(deps: QuickAccessSidesDeps): QuickAccessSides;
interface SignedInUser {
    readonly steamId: string;
    readonly countryCode?: string;
}
declare function signedInUserOf(user: unknown): SignedInUser | undefined;
interface SimulateDeps {
    readonly now: () => number;
    readonly renderLimit: number;
    readonly slot: DispatcherSlot | null;
    readonly provided?: Provided | undefined;
}
declare function simulateRender(component: unknown, props: unknown, deps: SimulateDeps): SimulationResult;
type SimulationResult = {
    readonly ok: true;
    readonly output: unknown;
    readonly restored: boolean;
    readonly overran: boolean;
} | {
    readonly ok: false;
    readonly restored: boolean;
    readonly overran: boolean;
};
declare function slideshowScreenshotsOf(settings: unknown): string | undefined;
interface SlotFound {
    readonly slot: DispatcherSlot | null;
    readonly tried: number;
    readonly restored: boolean;
}
type SpaceOpening = {
    readonly ok: true;
    undo(): void;
} | {
    readonly ok: false;
    readonly reason: SpaceRefusal;
};
declare function spaceOver(deps: QuickAccessSpaceDeps): QuickAccessSpace;
type SpaceRefusal = "not-found" | "closed" | "taken" | "too-narrow" | "no-writer" | "refused";
interface StoreLanguages {
    languages(appId: number): StoreLanguageTable | undefined;
    support(appId: number, language: string): StoreLanguageSupport;
    requestOverNetwork(appIds: readonly number[], options?: StoreLanguagesRequestOptions): Promise<void>;
    subscribe(listener: (appIds: readonly number[]) => void): () => void;
    known(): KnownStoreLanguages;
    report(): StoreLanguagesReport;
}
interface StoreLanguagesDeps {
    readonly global: object;
    readonly time: () => number;
    readonly after: (ms: number, task: () => void) => () => void;
    readonly known?: unknown;
}
declare function storeLanguagesOver(deps: StoreLanguagesDeps): StoreLanguages;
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
declare function storeLanguageTableOf(item: unknown, at: number): StoreLanguageTable;
declare function submitEntryOf(store: object): {
    slot: string;
    entry: Entry;
} | null;
interface SystemInfo {
    readonly osVariantId?: string;
    readonly steamUiVersion?: string;
    readonly steamVersion?: number;
    readonly clientVersion?: string;
}
interface SystemInfoDeps {
    readonly global: object;
}
declare function systemInfoOf(raw: unknown): SystemInfo | undefined;
declare function systemInfoOver(deps: SystemInfoDeps): SystemInfoReader;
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
declare function tabContentOf(panelRoot: unknown, key: number): Element | null;
declare const tabKeyFor: (id: string, key?: number) => number;
declare function tabKeyOf(id: string): number;
declare function tabMarkOf(entry: unknown): Mark | undefined;
declare function tabNavigationOf(holder: Element, content: Element): QuickAccessNavigation | null;
declare function tabPlaceIn(list: readonly unknown[], mark: Mark): number;
declare function tabRowsOf(content: Element): QuickAccessTabRows | null;
declare function tabsInList(list: readonly unknown[]): QuickAccessTabName[];
declare function tabsOver(panelRoot: unknown): QuickAccessTabs;
interface ThemePresence {
    present(): boolean | undefined;
    subscribe(listener: (present: boolean | undefined) => void): () => void;
    report(): ThemePresenceReport;
}
interface ThemePresenceDeps {
    readonly document: () => Document | null;
    readonly later: (task: () => void) => void;
}
declare function themePresenceOver(deps: ThemePresenceDeps): ThemePresence;
interface ThemePresenceReport {
    readonly clientSheets: number;
    readonly knownClasses: number;
    readonly otherSheets: number;
    readonly restyling: number;
    readonly unreadable: number;
    readonly following: boolean;
}
type TimeFormat = "12h" | "24h";
declare const TOAST_FRAME: Readonly<{
    mark: "data-native-toast";
    drawWithinMs: 1000;
    recheckMs: 50;
    missedMax: 3;
    keysKept: 64;
}>;
declare const TOAST_OPENING: Readonly<{
    verified: readonly {
        build: string;
    }[];
    device: "[Steam Deck";
    kind: 14;
    fields: Readonly<{
        handle: 1;
        description: 2;
    }>;
    handle: "0";
    ids: Readonly<{
        first: 2000000000;
        size: 100000000;
    }>;
}>;
declare const TOAST_PART_MARK = "data-native-toaster";
declare const TOAST_VIEW: Readonly<{
    dismiss: "onDismiss";
    reference: "refToast";
}>;
interface ToastBox {
    readonly width: number;
    readonly height: number;
    readonly insets: Readonly<Record<"top" | "right" | "bottom" | "left", string>>;
}
declare function toastBoxOf(view: ToastView): ToastBox | null;
declare function toastContainerOf(roots: readonly unknown[], shared: Document | null): Element | null;
interface ToastContent {
    readonly title: string;
    readonly body?: string;
    readonly logo?: string;
}
type ToastDraw = (frame: ToastFrame) => (() => void) | undefined;
interface ToastFrame {
    readonly document: Document;
    readonly element: HTMLElement;
    readonly width: number;
    readonly height: number;
    readonly clientToast?: Element;
}
interface ToastRecord {
    readonly names: boolean;
    readonly matches: boolean;
    readonly durationMs: number | null;
}
declare function toastRecordOf(view: ToastView, id: number | null): ToastRecord | null;
interface ToastView {
    readonly document: Document;
    readonly element: Element;
}
declare function toastViewIn(container: Element | null): ToastView | null;
interface ToastWindow {
    submit(id: number, message: Uint8Array): void;
    view(): ToastView | null;
}
declare function toastWindowOf(global: object, roots: readonly unknown[], shared: Document | null): ToastWindow | null;
declare function topLevelListOf(value: unknown, parts: MenuParts, props?: GameMenuProps, own?: OwnElement): MenuList | null;
declare function typesOf(record: unknown): {
    declared: unknown;
    resolved: unknown;
};
declare function validateCriteriaRecord(record: CriteriaRecord, customKeys?: CustomCriterionKeys, relied?: readonly ReliedMember[]): readonly string[];
type ValueKind = "function" | "class" | "memo" | "forward-ref" | "context" | "element" | "object" | "array" | "text" | "other";
interface VerifiedBuild {
    readonly build: string;
}
declare function walk(from: unknown, visit: (record: unknown) => boolean | undefined, limit: number, enter?: (record: unknown) => boolean): number;
interface WideState {
    readonly wide: boolean;
    set(wide: boolean): void;
}
declare function wideStateOf(panelRoot: unknown): WideState | string;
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
interface WishlistDeps {
    readonly fetch?: WishlistFetch;
}
type WishlistFetch = (address: string, init?: {
    readonly signal?: AbortSignal;
    readonly credentials?: "include";
}) => Promise<WishlistAnswer>;
interface WishlistItem {
    readonly appId: number;
    readonly addedAt?: number;
}
declare function wishlistOver(deps: WishlistDeps): Wishlist;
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
declare function wrappersAmong(types: readonly unknown[], index: MountedIndex): Set<unknown>;
export {
  AccountStoreDeps,
  AppArtDeps,
  AppDetailsDeps,
  AppFrontDeps,
  AppLanguagesDeps,
  AppStoreDeps,
  BatteryDeps,
  BoundaryProps,
  ButtonCodes,
  ButtonName,
  CLASS_GROUPS,
  CLIENT_KEYBOARD,
  CLIENT_LANGUAGES,
  CLIENT_MOUNT_MARK,
  CLIENT_PAGE_FRAME_MARK,
  CLIENT_PAGE_MARK,
  CODES_BUILDS,
  COLLECTION_EDITOR_BUILDS,
  CalledKind,
  Candidate,
  ClassMap,
  ClassesDeps,
  ClientAddressesDeps,
  ClientLocaleDeps,
  ClientLookDeps,
  ClientMountsDeps,
  ClientPagesDeps,
  ClientReactDeps,
  ClientScope,
  ClientScreensDeps,
  ClientTextsDeps,
  CodesBuild,
  CollectionEditorBuild,
  CollectionEditorDeps,
  CollectionFilterForm,
  CollectionFilterRefusal,
  CollectionKind,
  CollectionStoreDeps,
  Confirmation,
  ConfirmationContext,
  ConfirmationResult,
  ControllersDeps,
  CriteriaGroup,
  CriteriaRecord,
  Criterion,
  CurrentPlayersDeps,
  CustomConfirmation,
  CustomCriterion,
  CustomCriterionKeys,
  DYNAMIC_COLLECTION_BUILDS,
  DescriptorShape,
  DispatcherSlot,
  DownloadQueueDeps,
  Drawing,
  DrawnToast,
  EvaluationContext,
  FriendStoreDeps,
  GAME_LANGUAGES,
  GAME_MENU_PROPS,
  GAME_MENU_RECORD,
  GameMenuNoticeDeps,
  GameMenuOpenerDeps,
  GameMenuProps,
  GroupResult,
  HOME_PATH,
  HOME_PLACES,
  HOME_SECTION_MARK,
  HeldList,
  HomeCards,
  HomeCardsDeps,
  HomeColumn,
  HomeSectionsDeps,
  IdleTimer,
  InstallFoldersDeps,
  Keeper,
  KeeperDeps,
  MEMBER_RECORDS,
  MENU_INITIAL_ITEM,
  MainWindowDeps,
  MenuList,
  MenuParts,
  MountedIndex,
  NATIVE_TOASTER,
  NamedRoamingKeysDeps,
  NativeFocusDeps,
  NativeToasterDeps,
  NativeToastsDeps,
  OnScreenKeyboardDeps,
  Outcome,
  OwnElement,
  PANEL_CONTAINER,
  PANEL_LIST_INPUTS,
  PANEL_MENUS,
  PANEL_ROOT,
  PANEL_ROOT_RECORD,
  PLACES_READ_ALONE,
  PanelChain,
  PanelRead,
  PlacesDeps,
  PluginRoot,
  PropKind,
  QUICK_ACCESS_TABS_RECORD,
  QUICK_ACCESS_TAB_KEYS,
  QUICK_ACCESS_TAB_MARK,
  QuickAccessMenuRoot,
  QuickAccessSidesDeps,
  QuickAccessSpaceDeps,
  QuickAccessTabDeps,
  READ_ALONE,
  RECORDED_CLASSES,
  RECORDED_CODES,
  RELIED_PROPS,
  RETRIES,
  ReaderDeps,
  RecordKind,
  RecordLike,
  RecordedClasses,
  ReducedMotionDeps,
  ReliedKind,
  ReliedMember,
  Resolution,
  ResolveOptions,
  RoamingKeysDeps,
  RoamingStorageDeps,
  RootContainer,
  RouterSearch,
  ScreenshotsDeps,
  SearchReason,
  SettingsDeps,
  SideMenusDeps,
  StoreLanguagesDeps,
  SystemInfoDeps,
  TOAST_FRAME,
  TOAST_OPENING,
  TOAST_PART_MARK,
  TOAST_VIEW,
  ThemePresenceDeps,
  ToastBox,
  ToastContent,
  ToastRecord,
  ToastView,
  ToastWindow,
  ValueKind,
  VerifiedBuild,
  WideState,
  WishlistDeps,
  accountStoreOver,
  accountWishlistOf,
  achievementsOf,
  ancestorsOf,
  anchorPlaceOf,
  appArtOf,
  appArtOver,
  appDescriptionsOf,
  appDetailsOf,
  appDetailsOver,
  appFrontOver,
  appIdOf,
  appLanguagesOf,
  appLanguagesOver,
  appOfOverview,
  appOverviewOf,
  appStoreOver,
  arrayInElements,
  arraysIn,
  asRecord,
  batteryOver,
  batteryReportOf,
  boxRootOf,
  buttonCodesFrom,
  clashes,
  classAritiesOf,
  classMapOf,
  classMapsOf,
  classMembersOf,
  classStaticsOf,
  classesOver,
  clientAddressesOver,
  clientBuildOf,
  clientLocaleOver,
  clientMountsOver,
  clientPagesOver,
  clientReactOver,
  clientScreensOver,
  clientTextOf,
  clientTextsOver,
  clientsReact,
  collectionAppIdsOf,
  collectionEditorOver,
  collectionFilterFormOf,
  collectionKindOf,
  collectionOf,
  collectionStoreOver,
  committedRoot,
  confirm,
  containerRecordOf,
  contextScope,
  contextsAbove,
  controllersOver,
  criterionPasses,
  currentPlayersOf,
  currentPlayersOver,
  dataProvidedAbove,
  descriptorCode,
  descriptorShape,
  dispatcherSlotOf,
  documentHasRecord,
  downloadItemOf,
  downloadProgressOf,
  downloadQueueOver,
  drawToast,
  drawingOf,
  elementsIn,
  enumKeys,
  evaluateCheap,
  evaluateDeferred,
  fingerprintOf,
  firstHostNode,
  focusAppRoot,
  focusNodeOf,
  followDocument,
  followMenu,
  followSpace,
  followStylesheets,
  friendGroupOf,
  friendOf,
  friendStoreOver,
  functionMarkers,
  gameMenuNoticeOver,
  gameMenuOpenerOver,
  hasAlternate,
  holdsKeys,
  homeAgain,
  homeBlocksOf,
  homeCardSizesIn,
  homeCardsOver,
  homeColumnAt,
  homeColumnIn,
  homePointOf,
  homeSectionsOver,
  homeStopNear,
  hookStates,
  idleTimeoutsMessage,
  idleTimeoutsOf,
  indexMounted,
  innerOf,
  innerSlot,
  installFolderOf,
  installFoldersOver,
  isAppId,
  isClientPath,
  isDocumentLike,
  isElement,
  isInstance,
  isInstanceOf,
  isKeyedList,
  isNodeLike,
  isOfType,
  isPlainObject,
  isWindowLike,
  keeperOver,
  keyedListOf,
  kindOf,
  knownAccountOf,
  launchApp,
  lifetimeOf,
  lookOver,
  mainWindowOver,
  memoizedListOf,
  menuListOf,
  menuPartsOf,
  mountRootAbove,
  mountRootsAbove,
  mountedCount,
  mountedRecords,
  mountedTypes,
  namedRoamingKeysOver,
  nativeFocusOver,
  nativeToasterOver,
  nativeToastsOver,
  navigationNodeOf,
  notificationStoreOf,
  offersLaunch,
  onScreenKeyboardOver,
  openingMessage,
  orderStops,
  outputCarries,
  outputShape,
  outsideRoots,
  overlayLevelOf,
  ownNames,
  ownValuesOf,
  panelChain,
  panelDocumentOf,
  panelMenusOf,
  panelRootOf,
  parameterCountOf,
  placeAbove,
  placesOver,
  platformTimeZone,
  portalContainerOf,
  propsOf,
  prototypesOf,
  quickAccessMenuRootOf,
  quickAccessTabOver,
  reactMarker,
  readPanel,
  readProperty,
  readerOver,
  receivedProps,
  recordOf,
  reducedMotionOver,
  renderPasses,
  renderSlot,
  resolveRecord,
  roamingKeysOver,
  roamingStorageOver,
  rootCommitted,
  rootContainersOf,
  routerIn,
  screenshotOf,
  screenshotsOver,
  sessionWishlistOf,
  settingsOver,
  settleRecord,
  shapeOf,
  sideMenuDocuments,
  sideMenusOver,
  sidesOver,
  signedInUserOf,
  simulateRender,
  slideshowScreenshotsOf,
  spaceOver,
  storeLanguageTableOf,
  storeLanguagesOver,
  submitEntryOf,
  systemInfoOf,
  systemInfoOver,
  tabContentOf,
  tabKeyFor,
  tabKeyOf,
  tabMarkOf,
  tabNavigationOf,
  tabPlaceIn,
  tabRowsOf,
  tabsInList,
  tabsOver,
  themePresenceOver,
  toastBoxOf,
  toastContainerOf,
  toastRecordOf,
  toastViewIn,
  toastWindowOf,
  topLevelListOf,
  typesOf,
  validateCriteriaRecord,
  walk,
  wideStateOf,
  wishlistOver,
  wrappersAmong,
};
