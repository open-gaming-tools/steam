// A toaster over the native toasts: a title, a body, a logo and a click, drawn in the client's own
// toast window, one toast at a time and in order. The toasts that wait are kept in a short queue
// of the toaster's own and handed over once the client's view is idle again; while nothing waits,
// the toaster holds no listener and no timer.
import { quietly } from "./client-reads";
import type {
  NativeToastOutcome,
  NativeToastRefusal,
  NativeToastSend,
  NativeToasts,
  NativeToastsReport,
  ToastDraw,
  ToastFrame,
} from "./native-toasts";
import { type NativeToasterClasses, type NativeToasterLook, drawToast } from "./toast-drawing";

/**
 * A toast for the toaster: what a plugin's toast says, and what a press on it does.
 * @since 0.6.0
 */
export interface NativeToasterInput {
  /** The title; a title with nothing but spaces is refused. */
  readonly title: string;
  /** The text under the title, up to two lines. */
  readonly body?: string;
  /** The address of an image shown left of the text; left out when it does not load. */
  readonly logo?: string;
  /** How long the toast stays, in milliseconds; the time the client gives its toast by default. */
  readonly durationMs?: number;
  /**
   * A key of the toast's own: a toast whose key waits, shows or was taken before is refused, or
   * dropped when its turn comes.
   */
  readonly key?: string;
  /** Called once when the user presses the toast, which then ends; see the report's `clicks`. */
  readonly onClick?: () => void;
  /** Your own drawing in place of the toaster's; the toaster still handles `onClick`. */
  readonly draw?: ToastDraw;
}

/**
 * Why a toast was not taken: the client offers no toast window that opens for it, the key was
 * taken, the title is empty, the native toasts turned off after a failure, or the toaster was
 * stopped.
 * @since 0.6.0
 */
export type NativeToasterRefusal = "unsupported" | "duplicate" | "empty" | "failed" | "stopped";

/**
 * What came of a toast the toaster took: as for a native toast, or `dropped` when it never reached
 * the client: the queue was full, you took it away, the toaster stopped, or the client's toasts
 * refused it once its turn came.
 * @since 0.6.0
 */
export type NativeToasterOutcome = NativeToastOutcome | "dropped";

/**
 * A toast the toaster took: shown now, or waiting its turn.
 * @since 0.6.0
 */
export interface NativeToasterTicket {
  /** Always true: the toast was taken. */
  readonly ok: true;
  /** Settles once: shown, unknown, failed or dropped. */
  readonly outcome: Promise<NativeToasterOutcome>;
  /** Takes the toast away: out of the queue while it waits, or its frame now. */
  end(): void;
}

/**
 * What the toaster answers a toast: its ticket, or why it was not taken.
 * @since 0.6.0
 */
export type NativeToasterSend =
  | NativeToasterTicket
  | { readonly ok: false; readonly reason: NativeToasterRefusal };

/**
 * Whether a press has reached a toast: no toast with `onClick` was drawn yet (`untried`), one was
 * but no press reached it (`unconfirmed`), or a press reached one (`reached`). The client's toast
 * window may keep presses from the frame; only `reached` says it lets them through.
 * @since 0.6.0
 */
export type NativeToasterClicks = "untried" | "unconfirmed" | "reached";

/**
 * What the toaster finds now.
 * @since 0.6.0
 */
export interface NativeToasterReport {
  /** What the native toasts below it find. */
  readonly toasts: NativeToastsReport;
  /** The toasts waiting their turn. */
  readonly waiting: number;
  /** The toasts dropped from a full queue, oldest first, since the toaster was made. */
  readonly dropped: number;
  /** The last refusal of the client's toasts to a toast whose turn came, busy aside. */
  readonly lastRefusal: NativeToasterRefusal | null;
  /** The look of the last toast the toaster drew itself; null before the first. */
  readonly look: NativeToasterLook | null;
  /** Whether a press has reached a toast. */
  readonly clicks: NativeToasterClicks;
  /** Whether the toaster was stopped. */
  readonly stopped: boolean;
}

/**
 * Shows toasts in the client's own toast window, drawn for you, one at a time and in order.
 * @since 0.6.0
 */
export interface NativeToaster {
  /** Shows the toast now, or once the toasts before it are over. Never throws. */
  toast(input: NativeToasterInput): NativeToasterSend;
  /** What the toaster finds now. */
  report(): NativeToasterReport;
  /** Drops every waiting toast, takes the one shown away and lets go of the client; for good. */
  stop(): void;
}

