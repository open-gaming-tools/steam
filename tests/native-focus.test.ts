import { afterEach, describe, expect, it, vi } from "vitest";
import { createNativeFocus } from "../src";
import { focusNodeOf } from "../src/engine";

const made: Element[] = [];
afterEach(() => {
  for (const element of made.splice(0)) element.remove();
  vi.restoreAllMocks();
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
  // The active context of the client's controller: the node's own one, another, or none.
  active?: "own" | "other" | "other-reaching" | "none";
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
      return !atRest() && give();
    },
  };
  if (o.has) node.BHasFocus = o.has;
  const own = {
    set: [] as unknown[],
    SetActive: (on: unknown) => {
      own.set.push(on);
      controller.m_ActiveContext = on ? own : undefined;
      tree.active = on === true;
    },
  };
  const other = {
    m_rgGamepadNavigationTrees:
      o.active === "other-reaching" ? [{ m_Root: { m_rgChildren: [node] } }] : [],
  };
  const give = () => {
    if (o.gives !== false) element.focus();
    return o.answer ?? true;
  };
  // A context at rest turns the focus down.
  const atRest = () => controller.m_ActiveContext === undefined;
  const actives = { own, other, "other-reaching": other, none: undefined };
  const controller: { m_ActiveContext: unknown } = {
    m_ActiveContext: actives[o.active ?? "other"],
  };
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
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const cold = focusable({ active: "other" });
    createNativeFocus({ global: {} }).focus(cold.element);
    expect(cold.own.set).toEqual([true]);
    expect(cold.tree.active).toBe(true);
    for (const active of ["own", "other-reaching"] as const) {
      const warm = focusable({ active });
      createNativeFocus({ global: {} }).focus(warm.element);
      expect(warm.own.set).toEqual([]);
    }
  });

  it("leaves the navigation as it was in a window without the system's focus", () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    const { element, own, tree, taken } = focusable({ active: "none" });
    const focus = createNativeFocus({ global: {} });
    expect(focus.focus(element)).toEqual({ ok: true });
    expect(taken).toEqual([2]);
    expect(own.set).toEqual([true, false]);
    expect(tree.active).toBe(false);
    expect(document.activeElement).toBe(element);
    expect(focus.holds(element)).toBe(true);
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
      const { element, tree } = focusable({ answer, active: "own" });
      expect(focus.focus(element)).toEqual({ ok: false, reason: "refused" });
      expect(tree.active).toBe(false);
    }
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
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

// The client's main window with two cards drawn in its root tree, beside the other three trees of
// the same navigation context: the window's overlay, the main menu and the Quick Access, each in
// its window. A node takes the focus inside its tree; only in the active tree of a window with the
// system's focus does the element take the document's focus too. As the window gets the system's
// focus, its active tree gives the focus to the node of the element the document's focus is on.
function mainWindow() {
  let windowFocused = true;
  vi.spyOn(document, "hasFocus").mockImplementation(() => windowFocused);
  const context: Record<string, unknown> = {};
  const controller = { m_ActiveContext: context };
  const tree = (id: string) => {
    const made: Record<string, unknown> = { m_ID: id, active: false, held: null };
    Object.assign(made, {
      m_context: context,
      m_Controller: controller,
      BIsActive: () => made.active,
      Activate: () => {
        for (const other of trees) other.active = other === made;
      },
    });
    return made;
  };
  const [overlay, root, menu, panel] = [
    "PartnerEventOverlayContainer",
    "GamepadUI_Full_Root",
    "MainNavMenuContainer",
    "QuickAccess-NA",
  ].map(tree);
  const trees = [overlay, root, menu, panel];
  context.m_rgGamepadNavigationTrees = trees;
  const card = (name: string) => {
    const element = document.createElement("button");
    element.textContent = name;
    const node: Record<string, unknown> = { m_element: element, m_rgChildren: [], m_Tree: root };
    Object.assign(node, {
      BTakeFocus: () => {
        root.held = node;
        if (root.active && windowFocused) element.focus();
        return true;
      },
      BHasFocus: () => root.held === node,
    });
    const provider = {
      type: { $$typeof: Symbol.for("react.provider") },
      memoizedProps: { value: node },
    };
    Object.defineProperty(element, "__record", {
      value: { stateNode: element, return: { type: () => null, return: provider } },
    });
    document.body.append(element);
    made.push(element);
    return { element, node };
  };
  const a = card("A");
  const b = card("B");
  const openPanel = () => {
    b.element.focus();
    root.held = b.node;
    panel.active = true;
    root.active = false;
    windowFocused = false;
  };
  // The panel hides once the main window's tree is the active one, and the window gets the
  // system's focus back.
  const panelHides = () => {
    windowFocused = true;
    const back = [a, b].find(({ element }) => element === document.activeElement);
    if (root.active && back) root.held = back.node;
  };
  return { a, b, root, panel, overlay, openPanel, panelHides };
}

describe("the native focus with a side menu open", () => {
  it("leaves the focus on the element asked for once the menu hides", () => {
    const client = mainWindow();
    client.openPanel();
    const focus = createNativeFocus({ global: {} });
    expect(focus.focus(client.a.element)).toEqual({ ok: true });
    expect(client.root.active).toBe(true);
    expect(client.panel.active).toBe(false);
    client.panelHides();
    expect(document.activeElement).toBe(client.a.element);
    expect(client.root.held).toBe(client.a.node);
    expect(focus.holds(client.a.element)).toBe(true);
    expect(focus.holds(client.b.element)).toBe(false);
  });

  it("moves the focus to the element the window had, too", () => {
    const client = mainWindow();
    client.openPanel();
    const focus = createNativeFocus({ global: {} });
    expect(focus.focus(client.b.element, { by: "controller" })).toEqual({ ok: true });
    client.panelHides();
    expect(focus.holds(client.b.element)).toBe(true);
  });

  it("tells no element of the window held while the menu has the controller", () => {
    const client = mainWindow();
    client.openPanel();
    const focus = createNativeFocus({ global: {} });
    expect(focus.holds(client.b.element)).toBe(false);
    expect(focus.current(document)).toBeNull();
  });

  it("reads the element's own tree, not the window's first one", () => {
    const client = mainWindow();
    client.root.active = true;
    client.b.element.focus();
    client.root.held = client.b.node;
    const focus = createNativeFocus({ global: {} });
    expect(focus.holds(client.b.element)).toBe(true);
    expect(focus.current(document)).toBe(client.b.element);
    client.root.active = false;
    expect(focus.holds(client.b.element)).toBe(true);
    client.overlay.active = true;
    expect(focus.holds(client.b.element)).toBe(false);
  });
});
