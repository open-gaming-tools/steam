// The client's idle timeouts: how long the client waits without input before its own screensaver
// shows, and before it suspends the device, on power and on battery. They are read from the
// client's settings store each time they are asked for, and written only when asked, as the
// client's own settings message handed to its scripting object. Whether the screensaver shows is
// read from the gamepad navigation of the client's windows, and the screenshots its slideshow shows
// from the screensaver's own settings text.
import { readProperty } from "./inspect";

/** The seconds without input before one of the client's idle timers runs out; 0 is never. */
export interface IdleTimeouts {
  /** While the device is plugged in. */
  readonly onPower?: number;
  /** While the device runs on its battery. */
  readonly onBattery?: number;
}

/** One side of the timeouts: plugged in or on battery. */
export type PowerSource = keyof IdleTimeouts;

/**
 * The client's idle timers: its own screensaver showing, and the device suspending.
 * @category Client settings
 */
export type IdleTimer = "screensaver" | "suspend";

/** Why a write sent nothing to the client. */
export type SettingsRefusal =
  | "nothing-given"
  | "out-of-range"
  | "unknown-setting"
  | "no-writer"
  | "refused";

/** What a write answers: the client took it, or why nothing was sent. */
export type SettingsWrite =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: SettingsRefusal };

/** What the client offers the settings reader now. */
export interface ClientSettingsReport {
  /** Whether the client holds its settings store. */
  readonly store: boolean;
  /** The sides the store holds as screensaver timeouts. */
  readonly screensaverTimeouts: readonly PowerSource[];
  /** The sides the store holds as suspend timeouts. */
  readonly suspendTimeouts: readonly PowerSource[];
  /** Whether the client offers the call that writes a setting. */
  readonly writer: boolean;
  /** Whether the client offers its gamepad navigation, which tells the screensaver shown. */
  readonly navigation: boolean;
  /**
   * Whether the client settings hold the screensaver's own settings, as a text.
   * @since 0.4.0
   */
  readonly screensaverSettings: boolean;
}

/** Reads and writes the client's idle timeouts, and tells whether its screensaver shows. */
export interface ClientSettings {
  /**
   * The screensaver timeouts the client holds now; a side it does not hold is left out, and with
   * neither the answer is undefined.
   */
  screensaverTimeouts(): IdleTimeouts | undefined;
  /**
   * Sends the client the screensaver sides given, in one message, once each is a whole number of
   * seconds from 0 to 2,147,483,647 and the client holds it. The answer says the client took the
   * message; the store shows the new values once the client has applied them.
   */
  setScreensaverTimeouts(timeouts: IdleTimeouts): SettingsWrite;
  /** The suspend timeouts the client holds now, read as the screensaver ones are. */
  suspendTimeouts(): IdleTimeouts | undefined;
  /** Sends the client the suspend sides given, checked and sent as the screensaver ones are. */
  setSuspendTimeouts(timeouts: IdleTimeouts): SettingsWrite;
  /**
   * Whether the client's own screensaver shows now: true while one of the trees the client's
   * gamepad navigation knows is the screensaver popup's and is mounted, false otherwise. It
   * follows that tree's mounted flag as the client keeps it. Undefined when the client offers no
   * gamepad navigation.
   */
  screensaverShown(): boolean | undefined;
  /**
   * The choice of the screenshots the client's slideshow screensaver shows, as the client keeps
   * it; undefined when the client keeps none.
   * @since 0.4.0
   */
  slideshowScreenshots(): string | undefined;
  /** What the client offers now. */
  report(): ClientSettingsReport;
}

/**
 * What the settings reader is made over: the object the client keeps its settings store, its
 * scripting object and its gamepad navigation on.
 * @category Client settings
 */
export interface SettingsDeps {
  /** The object the client keeps those on. */
  readonly global: object;
}

