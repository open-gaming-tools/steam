// What a portal record of the client's tree draws into.
import { isElementNode } from "./inspect";
import { asRecord } from "./quick-access";

/**
 * The element a portal record draws into; null for any other record. A root's record holds a
 * container too, but has no record above it.
 * @category Tree
 */
export function portalContainerOf(record: unknown): Element | null {
  const portal = asRecord(record);
  if (!portal || portal.return == null) return null;
  const holder = asRecord(portal.stateNode) as { containerInfo?: unknown } | null;
  const container = holder?.containerInfo;
  return isElementNode(container) ? (container as Element) : null;
}
