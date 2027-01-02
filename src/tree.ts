// React records on DOM nodes and the bounded walk across them. A record is found by what it
// holds (the node it stands for), never by a property's name; the links are the records' own.
import { isNodeLike, readProperty } from "./inspect";

interface RecordLike {
  readonly child?: unknown;
  readonly sibling?: unknown;
  readonly return?: unknown;
  readonly stateNode?: unknown;
  readonly memoizedState?: unknown;
  readonly type?: unknown;
  readonly elementType?: unknown;
  readonly alternate?: unknown;
}

const asRecord = (value: unknown): RecordLike | null =>
  typeof value === "object" && value !== null ? (value as RecordLike) : null;

// An own property's value, read under a guard, when it is an object.
function heldRecord(node: object, name: string): RecordLike | null {
  const read = readProperty(node, name);
  return read.ok ? asRecord(read.value) : null;
}

/**
 * A DOM node's record, or a class instance's: the own value whose record stands for it.
 * @category Tree
 */
export function recordOf(node: object): unknown {
  for (const name of Object.getOwnPropertyNames(node)) {
    const record = heldRecord(node, name);
    if (record?.stateNode === node) return record;
  }
  return null;
}

interface FiberRootLike {
  readonly containerInfo?: unknown;
  readonly current?: unknown;
}

// The root behind a container node's own value: the value itself, or the root of the record it
// holds, when that root draws into the node.
function rootFor(held: RecordLike, node: Node): FiberRootLike | null {
  const asRoot = held as FiberRootLike;
  if (asRoot.containerInfo === node) return asRoot;
  const root = asRecord(held.stateNode) as FiberRootLike | null;
  return root?.containerInfo === node ? root : null;
}

/**
 * The current root record a container node carries. The node's own property holds the record
 * the root was created with, or the root itself; the record React renders from is the root's
 * `current`, which alternates with its pair at each commit.
 * @category Tree
 */
export function containerRecordOf(node: Node): unknown {
  for (const name of Object.getOwnPropertyNames(node)) {
    const held = heldRecord(node, name);
    const root = held && rootFor(held, node);
    if (root) return asRecord(root.current) ?? held;
  }
  return null;
}

const LINE_LIMIT = 1_024;

function lineToTop(record: unknown): RecordLike[] {
  const line: RecordLike[] = [];
  for (let at = asRecord(record); at && line.length < LINE_LIMIT; at = asRecord(at.return))
    line.push(at);
  return line;
}

function committedChild(parent: RecordLike, either: RecordLike): RecordLike | null {
  if (!asRecord(either.alternate)) return either;
  let child = asRecord(parent.child);
  while (child && child !== either && child.alternate !== either) child = asRecord(child.sibling);
  return child;
}

// A `return` may lead to either record of a pair; only the way down tells the committed one.
export function committedLine(record: unknown): readonly RecordLike[] {
  const line = lineToTop(record);
  const top = line.pop();
  const current = asRecord((asRecord(top?.stateNode) as FiberRootLike | null)?.current);
  if (!top || !current || (current !== top && current.alternate !== top)) return [];
  const committed = [current];
  let parent = current;
  for (const either of line.reverse()) {
    const child = committedChild(parent, either);
    if (!child) return [];
    committed.push(child);
    parent = child;
  }
  return committed.reverse();
}

const CONTAINER_SCAN = 2_000;

/**
 * A node React renders a root into, with the root's current record.
 * @category Tree
 */
export interface RootContainer {
  /** The node the root draws into. */
  readonly node: Node;
  /** The root's current record. */
  readonly record: unknown;
}

/**
 * The React roots a document holds: on the document itself and on its elements.
 * @category Tree
 */
export function rootContainersOf(document: Document): RootContainer[] {
  const roots: RootContainer[] = [];
  const nodes: Node[] = [
    document,
    ...Array.from(document.querySelectorAll("*")).slice(0, CONTAINER_SCAN),
  ];
  for (const node of nodes) {
    const record = containerRecordOf(node);
    if (record) roots.push({ node, record });
  }
  return roots;
}