/**
 * What the toaster is made over.
 * @category Native toasts
 */
export interface NativeToasterDeps {
  /** The native toasts it hands each toast to. */
  readonly toasts: NativeToasts;
  /** Calls `task` after `ms` milliseconds; answers the call that cancels it. */
  readonly after: (ms: number, task: () => void) => () => void;
  /** At most this many toasts wait; {@link NATIVE_TOASTER} by default, never fewer than one. */
  readonly waitingMax?: number;
  /** Class names of the client's toast to try first, when you know them. */
  readonly classes?: NativeToasterClasses;
}

/**
 * The toaster's queue: how many toasts wait by default, and how often it looks again while one
 * does, besides what the native toasts tell.
 * @category Native toasts
 */
export const NATIVE_TOASTER = Object.freeze({ waitingMax: 5, retryMs: 1_000 });

type Accepted = Extract<NativeToastSend, { ok: true }>;

interface Entry {
  readonly input: NativeToasterInput;
  readonly settle: (outcome: NativeToasterOutcome) => void;
  send: Accepted | null;
  refused: NativeToasterRefusal | null;
}

interface ToasterState {
  readonly deps: NativeToasterDeps;
  readonly max: number;
  waiting: Entry[];
  handed: Entry | null;
  stopped: boolean;
  dropped: number;
  lastRefusal: NativeToasterRefusal | null;
  look: NativeToasterLook | null;
  clicks: NativeToasterClicks;
  pumping: boolean;
  again: boolean;
  leave: (() => void) | null;
  cancelRetry: (() => void) | null;
}

const ACTIVATING_KEYS = new Set(["Enter", " "]);

function entryOf(input: NativeToasterInput) {
  let settle: (outcome: NativeToasterOutcome) => void = () => undefined;
  const outcome = new Promise<NativeToasterOutcome>((resolve) => {
    settle = resolve;
  });
  const entry: Entry = { input, settle, send: null, refused: null };
  return { entry, outcome };
}

function release(state: ToasterState, entry: Entry): void {
  if (state.handed === entry) state.handed = null;
}

// The frame takes presses, pointer or key, and the first one calls `onClick` and ends the toast.
function activatable(state: ToasterState, entry: Entry, frame: ToastFrame, onClick: () => void) {
  const { element } = frame;
  let done = false;
  const activate = () => {
    if (done) return;
    done = true;
    state.clicks = "reached";
    quietly(onClick);
    entry.send?.end();
  };
  const onKey = (event: KeyboardEvent) => {
    if (!ACTIVATING_KEYS.has(event.key)) return;
    event.preventDefault();
    activate();
  };
  if (state.clicks === "untried") state.clicks = "unconfirmed";
  element.style.setProperty("pointer-events", "auto");
  element.style.setProperty("cursor", "pointer");
  element.tabIndex = 0;
  element.setAttribute("role", "button");
  element.setAttribute("aria-label", entry.input.title);
  element.addEventListener("click", activate);
  element.addEventListener("keydown", onKey);
  return () => {
    element.removeEventListener("click", activate);
    element.removeEventListener("keydown", onKey);
  };
}

function drawOwn(state: ToasterState, input: NativeToasterInput, frame: ToastFrame) {
  if (input.draw) return input.draw(frame);
  const drawn = drawToast(frame, input, state.deps.classes);
  state.look = drawn.look;
  return drawn.cleanup;
}

function drawerFor(state: ToasterState, entry: Entry): ToastDraw {
  return (frame) => {
    const { onClick } = entry.input;
    const leave = onClick ? activatable(state, entry, frame, onClick) : () => undefined;
    let own: (() => void) | undefined;
    try {
      own = drawOwn(state, entry.input, frame);
    } catch (error) {
      leave();
      throw error;
    }
    return () => {
      if (own) quietly(own);
      leave();
      release(state, entry);
    };
  };
}

function hand(state: ToasterState, entry: Entry, send: Accepted): void {
  entry.send = send;
  state.handed = entry;
  void send.outcome.then((outcome) => {
    entry.settle(outcome);
    if (outcome !== "shown") release(state, entry);
  });
}

function dropAll(state: ToasterState, reason: NativeToasterRefusal): void {
  const dropped = state.waiting;
  state.waiting = [];
  for (const entry of dropped) {
    entry.refused = reason;
    entry.settle("dropped");
  }
}

