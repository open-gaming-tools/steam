// The client's own on-screen keyboard, for a field the caller draws. The main window's keyboard
// manager makes a target from the props it is given and shows the keyboard for it; each key comes
// back through those props, so it reaches the caller wherever the field lies, even in a window
// whose document never holds the keyboard's focus. Nothing is held while the keyboard is closed.
import { memberOf, quietly, registerWith } from "./client-reads";
import { isElementNode } from "./inspect";

/**
 * What the caller hears while the keyboard is open for its field.
 * @since 0.4.0
 */
export interface KeyboardInput {
  /**
   * Each key the user presses on the keyboard, as the client gives it: the character typed, or the
   * key's name, such as `Backspace`.
   */
  onKey(key: string): void;
  /** The keyboard's Enter key; without it Enter comes to {@link KeyboardInput.onKey} as `Enter`. */
  onEnter?(): void;
  /** Once the keyboard is no longer open for the field, by `close` or by the client. */
  onClose?(): void;
}

/**
 * Why the keyboard did not open: the field is not in a document, the client holds no keyboard
 * manager that makes a target, or the client threw as it was asked.
 * @since 0.4.0
 */
export type KeyboardRefusal = "not-connected" | "no-keyboard" | "refused";

/**
 * What opening the keyboard answers: open, with the call that closes it; or why nothing was
 * asked.
 * @since 0.4.0
 */
export type KeyboardOpening =
  | {
      readonly ok: true;
      /** Closes the keyboard if it is still open for the field; once it closed, does nothing. */
      close(): void;
    }
  | { readonly ok: false; readonly reason: KeyboardRefusal };

/**
 * What the client offers the keyboard now.
 * @since 0.4.0
 */
export interface OnScreenKeyboardReport {
  /** Whether the main window holds a keyboard manager that makes a target and tells its showing. */
  readonly keyboard: boolean;
  /** Whether the client's keyboard shows now, for any field. */
  readonly showing: boolean;
  /** Whether the keyboard is open for a field of yours. */
  readonly open: boolean;
}

/**
 * The client's on-screen keyboard, opened for a field of yours when you ask.
 * @since 0.4.0
 */
export interface OnScreenKeyboard {
  /**
   * Shows the client's keyboard for `field` and hands its keys to `input`, as after the user's
   * press on the field. It stays open until `close`, the client closing it, another field taking
   * it or the focus moving from the field to another element; opening it for another field of
   * yours closes the first.
   */
  open(field: Element, input: KeyboardInput): KeyboardOpening;
  /** Whether the client's keyboard shows now; undefined when the client holds no keyboard. */
  shown(): boolean | undefined;
  /** What the client offers now. */
  report(): OnScreenKeyboardReport;
}

/**
 * What the keyboard is made over.
 * @category On-screen keyboard
 */
export interface OnScreenKeyboardDeps {
  /** The object the client keeps its window store on. */
  readonly global: object;
}

/**
 * Where the client keeps its keyboard and what of it the package uses: the manager under the main
 * window, its call that makes a target from props, the value that tells whether the keyboard shows,
 * and the target the keyboard is open for; on a target, the calls that show and hide the keyboard,
 * and the props the field, its keys, its Enter key and whether the field still takes keys go
 * through.
 * @category On-screen keyboard
 */
export const CLIENT_KEYBOARD = Object.freeze({
  manager: Object.freeze([
    "SteamUIStore",
    "WindowStore",
    "GamepadUIMainWindowInstance",
    "VirtualKeyboardManager",
  ]),
  makeTarget: "CreateVirtualKeyboardRef",
  showing: "IsShowingVirtualKeyboard",
  current: "m_currentVirtualKeyboardRef",
  show: "ShowVirtualKeyboard",
  hide: "HideVirtualKeyboard",
  props: Object.freeze({
    field: "current",
    key: "onTextEntered",
    enter: "onEnterKeyPress",
    valid: "BIsElementValidForInput",
  }),
});

type TargetProps = Record<string, unknown>;

interface Opened {
  readonly manager: unknown;
  readonly input: KeyboardInput;
  readonly stops: (() => void)[];
  props: TargetProps;
  target: unknown;
  live: boolean;
}

interface KeyboardState {
  readonly global: object;
  opened: Opened | null;
}

const managerOf = (global: object) =>
  CLIENT_KEYBOARD.manager.reduce<unknown>((holder, name) => memberOf(holder, name), global);

const showingIn = (manager: unknown) => memberOf(manager, CLIENT_KEYBOARD.showing);

const offersKeyboard = (manager: unknown) =>
  typeof memberOf(manager, CLIENT_KEYBOARD.makeTarget) === "function" &&
  typeof memberOf(showingIn(manager), "Subscribe") === "function";

