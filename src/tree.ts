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

// A DOM node's record, or a class instance's: the own value whose record stands for it.
export function recordOf(node: object): unknown {
  for (const name of Object.getOwnPropertyNames(node)) {
    const read = readProperty(node, name);
    const record = read.ok ? asRecord(read.value) : null;
    if (record && record.stateNode === node) return record;
  }
  return null;
}

interface FiberRootLike {
  readonly containerInfo?: unknown;
  readonly current?: unknown;
}

// The current root record a container node carries. The node's own property holds the record
// the root was created with, or the root itself; the record React renders from is the root's
// `current`, which alternates with its pair at each commit.
export function containerRecordOf(node: Node): unknown {
  for (const name of Object.getOwnPropertyNames(node)) {
    const read = readProperty(node, name);
    const held = read.ok ? asRecord(read.value) : null;
    if (!held) continue;
    const asRoot = held as FiberRootLike;
    if (asRoot.containerInfo === node) return asRecord(asRoot.current) ?? held;
    const root = asRecord(held.stateNode) as FiberRootLike | null;
    if (root && root.containerInfo === node) return asRecord(root.current) ?? held;
  }
  return null;
}

const CONTAINER_SCAN = 2_000;

export interface RootContainer {
  readonly node: Node;
  readonly record: unknown;
}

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

// Walks the records below `from` depth first, bounded by `limit`; `visit` answers true to stop.
// Answers how many records it visited. The way back up is the walk's own: a record rendered again
// can point at the other record of its parent's pair, whose links lead elsewhere. A record `enter`
// refuses is visited and nothing below it is. Reads only.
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
  let current: RecordLike = root;
  while (visited < limit) {
    visited++;
    if (visit(current) === true) return visited;
    const child = enter && !enter(current) ? null : asRecord(current.child);
    if (child) {
      parents.push(current);
      current = child;
      continue;
    }
    let next: RecordLike | null = null;
    let at: RecordLike | undefined = current;
    while (at && at !== root) {
      next = asRecord(at.sibling);
      if (next) break;
      at = parents.pop();
    }
    if (!next) return visited;
    current = next;
  }
  return visited;
}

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

export function hookStates(record: unknown): unknown[] {
  const states: unknown[] = [];
  let hook = asRecord(asRecord(record)?.memoizedState);
  while (hook && states.length < HOOKS_LIMIT && "next" in hook && "memoizedState" in hook) {
    states.push(hook.memoizedState);
    hook = asRecord((hook as { next?: unknown }).next);
  }
  return states;
}

export function typesOf(record: unknown): { declared: unknown; resolved: unknown } {
  const r = asRecord(record);
  return { declared: r?.elementType ?? null, resolved: r?.type ?? null };
}

export function isInstanceOf(record: unknown, type: unknown): boolean {
  const types = typesOf(record);
  return (
    type !== null && type !== undefined && (types.declared === type || types.resolved === type)
  );
}

// Whether a record has its alternate, the other record of the pair React keeps per node.
export function hasAlternate(record: unknown): boolean {
  return asRecord(asRecord(record)?.alternate) !== null;
}
