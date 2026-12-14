// Reads the shape of a value: its kind, parameters, descriptors and own properties. Nothing here
// runs a value or reads its text.

/**
 * The kind of a value as the reader tells it: React's own kinds by their markers, a class from a
 * plain function, text, a list, a plain object, or other.
 * @category Reads of a value's shape
 */
export type ValueKind =
  | "function"
  | "class"
  | "memo"
  | "forward-ref"
  | "context"
  | "element"
  | "object"
  | "array"
  | "text"
  | "other";

/**
 * The name of the symbol a React object is marked with (`react.element`, `react.memo`…); null
 * for a value with none.
 * @category Reads of a value's shape
 */
export function reactMarker(value: unknown): string | null {
  if (typeof value !== "object" || value === null) return null;
  const tag = (value as { $$typeof?: unknown }).$$typeof;
  return typeof tag === "symbol" ? (Symbol.keyFor(tag) ?? null) : null;
}

/**
 * Whether a value is a React element.
 * @category Reads of a value's shape
 */
export function isElement(value: unknown): boolean {
  const marker = reactMarker(value);
  return marker === "react.element" || marker === "react.transitional.element";
}

// An object or a function: a value held by identity, with properties of its own.
export function isObjectOrFunction(value: unknown): value is object {
  return (typeof value === "object" || typeof value === "function") && value !== null;
}

export function isNonArrayObject(value: unknown): value is object {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Queues the values of a props object while the queue holds fewer than `limit`.
function queueValues(queue: unknown[], holder: unknown, limit: number): void {
  if (!isNonArrayObject(holder)) return;
  const names = Object.keys(holder);
  for (let at = 0; at < names.length && queue.length < limit; at++) {
    const read = readProperty(holder, names[at]);
    if (read.ok) queue.push(read.value);
  }
}

// What a queued value adds behind it: an array its items, an element its props' values.
function queueInside(queue: unknown[], value: unknown, limit: number): void {
  if (Array.isArray(value)) queue.push(...value.slice(0, Math.max(0, limit - queue.length)));
  else if (isElement(value)) queueValues(queue, (value as { props?: unknown }).props, limit);
}

/**
 * The first array `test` accepts among the values of a props object and of the elements it holds,
 * breadth first, reading at most `limit` values; each value is read under a guard.
 * @category Reads of a value's shape
 */
export function arrayInElements(
  props: unknown,
  test: (array: unknown[]) => boolean,
  limit: number,
): unknown[] | null {
  const queue: unknown[] = [];
  queueValues(queue, props, limit);
  for (let at = 0; at < queue.length; at++) {
    const value = queue[at];
    if (Array.isArray(value) && test(value)) return value;
    queueInside(queue, value, limit);
  }
  return null;
}

/**
 * Whether a value is an object whose prototype is `Object.prototype` or none.
 * @category Reads of a value's shape
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isNonArrayObject(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// A class is told from a plain function by its prototype: own members beyond the constructor, or
// a parent other than Object. Arrow and bound functions have no prototype at all.
function isClass(fn: object): boolean {
  const proto = (fn as { prototype?: unknown }).prototype;
  if (typeof proto !== "object" || proto === null) return false;
  if (Object.getPrototypeOf(proto) !== Object.prototype) return true;
  return Object.getOwnPropertyNames(proto).some((name) => name !== "constructor");
}

const MARKER_KINDS: Readonly<Record<string, ValueKind>> = {
  "react.memo": "memo",
  "react.forward_ref": "forward-ref",
  "react.context": "context",
  "react.element": "element",
  "react.transitional.element": "element",
};

// The kind of a value that is no function, text or array: a React object's by its marker.
function objectKindOf(value: unknown): ValueKind {
  const marked = MARKER_KINDS[reactMarker(value) ?? ""];
  if (marked) return marked;
  return isPlainObject(value) ? "object" : "other";
}

/**
 * A value's kind.
 * @category Reads of a value's shape
 */
export function kindOf(value: unknown): ValueKind {
  if (typeof value === "function") return isClass(value) ? "class" : "function";
  if (typeof value === "string") return "text";
  return Array.isArray(value) ? "array" : objectKindOf(value);
}

/**
 * The component a memo wraps or the render function of a forward ref, null when it holds none;
 * any other value as is.
 * @category Reads of a value's shape
 */
export function innerOf(value: unknown): unknown {
  const kind = kindOf(value);
  if (kind === "memo") return innerSlot(value as object)?.value ?? null;
  if (kind === "forward-ref") return renderSlot(value as object)?.value ?? null;
  return value;
}

// The first own data property whose value `test` accepts.
function dataSlot(
  holder: object,
  test: (value: unknown) => boolean,
): { name: string; descriptor: PropertyDescriptor; value: unknown } | null {
  for (const name of Object.getOwnPropertyNames(holder)) {
    const descriptor = Object.getOwnPropertyDescriptor(holder, name);
    if (descriptor && "value" in descriptor && test(descriptor.value))
      return { name, descriptor, value: descriptor.value };
  }
  return null;
}

const INNER_KINDS: ReadonlySet<ValueKind> = new Set(["function", "class", "forward-ref", "memo"]);

/**
 * The own data property of a memo that holds the component it wraps, with its descriptor; null
 * when none does.
 * @category Reads of a value's shape
 */
export function innerSlot(
  memo: object,
): { name: string; descriptor: PropertyDescriptor; value: unknown } | null {
  return dataSlot(memo, (value) => INNER_KINDS.has(kindOf(value)));
}

/**
 * The own data property of a forward ref that holds its render function, with its descriptor;
 * null when none does.
 * @category Reads of a value's shape
 */
export function renderSlot(
  ref: object,
): { name: string; descriptor: PropertyDescriptor; value: unknown } | null {
  return dataSlot(ref, (value) => typeof value === "function");
}

/**
 * How many parameters a component declares, through a memo or a forward ref; null for a value
 * that is no function.
 * @category Reads of a value's shape
 */
export function parameterCountOf(value: unknown): number | null {
  const inner = innerOf(value);
  return typeof inner === "function" ? inner.length : null;
}

/**
 * The shape of a property's descriptor, without its value.
 * @category Reads of a value's shape
 */
export interface DescriptorShape {
  /** Whether the property has a getter. */
  readonly getter: boolean;
  /** Whether the property has a setter. */
  readonly setter: boolean;
  /** Whether the property's value may be written. */
  readonly writable: boolean;
  /** Whether the property shows among the object's keys. */
  readonly enumerable: boolean;
  /** Whether the property may be changed or deleted. */
  readonly configurable: boolean;
}

/**
 * A descriptor's shape.
 * @category Reads of a value's shape
 */
export function descriptorShape(descriptor: PropertyDescriptor): DescriptorShape {
  return {
    getter: typeof descriptor.get === "function",
    setter: typeof descriptor.set === "function",
    writable: descriptor.writable === true,
    enumerable: descriptor.enumerable === true,
    configurable: descriptor.configurable === true,
  };
}

/**
 * The shape as a short code: g getter, s setter, w writable, e enumerable, c configurable.
 * @category Reads of a value's shape
 */
export function descriptorCode(shape: DescriptorShape): string {
  return [
    shape.getter ? "g" : "",
    shape.setter ? "s" : "",
    shape.writable ? "w" : "",
    shape.enumerable ? "e" : "",
    shape.configurable ? "c" : "",
  ].join("");
}

/**
 * A value's own property names, at most `limit` of them and each cut at 64 characters, with how
 * many were left out.
 * @category Reads of a value's shape
 */
export function ownNames(value: object, limit: number): { names: string[]; beyond: number } {
  const all = Object.getOwnPropertyNames(value);
  return {
    names: all.slice(0, limit).map((name) => name.slice(0, 64)),
    beyond: Math.max(0, all.length - limit),
  };
}

const FUNCTION_OWN = new Set(["length", "name", "prototype", "arguments", "caller"]);

/**
 * The own properties a function carries beyond a function's usual ones: another party's markers.
 * @category Reads of a value's shape
 */
export function functionMarkers(fn: unknown): string[] {
  if (typeof fn !== "function") return [];
  return Object.getOwnPropertyNames(fn).filter((name) => !FUNCTION_OWN.has(name));
}

/**
 * A getter may throw; the read then answers `ok: false`.
 * @category Reads of a value's shape
 */
export function readProperty(
  holder: object,
  name: string,
): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: (holder as Record<string, unknown>)[name] };
  } catch {
    return { ok: false };
  }
}