// The nearest sibling on the way back up from a record with nothing below it, never past the root.
function siblingUp(from: RecordLike, root: RecordLike, parents: RecordLike[]): RecordLike | null {
  for (let at: RecordLike | undefined = from; at && at !== root; at = parents.pop()) {
    const sibling = asRecord(at.sibling);
    if (sibling) return sibling;
  }
  return null;
}

// The record a walk visits after `current`: its first child, unless `enter` refuses it, or the
// nearest sibling up.
function nextRecord(
  current: RecordLike,
  root: RecordLike,
  parents: RecordLike[],
  enter?: (record: unknown) => boolean,
): RecordLike | null {
  const child = enter && !enter(current) ? null : asRecord(current.child);
  if (!child) return siblingUp(current, root, parents);
  parents.push(current);
  return child;
}

/**
 * Walks the records below `from` depth first, bounded by `limit`; `visit` answers true to stop.
 * Answers how many records it visited. The way back up is the walk's own: a record rendered again
 * can point at the other record of its parent's pair, whose links lead elsewhere. A record `enter`
 * refuses is visited and nothing below it is. Reads only.
 * @category Tree
 */
export function walk(
  from: unknown,
  visit: (record: unknown) => boolean | undefined,
  limit: number,
  enter?: (record: unknown) => boolean,
): number {
  const root = asRecord(from);
  if (!root) return 0;
  const parents: RecordLike[] = [];
  let visited = 0;
  let current: RecordLike | null = root;
  while (current && visited < limit) {
    visited++;
    if (visit(current) === true) break;
    current = nextRecord(current, root, parents, enter);
  }
  return visited;
}

// A walk that goes on across calls: the record it visits next, and its own way back up.
export interface WalkState {
  readonly root: RecordLike;
  readonly parents: RecordLike[];
  next: RecordLike | null;
}

export function startWalk(from: unknown): WalkState | null {
  const root = asRecord(from);
  return root && { root, parents: [], next: root };
}

// Visits at most `count` more records of a walk and answers how many. `visit` answers whether the
// walk goes below the record it is shown.
export function walkOn(
  walk: WalkState,
  count: number,
  visit: (record: unknown) => boolean,
): number {
  const { root, parents } = walk;
  let visited = 0;
  while (walk.next && visited < count) {
    visited++;
    const current = walk.next;
    walk.next = visit(current)
      ? nextRecord(current, root, parents)
      : siblingUp(current, root, parents);
  }
  return visited;
}

/**
 * The first DOM node at or below a record, reading at most `limit` records; null when none.
 * @category Tree
 */
export function firstHostNode(record: unknown, limit: number): Node | null {
  let found: Node | null = null;
  walk(
    record,
    (visited) => {
      const node = (visited as RecordLike).stateNode;
      if (isNodeLike(node)) {
        found = node;
        return true;
      }
      return undefined;
    },
    limit,
  );
  return found;
}

// The most hook states read from one record.
const HOOKS_LIMIT = 256;

/**
 * The states of a record's hooks, in order.
 * @category Tree
 */
export function hookStates(record: unknown): unknown[] {
  const states: unknown[] = [];
  let hook = asRecord(asRecord(record)?.memoizedState);
  while (hook && states.length < HOOKS_LIMIT && "next" in hook && "memoizedState" in hook) {
    states.push(hook.memoizedState);
    hook = asRecord((hook as { next?: unknown }).next);
  }
  return states;
}

/**
 * A record's declared type (`elementType`) and resolved type (`type`), null for each it lacks.
 * @category Tree
 */
export function typesOf(record: unknown): { declared: unknown; resolved: unknown } {
  const r = asRecord(record);
  return { declared: r?.elementType ?? null, resolved: r?.type ?? null };
}

/**
 * Whether a record's declared or resolved type is the one given.
 * @category Tree
 */
export function isInstanceOf(record: unknown, type: unknown): boolean {
  const types = typesOf(record);
  return (
    type !== null && type !== undefined && (types.declared === type || types.resolved === type)
  );
}

/**
 * Whether a record has its alternate, the other record of the pair React keeps per node.
 * @category Tree
 */
export function hasAlternate(record: unknown): boolean {
  return asRecord(asRecord(record)?.alternate) !== null;
}
