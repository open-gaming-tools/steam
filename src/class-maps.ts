// Class maps: objects whose own values are class names the client generated, keyed by the client's
// stable names, beside other values a style module also exports, such as its breakpoints. Read as
// data, never run: a getter belongs to something else.
import { isPlainObject } from "./inspect";

/**
 * One of the client's class maps, as data: the client's keys and the names they stand for now.
 * @category Classes
 */
export interface ClassMap {
  /** The text every name of the map starts with, up to a separator; empty when they share none. */
  readonly prefix: string;
  /** The map's place among the maps that share its prefix, in the order they were given. */
  readonly order: number;
  /** The client's key for each class, and the name it has on the running client. */
  readonly classes: Readonly<Record<string, string>>;
}

const CLASS_NAME = /^-?[A-Za-z_][\w-]*$/;
const LAST_SEPARATOR = /[_-][^_-]*$/;

const longestShared = (a: string, b: string): string => {
  let at = 0;
  while (at < a.length && at < b.length && a[at] === b[at]) at++;
  return a.slice(0, at);
};

// The shared start of the names, cut after its last separator so no name's own part is in it.
function sharedPrefix(names: readonly string[]): string {
  const shared = names.reduce(longestShared, names[0] ?? "");
  return shared.slice(0, shared.search(LAST_SEPARATOR) + 1);
}

// The own properties as data, or undefined when one of them is a getter.
function ownEntries(value: object): [string, unknown][] | undefined {
  const descriptors = Object.entries(Object.getOwnPropertyDescriptors(value));
  if (descriptors.some(([, descriptor]) => !("value" in descriptor))) return undefined;
  return descriptors.map(([key, descriptor]) => [key, descriptor.value]);
}

const isClassName = (value: unknown): value is string =>
  typeof value === "string" && CLASS_NAME.test(value);

/**
 * The class map an object is, or undefined: an ordinary object whose own properties are all data,
 * with two class names or more among them; the values that are not class names are left out. No
 * getter is run.
 * @category Classes
 */
export function classMapOf(value: unknown): Omit<ClassMap, "order"> | undefined {
  if (!isPlainObject(value)) return undefined;
  const entries = ownEntries(value)?.filter(([, name]) => isClassName(name)) ?? [];
  if (entries.length < 2) return undefined;
  const classes = Object.freeze(Object.fromEntries(entries) as Record<string, string>);
  return { prefix: sharedPrefix(Object.values(classes)), classes };
}

/**
 * The class maps among the values given, each once, frozen; two that share a prefix are told
 * apart by their order.
 * @category Classes
 */
export function classMapsOf(values: Iterable<unknown>): readonly ClassMap[] {
  const orders = new Map<string, number>();
  const maps: ClassMap[] = [];
  for (const value of new Set(values)) {
    const map = classMapOf(value);
    if (map === undefined) continue;
    const order = orders.get(map.prefix) ?? 0;
    orders.set(map.prefix, order + 1);
    maps.push(Object.freeze({ ...map, order }));
  }
  return Object.freeze(maps);
}

/**
 * Whether a map holds every key given.
 * @category Classes
 */
export const holdsKeys = (map: ClassMap, keys: readonly string[]): boolean =>
  keys.every((key) => Object.hasOwn(map.classes, key));