/**
 * Whether a value offers what a document does: `createElement`, `querySelectorAll` and
 * `documentElement`.
 * @category Reads of a value's shape
 */
export function isDocumentLike(value: unknown): value is Document {
  const doc = value as {
    createElement?: unknown;
    querySelectorAll?: unknown;
    documentElement?: unknown;
  } | null;
  return (
    typeof doc === "object" &&
    doc !== null &&
    typeof doc.createElement === "function" &&
    typeof doc.querySelectorAll === "function" &&
    "documentElement" in doc
  );
}

/**
 * Whether a value holds a document as its `document`, as a window does.
 * @category Reads of a value's shape
 */
export function isWindowLike(
  value: unknown,
): value is { document: Document; location?: { href?: unknown } } {
  if (typeof value !== "object" || value === null) return false;
  const read = readProperty(value, "document");
  return read.ok && isDocumentLike(read.value);
}

/**
 * Whether a value is a DOM node: a numeric `nodeType` and an `ownerDocument`.
 * @category Reads of a value's shape
 */
export function isNodeLike(value: unknown): value is Node {
  const node = value as { nodeType?: unknown; ownerDocument?: unknown } | null;
  return (
    typeof node === "object" &&
    node !== null &&
    typeof node.nodeType === "number" &&
    "ownerDocument" in node
  );
}

const ELEMENT_NODE = 1;

export function isElementNode(value: unknown): value is Element {
  return isNodeLike(value) && value.nodeType === ELEMENT_NODE;
}
