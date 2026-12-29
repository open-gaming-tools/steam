import type { SystemInfo } from "./system-info";

const CLIENT_MARK = "Valve Steam Client";
const DECK_MARK = "[Steam Deck";
const DECK_VARIANT = "steamdeck";

/**
 * The client build a user agent names: the last segment after the client's marker, inside the
 * agent's parentheses. A context another party recreated names build 0, which is no build.
 * @category Client build and button codes
 */
export function clientBuildOf(userAgent: string): string | null {
  const at = userAgent.indexOf(CLIENT_MARK);
  if (at < 0) return null;
  const segment = userAgent.slice(at + CLIENT_MARK.length).split(")")[0] ?? "";
  const build = segment.slice(segment.lastIndexOf("/") + 1).trim();
  return /^[1-9]\d*$/.test(build) ? build : null;
}

/**
 * Where the client build was read: the user agent, the system's details the client gives, or
 * nowhere yet.
 * @since 0.7.0
 */
export type ClientBuildSource = "user-agent" | "system" | "none";

/**
 * The client's build and whether it runs on a Steam Deck.
 * @category Client build and button codes
 */
export interface ClientIdentity {
  /** The client build; null when neither source names one. */
  readonly build: string | null;
  /** Which source named the build. */
  readonly from: ClientBuildSource;
  /** Whether the client runs on a Steam Deck. */
  readonly deck: boolean;
}

const buildIn = (system: SystemInfo | undefined): string | null => {
  const version = system?.steamVersion;
  return version !== undefined && Number.isInteger(version) && version > 0 ? String(version) : null;
};

/**
 * The client's build and device: from the user agent when it names the build, else from the
 * system's details the client gave, as in a context another party recreated, whose user agent
 * names neither.
 * @category Client build and button codes
 */
export function clientIdentityOf(userAgent: string, system?: SystemInfo): ClientIdentity {
  const named = clientBuildOf(userAgent);
  if (named !== null)
    return { build: named, from: "user-agent", deck: userAgent.includes(DECK_MARK) };
  const build = buildIn(system);
  const from = build === null ? "none" : "system";
  return { build, from, deck: system?.osVariantId === DECK_VARIANT };
}
