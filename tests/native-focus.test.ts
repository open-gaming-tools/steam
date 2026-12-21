import { afterEach, describe, expect, it } from "vitest";
import { createNativeFocus } from "../src";
import { focusNodeOf } from "../src/engine";

const made: Element[] = [];
afterEach(() => {
  for (const element of made.splice(0)) element.remove();
});

interface Options {
  // What the node answers when asked to take the focus, or the error it throws.
  answer?: unknown;
  // Whether taking the focus gives the element the document's focus too.
  gives?: boolean;
  // What the node answers when asked whether it has the focus; absent for no such member.
  has?: () => boolean;
  // Whether the component that drew the element keeps its node in a reference hook, rather than a
  // provider above it giving it.
  hook?: boolean;
  // The active context of the client's controller: the node's own one, or another.
  active?: "own" | "other" | "other-reaching";
}

// A focusable element as the client draws one, with its navigation node in a tree, a context and
// the controller that holds the active context.
function focusable(o: Options = {}) {
  const taken: unknown[] = [];
  const element = document.createElement("button");
  const tree: Record<string, unknown> = { active: false };
  const node: Record<string, unknown> = {
    m_element: element,
    m_rgChildren: [],
    m_Tree: tree,
    BTakeFocus(by: unknown) {
      taken.push(by);
      if (o.answer instanceof Error) throw o.answer;
      if (o.gives !== false) element.focus();
      return o.answer ?? true;
    },
  };
  if (o.has) node.BHasFocus = o.has;
  const own = { set: [] as unknown[], SetActive: (on: unknown) => own.set.push(on) };
  const other = {
    m_rgGamepadNavigationTrees:
      o.active === "other-reaching" ? [{ m_Root: { m_rgChildren: [node] } }] : [],
  };
  const controller = { m_ActiveContext: o.active === "own" ? own : other };
  Object.assign(tree, {
    m_context: own,
    m_Controller: controller,
    BIsActive: () => tree.active,
    Activate: () => (tree.active = true),
  });
  const parent = o.hook
    ? {
        type: () => null,
        memoizedState: { memoizedState: { current: node }, next: null },
        return: null,
      }
    : {
        type: () => null,
        return: {
          type: { $$typeof: Symbol.for("react.provider") },
          memoizedProps: { value: node },
        },
      };
  const host = { stateNode: element, return: parent };
  Object.defineProperty(element, "__record", { value: host });
  document.body.append(element);
  made.push(element);
  return { element, node, tree, own, taken };
}

describe("the native focus", () => {
  it("moves the focus to the element's node, as the application by default", () => {
    const { element, tree, taken } = focusable();
    const focus = createNativeFocus({ global: {} });
    expect(focus.focus(element)).toEqual({ ok: true });
    expect(taken).toEqual([2]);
    expect(tree.active).toBe(true);
    expect(focus.holds(element)).toBe(true);
    expect(focus.current(document)).toBe(element);
  });

  it("asks as the controller when told to", () => {
    const { element, taken } = focusable();
    createNativeFocus({ global: {} }).focus(element, { by: "controller" });
    expect(taken).toEqual([0]);
  });

  it("finds the node a reference hook of the drawing component keeps", () => {
    const { element, node } = focusable({ hook: true });
    expect(focusNodeOf(element)).toBe(node);
    expect(createNativeFocus({ global: {} }).focus(element)).toEqual({ ok: true });
  });

  it("makes the node's context the active one only when the active one cannot reach it", () => {
    const cold = focusable({ active: "other" });
    createNativeFocus({ global: {} }).focus(cold.element);
    expect(cold.own.set).toEqual([true]);
    for (const active of ["own", "other-reaching"] as const) {
      const warm = focusable({ active });
      createNativeFocus({ global: {} }).focus(warm.element);
      expect(warm.own.set).toEqual([]);
    }
  });

  it("says why a move did not take", () => {
    const focus = createNativeFocus({ global: {} });
    const loose = document.createElement("button");
    expect(focus.focus(loose)).toEqual({ ok: false, reason: "detached" });
    const plain = document.createElement("button");
    document.body.append(plain);
    made.push(plain);
    expect(focus.focus(plain)).toEqual({ ok: false, reason: "not-focusable" });
    expect(focus.focus({} as Element)).toEqual({ ok: false, reason: "not-focusable" });
    for (const answer of [false, new Error("refused")]) {
      const { element, tree } = focusable({ answer });
      expect(focus.focus(element)).toEqual({ ok: false, reason: "refused" });
      expect(tree.active).toBe(false);
    }
    const quiet = focusable({ gives: false });
    expect(focus.focus(quiet.element)).toEqual({ ok: false, reason: "not-held" });
  });

  it("tells the focus held only when the document's focus and the node both say so", () => {
    let has = true;
    const { element } = focusable({ has: () => has });
    const focus = createNativeFocus({ global: {} });
    expect(focus.holds(element)).toBe(false);
    element.focus();
    expect(focus.holds(element)).toBe(true);
    has = false;
    expect(focus.holds(element)).toBe(false);
    expect(focus.focus(element)).toEqual({ ok: false, reason: "not-held" });
  });

  it("reads the element the navigation marked when the document's focus is on nothing", () => {
    const focus = createNativeFocus({ global: {} });
    (document.activeElement as HTMLElement | null)?.blur();
    expect(focus.current(document)).toBeNull();
    const marked = document.createElement("div");
    marked.className = "gpfocus";
    document.body.append(marked);
    made.push(marked);
    expect(focus.current(document)).toBe(marked);
  });

  it("reports whether the controller's navigation is there", () => {
    expect(createNativeFocus({ global: {} }).report()).toEqual({ controller: false });
    expect(createNativeFocus({ global: { FocusNavController: {} } }).report()).toEqual({
      controller: true,
    });
  });
});