const shownIn = (manager: unknown): boolean | undefined => {
  const value = memberOf(showingIn(manager), "Value");
  return typeof value === "boolean" ? value : undefined;
};

const refused = (reason: KeyboardRefusal): KeyboardOpening => ({ ok: false, reason });

const isCurrent = (opened: Opened) =>
  memberOf(opened.manager, CLIENT_KEYBOARD.current) === opened.target;

// Calls one of the client's own methods on the object that holds it.
const callOn = (holder: unknown, name: string, ...args: unknown[]): unknown =>
  Reflect.apply(memberOf(holder, name) as (...args: unknown[]) => unknown, holder, args);

// The client keeps the last target after the keyboard closes, and may show the keyboard for it
// again while it says its field takes keys; emptied, it holds nothing of the caller's.
function empty(props: TargetProps): void {
  const { field, key, enter, valid } = CLIENT_KEYBOARD.props;
  props[field] = null;
  props[key] = () => {};
  props[valid] = () => false;
  if (enter in props) props[enter] = () => {};
}

function end(s: KeyboardState, opened: Opened, hide: boolean): void {
  if (s.opened !== opened) return;
  s.opened = null;
  opened.live = false;
  for (const stop of opened.stops) stop();
  if (hide && isCurrent(opened)) quietly(() => callOn(opened.target, CLIENT_KEYBOARD.hide));
  empty(opened.props);
  quietly(() => opened.input.onClose?.());
}

function keyIn(s: KeyboardState, opened: Opened, key: unknown): void {
  if (s.opened !== opened || typeof key !== "string") return;
  if (!isCurrent(opened)) {
    end(s, opened, false);
    return;
  }
  quietly(() => opened.input.onKey(key));
}

function propsFor(s: KeyboardState, opened: Opened, field: Element): TargetProps {
  const { props } = CLIENT_KEYBOARD;
  const made: TargetProps = {
    [props.field]: field,
    [props.key]: (key: unknown) => keyIn(s, opened, key),
    [props.valid]: () => opened.live && field.isConnected,
  };
  const { onEnter } = opened.input;
  if (onEnter)
    made[props.enter] = () => {
      if (s.opened === opened) quietly(() => onEnter.call(opened.input));
    };
  return made;
}

// The target the client made for the props, with the keyboard shown for it; null when it threw.
function shownFor(manager: unknown, props: TargetProps): unknown {
  try {
    const target = callOn(manager, CLIENT_KEYBOARD.makeTarget, props);
    callOn(target, CLIENT_KEYBOARD.show);
    return target;
  } catch {
    return null;
  }
}

// Ends the opening once the keyboard hides, and once the focus moves from the field to another
// element; focus that leaves for no element, as to the keyboard's own window, keeps it.
function follow(s: KeyboardState, opened: Opened, field: Element): void {
  const hidden = registerWith(showingIn(opened.manager), "Subscribe", (showing) => {
    if (showing === false) end(s, opened, false);
  });
  const moved = (event: Event) => {
    const to = (event as FocusEvent).relatedTarget;
    if (isElementNode(to) && !field.contains(to)) end(s, opened, true);
  };
  field.addEventListener("focusout", moved);
  opened.stops.push(() => field.removeEventListener("focusout", moved));
  if (hidden) opened.stops.push(hidden.off);
}

function open(s: KeyboardState, field: Element, input: KeyboardInput): KeyboardOpening {
  if (!field.isConnected) return refused("not-connected");
  const manager = managerOf(s.global);
  if (!offersKeyboard(manager)) return refused("no-keyboard");
  const opened: Opened = { manager, input, stops: [], props: {}, target: null, live: true };
  opened.props = propsFor(s, opened, field);
  opened.target = shownFor(manager, opened.props);
  if (opened.target === null) return refused("refused");
  if (s.opened) end(s, s.opened, false);
  s.opened = opened;
  follow(s, opened, field);
  return { ok: true, close: () => end(s, opened, true) };
}

/**
 * The on-screen keyboard, over the object given rather than the global one.
 * @category On-screen keyboard
 */
export function onScreenKeyboardOver(deps: OnScreenKeyboardDeps): OnScreenKeyboard {
  const s: KeyboardState = { global: deps.global, opened: null };
  return Object.freeze({
    open: (field: Element, input: KeyboardInput) => open(s, field, input),
    shown: () => shownIn(managerOf(s.global)),
    report: () => {
      const manager = managerOf(s.global);
      return {
        keyboard: offersKeyboard(manager),
        showing: shownIn(manager) === true,
        open: s.opened !== null,
      };
    },
  });
}
