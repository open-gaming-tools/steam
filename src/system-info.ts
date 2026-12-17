// The system and the client's versions, from the scripting object's system part, and the notice
// its display manager sends when the display's state changes.
import {
  answerOf,
  callOf,
  held,
  memberOf,
  noticesOver,
  numberOf,
  offers,
  registerWith,
  textOf,
} from "./client-reads";

/**
 * The system and the client's versions, as the client tells them.
 * @since 0.4.0
 */
export interface SystemInfo {
  /** The system's variant, as its release file names it. */
  readonly osVariantId?: string;
  /** The version of the client's interface; left out when the client does not give it. */
  readonly steamUiVersion?: string;
  /** The client's own version number. */
  readonly steamVersion?: number;
  /** The client's version as its settings show it; left out when the client does not give it. */
  readonly clientVersion?: string;
}

/**
 * What the client offers the system reader now.
 * @since 0.4.0
 */
export interface SystemInfoReport {
  /** Whether the scripting object offers the system's details. */
  readonly info: boolean;
  /** Whether the display manager offers the notice of its state changing. */
  readonly displayNotice: boolean;
  /** Whether the reader holds that registration now. */
  readonly displayRegistered: boolean;
}

/**
 * Reads the system and the display's changes.
 * @since 0.4.0
 */
export interface SystemInfoReader {
  /**
   * The system's details; undefined when the client does not answer with them. Never rejects. A
   * field the answer does not hold is left out: the client's current builds give the variant and
   * `steamVersion`, and neither `steamUiVersion` nor `clientVersion`.
   */
  info(): Promise<SystemInfo | undefined>;
  /**
   * Tells each time the display's state changes. The first listener registers with the client,
   * the last one to leave takes the registration off.
   */
  subscribeDisplay(listener: () => void): () => void;
  /** What the client offers now. */
  report(): SystemInfoReport;
}

/**
 * What the reader of the system and the display's changes is made over.
 * @category System
 */
export interface SystemInfoDeps {
  /** The object the client keeps its scripting object on. */
  readonly global: object;
}

const INFO = "GetSystemInfo";
const DISPLAY = "DisplayManager";
const DISPLAY_NOTICE = "RegisterForStateChanges";

/**
 * The client's answer about the system as `SystemInfo`; undefined for one that is no object.
 * @category System
 */
export function systemInfoOf(raw: unknown): SystemInfo | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  return held({
    osVariantId: textOf(memberOf(raw, "sOSVariantId")),
    steamUiVersion: textOf(memberOf(raw, "sSteamUIVersion")),
    steamVersion: numberOf(memberOf(raw, "nSteamVersion")),
    clientVersion: textOf(memberOf(raw, "sClientVersion")),
  });
}

/**
 * The reader of the system and the display's changes, over the object given rather than
 * the global one.
 * @category System
 */
export function systemInfoOver(deps: SystemInfoDeps): SystemInfoReader {
  const { global } = deps;
  const system = () => memberOf(memberOf(global, "SteamClient"), "System");
  const display = () => memberOf(system(), DISPLAY);
  const notices = noticesOver<void>((tell) => {
    const made = registerWith(display(), DISPLAY_NOTICE, () => tell());
    return made ? [made] : [];
  });
  return {
    info: () => answerOf(() => callOf(system(), INFO)).then(systemInfoOf),
    subscribeDisplay: notices.subscribe,
    report: () => ({
      info: offers(system(), INFO),
      displayNotice: offers(display(), DISPLAY_NOTICE),
      displayRegistered: notices.live() > 0,
    }),
  };
}
