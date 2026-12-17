// The gamepad navigation node that stands for an element: the client's focusable components
// provide their node through a React context, so the nearest provider above the element's record
// whose node holds the element is the one the controller moves to.
import { memberOf } from "./client-reads";
import { isElementNode, reactMarker } from "./inspect";
import { recordOf } from "./tree";

// How many records above an element's own are read for the provider of its node.
const NODE_DEPTH = 24;

const PROVIDERS = new Set(["react.provider", "react.context"]);

const providedValue = (record: unknown): unknown =>
  PROVIDERS.has(reactMarker(memberOf(record, "type")) ?? "")
    ? memberOf(memberOf(record, "memoizedProps"), "value")
    : undefined;

// A node lists its children, keeps its element and takes the focus.
function isNodeOf(value: unknown, element: Element): value is object {
  const held = memberOf(value, "m_element");
  if (!Array.isArray(memberOf(value, "m_rgChildren")) || !isElementNode(held)) return false;
  return typeof memberOf(value, "BTakeFocus") === "function" && held.contains(element);
}

/**
 * The navigation node of an element, or of the nearest focusable element around it; null when no
 * provider within 24 records above gives one.
 * @category Main window
 */
export function navigationNodeOf(element: Element): object | null {
  let record = recordOf(element);
  for (let up = 0; record && up <= NODE_DEPTH; up++) {
    const value = providedValue(record);
    if (isNodeOf(value, element)) return value;
    record = memberOf(record, "return");
  }
  return null;
}
