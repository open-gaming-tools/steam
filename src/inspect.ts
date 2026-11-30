// Reads the shape of a value: its kind, parameters, descriptors and own properties. Nothing here
// runs a value or reads its text.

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

export function reactMarker(value: unknown): string | null {
  if (typeof value !== "object" || value === null) return null;
  const tag = (value as { $$typeof?: unknown }).$$typeof;
  return typeof tag === "symbol" ? (Symbol.keyFor(tag) ?? null) : null;
}

export function isElement(value: unknown): boolean {
  const marker = reactMarker(value);
  return marker === "react.element" || marker === "react.transitional.element";
}

// The first array `test` accepts among the values of a props object and of the elements it holds,
// breadth first, reading at most `limit` values; each value is read under a guard.
export function arrayInElements(
  props: unknown,
  test: (array: unknown[]) => boolean,
  limit: number,
): unknown[] | null {
  const queue: unknown[] = [];
  const enqueueValues = (holder: unknown) => {
    if (typeof holder !== "object" || holder === null || Array.isArray(holder)) return;
    for (const name of Object.keys(holder)) {
      if (queue.length >= limit) return;
      const read = readProperty(holder, name);
      if (read.ok) queue.push(read.value);
    }
  };
  enqueueValues(props);
  for (let at = 0; at < queue.length; at++) {
    const value = queue[at];
    if (Array.isArray(value)) {
      if (test(value)) return value;
      queue.push(...value.slice(0, Math.max(0, limit - queue.length)));
    } else if (isElement(value)) enqueueValues((value as { props?: unknown }).props);
  }
  return null;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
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

export function kindOf(value: unknown): ValueKind {
  if (typeof value === "function") return isClass(value) ? "class" : "function";
  if (typeof value === "string") return "text";
  if (Array.isArray(value)) return "array";
  const marked = MARKER_KINDS[reactMarker(value) ?? ""];
  if (marked) return marked;
  return isPlainObject(value) ? "object" : "other";
}

export function innerOf(value: unknown): unknown {
  const kind = kindOf(value);
  if (kind === "memo") return innerSlot(value as object)?.value ?? null;
  if (kind === "forward-ref") return renderSlot(value as object)?.value ?? null;
  return value;
}

export function innerSlot(
  memo: object,
): { name: string; descriptor: PropertyDescriptor; value: unknown } | null {
  for (const name of Object.getOwnPropertyNames(memo)) {
    const descriptor = Object.getOwnPropertyDescriptor(memo, name);
    if (!descriptor || !("value" in descriptor)) continue;
    const kind = kindOf(descriptor.value);
    if (kind === "function" || kind === "class" || kind === "forward-ref" || kind === "memo")
      return { name, descriptor, value: descriptor.value };
  }
  return null;
}

export function renderSlot(
  ref: object,
): { name: string; descriptor: PropertyDescriptor; value: unknown } | null {
  for (const name of Object.getOwnPropertyNames(ref)) {
    const descriptor = Object.getOwnPropertyDescriptor(ref, name);
    if (descriptor && "value" in descriptor && typeof descriptor.value === "function")
      return { name, descriptor, value: descriptor.value };
  }
  return null;
}

export function parameterCountOf(value: unknown): number | null {
  const inner = innerOf(value);
  return typeof inner === "function" ? inner.length : null;
}

export interface DescriptorShape {
  readonly getter: boolean;
  readonly setter: boolean;
  readonly writable: boolean;
  readonly enumerable: boolean;
  readonly configurable: boolean;
}

export function descriptorShape(descriptor: PropertyDescriptor): DescriptorShape {
  return {
    getter: typeof descriptor.get === "function",
    setter: typeof descriptor.set === "function",
    writable: descriptor.writable === true,
    enumerable: descriptor.enumerable === true,
    configurable: descriptor.configurable === true,
  };
}

// The shape as a short code: g getter, s setter, w writable, e enumerable, c configurable.
export function descriptorCode(shape: DescriptorShape): string {
  return [
    shape.getter ? "g" : "",
    shape.setter ? "s" : "",
    shape.writable ? "w" : "",
    shape.enumerable ? "e" : "",
    shape.configurable ? "c" : "",
  ].join("");
}

export function ownNames(value: object, limit: number): { names: string[]; beyond: number } {
  const all = Object.getOwnPropertyNames(value);
  return {
    names: all.slice(0, limit).map((name) => name.slice(0, 64)),
    beyond: Math.max(0, all.length - limit),
  };
}

const FUNCTION_OWN = new Set(["length", "name", "prototype", "arguments", "caller"]);

// The own properties a function carries beyond a function's usual ones: another party's markers.
export function functionMarkers(fn: unknown): string[] {
  if (typeof fn !== "function") return [];
  return Object.getOwnPropertyNames(fn).filter((name) => !FUNCTION_OWN.has(name));
}

// A getter may throw; the read then answers `ok: false`.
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

export function isWindowLike(
  value: unknown,
): value is { document: Document; location?: { href?: unknown } } {
  if (typeof value !== "object" || value === null) return false;
  const read = readProperty(value, "document");
  return read.ok && isDocumentLike(read.value);
}

export function isNodeLike(value: unknown): value is Node {
  const node = value as { nodeType?: unknown; ownerDocument?: unknown } | null;
  return (
    typeof node === "object" &&
    node !== null &&
    typeof node.nodeType === "number" &&
    "ownerDocument" in node
  );
}
