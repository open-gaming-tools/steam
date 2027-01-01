// The elements a caller's nodes are drawn in among the client's own: made in the client's
// document, put before the client's element a point names and drawn inside the point's gamepad
// navigation, and the contexts the client's own elements there receive, from a root of the
// caller's. Every copy of the package marks its elements the same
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

export interface Provided {
  readonly context: object;
  readonly value: unknown;
}

/** A place in the client's document, for its current render. */
export interface SectionPoint {
  readonly holder: Element;
  readonly before: Element | null;
  readonly navigation: Provided;
  /** The contexts around the navigation, the nearest first. */
  readonly contexts?: readonly Provided[];
}

/** What other parties did to a section: how many times in a row they moved it or took it out, when
 *  they last did, and since when the section is back for a try. */
export interface Pushes {
  count: number;
  at: number;
  triedAt: number;
  /** How long without a push the section waits for before it goes back. */
  calm: number;
  /** Its moves close after one another, whoever caused them, and when the last one was. */
  moves: number;
  movedAt: number;
  /** Whether it waits, away from its point, for the calm. */
  waits: boolean;
}

export interface PlacedSection {
  readonly element: HTMLElement;
  readonly root: unknown;
  /** The attribute that marks the element, and the place it marks it with. */
  readonly mark: string;
  readonly key: string;
  readonly pushes: Pushes;
  drawn?: Drawn;
}

/** What a root last drew, and the contexts it drew it inside. */
export interface Drawn {
  readonly node: unknown;
  readonly inside: readonly Provided[];
}

export const newArrival = (): number => Date.now() + Math.random();

export const finiteOr0 = (order: unknown): number =>
  typeof order === "number" && Number.isFinite(order) ? order : 0;

const CALM = 2_000;

export const noPushes = (): Pushes => ({
  count: 0,
  at: 0,
  triedAt: 0,
  calm: CALM,
  moves: 0,
  movedAt: 0,
  waits: false,
});

export function madeSection(
  page: Document,
  mark: string,
  key: string,
  rootIn: (element: Element) => unknown,
  pushes: Pushes = noPushes(),
): PlacedSection | undefined {
  const element = page.createElement("div");
  element.setAttribute(mark, key);
  let root: unknown;
  quietly(() => {
    root = rootIn(element);
  });
  return offers(root, "render") ? { element, root, mark, key, pushes } : undefined;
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

// A section pushed this many times in a row goes back once it is left alone, so one that is pushed
// for ever costs less and less.
const PUSHES = 10;
// Moves this close after one another, so many of them, are an exchange with something that never
// touches the section itself; it counts as pushed.
const CLOSE = 500;
const MOVES = 200;

const calmIn = (pushes: Pushes): number =>
  pushes.count < PUSHES ? 0 : pushes.at + pushes.calm - Date.now();

function pushed(pushes: Pushes): void {
  const now = Date.now();
  if (now - Math.max(pushes.at, pushes.triedAt) > pushes.calm)
    Object.assign(pushes, { count: 0, calm: CALM });
  pushes.count++;
  pushes.at = now;
}

const holdsNode = (record: MutationRecord, node: Node): boolean =>
  [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].includes(node);

/** Counts the sections other parties moved or took out in these changes, none of them made by the
 *  sections' own placing; answers whether there was one. */
export function notePushes(
  records: readonly MutationRecord[],
  placed: readonly PlacedSection[],
): boolean {
  const touched = placed.filter((at) => records.some((record) => holdsNode(record, at.element)));
  for (const at of touched) pushed(at.pushes);
  return touched.length > 0;
}

/** Whether a section may go to its point now. The one that waited for the calm goes back for a
 *  try. */
export function mayGo(pushes: Pushes): boolean {
  pushes.waits = calmIn(pushes) > 0;
  if (pushes.waits) return false;
  if (pushes.count >= PUSHES)
    Object.assign(pushes, { count: PUSHES - 1, triedAt: Date.now(), calm: pushes.calm * 2 });
  return true;
}

/** In how many milliseconds the first of the sections that wait may go back; undefined when none
 *  waits. */
export function firstCalm(all: readonly Pushes[]): number | undefined {
  const waits = all.filter((one) => one.waits).map((one) => Math.max(1, calmIn(one)));
  return waits.length > 0 ? Math.min(...waits) : undefined;
}

function noteMove(pushes: Pushes): void {
  const now = Date.now();
  pushes.moves = now - pushes.movedAt < CLOSE ? pushes.moves + 1 : 0;
  pushes.movedAt = now;
  if (pushes.moves >= MOVES) Object.assign(pushes, { count: PUSHES, at: now, moves: 0 });
}

// An element moved in the page loses the focus it holds, which goes back to the same place.
function move(at: PlacedSection, holder: Element, spot: Element | null): void {
  const active = at.element.ownerDocument.activeElement;
  const focused = active && at.element.contains(active) ? (active as HTMLElement) : null;
  holder.insertBefore(at.element, spot);
  if (focused) quietly(() => focused.focus({ preventScroll: true }));
}

function settle(at: PlacedSection, point: SectionPoint): void {
  const { holder } = point;
  const group = sectionsAt(at, holder, nextOfClient(at, holder, point.before));
  if (inPlace(at, group)) {
    at.pushes.waits = false;
    return;
  }
  if (!mayGo(at.pushes)) return;
  noteMove(at.pushes);
  const spot = spotIn(at, point, group);
  move(at, holder, spot === at.element ? spot.nextElementSibling : spot);
}

/** The navigation and then the contexts around it, each context once. */
export function insideOf({
  navigation,
  contexts = [],
}: Pick<SectionPoint, "navigation" | "contexts">): Provided[] {
  return [navigation, ...contexts.filter((one) => one.context !== navigation.context)];
}

const sameProvided = (one: readonly Provided[], other: readonly Provided[]): boolean =>
  one.length === other.length &&
  one.every(
    ({ context, value }, i) => other[i]?.context === context && Object.is(other[i]?.value, value),
  );

/** Draws a node inside the contexts given, unless that is what the root drew last. */
export function drawInside(
  at: { readonly root: unknown; drawn?: Drawn },
  inside: readonly Provided[],
  react: unknown,
  node: unknown,
): void {
  const { drawn } = at;
  if (drawn && drawn.node === node && sameProvided(drawn.inside, inside)) return;
  at.drawn = { node, inside };
  const provided = inside.reduce(
    (within, { context, value }) => callOf(react, "createElement", context, { value }, within),
    node,
  );
  callOf(at.root, "render", provided);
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
  drawInside(at, insideOf(point), react, wanted.node);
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
