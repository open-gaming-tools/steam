// Reads of the client's own objects, whose shape nothing promises: a member that is missing, of
// another kind or whose read throws answers undefined, and nothing here throws to the caller.
import { readProperty } from "./inspect";

const isHolder = (value: unknown): value is object =>
  value !== null && (typeof value === "object" || typeof value === "function");

/** A member of one of the client's objects; a read that throws answers nothing. */
export function memberOf(holder: unknown, name: string): unknown {
  if (!isHolder(holder)) return undefined;
  const read = readProperty(holder, name);
  return read.ok ? read.value : undefined;
}

/** Calls a method of one of the client's objects on it; a missing method or a throw answers nothing. */
export function callOf(holder: unknown, name: string, ...args: unknown[]): unknown {
  const method = memberOf(holder, name);
  if (typeof method !== "function") return undefined;
  try {
    return method.apply(holder, args);
  } catch {
    return undefined;
  }
}

export const offers = (holder: unknown, name: string): boolean =>
  typeof memberOf(holder, name) === "function";

/** A text that holds something. */
export const textOf = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

export const numberOf = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

export const flagOf = (value: unknown): boolean | undefined =>
  typeof value === "boolean" ? value : undefined;

/** A whole number above zero, as the client gives an app's id. */
export function idOf(value: unknown): number | undefined {
  const id = numberOf(value);
  return id !== undefined && Number.isInteger(id) && id > 0 ? id : undefined;
}

/** The members of a list the client keeps as an array, a set or a map's values. */
export function itemsOf(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  const members = callOf(value, "values");
  try {
    return isHolder(members) ? Array.from(members as Iterable<unknown>) : [];
  } catch {
    return [];
  }
}

/** The members of a list the client keeps, or undefined when the value is no list. */
export function listIn(value: unknown): unknown[] | undefined {
  return Array.isArray(value) || offers(value, "values") ? itemsOf(value) : undefined;
}

/** The members of a list read to its end; undefined when the value is no list or the read fails. */
export function wholeListOf(value: unknown): unknown[] | undefined {
  const members = Array.isArray(value) ? value : callOf(value, "values");
  if (!isHolder(members)) return undefined;
  try {
    return [...(members as Iterable<unknown>)];
  } catch {
    return undefined;
  }
}

/** The members that hold a value, as an object without the others, frozen. */
export function held<T extends object>(fields: T): T {
  const kept = Object.entries(fields).filter(([, value]) => value !== undefined);
  return Object.freeze(Object.fromEntries(kept)) as T;
}

/** A promise the client answers with, settled to undefined when it rejects or is none. */
export function answerOf(ask: () => unknown): Promise<unknown> {
  return Promise.resolve()
    .then(ask)
    .catch(() => undefined);
}

export function quietly(call: () => unknown): void {
  try {
    call();
  } catch {
    // A listener's error, or the client's as a registration is taken off, stays its own.
  }
}

/** A registration made with the client; `removable` once its handle offers `unregister`. */
export interface Registration {
  readonly removable: boolean;
  off(): void;
  /** For one the client keeps: whether what it hears reaches the function registered. */
  hearing?(on: boolean): void;
}

type Heard = (...values: unknown[]) => void;

// The function the client keeps: it reaches the slot's function while there is one, and nothing
// else, so a registration the client never lets go holds nothing of the reader once cut.
function relayOf(): { readonly slot: { to?: Heard }; readonly call: Heard } {
  const slot: { to?: Heard } = {};
  return { slot, call: (...values) => slot.to?.(...values) };
}

// The client's handles take a registration off by one of these names.
const OFF_NAMES = ["unregister", "Unregister", "Unsubscribe"];
const unregisterOf = (handle: unknown) =>
  OFF_NAMES.find((name) => offers(handle, name)) ?? "unregister";

/**
 * Registers `heard` with the client through `holder[name]`. The client hands back an object whose
 * `unregister`, `Unregister` or `Unsubscribe` takes it off; the answer is undefined when nothing
 * was registered.
 */
