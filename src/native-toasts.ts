// Toasts in the client's own toast window. One notification of the opening kind makes the client
// show the window when its queue decides, and while the record on the view's element names that
// notification, by the id it was given, the caller draws in a frame of its own laid over the
// view's element. A toast holds that frame, a few listeners and a timer, and lets them all go at
// its end; at rest nothing is held in the client.
import { clientIdentityOf } from "./build";
import { quietly } from "./client-reads";
import { tell } from "./client-ui";
import type { ClientScope } from "./scope";
import {
  TOAST_OPENING,
  type ToastBox,
  type ToastRecord,
  type ToastView,
  type ToastWindow,
  openingMessage,
  toastBoxOf,
  toastRecordOf,
} from "./toast-window";

/**
 * A toast to show in the client's toast window.
 * @since 0.4.0
 */
export interface NativeToast {
  /** The toast's title, filed with the client's notification as plain text. */
  readonly title: string;
  /** How long the frame stays, in milliseconds; the time the client gives its toast by default. */
  readonly durationMs?: number;
  /** A key of the toast's own: a second toast with a key already taken is refused. */
  readonly key?: string;
}

/**
 * Where to draw a toast: an element of the package's own, laid over the client's toast in the
 * toast window's document, and its size in CSS pixels.
 * @since 0.4.0
 */
export interface ToastFrame {
  /** The toast window's document, where the frame lives. */
  readonly document: Document;
  /** The empty element to draw in, laid over the client's toast. */
  readonly element: HTMLElement;
  /** The frame's width in CSS pixels. */
  readonly width: number;
  /** The frame's height in CSS pixels. */
  readonly height: number;
  /**
   * The client's own toast element the frame lies over, to read its look from; it holds nothing
   * while the frame shows, and is the client's: never write to it.
   * @since 0.6.0
   */
  readonly clientToast?: Element;
}

/**
 * Draws a toast in its frame; what it answers is called when the frame goes.
 * @since 0.4.0
 */
export type ToastDraw = (frame: ToastFrame) => (() => void) | undefined;

/**
 * Why a toast was not handed to the client: the client offers no toast window that opens for it
 * (or the reader turned off after its toasts failed), its toast view shows a notification or
 * another frame now, the key was taken, or the title is empty.
 * @since 0.4.0
 */
export type NativeToastRefusal = "unsupported" | "busy" | "duplicate" | "empty" | "failed";

/**
 * What came of a toast the client took. `shown` only once the record on the client's toast names
 * this toast's notification while its window shows and the frame was drawn; `unknown` when that
 * did not happen within a second, since the client may still show it later, or never; `failed`
 * when the frame could not be drawn or the window could not be read.
 * @since 0.4.0
 */
export type NativeToastOutcome = "shown" | "unknown" | "failed";

/**
 * What showing a toast answers: the client took its notification, with what came of it and a
 * call that takes the frame away now; or why nothing was handed to the client.
 * @since 0.4.0
 */
export type NativeToastSend =
  | {
      readonly ok: true;
      /** Settles once: shown, unknown or failed. */
      readonly outcome: Promise<NativeToastOutcome>;
      /** Takes the frame away now; the client's notification stays the client's. */
      end(): void;
    }
  | { readonly ok: false; readonly reason: NativeToastRefusal };

/**
 * What the client offers the native toasts now.
 * @since 0.4.0
 */
export interface NativeToastsReport {
  /** Whether the client's notification store, its submit entry and its toast view were found. */
  readonly window: boolean;
  /** Whether the client is one that shows its toast window: on the Deck, on a build it names. */
  readonly opening: boolean;
  /**
   * True when the package has no record of a toast on that build. Toasts are still handed over
   * while the client's pieces have the form it knows, and the reader turns off when the first one
   * is not drawn.
   * @since 0.7.0
   */
  readonly unnamedBuild: boolean;
  /** Whether a toast of yours is with the client or holds its frame now. */
  readonly busy: boolean;
  /**
   * Whether the reader turned off after a toast failed, or three in a row were never shown; on an
   * unnamed build, after one that was not drawn when none was before it. It stays off.
   */
  readonly off: boolean;
}

