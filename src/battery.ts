// The battery, from the notice the client's scripting object sends at each change of it. The client
// tells nothing until a registration is made, and its answer to the registration may give no way to
// take it off: the reader then keeps its one registration for as long as it lives.
import {
  flagOf,
  memberOf,
  numberOf,
  offers,
  type Registration,
  registerWith,
} from "./client-reads";

/**
 * One notice of the battery. `state` and `power` are the client's numbers: for the battery 0
 * unknown, 1 discharging, 2 charging, 3 full; for the power 0 unknown, 1 the battery, 2 and up
 * external power.
 * @since 0.4.0
 */
export interface BatteryReport {
  /** Whether the device has a battery. */
  readonly hasBattery: boolean;
  /** The battery's state. */
  readonly state?: number;
  /** Where the power comes from. */
  readonly power?: number;
  /** The charge, from 0 to 1. */
  readonly level?: number;
  /** The seconds the client expects the charge to last. */
  readonly secondsLeft?: number;
}

/**
 * What the client offers the battery reader now.
 * @since 0.4.0
 */
export interface BatteryStateReport {
  /** Whether the scripting object offers the battery's notice. */
  readonly notice: boolean;
  /** Whether the reader holds a registration now. */
  readonly registered: boolean;
}

/**
 * Reads the battery.
 * @since 0.4.0
 */
export interface Battery {
  /** The last notice heard; undefined until the client sends one after the first listener. */
  last(): BatteryReport | undefined;
  /**
   * Tells each notice of the battery. The first listener registers with the client; the last one
   * to leave takes the registration off when the client allows it.
   */
  subscribe(listener: (report: BatteryReport) => void): () => void;
  /** What the client offers now. */
  report(): BatteryStateReport;
}

/**
 * What the reader of the battery is made over.
 * @category Battery
 */
export interface BatteryDeps {
  /** The object the client keeps its scripting object on. */
  readonly global: object;
}

const SCRIPTING = "SteamClient";
const SYSTEM = "System";
const NOTICE = "RegisterForBatteryStateChanges";

const systemOf = (global: object) => memberOf(memberOf(global, SCRIPTING), SYSTEM);

/**
 * A notice of the client's as a `BatteryReport`; undefined for one that is no object.
 * @category Battery
 */
export function batteryReportOf(notice: unknown): BatteryReport | undefined {
  if (typeof notice !== "object" || notice === null) return undefined;
  const read = {
    hasBattery: flagOf(memberOf(notice, "bHasBattery")) ?? false,
    state: numberOf(memberOf(notice, "eBatteryState")),
    power: numberOf(memberOf(notice, "eACState")),
    level: numberOf(memberOf(notice, "flLevel")),
    secondsLeft: numberOf(memberOf(notice, "nSecondsRemaining")),
  };
  const kept = Object.entries(read).filter(([, value]) => value !== undefined);
  return Object.freeze(Object.fromEntries(kept)) as unknown as BatteryReport;
}

interface State {
  last?: BatteryReport;
  made?: Registration;
}

function tellAll(listeners: Set<(report: BatteryReport) => void>, report: BatteryReport) {
  for (const listener of Array.from(listeners)) {
    try {
      listener(report);
    } catch {
      // A listener's error stays its own.
    }
  }
}

/**
 * The reader of the battery, over the object given rather than the global one.
 * @category Battery
 */
export function batteryOver(deps: BatteryDeps): Battery {
  const { global } = deps;
  const state: State = {};
  const listeners = new Set<(report: BatteryReport) => void>();
  const heard = (notice: unknown) => {
    const report = batteryReportOf(notice);
    if (!report) return;
    state.last = report;
    tellAll(listeners, report);
  };
  const leave = () => {
    if (listeners.size > 0 || !state.made?.removable) return;
    state.made.off();
    state.made = undefined;
    state.last = undefined;
  };
  return {
    last: () => state.last,
    subscribe(listener) {
      listeners.add(listener);
      state.made ??= registerWith(systemOf(global), NOTICE, heard);
      return () => {
        if (listeners.delete(listener)) leave();
      };
    },
    report: () => ({
      notice: offers(systemOf(global), NOTICE),
      registered: state.made !== undefined,
    }),
  };
}
