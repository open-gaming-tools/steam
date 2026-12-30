// The client's toast window and what opens it: the notification store with its submit entry,
// found by their shape, and the toast view the shared tree draws into that window through a
// portal. Everything is read again at each use; nothing here writes to the client but the one
// submission it is asked for.
import { isInstance, ownValuesOf, prototypesOf } from "./criteria-evaluation";
import { isElement, isNodeLike, isPlainObject, isWindowLike, readProperty } from "./inspect";
import { placeAbove, propsOf } from "./mounted";
import { portalContainerOf } from "./portals";
import { recordOf, typesOf, walk } from "./tree";

/**
 * The notification kind that opens the client's toast window while the client draws nothing in
 * it: the screenshot kind, its message a handle (text field 1) that names no screenshot and a
 * description (text field 2). The ids sit far above the counter the client's script side starts at
 * 10,000 in each session. Only the client whose user agent names the Deck shows that window on
 * screen; desktop Big Picture keeps it off screen.
 * @category Native toasts
 */
export const TOAST_OPENING = Object.freeze({
  verified: Object.freeze([
    { build: "1795048523" },
    { build: "1797376590" },
    { build: "1797808375" },
    { build: "1797911173" },
    { build: "1798075442" },
  ]),
  device: "[Steam Deck",
  kind: 14,
  fields: Object.freeze({ handle: 1, description: 2 }),
  handle: "0",
  ids: Object.freeze({ first: 2_000_000_000, size: 100_000_000 }),
});

/**
 * The props the client's toast view receives besides the notification: the dismiss callback and
 * the toast's reference.
 * @category Native toasts
 */
export const TOAST_VIEW = Object.freeze({ dismiss: "onDismiss", reference: "refToast" });

// The notification store holds at least these: methods on its prototypes, arrays and maps or sets
// among its own data values, and the submit entry, its one own function of four parameters.
const STORE_SHAPE = { methods: 80, arrays: 2, collections: 2, entryArity: 4 };
// The id sits in the notification the view's child is given, a few values below its props.
const ID_LOOK = { depth: 4, values: 96, items: 16 };
const TOAST_TIME = /^(\d+(?:\.\d+)?)ms$/;
const VIEW_RECORDS_LIMIT = 20_000;

/**
 * The client's toast view as it stands in its window: the window's document and the one element
 * the view keeps there.
 * @category Native toasts
 */
export interface ToastView {
  /** The toast window's document. */
  readonly document: Document;
  /** The element the client draws its toast in. */
  readonly element: Element;
}

/**
 * What the record on the view's element says: whether it names a notification, whether the one
 * with the id given, and the time it gives the toast.
 * @category Native toasts
 */
export interface ToastRecord {
  /** Whether the record names a notification at all. */
  readonly names: boolean;
  /** Whether that notification is the one with the id given. */
  readonly matches: boolean;
  /** How long the client keeps the toast, in milliseconds; null when it says nothing. */
  readonly durationMs: number | null;
}

/**
 * The view element's box and its computed insets, for a frame laid over it.
 * @category Native toasts
 */
export interface ToastBox {
  /** The element's width in CSS pixels. */
  readonly width: number;
  /** The element's height in CSS pixels. */
  readonly height: number;
  /** The element's computed insets, as CSS lengths. */
  readonly insets: Readonly<Record<"top" | "right" | "bottom" | "left", string>>;
}

/**
 * The client's pieces the native toast needs, as found now.
 * @category Native toasts
 */
export interface ToastWindow {
  /** Hands one notification to the client's queue; throws when the store's entry was replaced. */
  submit(id: number, message: Uint8Array): void;
  /** The view in its window; null while the window is closed or holds more than the view. */
  view(): ToastView | null;
}

type Entry = (...args: unknown[]) => unknown;

const isMethod = (proto: object, name: string) =>
  name !== "constructor" &&
  typeof Object.getOwnPropertyDescriptor(proto, name)?.value === "function";

