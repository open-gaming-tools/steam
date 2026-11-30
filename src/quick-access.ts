// The Quick Access panel as the main window holds it: the panel's root, found by the list it
// memoizes for its tabs, the chain of records from it up through the portal into the panel's
// window, and the element that holds that window in the main window's document. Reads only.
import type { CriteriaRecord, VerifiedBuild } from "./criteria";
import { isNodeLike } from "./inspect";
import { propsOf } from "./mounted";
import { firstHostNode } from "./tree";

// The props the panel's root receives: whether it shows, whether it is wide, whether its header
// shows.
export const PANEL_ROOT = Object.freeze({
  shown: "visible",
  wide: "expanded",
  header: "showHeaderAndFooter",
});

// How many inputs the root memoizes its tab list over.
export const PANEL_LIST_INPUTS = 12;

// The builds the panel root's record is verified on.
const ROOT_BUILDS: readonly VerifiedBuild[] = Object.freeze([
  { build: "1794424036" },
  { build: "1794536281" },
  { build: "1795048523" },
]);

export const PANEL_ROOT_RECORD = Object.freeze<CriteriaRecord>({
  capability: "panel-root",
  target: "mounted",
  groups: [
    {
      name: "memoized-list",
      criteria: [{ is: "memoized-list", inputs: PANEL_LIST_INPUTS }],
      verified: ROOT_BUILDS,
    },
  ],
  required: 1,
  confirm: { by: "mounted" },
  verified: ROOT_BUILDS,
});

// How far up the root's chain the portal sits, and how many links reach the root of the tree.
const PORTAL_LINKS = 4;
const TREE_DEPTH = 1_024;
// The dimming layer's element, the first record above the portal that stands for an element, holds
// the box as its childless child; the client places that child itself.
const LAYER_LINKS = 4;
// Box edges within half a pixel of the window's count as inside it.
const EDGE = 0.5;
const HOST_WALK = 2_000;

export interface RecordLike {
  readonly return?: unknown;
  readonly child?: unknown;
  readonly sibling?: unknown;
  readonly alternate?: unknown;
  readonly stateNode?: unknown;
  readonly memoizedProps?: unknown;
  readonly memoizedState?: unknown;
}

export const asRecord = (value: unknown): RecordLike | null =>
  typeof value === "object" && value !== null ? (value as RecordLike) : null;

const isPortal = (record: RecordLike): boolean => {
  const holder = asRecord(record.stateNode) as { containerInfo?: unknown } | null;
  return record.return != null && isNodeLike(holder?.containerInfo);
};

const topOf = (record: RecordLike): RecordLike | null => {
  let at = record;
  for (let link = 0; link < TREE_DEPTH; link++) {
    const up = asRecord(at.return);
    if (!up) return at;
    at = up;
  }
  return null;
};

// Of a record and its pair, the one the committed tree holds: its chain reaches the root record
// the tree's root currently names.
function committed(record: RecordLike): RecordLike | null {
  for (const candidate of [record, asRecord(record.alternate)]) {
    if (!candidate) continue;
    const top = topOf(candidate);
    const root = asRecord(top?.stateNode) as { current?: unknown } | null;
    if (top && root && root.current === top) return candidate;
  }
  return null;
}

// Whether the root's record, or its pair, is still in the committed tree.
export const rootCommitted = (panelRoot: unknown): boolean =>
  committed(asRecord(panelRoot) ?? {}) !== null;

function hostOf(links: readonly RecordLike[]): Element | null {
  for (const link of links.slice(0, LAYER_LINKS)) {
    const node = link.stateNode;
    if (!isNodeLike(node) || node.nodeType !== 1) continue;
    for (const child of Array.from((node as Element).children))
      if (child.childElementCount === 0) return child;
    return null;
  }
  return null;
}

export interface PanelChain {
  readonly rootProps: Record<string, unknown>;
  // The records above the portal, nearest first.
  readonly links: readonly RecordLike[];
  readonly host: Element | null;
}

// The root's committed record, `count` records above its portal and the panel's box.
export function panelChain(panelRoot: unknown, count: number): PanelChain | string {
  const root = committed(asRecord(panelRoot) ?? {});
  const rootProps = root ? propsOf(root) : null;
  if (!root || !rootProps) return "the panel's root is not in the committed tree";
  let portal: RecordLike | null = asRecord(root.return);
  for (let link = 0; portal && !isPortal(portal) && link < PORTAL_LINKS; link++)
    portal = asRecord(portal.return);
  if (!portal || !isPortal(portal)) return "no portal above the panel's root";
  const links: RecordLike[] = [];
  let up: RecordLike | null = portal;
  for (let link = 0; up && link < Math.max(count, LAYER_LINKS); link++) {
    up = asRecord(up.return);
    if (up) links.push(up);
  }
  return { rootProps, links, host: hostOf(links) };
}

// The panel window's document: the one the root's first host node sits in.
export function panelDocumentOf(panelRoot: unknown): Document | null {
  const root = committed(asRecord(panelRoot) ?? {});
  return (root && firstHostNode(root, HOST_WALK)?.ownerDocument) || null;
}

export interface PanelRead {
  // The panel shows its whole window: the box lies inside the main window.
  readonly wide: boolean;
  // The width the narrow panel shows, read while narrow; null while the panel reads wide.
  readonly narrow: number | null;
  // The panel's window.
  readonly window: { readonly width: number; readonly height: number };
}

// The panel is wide when its box lies wholly inside the main window.
export function readPanel(host: Element, panel: Document | null): PanelRead | string {
  const main = host.ownerDocument.defaultView;
  const panelWindow = panel?.defaultView;
  if (!main || !panelWindow || !host.isConnected) return "the panel's windows are gone";
  const box = host.getBoundingClientRect();
  const wide = box.left >= -EDGE && box.right <= main.innerWidth + EDGE;
  return {
    wide,
    narrow: wide ? null : Math.max(0, main.innerWidth - box.left),
    window: { width: panelWindow.innerWidth, height: panelWindow.innerHeight },
  };
}
