// The simulated render: a component run outside any client render, with a dispatcher that answers
// hooks their initial values. The one slot it writes is given back as found before it returns, and
// a slot that is not a plain property holding a dispatcher is never written.
import { innerOf, kindOf, readProperty, renderSlot } from "./inspect";

/**
 * Where React keeps its hooks dispatcher: an object of React's and the key it holds it under.
 * @category Simulated render
 */
export interface DispatcherSlot {
  /** The object that holds the dispatcher. */
  readonly holder: object;
  /** The key it holds it under. */
  readonly key: string;
}

interface SlotFound {
  readonly slot: DispatcherSlot | null;
  readonly tried: number;
  readonly restored: boolean;
}

const noop = () => undefined;

// Writes a slot and restores it after `during`; answers whether the slot reads as before.
function withSlot(holder: object, key: string, value: unknown, during: () => void): boolean {
  const target = holder as Record<string, unknown>;
  const previous = target[key];
  target[key] = value;
  try {
    during();
  } finally {
    target[key] = previous;
  }
  return Object.is(target[key], previous);
}

function reachesDispatcher(
  React: object,
  holder: object,
  key: string,
  note: (restored: boolean) => void,
): boolean {
  let hit = false;
  const trial = {
    useState: (initial: unknown) => {
      hit = true;
      return [initial, noop];
    },
  };
  const restored = withSlot(holder, key, trial, () => {
    try {
      (React as { useState?: (initial: unknown) => unknown }).useState?.(0);
    } catch {
      // Not the slot: the runtime's own hook failed as it does outside a render.
    }
  });
  note(restored);
  return hit;
}

// What a dispatcher slot holds outside a render: nothing, or a dispatcher whose members are all
// functions (the one the runtime leaves in place, whose hooks refuse to run).
function emptyOrDispatcher(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value !== "object") return false;
  const members = Object.values(value as Record<string, unknown>);
  return members.length > 0 && members.every((member) => typeof member === "function");
}

// A ref-like object whose `current` holds nothing or a dispatcher.
function currentSlotOf(value: unknown): DispatcherSlot | null {
  if (typeof value !== "object" || value === null) return null;
  const current = readProperty(value, "current");
  return current.ok && emptyOrDispatcher(current.value) ? { holder: value, key: "current" } : null;
}

// Where a key may hold the dispatcher: in the key itself, or in the `current` of what it holds.
function candidateSlotOf(holder: object, key: string): DispatcherSlot | null {
  const read = readProperty(holder, key);
  if (!read.ok) return null;
  return emptyOrDispatcher(read.value) ? { holder, key } : currentSlotOf(read.value);
}

// A slot is written only while it is a property of its own holder that takes a write and holds
// what a dispatcher slot holds. Writing an accessor would run the holder's code and a frozen
// holder would refuse, so neither is touched.
function takesDispatcher({ holder, key }: DispatcherSlot): boolean {
  const own = Object.getOwnPropertyDescriptor(holder, key);
  return own?.writable === true && emptyOrDispatcher(own.value);
}

function emptySlots(holder: object): DispatcherSlot[] {
  const slots: DispatcherSlot[] = [];
  for (const key of Object.getOwnPropertyNames(holder)) {
    const slot = candidateSlotOf(holder, key);
    if (slot && takesDispatcher(slot)) slots.push(slot);
  }
  return slots;
}

// The empty slots of the runtime's own objects, one object at a time.
function* runtimeSlots(React: object): Generator<DispatcherSlot> {
  for (const name of Object.getOwnPropertyNames(React)) {
    const read = readProperty(React, name);
    if (read.ok && typeof read.value === "object" && read.value !== null)
      yield* emptySlots(read.value);
  }
}

/**
 * The dispatcher slot: the empty slot of one of the runtime's internal objects through which a
 * hook call reaches the dispatcher put there.
 * @category Simulated render
 */
export function dispatcherSlotOf(React: object): SlotFound {
  let tried = 0;
  let restored = true;
  const note = (ok: boolean) => {
    tried++;
    restored = restored && ok;
  };
  for (const slot of runtimeSlots(React))
    if (reachesDispatcher(React, slot.holder, slot.key, note)) return { slot, tried, restored };
  return { slot: null, tried, restored };
}

const MEMO_CACHE_SENTINEL = Symbol.for("react.memo_cache_sentinel");

function contextDefault(context: unknown): unknown {
  if (typeof context !== "object" || context === null) return undefined;
  const read = readProperty(context, "_currentValue");
  return read.ok ? read.value : undefined;
}