/**
 * Shows toasts in the client's own toast window, one at a time.
 * @since 0.4.0
 */
export interface NativeToasts {
  /**
   * Hands one notification to the client's queue and calls `draw` once the client shows its
   * window for it. Nothing is handed over while the client's view shows a notification.
   */
  show(toast: NativeToast, draw: ToastDraw): NativeToastSend;
  /** Whether a toast would be handed over now. */
  ready(): boolean;
  /**
   * Tells the listener when the client's view may have turned idle or busy; read
   * {@link NativeToasts.ready} again. Answers the remover.
   */
  subscribe(listener: () => void): () => void;
  /** What the client offers now. */
  report(): NativeToastsReport;
}

/**
 * What the native toasts are made over.
 * @category Native toasts
 */
export interface NativeToastsDeps {
  /** The client's page, for the user agent or the system's details that name the build. */
  readonly scope: ClientScope;
  /** The client's toast pieces as found now; null when one is missing. */
  readonly window: () => ToastWindow | null;
  /** Calls `task` after `ms` milliseconds; answers the call that cancels it. */
  readonly after: (ms: number, task: () => void) => () => void;
  /** Where the ids of this reader start in the opening kind's range. */
  readonly start: number;
}

/**
 * The frame's mark, and its times: a toast not drawn within a second is left to the client, and
 * the reader looks again this often meanwhile, since the window takes its size with no event.
 * @category Native toasts
 */
export const TOAST_FRAME = Object.freeze({
  mark: "data-native-toast",
  drawWithinMs: 1_000,
  recheckMs: 50,
  missedMax: 3,
  keysKept: 64,
});

interface Period {
  readonly id: number;
  readonly toast: NativeToast;
  readonly draw: ToastDraw;
  readonly view: ToastView;
  readonly settle: (outcome: NativeToastOutcome) => void;
  readonly changed: () => void;
  observer: MutationObserver | null;
  cancel: () => void;
  named: boolean;
  frame: { element: HTMLElement; cleanup: (() => void) | undefined } | null;
}

interface ToastsState {
  readonly deps: NativeToastsDeps;
  readonly keys: string[];
  readonly listeners: Set<() => void>;
  period: Period | null;
  off: boolean;
  missed: number;
  sequence: number;
  // Whether a toast of this reader's was ever drawn.
  drew: boolean;
}

const refused = (reason: NativeToastRefusal): NativeToastSend => ({ ok: false, reason });

const identityIn = (scope: ClientScope) => clientIdentityOf(scope.userAgent, scope.system?.());

function hasOpening(scope: ClientScope): boolean {
  const { build, deck } = identityIn(scope);
  return deck && build !== null;
}

function onUnnamedBuild(scope: ClientScope): boolean {
  const { build } = identityIn(scope);
  return !TOAST_OPENING.verified.some((entry) => entry.build === build);
}

// Elements in the window's body beside the one holding the view's element and the frame given.
function foreignIn(view: ToastView, frame: Element | null): number {
  return Array.from(view.document.body.children).filter(
    (element) => element !== frame && !element.contains(view.element),
  ).length;
}

// The view is idle: its window hidden, its record naming no notification, nobody else's element.
function idle(view: ToastView | null): view is ToastView {
  if (view?.document.visibilityState !== "hidden") return false;
  const record = toastRecordOf(view, null);
  return record !== null && !record.names && foreignIn(view, null) === 0;
}

// Exactly once: the frame and everything the toast listens to go.
function end(state: ToastsState, p: Period, outcome?: NativeToastOutcome): void {
  if (state.period !== p) return;
  state.period = null;
  p.cancel();
  p.observer?.disconnect();
  p.view.document.removeEventListener("visibilitychange", p.changed);
  const frame = p.frame;
  p.frame = null;
  if (frame?.cleanup) quietly(frame.cleanup);
  frame?.element.remove();
  if (outcome) p.settle(outcome);
  tell(state.listeners);
}

