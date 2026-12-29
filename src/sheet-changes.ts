// When a document's stylesheets change: heard from the elements that hold them, never by reading
// again on a clock.
import type { Registration } from "./client-reads";

const SHEET_ATTRIBUTES = ["media", "disabled", "href", "rel", "type"];

const isSheetNode = (node: Node | null): boolean =>
  node?.nodeName === "STYLE" || node?.nodeName === "LINK";

const holdsSheet = (node: Node): boolean =>
  isSheetNode(node) || (node as Element).querySelector?.("style, link") != null;

const touchesSheets = (record: MutationRecord): boolean =>
  isSheetNode(record.target) ||
  isSheetNode(record.target.parentNode) ||
  [...record.addedNodes, ...record.removedNodes].some(holdsSheet);

const addedLinks = (records: readonly MutationRecord[]): Element[] =>
  records
    .flatMap((record) => [...record.addedNodes])
    .filter((node): node is Element => node.nodeName === "LINK");

/**
 * Calls `changed` after the document's stylesheets change: a `style` or `link` put in or taken out
 * of the head, or as a child of the document or of its body, its text or its sheet's attributes
 * changing, and a linked sheet loading. Answers the remover; a document without a window is not
 * followed.
 * @category Look
 */
export function followStylesheets(document: Document, changed: () => void): () => void {
  const Observer = document.defaultView?.MutationObserver;
  if (typeof Observer !== "function") return () => {};
  const links = new Set<Element>();
  const loaded = () => changed();
  const observer = new Observer((records) => {
    for (const link of addedLinks(records)) {
      links.add(link);
      link.addEventListener("load", loaded);
    }
    if (records.some(touchesSheets)) changed();
  });
  const head = { childList: true, subtree: true, characterData: true };
  if (document.head)
    observer.observe(document.head, { ...head, attributeFilter: SHEET_ATTRIBUTES });
  observer.observe(document.documentElement, { childList: true });
  if (document.body) observer.observe(document.body, { childList: true });
  return () => {
    observer.disconnect();
    for (const link of links) link.removeEventListener("load", loaded);
  };
}

/** Reads once in the next task for every change told before it; nothing after `off`. */
export function readAfterChanges(
  document: Document,
  readAgain: () => void,
  later: (task: () => void) => void,
): Registration[] {
  let live = true;
  let asked = false;
  const readAsked = () => {
    asked = false;
    if (live) readAgain();
  };
  const stop = followStylesheets(document, () => {
    if (asked || !live) return;
    asked = true;
    later(readAsked);
  });
  const off = () => {
    live = false;
    stop();
  };
  return [{ removable: true, off }];
}