function isThenable(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

type Provided = (context: unknown) => { readonly value: unknown } | null;

// The neutral hooks: state reads answer their initial values, a context reads what `provided`
// answers for it or else its default, effects never run, refs are fresh.
function hooks(
  check: () => void,
  provided: Provided | undefined,
): Record<string, (...args: unknown[]) => unknown> {
  const read = (context: unknown) => {
    const held = provided?.(context);
    return held ? held.value : contextDefault(context);
  };
  const stubs: Record<string, (...args: unknown[]) => unknown> = {
    useState: (initial) => [typeof initial === "function" ? initial() : initial, noop],
    useReducer: (_reducer, initialArg, init) => [
      typeof init === "function" ? init(initialArg) : initialArg,
      noop,
    ],
    useContext: read,
    readContext: read,
    use: (value) => {
      if (isThenable(value)) throw new Error("the candidate suspends");
      return read(value);
    },
    useRef: (initial) => ({ current: initial }),
    useMemo: (compute) => (typeof compute === "function" ? compute() : undefined),
    useCallback: (callback) => callback,
    useId: () => "simulated-id",
    useSyncExternalStore: (_subscribe, read) => (typeof read === "function" ? read() : undefined),
    useTransition: () => [false, noop],
    useDeferredValue: (value) => value,
    useOptimistic: (state) => [state, noop],
    useActionState: (_action, state) => [state, noop, false],
    useMemoCache: (size) =>
      Array.from({ length: typeof size === "number" ? size : 0 }, () => MEMO_CACHE_SENTINEL),
    useHostTransitionStatus: () => null,
    useEffectEvent: (callback) => callback,
  };
  const guarded: Record<string, (...args: unknown[]) => unknown> = {};
  for (const [name, stub] of Object.entries(stubs))
    guarded[name] = (...args) => {
      check();
      return stub(...args);
    };
  return guarded;
}

function makeDispatcher(check: () => void, provided: Provided | undefined): object {
  const known = hooks(check, provided);
  return new Proxy(known, {
    get: (target, key) =>
      typeof key === "string" && key in target
        ? target[key]
        : () => {
            check();
            return undefined;
          },
  });
}

interface SimulateDeps {
  readonly now: () => number;
  // How long the component may run, in milliseconds.
  readonly renderLimit: number;
  readonly slot: DispatcherSlot | null;
  // What the component's place gives a context it reads.
  readonly provided?: Provided | undefined;
}

type SimulationResult =
  | {
      readonly ok: true;
      readonly output: unknown;
      readonly restored: boolean;
      readonly overran: boolean;
    }
  | { readonly ok: false; readonly restored: boolean; readonly overran: boolean };

function runner(component: unknown): ((props: unknown) => unknown) | null {
  const inner = innerOf(component);
  const kind = kindOf(inner);
  if (kind === "function")
    return (props) => (inner as (p: unknown, ref: unknown) => unknown)(props, { current: null });
  if (kind === "forward-ref") {
    const render = renderSlot(inner as object)?.value as
      | ((p: unknown, ref: unknown) => unknown)
      | undefined;
    return render ? (props) => render(props, { current: null }) : null;
  }
  if (kind === "class") {
    return (props) => {
      const Class = inner as new (p: unknown) => { render?: () => unknown };
      const instance = new Class(props);
      if (typeof instance.render !== "function") throw new Error("the class has no render");
      return instance.render();
    };
  }
  return null;
}

class Overran extends Error {}

/**
 * Renders a component once outside any client render, with a dispatcher that answers hooks their
 * initial values, and gives the slot back as found. Answers the output, whether the slot was given
 * back and whether the component ran past its time limit.
 * @category Simulated render
 */
export function simulateRender(
  component: unknown,
  props: unknown,
  deps: SimulateDeps,
): SimulationResult {
  const run = runner(component);
  if (!run || !deps.slot || !takesDispatcher(deps.slot))
    return { ok: false, restored: true, overran: false };
  const started = deps.now();
  let overran = false;
  const check = () => {
    if (deps.now() - started > deps.renderLimit) {
      overran = true;
      throw new Overran("the candidate ran long");
    }
  };
  let output: unknown;
  let threw = false;
  const dispatcher = makeDispatcher(check, deps.provided);
  const restored = withSlot(deps.slot.holder, deps.slot.key, dispatcher, () => {
    try {
      output = run(props);
    } catch {
      threw = true;
    }
  });
  if (!overran && deps.now() - started > deps.renderLimit) overran = true;
  return threw ? { ok: false, restored, overran } : { ok: true, output, restored, overran };
}