function fail(state: ToastsState, p: Period): void {
  state.off = true;
  end(state, p, "failed");
}

function frameOver(p: Period, box: ToastBox): HTMLElement {
  const element = p.view.document.createElement("div");
  element.setAttribute(TOAST_FRAME.mark, "");
  Object.assign(element.style, {
    position: "fixed",
    ...box.insets,
    overflow: "hidden",
    pointerEvents: "none",
  });
  p.view.document.body.appendChild(element);
  return element;
}

function drawIn(state: ToastsState, p: Period, box: ToastBox, durationMs: number | null): void {
  const element = frameOver(p, box);
  p.frame = { element, cleanup: undefined };
  try {
    const { document } = p.view;
    const { width, height } = box;
    p.frame.cleanup = p.draw({ document, element, width, height, clientToast: p.view.element });
  } catch {
    fail(state, p);
    return;
  }
  state.missed = 0;
  state.drew = true;
  p.cancel();
  const lasts = p.toast.durationMs ?? durationMs;
  p.cancel = lasts === null ? () => undefined : state.deps.after(lasts, () => end(state, p));
  p.settle("shown");
}

// What keeps a toast from being drawn, and ends a drawn one: its window hidden, its record naming
// another notification, the client drawing in its own element, or another element in the window.
const blocked = (p: Period, matches: boolean) =>
  p.view.document.visibilityState === "hidden" ||
  !matches ||
  p.view.element.childNodes.length > 0 ||
  foreignIn(p.view, p.frame?.element ?? null) > 0;

function sizedBox(p: Period): ToastBox | null {
  const box = toastBoxOf(p.view);
  return box && box.width > 0 && box.height > 0 ? box : null;
}

// Each change in the toast window: draw when every condition holds, end once one fails.
function check(state: ToastsState, p: Period): void {
  if (state.period !== p) return;
  const record = p.view.element.isConnected ? toastRecordOf(p.view, p.id) : null;
  if (record === null) {
    fail(state, p);
    return;
  }
  if (record.matches) p.named = true;
  respond(state, p, record);
}

function respond(state: ToastsState, p: Period, record: ToastRecord): void {
  const stopped = blocked(p, record.matches);
  if (p.frame && stopped) end(state, p);
  if (p.frame || stopped) return;
  const box = sizedBox(p);
  if (box) drawIn(state, p, box, record.durationMs);
}

// What opens the window has no form to read beforehand: on a build with no record, the first toast
// tells whether it still does, and one the client names and leaves no room to draw in says no too.
const isTrial = ({ deps, drew }: ToastsState) => !drew && onUnnamedBuild(deps.scope);

// The second is over and nothing was drawn: the client may still show its notification, later.
function deadline(state: ToastsState, p: Period): void {
  if (state.period !== p || p.frame) return;
  if (!p.named) state.missed++;
  if (state.missed >= TOAST_FRAME.missedMax || isTrial(state)) state.off = true;
  end(state, p, "unknown");
}

// One timer at a time, until the frame is drawn or the second is over.
function expectFrame(state: ToastsState, p: Period, left: number): void {
  p.cancel = state.deps.after(TOAST_FRAME.recheckMs, () => recheck(state, p, left));
}

function recheck(state: ToastsState, p: Period, left: number): void {
  check(state, p);
  if (state.period !== p || p.frame) return;
  if (left > TOAST_FRAME.recheckMs) expectFrame(state, p, left - TOAST_FRAME.recheckMs);
  else deadline(state, p);
}

function follow(p: Period): void {
  const view = p.view.document.defaultView;
  p.view.document.addEventListener("visibilitychange", p.changed);
  if (!view) return;
  p.observer = new view.MutationObserver(p.changed);
  p.observer.observe(p.view.document.body, { childList: true });
  p.observer.observe(p.view.element, { childList: true, attributes: true });
}