export function registerWith(
  holder: unknown,
  name: string,
  heard: Heard,
): Registration | undefined {
  if (!offers(holder, name)) return undefined;
  const relay = relayOf();
  relay.slot.to = heard;
  try {
    const handle: unknown = (memberOf(holder, name) as (...args: unknown[]) => unknown).call(
      holder,
      relay.call,
    );
    const off = unregisterOf(handle);
    return {
      removable: offers(handle, off),
      off: () => quietly(() => callOf(handle, off)),
      hearing: (on) => {
        relay.slot.to = on ? heard : undefined;
      },
    };
  } catch {
    return undefined;
  }
}

/**
 * Listens to `event` on one of the client's objects that offers `on` and `off`; the answer takes
 * the listener off, and is undefined when nothing was listened to.
 */
export function listenOn(
  holder: unknown,
  event: string,
  heard: () => void,
): Registration | undefined {
  if (!offers(holder, "on") || !offers(holder, "off")) return undefined;
  try {
    (memberOf(holder, "on") as (...args: unknown[]) => unknown).call(holder, event, heard);
  } catch {
    return undefined;
  }
  return { removable: true, off: () => quietly(() => callOf(holder, "off", event, heard)) };
}

/**
 * Registers `heard` through `holder[name]` with a client call that hands back the function that
 * takes it off; undefined when nothing was registered.
 */
export function listenWith(
  holder: unknown,
  name: string,
  heard: () => void,
): Registration | undefined {
  if (!offers(holder, name)) return undefined;
  const stop = callOf(holder, name, heard);
  return typeof stop === "function"
    ? { removable: true, off: () => quietly(() => stop()) }
    : { removable: false, off: () => {} };
}

// A registration the client keeps stops reaching the listeners while none is left.
function hearAll(made: readonly Registration[], on: boolean): void {
  for (const one of made) one.hearing?.(on);
}

/**
 * The listeners of one of the client's notices: the first one in starts the registrations, the
 * last one out ends them. A registration the client gives no way to take off is kept for as long
 * as the reader lives and never made twice. A listener that throws stops nobody else. `registered`
 * is called when that subscribe made the client's registrations anew.
 */
export function noticesOver<T>(start: (tell: (value: T) => void) => readonly Registration[]) {
  const listeners = new Set<(value: T) => void>();
  let made: readonly Registration[] | undefined;
  const tell = (value: T) => {
    for (const listener of Array.from(listeners)) quietly(() => listener(value));
  };
  const end = () => {
    const all = made ?? [];
    if (!all.every((one) => one.removable)) return hearAll(all, false);
    for (const one of all) one.off();
    made = undefined;
  };
  const leave = (listener: (value: T) => void) => {
    if (listeners.delete(listener) && listeners.size === 0) end();
  };
  return {
    subscribe(listener: (value: T) => void, registered?: () => void): () => void {
      const anew = made === undefined;
      hearAll(made ?? [], true);
      made ??= start(tell);
      listeners.add(listener);
      if (anew && made.length > 0) registered?.();
      return () => leave(listener);
    },
    /** Registers for the listeners there are, when the client had nothing to register with before. */
    retry(): void {
      if (listeners.size > 0 && made?.length === 0) made = start(tell);
    },
    /** How many registrations are live now. */
    live: () => made?.length ?? 0,
  };
}

/** What a registration left, as a source of `changesOver` answers it. */
export const madeOf = (made: Registration | undefined): Registration[] => (made ? [made] : []);

/**
 * The listeners of a value that is read rather than told. Each source registers with something that
 * may say the value moved, and is given the check to call then; the value reaches the listeners
 * only when it differs from the one before. The last listener out ends every source that can be
 * ended, whatever the client keeps of the others, and the first one back starts from the value as
 * it is then.
 */
export function changesOver<T>(
  read: () => T,
  sources: readonly ((check: () => void) => readonly Registration[])[],
) {
  const told = sources.map((start) => noticesOver<void>((tell) => start(() => tell())));
  const notices = noticesOver<T>((tell) => {
    let last = read();
    const check = () => {
      const now = read();
      if (now === last) return;
      last = now;
      tell(now);
    };
    return told.map((source) => ({ removable: true, off: source.subscribe(check) }));
  });
  return {
    subscribe: (listener: (value: T) => void) => notices.subscribe(listener),
    /** Whether someone listens and a source is followed for them. */
    live: () => notices.live() > 0 && told.some((source) => source.live() > 0),
  };
}