const STORE = "settingsStore";
const SETTINGS = "clientSettings";
const SCRIPTING = "SteamClient";
const WRITER_HOLDER = "Settings";
const WRITER = "SetSetting";
const NAVIGATION = "FocusNavController";
const CONTEXTS = "m_rgAllContexts";
const TREES = "m_rgGamepadNavigationTrees";
const SCREENSAVER_SETTINGS = "screensaver_settings";
// The client's screensaver is a popup with a navigation tree of this name, mounted while it shows.
const SCREENSAVER_POPUP = "ScreensaverPopup";

interface Side {
  readonly key: string;
  readonly field: number;
}

// Each side's key in the store's settings and its field in the client's settings message.
const TIMERS: Readonly<Record<IdleTimer, Readonly<Record<PowerSource, Side>>>> = {
  screensaver: {
    onPower: { key: "system_idle_screensaver_ac_sec", field: 24009 },
    onBattery: { key: "system_idle_screensaver_battery_sec", field: 24008 },
  },
  suspend: {
    onPower: { key: "system_idle_suspend_ac_sec", field: 24004 },
    onBattery: { key: "system_idle_suspend_battery_sec", field: 24003 },
  },
};
const SOURCES: readonly PowerSource[] = ["onPower", "onBattery"];

// The message holds each timeout as a signed 32-bit integer.
const MOST = 2_147_483_647;

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const isObject = (value: unknown): value is object =>
  value !== null && (typeof value === "object" || typeof value === "function");

const isTimeout = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MOST;

// A member of one of the client's objects; a read that throws answers nothing.
function memberOf(holder: unknown, name: string): unknown {
  if (!isObject(holder)) return undefined;
  const read = readProperty(holder, name);
  return read.ok ? read.value : undefined;
}

const settingsOf = (global: object) => memberOf(memberOf(global, STORE), SETTINGS);

/**
 * The timeouts of one idle timer a client settings object holds; undefined when it holds neither
 * side.
 * @category Client settings
 */
export function idleTimeoutsOf(settings: unknown, timer: IdleTimer): IdleTimeouts | undefined {
  const sides = TIMERS[timer];
  const held = SOURCES.map((source) => [source, memberOf(settings, sides[source].key)] as const);
  const timeouts = held.filter(([, value]) => isTimeout(value));
  return timeouts.length > 0 ? (Object.fromEntries(timeouts) as IdleTimeouts) : undefined;
}

// Seven bits a byte, the low ones first, the high bit set on every byte but the last.
function varint(value: number): number[] {
  const bytes: number[] = [];
  let rest = value;
  while (rest >= 0x80) {
    bytes.push((rest % 0x80) | 0x80);
    rest = Math.floor(rest / 0x80);
  }
  bytes.push(rest);
  return bytes;
}

function base64Of(bytes: readonly number[]): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const group = bytes.slice(i, i + 3);
    const bits = group.reduce((sum, byte, k) => sum | (byte << (16 - 8 * k)), 0);
    const chars = [18, 12, 6, 0].map((shift) => BASE64[(bits >> shift) & 63]);
    text += chars
      .slice(0, group.length + 1)
      .join("")
      .padEnd(4, "=");
  }
  return text;
}

const givenIn = (timeouts: unknown) =>
  SOURCES.filter((source) => memberOf(timeouts, source) !== undefined);

/**
 * The client's settings message that sets the timeouts given for one idle timer, as the base64
 * text its settings writer takes. Each side given is one field: its number with the varint wire
 * type, then its value. A value is not checked here.
 * @category Client settings
 */
export function idleTimeoutsMessage(timer: IdleTimer, timeouts: IdleTimeouts): string {
  const bytes = givenIn(timeouts).flatMap((source) => [
    ...varint(TIMERS[timer][source].field * 8),
    ...varint(memberOf(timeouts, source) as number),
  ]);
  return base64Of(bytes);
}