function nextId(state: ToastsState): number {
  const { first, size } = TOAST_OPENING.ids;
  state.sequence++;
  return first + ((state.deps.start + state.sequence) % size);
}

function keep(state: ToastsState, key: string | undefined): void {
  if (key === undefined) return;
  state.keys.push(key);
  if (state.keys.length > TOAST_FRAME.keysKept) state.keys.shift();
}

const taken = (state: ToastsState, key: string | undefined) =>
  key !== undefined && state.keys.includes(key);

function refusalOf(state: ToastsState, toast: NativeToast): NativeToastRefusal | null {
  if (toast.title.trim() === "") return "empty";
  if (taken(state, toast.key)) return "duplicate";
  if (state.off) return "failed";
  if (!hasOpening(state.deps.scope)) return "unsupported";
  return state.period ? "busy" : null;
}

function begin(state: ToastsState, view: ToastView, toast: NativeToast, draw: ToastDraw) {
  let settle: (outcome: NativeToastOutcome) => void = () => undefined;
  const outcome = new Promise<NativeToastOutcome>((resolve) => {
    settle = resolve;
  });
  const p: Period = {
    id: nextId(state),
    toast,
    draw,
    view,
    settle,
    changed: () => check(state, p),
    observer: null,
    cancel: () => undefined,
    named: false,
    frame: null,
  };
  return { p, outcome };
}

function readyWindow(
  state: ToastsState,
): { at: ToastWindow; view: ToastView } | NativeToastRefusal {
  const at = state.deps.window();
  const view = at?.view() ?? null;
  if (!at || !view) return "unsupported";
  return idle(view) ? { at, view } : "busy";
}

function show(state: ToastsState, toast: NativeToast, draw: ToastDraw): NativeToastSend {
  const refusal = refusalOf(state, toast);
  if (refusal) return refused(refusal);
  const ready = readyWindow(state);
  if (typeof ready === "string") return refused(ready);
  const { at, view } = ready;
  const { p, outcome } = begin(state, view, toast, draw);
  state.period = p;
  follow(p);
  expectFrame(state, p, TOAST_FRAME.drawWithinMs);
  try {
    at.submit(p.id, openingMessage(toast.title));
  } catch {
    fail(state, p);
    return refused("failed");
  }
  keep(state, toast.key);
  return { ok: true, outcome, end: () => end(state, p, "unknown") };
}

function listenToView(state: ToastsState): () => void {
  const view = state.deps.window()?.view() ?? null;
  const window = view?.document.defaultView;
  if (!view || !window) return () => undefined;
  const changed = () => tell(state.listeners);
  const observer = new window.MutationObserver(changed);
  view.document.addEventListener("visibilitychange", changed);
  observer.observe(view.element, { childList: true, attributes: true });
  return () => {
    view.document.removeEventListener("visibilitychange", changed);
    observer.disconnect();
  };
}

/**
 * The native toasts, over the client pieces given rather than the ones found in the global scope.
 * @category Native toasts
 */
export function nativeToastsOver(deps: NativeToastsDeps): NativeToasts {
  const state: ToastsState = {
    deps,
    keys: [],
    listeners: new Set(),
    period: null,
    off: false,
    missed: 0,
    sequence: 0,
    drew: false,
  };
  let stopListening: (() => void) | null = null;
  return {
    show: (toast, draw) => show(state, toast, draw),
    ready: () =>
      !state.off &&
      state.period === null &&
      hasOpening(deps.scope) &&
      idle(deps.window()?.view() ?? null),
    subscribe: (listener) => {
      stopListening ??= listenToView(state);
      state.listeners.add(listener);
      return () => {
        if (!state.listeners.delete(listener) || state.listeners.size > 0) return;
        stopListening?.();
        stopListening = null;
      };
    },
    report: () => ({
      window: deps.window() !== null,
      opening: hasOpening(deps.scope),
      unnamedBuild: onUnnamedBuild(deps.scope),
      busy: state.period !== null,
      off: state.off,
    }),
  };
}
