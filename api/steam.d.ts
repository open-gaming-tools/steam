type AbsentReason = "not-read" | "not-found" | "several-candidates" | "confirmation-failed" | "unverified" | "unconfirmed-build" | "not-clients-react" | "no-tree" | "withheld" | "failed" | "not-reached";
interface AppLifecycle {
    subscribe(listener: (event: AppLifecycleEvent) => void): () => void;
    running(): readonly RunningApp[];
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
}
type ButtonCodes = Readonly<Partial<Record<ButtonName, number>>>;
type ButtonName = "OK" | "CANCEL" | "SECONDARY" | "OPTIONS" | "DIR_UP" | "DIR_DOWN" | "DIR_LEFT" | "DIR_RIGHT" | "BUMPER_LEFT" | "BUMPER_RIGHT" | "TRIGGER_LEFT" | "TRIGGER_RIGHT" | "SELECT" | "START";
type ClientComponent<Props> = (props: Props) => null;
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
interface ClientSettings {
    screensaverTimeouts(): IdleTimeouts | undefined;
    setScreensaverTimeouts(timeouts: IdleTimeouts): SettingsWrite;
    suspendTimeouts(): IdleTimeouts | undefined;
    setSuspendTimeouts(timeouts: IdleTimeouts): SettingsWrite;
    screensaverShown(): boolean | undefined;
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
    };
    readonly choice?: {
        readonly PickerRow?: unknown;
    };
    readonly controls?: {
        readonly ActionButton?: Component<"controls.ActionButton">;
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
    readonly unnamedBuild: boolean;
    readonly reactVersion: string | null;
    readonly clientsReact: boolean;
    readonly reads: number;
    readonly records: number;
    readonly durationMs: number;
    readonly members: readonly MemberReport[];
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
declare function createAppLifecycle(options?: AppLifecycleOptions): AppLifecycle;
declare function createClientPlaces(options?: ClientPlacesOptions): ClientPlaces;
declare function createClientSettings(options?: ClientSettingsOptions): ClientSettings;
declare function createClientUi(options: ClientUiOptions): ClientUi;
declare function createCompatibilityMark(options?: CompatibilityMarkOptions): CompatibilityMark;
declare function createQuickAccessSections(options: QuickAccessSectionsOptions): QuickAccessSections;
interface GameMenu {
    readonly menu: unknown;
    readonly entry: unknown;
    readonly submenu: unknown;
    topLevelOf(output: unknown): MenuList | null;
}
interface IdleTimeouts {
    readonly onPower?: number;
    readonly onBattery?: number;
}
interface KindValues {
    readonly text: string;
    readonly number: number;
    readonly boolean: boolean;
    readonly function: (...args: unknown[]) => void;
    readonly node: unknown;
    readonly list: readonly unknown[];
}
type LifecycleNotice = "lifetime" | "suspend" | "resume" | "activity";
type MemberProps<Path extends string> = {
    readonly [Name in keyof ReliedOf<Path>]?: KindValues[Extract<ReliedOf<Path>[Name], ReliedKind>];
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
}
interface MenuList {
    readonly list: readonly unknown[];
    readonly appId: number;
}
type OwnElement = (element: unknown) => boolean;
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
}
type PluginRoot = (element: Element) => boolean;
type PowerSource = keyof IdleTimeouts;
type QuickAccessAnchor = "top" | "end" | "after-overlay-level";
interface QuickAccessAnchorPoint {
    readonly holder: Element;
    readonly before: Element | null;
    readonly navigation: QuickAccessNavigation;
}
interface QuickAccessBox {
    element(): Element | null;
    panelDocument(): Document | null;
    measure(): QuickAccessMeasure | null;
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
interface QuickAccessNavigation {
    readonly context: object;
    readonly value: object;
}
type QuickAccessSectionMiss = "not-read" | "unverified" | "not-found" | "gone" | "not-in-strip" | "not-mounted" | "no-level-control" | "lost";
interface QuickAccessSections {
    offer(tab: QuickAccessTabName, anchor: QuickAccessAnchor): true | QuickAccessSectionMiss;
    subscribe(listener: () => void): () => void;
    draw(tab: QuickAccessTabName, anchor: QuickAccessAnchor, node: unknown): void;
    stop(): void;
}
interface QuickAccessSectionsOptions {
    readonly places: ClientPlaces;
    readonly react: unknown;
    readonly root: (element: Element) => unknown;
}
type QuickAccessTabMiss = "gone" | "not-in-strip" | "not-mounted" | "no-rows" | "no-level-control" | "no-navigation";
type QuickAccessTabName = "notifications" | "friends" | "quick-settings" | "performance" | "soundtrack" | "help";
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
declare const RELIED_PROPS: readonly [
    {
        readonly path: "choice.PickerRow";
        readonly props: {
            readonly label: "text";
            readonly rgOptions: "list";
            readonly selectedOption: "text";
            readonly onChange: "function";
            readonly disabled: "boolean";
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
        readonly path: "controls.ToggleRow";
        readonly props: {
            readonly label: "text";
            readonly description: "text";
            readonly checked: "boolean";
            readonly disabled: "boolean";
            readonly onChange: "function";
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
type Row = (typeof RELIED_PROPS)[number];
type RowOf<Path extends string> = Extract<Row, {
    readonly path: Path;
}>;
interface RunningApp {
    readonly appId: number;
    readonly name?: string;
    readonly since?: number;
}
type SettingsRefusal = "nothing-given" | "out-of-range" | "unknown-setting" | "no-writer" | "refused";
type SettingsWrite = {
    readonly ok: true;
} | {
    readonly ok: false;
    readonly reason: SettingsRefusal;
};
export {
  AbsentReason,
  AppLifecycle,
  AppLifecycleEvent,
  AppLifecycleKind,
  AppLifecycleOptions,
  AppLifecycleReport,
  ButtonCodes,
  ButtonName,
  ClientComponent,
  ClientPlaces,
  ClientPlacesOptions,
  ClientPlacesReport,
  ClientSettings,
  ClientSettingsOptions,
  ClientSettingsReport,
  ClientUi,
  ClientUiMap,
  ClientUiOptions,
  ClientUiReport,
  CompatibilityMark,
  CompatibilityMarkOptions,
  CompatibilityMarkProps,
  CompatibilityMarkReason,
  CompatibilityMarkReport,
  GameMenu,
  IdleTimeouts,
  LifecycleNotice,
  MemberProps,
  MemberReport,
  MenuList,
  OwnElement,
  PlaceName,
  PlaceReason,
  PlaceReport,
  PluginRoot,
  PowerSource,
  QuickAccessAnchor,
  QuickAccessAnchorPoint,
  QuickAccessBox,
  QuickAccessMeasure,
  QuickAccessNavigation,
  QuickAccessSectionMiss,
  QuickAccessSections,
  QuickAccessSectionsOptions,
  QuickAccessTabMiss,
  QuickAccessTabName,
  QuickAccessTabRows,
  QuickAccessTabs,
  RunningApp,
  SettingsRefusal,
  SettingsWrite,
  createAppLifecycle,
  createClientPlaces,
  createClientSettings,
  createClientUi,
  createCompatibilityMark,
  createQuickAccessSections,
};