const methodCount = (value: object) =>
  prototypesOf(value).flatMap((proto) =>
    Object.getOwnPropertyNames(proto).filter((name) => isMethod(proto, name)),
  ).length;

function ownShape(value: object) {
  const held = ownValuesOf(value, true);
  return {
    arrays: held.filter(Array.isArray).length,
    collections: held.filter((one) => one instanceof Map || one instanceof Set).length,
    entries: held.filter(
      (one) => typeof one === "function" && one.length === STORE_SHAPE.entryArity,
    ),
  };
}

function isStore(value: unknown): value is object {
  if (!isInstance(value) || isNodeLike(value) || isWindowLike(value)) return false;
  const shape = ownShape(value);
  return (
    methodCount(value) >= STORE_SHAPE.methods &&
    shape.arrays >= STORE_SHAPE.arrays &&
    shape.collections >= STORE_SHAPE.collections &&
    shape.entries.length === 1
  );
}

/**
 * The client's notification store among the global object's own data values: the one instance of
 * that shape; null with none or more than one.
 * @category Native toasts
 */
export function notificationStoreOf(global: object): object | null {
  // The global object's own data values, read without calling a getter; it holds too many names
  // for the bounded read of a store's own values.
  const stores = Object.getOwnPropertyNames(global)
    .map((name) => Object.getOwnPropertyDescriptor(global, name)?.value)
    .filter((value) => value !== global && isStore(value));
  return stores.length === 1 ? (stores[0] as object) : null;
}

/**
 * The store's submit entry and the own property that holds it, to tell a replaced entry.
 * @category Native toasts
 */
export function submitEntryOf(store: object): { slot: string; entry: Entry } | null {
  for (const slot of Object.getOwnPropertyNames(store)) {
    const value = Object.getOwnPropertyDescriptor(store, slot)?.value;
    if (typeof value === "function" && value.length === STORE_SHAPE.entryArity)
      return { slot, entry: value as Entry };
  }
  return null;
}

const isView = (record: unknown) => {
  const props = propsOf(record);
  const type = typesOf(record).declared;
  return (
    typeof type === "function" &&
    type.length === 1 &&
    typeof props?.[TOAST_VIEW.dismiss] === "function" &&
    typeof props?.[TOAST_VIEW.reference] === "object"
  );
};

/**
 * The element the client's toast view draws into, below its portal into the toast window, among
 * the records of the roots given; null with none or more than one.
 * @category Native toasts
 */
export function toastContainerOf(
  roots: readonly unknown[],
  shared: Document | null,
): Element | null {
  const found: Element[] = [];
  const visit = (record: unknown) => {
    const container = isView(record) ? portalContainerOf(placeAbove(record)) : null;
    if (container && container.ownerDocument !== shared) found.push(container);
    return found.length > 1;
  };
  for (const root of roots) walk(root, visit, VIEW_RECORDS_LIMIT);
  return found.length === 1 ? (found[0] as Element) : null;
}

const isOpen = (document: Document) => {
  const window = document.defaultView;
  const closed = window ? readProperty(window, "closed") : { ok: false as const };
  return closed.ok && closed.value !== true;
};

/**
 * The view as its container holds it: the one element, carrying its record, in an open window.
 * @category Native toasts
 */
export function toastViewIn(container: Element | null): ToastView | null {
  if (!container?.isConnected || !isOpen(container.ownerDocument)) return null;
  const element = container.firstElementChild;
  if (!element || element.nextElementSibling || recordOf(element) === null) return null;
  return { document: container.ownerDocument, element };
}

// The props React keeps on the node itself, the latest committed: the node's own plain object
// that is the props of its record or of that record's pair.
function heldProps(node: Element): Record<string, unknown> | null {
  const record = recordOf(node) as { alternate?: unknown } | null;
  const known = [propsOf(record), propsOf(record?.alternate)];
  for (const name of Object.getOwnPropertyNames(node)) {
    const read = readProperty(node, name);
    if (read.ok && isPlainObject(read.value) && known.includes(read.value)) return read.value;
  }
  return null;
}

