// The elements a caller's nodes are drawn in among the client's own: made in the client's
// document, put before the client's element a point names and drawn inside the point's gamepad
// navigation from a root of the caller's. Every copy of the package marks its elements the same
// way, so the ones at one place sit together in one order whoever put them there.
import { callOf, offers, quietly } from "./client-reads";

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
  return offers(root, "render") ? { element, root, mark, key } : undefined;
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

const isAt = (element: Element | null, at: PlacedSection) =>
  element?.getAttribute(at.mark) === at.key;

// The client's own node the place's sections sit before: the point's, past any of theirs.
function endOf(at: PlacedSection, before: Element | null): Element | null {
  let end = before;
  while (end && isAt(end, at)) end = end.nextElementSibling;
  return end;
}

// The place's sections in the holder, in the page's order, from any copy of the package.
function sectionsBefore(at: PlacedSection, holder: Element, end: Element | null): Element[] {
  const group: Element[] = [];
  let one = end ? end.previousElementSibling : holder.lastElementChild;
  while (one && isAt(one, at)) {
    group.unshift(one);
    one = one.previousElementSibling;
  }
  return group;
}

// In place when it sits among the place's sections and none on either side is out of order with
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

function settle(at: PlacedSection, point: SectionPoint): void {
  const end = endOf(at, point.before);
  const group = sectionsBefore(at, point.holder, end);
  if (inPlace(at, group)) return;
  const rank = rankOf(at.element, at.mark);
  const next = group.find(
    (other) => other !== at.element && goesAfter(rankOf(other, at.mark), rank),
  );
  point.holder.insertBefore(at.element, next ?? end);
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