function refusalOf(
  global: object,
  timer: IdleTimer,
  timeouts: IdleTimeouts,
): SettingsRefusal | undefined {
  const given = givenIn(timeouts);
  if (given.length === 0) return "nothing-given";
  if (!given.every((source) => isTimeout(memberOf(timeouts, source)))) return "out-of-range";
  const held = idleTimeoutsOf(settingsOf(global), timer) ?? {};
  if (!given.every((source) => held[source] !== undefined)) return "unknown-setting";
  return undefined;
}

function writerOf(global: object) {
  const holder = memberOf(memberOf(global, SCRIPTING), WRITER_HOLDER);
  const write = memberOf(holder, WRITER);
  return typeof write === "function" ? { holder, write } : undefined;
}

// A promise the client answers with may reject: that is the client's, and stays with it.
function settle(answer: unknown): void {
  const then = memberOf(answer, "then");
  if (typeof then === "function") then.call(answer, undefined, () => {});
}

function send(global: object, message: string): SettingsWrite {
  const writer = writerOf(global);
  if (!writer) return { ok: false, reason: "no-writer" };
  try {
    settle(writer.write.call(writer.holder, message));
    return { ok: true };
  } catch {
    return { ok: false, reason: "refused" };
  }
}

function write(global: object, timer: IdleTimer, timeouts: IdleTimeouts): SettingsWrite {
  const refusal = refusalOf(global, timer, timeouts);
  if (refusal) return { ok: false, reason: refusal };
  return send(global, idleTimeoutsMessage(timer, timeouts));
}

const sidesHeld = (global: object, timer: IdleTimer) =>
  SOURCES.filter((source) => idleTimeoutsOf(settingsOf(global), timer)?.[source] !== undefined);

// The navigation trees of every window the client's gamepad navigation knows; undefined when it
// offers none.
function navigationTrees(global: object): unknown[] | undefined {
  const contexts = memberOf(memberOf(global, NAVIGATION), CONTEXTS);
  if (!Array.isArray(contexts)) return undefined;
  return contexts.flatMap((context) => {
    const trees = memberOf(context, TREES);
    return Array.isArray(trees) ? trees : [];
  });
}

const isScreensaverShowing = (tree: unknown) =>
  memberOf(tree, "m_ID") === SCREENSAVER_POPUP &&
  memberOf(memberOf(tree, "m_valueIsMounted"), "m_currentValue") === true;

const screensaverShown = (global: object) => navigationTrees(global)?.some(isScreensaverShowing);

const screensaverSettingsOf = (global: object) => {
  const text = memberOf(settingsOf(global), SCREENSAVER_SETTINGS);
  return typeof text === "string" ? text : undefined;
};

/**
 * The slideshow's screenshot choice in the client's screensaver settings text; undefined when the
 * text is no JSON or holds no such text.
 * @category Client settings
 */
export function slideshowScreenshotsOf(settings: unknown): string | undefined {
  if (typeof settings !== "string") return undefined;
  try {
    const choice = memberOf(memberOf(JSON.parse(settings), "gameslideshow"), "userscreenshots");
    return typeof choice === "string" ? choice : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The settings reader, over the object given rather than the global one.
 * @category Client settings
 */
export function settingsOver(deps: SettingsDeps): ClientSettings {
  const { global } = deps;
  return {
    screensaverTimeouts: () => idleTimeoutsOf(settingsOf(global), "screensaver"),
    setScreensaverTimeouts: (timeouts) => write(global, "screensaver", timeouts),
    suspendTimeouts: () => idleTimeoutsOf(settingsOf(global), "suspend"),
    setSuspendTimeouts: (timeouts) => write(global, "suspend", timeouts),
    screensaverShown: () => screensaverShown(global),
    slideshowScreenshots: () => slideshowScreenshotsOf(screensaverSettingsOf(global)),
    report: () => ({
      store: isObject(memberOf(global, STORE)),
      screensaverTimeouts: sidesHeld(global, "screensaver"),
      suspendTimeouts: sidesHeld(global, "suspend"),
      writer: writerOf(global) !== undefined,
      navigation: navigationTrees(global) !== undefined,
      screensaverSettings: screensaverSettingsOf(global) !== undefined,
    }),
  };
}