function valuesIn(value: unknown): unknown[] {
  if (typeof value !== "object" || value === null || isNodeLike(value) || isElement(value))
    return [];
  if (Array.isArray(value)) return value.slice(0, ID_LOOK.items);
  return Object.getOwnPropertyNames(value)
    .slice(0, ID_LOOK.items)
    .map((name) => {
      const read = readProperty(value, name);
      return read.ok ? read.value : undefined;
    });
}

// Whether `wanted` is among the values `start` holds, breadth first and bounded; accessors are
// read under a guard, nodes and elements are not entered.
function holdsValue(start: unknown, wanted: number): boolean {
  const named = (value: unknown) => value === wanted || value === String(wanted);
  let level: unknown[] = [start];
  let read = 0;
  for (let depth = 0; level.length > 0; depth++) {
    if (level.some(named)) return true;
    if (depth === ID_LOOK.depth) return false;
    level = level.flatMap(valuesIn).slice(0, ID_LOOK.values - read);
    read += level.length;
  }
  return false;
}

// The style's custom property holding a time in milliseconds.
function durationOf(style: unknown): number | null {
  if (!isPlainObject(style)) return null;
  const times = Object.entries(style).map(([name, value]) =>
    name.startsWith("--") && typeof value === "string" ? TOAST_TIME.exec(value) : null,
  );
  const time = times.find((one) => one !== null);
  return time ? Number(time[1]) : null;
}

/**
 * What the record on the view's element says, for the id given or for none; null when the
 * element carries no readable props.
 * @category Native toasts
 */
export function toastRecordOf(view: ToastView, id: number | null): ToastRecord | null {
  const props = heldProps(view.element);
  if (!props) return null;
  const child = props.children;
  const names = isElement(child);
  const childProps = names ? (child as { props?: unknown }).props : null;
  return {
    names,
    matches: names && id !== null && holdsValue(childProps, id),
    durationMs: durationOf(props.style),
  };
}

/**
 * The view element's box and computed insets; null without a window.
 * @category Native toasts
 */
export function toastBoxOf(view: ToastView): ToastBox | null {
  const window = view.document.defaultView;
  if (!window) return null;
  const rect = view.element.getBoundingClientRect();
  const style = window.getComputedStyle(view.element);
  return {
    width: rect.width,
    height: rect.height,
    insets: { top: style.top, right: style.right, bottom: style.bottom, left: style.left },
  };
}

function varint(value: number): number[] {
  const bytes: number[] = [];
  let rest = value;
  for (; rest >= 0x80; rest >>>= 7) bytes.push((rest & 0x7f) | 0x80);
  bytes.push(rest);
  return bytes;
}

function textField(field: number, text: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(text));
  return [(field << 3) | 2, ...varint(bytes.length), ...bytes];
}

/**
 * The opening kind's message: the handle that names nothing, then the description.
 * @category Native toasts
 */
export function openingMessage(description: string): Uint8Array {
  const { fields, handle } = TOAST_OPENING;
  return Uint8Array.from([
    ...textField(fields.handle, handle),
    ...textField(fields.description, description),
  ]);
}

/**
 * The client's toast pieces over the global object and the roots given, found now; null when
 * one of them is missing.
 * @category Native toasts
 */
export function toastWindowOf(
  global: object,
  roots: readonly unknown[],
  shared: Document | null,
): ToastWindow | null {
  const store = notificationStoreOf(global);
  const found = store && submitEntryOf(store);
  const container = found ? toastContainerOf(roots, shared) : null;
  if (!store || !found || !container) return null;
  return {
    submit: (id, message) => {
      if (Object.getOwnPropertyDescriptor(store, found.slot)?.value !== found.entry)
        throw new Error("the client's submit entry changed");
      Reflect.apply(found.entry, store, [id, TOAST_OPENING.kind, message]);
    },
    view: () => toastViewIn(container),
  };
}