function dropOne(state: ToasterState, entry: Entry): void {
  state.waiting = state.waiting.filter((one) => one !== entry);
  entry.settle("dropped");
}

// What a refusal does to the toast whose turn it was; answers whether to try the next one now.
function refusedHead(state: ToasterState, head: Entry, reason: NativeToastRefusal): boolean {
  if (reason === "busy") return false;
  state.lastRefusal = reason;
  if (reason === "duplicate" || reason === "empty") {
    head.refused = reason;
    dropOne(state, head);
    return true;
  }
  dropAll(state, reason);
  return false;
}

function tryHead(state: ToasterState): boolean {
  const head = state.waiting[0];
  if (!head) return false;
  const { title, durationMs, key } = head.input;
  const sent = state.deps.toasts.show({ title, durationMs, key }, drawerFor(state, head));
  if (!sent.ok) return refusedHead(state, head, sent.reason);
  state.waiting.shift();
  hand(state, head, sent);
  return false;
}

function unlisten(state: ToasterState): void {
  state.leave?.();
  state.leave = null;
  state.cancelRetry?.();
  state.cancelRetry = null;
}

// While a toast waits: told by the native toasts, and a look of its own now and then.
function listen(state: ToasterState): void {
  if (state.waiting.length === 0) {
    unlisten(state);
    return;
  }
  state.leave ??= state.deps.toasts.subscribe(() => pump(state));
  state.cancelRetry ??= state.deps.after(NATIVE_TOASTER.retryMs, () => {
    state.cancelRetry = null;
    pump(state);
  });
}

function drain(state: ToasterState): void {
  do {
    state.again = false;
    while (tryHead(state));
  } while (state.again);
}

// Hands over the waiting toasts while the client takes them; once at a time, even when the native
// toasts tell while a toast is handed over.
function pump(state: ToasterState): void {
  if (state.pumping) {
    state.again = true;
    return;
  }
  state.pumping = true;
  try {
    drain(state);
  } finally {
    state.pumping = false;
  }
  listen(state);
}

function admit(state: ToasterState, entry: Entry): void {
  state.waiting.push(entry);
  while (state.waiting.length > state.max) {
    const oldest = state.waiting.shift() as Entry;
    state.dropped++;
    oldest.settle("dropped");
  }
}

const keyTaken = (state: ToasterState, key: string | undefined) =>
  key !== undefined && [...state.waiting, state.handed].some((entry) => entry?.input.key === key);

function refusalOf(state: ToasterState, input: NativeToasterInput): NativeToasterRefusal | null {
  if (state.stopped) return "stopped";
  if (typeof input.title !== "string" || input.title.trim() === "") return "empty";
  return keyTaken(state, input.key) ? "duplicate" : null;
}

function endEntry(state: ToasterState, entry: Entry): void {
  if (state.waiting.includes(entry)) {
    dropOne(state, entry);
    listen(state);
    return;
  }
  if (state.handed === entry) entry.send?.end();
}

function toast(state: ToasterState, input: NativeToasterInput): NativeToasterSend {
  const refusal = refusalOf(state, input);
  if (refusal) return { ok: false, reason: refusal };
  const { entry, outcome } = entryOf(input);
  admit(state, entry);
  pump(state);
  if (entry.refused) return { ok: false, reason: entry.refused };
  return { ok: true, outcome, end: () => endEntry(state, entry) };
}

/**
 * The toaster, over the native toasts given rather than ones made over the global scope.
 * @category Native toasts
 */
export function nativeToasterOver(deps: NativeToasterDeps): NativeToaster {
  const state: ToasterState = {
    deps,
    max: Math.max(1, Math.floor(deps.waitingMax ?? NATIVE_TOASTER.waitingMax)),
    waiting: [],
    handed: null,
    stopped: false,
    dropped: 0,
    lastRefusal: null,
    look: null,
    clicks: "untried",
    pumping: false,
    again: false,
    leave: null,
    cancelRetry: null,
  };
  return {
    toast: (input) => toast(state, input),
    report: () => ({
      toasts: deps.toasts.report(),
      waiting: state.waiting.length,
      dropped: state.dropped,
      lastRefusal: state.lastRefusal,
      look: state.look,
      clicks: state.clicks,
      stopped: state.stopped,
    }),
    stop: () => {
      state.stopped = true;
      dropAll(state, "stopped");
      unlisten(state);
      state.handed?.send?.end();
    },
  };
}
