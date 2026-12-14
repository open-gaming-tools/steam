// The controllers the client knows: how many are bound to the user and how many are not, and the
// scripting object's notices of either list changing.
import { callOf, listIn, memberOf, noticesOver, offers, registerWith } from "./client-reads";

/**
 * How many controllers the client knows.
 * @since 0.4.0
 */
export interface ControllerCounts {
  /** The ones bound to the user. */
  readonly bound: number;
  /** The ones connected and bound to no one, when the client tells them. */
  readonly unbound?: number;
}

/**
 * What the client offers the controllers reader now.
 * @since 0.4.0
 */
export interface ControllersReport {
  /** Whether the client holds its controller store. */
  readonly store: boolean;
  /** Whether the store offers the bound controllers. */
  readonly bound: boolean;
  /** Whether the store offers the unbound controllers. */
  readonly unbound: boolean;
  /** The notices the scripting object offers, of the two the reader registers for. */
  readonly notices: number;
  /** How many registrations the reader holds now. */
  readonly registered: number;
}

/**
 * Reads the controllers the client knows.
 * @since 0.4.0
 */
export interface Controllers {
  /** How many controllers there are; undefined when the client does not list the bound ones. */
  counts(): ControllerCounts | undefined;
  /**
   * Tells each time the unbound controllers or the active one change. The first listener
   * registers for both notices, the last one to leave takes them off.
   */
  subscribe(listener: () => void): () => void;
  /** What the client offers now. */
  report(): ControllersReport;
}

/**
 * What the reader of the controllers the client knows is made over.
 * @category Controllers
 */
export interface ControllersDeps {
  /** The object the client keeps its controller store and scripting object on. */
  readonly global: object;
}

const STORE = "ControllerStore";
const BOUND = "GetControllers";
const UNBOUND = "GetUnboundControllers";
const NOTICES = ["RegisterForUnboundControllerListChanges", "RegisterForActiveControllerChanges"];

/**
 * The reader of the controllers the client knows, over the object given rather than the global one.
 * @category Controllers
 */
export function controllersOver(deps: ControllersDeps): Controllers {
  const { global } = deps;
  const store = () => memberOf(global, STORE);
  const input = () => memberOf(memberOf(global, "SteamClient"), "Input");
  const notices = noticesOver<void>((tell) =>
    NOTICES.flatMap((name) => registerWith(input(), name, () => tell()) ?? []),
  );
  return {
    counts: () => {
      const bound = listIn(callOf(store(), BOUND));
      if (bound === undefined) return undefined;
      const unbound = listIn(callOf(store(), UNBOUND))?.length;
      return Object.freeze(
        unbound === undefined ? { bound: bound.length } : { bound: bound.length, unbound },
      );
    },
    subscribe: notices.subscribe,
    report: () => ({
      store: store() !== undefined,
      bound: offers(store(), BOUND),
      unbound: offers(store(), UNBOUND),
      notices: NOTICES.filter((name) => offers(input(), name)).length,
      registered: notices.live(),
    }),
  };
}
