// The elements a caller's nodes are drawn in among the client's own: made in the client's
// document, put before the client's element a point names and drawn inside the point's gamepad
// navigation from a root of the caller's. Every copy of the package marks its elements the same
// way, so the ones at one place keep one order whoever put them there. An element of another
// party's may sit among them: a section is in place while no element of the client's parts it from
// its point.
import { callOf, memberOf, offers, quietly } from "./client-reads";
import { isElementNode } from "./inspect";
import { recordOf } from "./tree";

/** Where an element stands among the others at its place. Every copy of the package reads the
 *  same clock, so the time of the first draw orders elements across copies; its random fraction
 *  keeps two drawn in the same millisecond apart, the same way for every copy. */
export interface SectionRank {
  readonly order: number;
  readonly arrival: number;
}

/** A place in the client's document, for its current render. */
export interface SectionPoint {
  readonly holder: Element;
  readonly before: Element | null;
  readonly navigation: { readonly context: object; readonly value: object };
}

export interface PlacedSection {
  readonly element: HTMLElement;
  readonly root: unknown;
  /** The attribute that marks the element, and the place it marks it with. */
  readonly mark: string;
  readonly key: string;
  /** How many times in a row it was put at its point, and when it last was. */
  puts: number;
  putAt: number;
  drawn?: { readonly node: unknown; readonly value: object };
}

export const newArrival = (): number => Date.now() + Math.random();

export const finiteOr0 = (order: unknown): number =>
  typeof order === "number" && Number.isFinite(order) ? order : 0;

export function madeSection(
  page: Document,
  mark: string,
  key: string,
  rootIn: (element: Element) => unknown,
): PlacedSection | undefined {
  const element = page.createElement("div");
  element.setAttribute(mark, key);
  let root: unknown;
  quietly(() => {
    root = rootIn(element);
  });
  return offers(root, "render") ? { element, root, mark, key, puts: 0, putAt: 0 } : undefined;
}

export function dropSection(at: PlacedSection): void {
  callOf(at.root, "unmount");
  at.element.remove();
}

const numberIn = (element: Element, name: string, otherwise: number) => {
  const value = Number.parseFloat(element.getAttribute(name) ?? "");
  return Number.isFinite(value) ? value : otherwise;
};

const rankOf = (element: Element, mark: string): SectionRank => ({
  order: numberIn(element, `${mark}-order`, 0),
  arrival: numberIn(element, `${mark}-arrival`, Number.POSITIVE_INFINITY),
});

const goesAfter = (one: SectionRank, other: SectionRank) =>
  one.order === other.order ? one.arrival > other.arrival : one.order > other.order;

// How many records above an element's own the element or the root that holds it is looked for.
const HOLDER_DEPTH = 24;

const isHolder = (record: unknown): boolean => {
  const node = memberOf(record, "stateNode");
  return isElementNode(node) || memberOf(node, "containerInfo") !== undefined;
};

// The element React drew the record in; undefined for one it sent there from elsewhere.
function drawnIn(record: unknown): unknown {
  let up = memberOf(record, "return");
  for (let depth = 0; up && !isHolder(up) && depth < HOLDER_DEPTH; depth++)
    up = memberOf(up, "return");
  const node = memberOf(up, "stateNode");
  return isElementNode(node) ? node : undefined;
}

/** Whether the client drew an element of the holder's there itself. A section never is the
 *  client's; in a holder React did not draw nothing tells, so the others all count as such. */
export function isDrawnByClient(element: Element, holder: Element, mark: string): boolean {
  if (element.hasAttribute(mark)) return false;
  return recordOf(holder) === null || drawnIn(recordOf(element)) === holder;
}

// The client's next element from one on, itself included, past the sections and other parties'.
function nextOfClient(at: PlacedSection, holder: Element, from: Element | null): Element | null {
  let next = from;
  while (next && !isDrawnByClient(next, holder, at.mark)) next = next.nextElementSibling;
  return next;
}

// The place's sections between two elements of the client's, in the page's order, from any copy.
function sectionsAt(at: PlacedSection, holder: Element, end: Element | null): Element[] {
  const group: Element[] = [];
  let one = end ? end.previousElementSibling : holder.lastElementChild;
  while (one && !isDrawnByClient(one, holder, at.mark)) {
    if (one.getAttribute(at.mark) === at.key) group.unshift(one);
    one = one.previousElementSibling;
  }
  return group;
}

// In place when it is one of the place's sections and none on either side is out of order with
// it; sections of the same rank keep the page's order.
function inPlace(at: PlacedSection, group: readonly Element[]): boolean {
  const index = group.indexOf(at.element);
  if (index < 0) return false;
  const rank = rankOf(at.element, at.mark);
  const earlier = group.slice(0, index);
  const later = group.slice(index + 1);
  return (
    earlier.every((other) => !goesAfter(rankOf(other, at.mark), rank)) &&
    later.every((other) => !goesAfter(rank, rankOf(other, at.mark)))
  );
}

// Where it goes: before the first section it precedes, after the last one before it, or at the
// point itself.
function spotIn(at: PlacedSection, point: SectionPoint, group: readonly Element[]): Element | null {
  const rank = rankOf(at.element, at.mark);
  const others = group.filter((other) => other !== at.element);
  const next = others.find((other) => goesAfter(rankOf(other, at.mark), rank));
  if (next) return next;
  const last = others.at(-1);
  return last ? last.nextElementSibling : point.before;
}

// A section put back again and again, each time within a while of the last, is left where it is:
// something else moves it, and would for ever.
const PUTS = 10;
const CALM = 10_000;

function mayPut(at: PlacedSection): boolean {
  if (at.puts >= PUTS) return false;
  const now = Date.now();
  at.puts = now - at.putAt > CALM ? 1 : at.puts + 1;
  at.putAt = now;
  return true;
}

function settle(at: PlacedSection, point: SectionPoint): void {
  const { holder } = point;
  const group = sectionsAt(at, holder, nextOfClient(at, holder, point.before));
  if (inPlace(at, group) || !mayPut(at)) return;
  const spot = spotIn(at, point, group);
  holder.insertBefore(at.element, spot === at.element ? spot.nextElementSibling : spot);
}

function render(at: PlacedSection, point: SectionPoint, react: unknown, node: unknown): void {
  const { context, value } = point.navigation;
  if (at.drawn?.node === node && at.drawn?.value === value) return;
  at.drawn = { node, value };
  callOf(at.root, "render", callOf(react, "createElement", context, { value }, node));
}

/** Puts a section at its point, in the order of its rank, and draws the node in it. */
export function putSection(
  at: PlacedSection,
  point: SectionPoint,
  wanted: SectionRank & { readonly node: unknown },
  react: unknown,
): void {
  at.element.setAttribute(`${at.mark}-order`, String(wanted.order));
  at.element.setAttribute(`${at.mark}-arrival`, String(wanted.arrival));
  settle(at, point);
  render(at, point, react, wanted.node);
}

const isMarked = (node: Node, mark: string) =>
  (node as Partial<Element>).hasAttribute?.(mark) === true;

/** Whether a change is the client's, and not the drawing or placing of a section: `mark` tells a
 *  section of any copy, and `placed` the ones whose inside is followed too. */
export function isClientChange(
  record: MutationRecord,
  mark: string,
  placed: readonly PlacedSection[],
): boolean {
  const ours = (node: Node) =>
    isMarked(node, mark) || placed.some((at) => at.element.contains(node));
  if (ours(record.target)) return false;
  return ![...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].every(ours);
}
