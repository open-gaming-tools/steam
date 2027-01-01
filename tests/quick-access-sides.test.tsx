import React, {
  act,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientPlaces } from "../src/client-places";
import { quickAccessMenuRootOf } from "../src/engine";
import { type QuickAccessSides, createNativeFocus, createQuickAccessSides } from "../src/index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOWN = 10;
const LEFT = 11;
const RIGHT = 12;
const B = 2;

// What the tree made of the presses at a root.
const told: Event[] = [];

// The navigation's tree: makes a press at its root into what the element with the focus hears.
class Tree {
  m_Root?: Node;
  refuses = false;
  focused?: Element;
  m_context = { m_rgGamepadNavigationTrees: [this] };
  m_Controller?: object;
  #isActive = true;

  BIsActive = () => this.#isActive;

  Activate() {
    for (const tree of this.m_context.m_rgGamepadNavigationTrees) tree.#isActive = tree === this;
  }

  OnRootButtonDown(press: Event) {
    if (press.cancelBubble) return false;
    const { detail } = press as CustomEvent<{ button: number }>;
    const name = detail.button === B ? "vgp_oncancel" : "vgp_ondirection";
    const event = new CustomEvent(name, { bubbles: true, cancelable: true, detail });
    told.push(event);
    press.target?.dispatchEvent(event);
    return false;
  }
}

interface Node {
  m_element?: Element;
  readonly m_rgChildren: Node[];
  readonly m_Tree: Tree;
  BTakeFocus(): boolean;
  BHasFocus(): boolean;
}

// What loses the focus is told of it before what takes it.
function takeOn(tree: Tree, element: HTMLElement): void {
  const last = tree.focused;
  tree.focused = element;
  last?.dispatchEvent(new CustomEvent("vgp_onblur", { bubbles: true }));
  element.dispatchEvent(new CustomEvent("vgp_onfocus", { bubbles: true }));
  if (tree.focused === element) element.focus();
}

// A node of the navigation: it takes the document's focus with its own unless the tree refuses, and
// one around others gives it to the first, and has none itself.
function nodeOf(tree: Tree): Node {
  const node: Node = {
    m_rgChildren: [],
    m_Tree: tree,
    BTakeFocus() {
      if (tree.refuses) return false;
      if (node.m_rgChildren[0]) return node.m_rgChildren[0].BTakeFocus();
      takeOn(tree, node.m_element as HTMLElement);
      return true;
    },
    BHasFocus: () => tree.focused !== undefined && tree.focused === node.m_element,
  };
  return node;
}

const Navigation = createContext<Node | null>(null);
const Activity = createContext("none");

type Heard = (button: number) => boolean;

// The client's focus target: a node of its own below the one it is drawn inside.
function Target(props: {
  id?: string;
  role?: string;
  selected?: boolean;
  uses?: Heard;
  children?: React.ReactNode;
}) {
  const parent = useContext(Navigation) as Node;
  const [node] = useState(() => nodeOf(parent.m_Tree));
  const element = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    node.m_element = element.current as Element;
    parent.m_rgChildren.push(node);
    const used = (event: Event) => {
      if (props.uses?.((event as CustomEvent<{ button: number }>).detail.button))
        event.preventDefault();
    };
    node.m_element.addEventListener("vgp_ondirection", used);
    node.m_element.addEventListener("vgp_oncancel", used);
    return () => void parent.m_rgChildren.splice(parent.m_rgChildren.indexOf(node), 1);
  }, [node, parent, props.uses]);
  return (
    <Navigation.Provider value={node}>
      <div
        ref={element}
        tabIndex={-1}
        data-activity={useContext(Activity)}
        {...{ id: props.id, role: props.role, "aria-selected": props.selected }}
      >
        {props.children}
      </div>
    </Navigation.Provider>
  );
}

interface MenuOptions {
  readonly navigated?: boolean;
  readonly row?: Heard;
  /** Draws a slider in the content's row. */
  readonly slider?: boolean;
  readonly selected?: number;
  /** Keeps the content of the tab that is not shown, as the client does with some. */
  readonly kept?: boolean;
}

const never = () => false;
const toContent = (button: number) => button === RIGHT;
const toColumn = (button: number) => button === LEFT;

function Menu(props: MenuOptions & { tree: Tree }) {
  const { tree, navigated = true, row = never, selected = 0 } = props;
  const [root] = useState(() => nodeOf(tree));
  tree.m_Root = navigated ? root : undefined;
  const heard = useRef<HTMLDivElement>(null);
  useLayoutEffect(
    () =>
      heard.current?.addEventListener("vgp_onbuttondown", (event) => {
        tree.OnRootButtonDown(event);
        event.stopPropagation();
      }),
    [tree],
  );
  return (
    <Activity.Provider value="active">
      <div data-react-nav-root="" ref={heard}>
        <Navigation.Provider value={root}>
          <Target id="menu">
            <Target uses={toContent}>
              <div role="tablist">
                {[0, 1].map((tab) => (
                  <Target key={tab} id={`tab-${tab}`} role="tab" selected={tab === selected} />
                ))}
              </div>
            </Target>
            <Target uses={toColumn}>
              {(props.kept ? [0, 1] : [selected]).map((tab) => (
                <div key={tab} role="tabpanel" hidden={tab !== selected}>
                  <Target id={`row-${tab}`} uses={row}>
                    {props.slider && <div role="slider" tabIndex={-1} aria-valuenow={1} />}
                  </Target>
                </div>
              ))}
            </Target>
          </Target>
        </Navigation.Provider>
      </div>
    </Activity.Provider>
  );
}

let hidden = true;
const made: QuickAccessSides[] = [];

function sidesWith(places: ClientPlaces): QuickAccessSides {
  const sides = createQuickAccessSides({ places, react: React, root: createRoot, global: {} });
  made.push(sides);
  return sides;
}

const another = async (c: { places: unknown }) => ({ sides: sidesWith(c.places as ClientPlaces) });

async function client(options: MenuOptions = {}) {
  const tree = new Tree();
  const container = document.createElement("div");
  const element = document.createElement("div");
  document.body.append(container, element);
  const root = createRoot(container);
  const render = (next: MenuOptions | null) =>
    act(async () => root.render(next && <Menu tree={tree} {...next} />));
  await render(options);
  const listeners = new Set<() => void>();
  const places = {
    quickAccess: { panelDocument: () => document } as object | null,
    read: vi.fn(async () => {}),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  const sides = sidesWith(places as unknown as ClientPlaces);
  const tell = () => act(async () => listeners.forEach((listener) => void listener()));
  return { tree, element, render, places, sides, listeners, tell };
}

async function open(on: boolean) {
  hidden = !on;
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
}

const byId = (id: string) => document.getElementById(id) as HTMLElement;

const focusOn = (id: string, tree: Tree) =>
  act(async () => {
    tree.focused = byId(id);
    byId(id).focus();
  });

function pressOf(button: number, held = false) {
  const detail = { button, source: 0, is_repeat: held };
  return new CustomEvent("vgp_onbuttondown", { bubbles: true, cancelable: true, detail });
}

// A press from the element with the focus; answers whether what the tree made of it was used.
async function press(button: number, held = false) {
  told.length = 0;
  await act(async () => void document.activeElement?.dispatchEvent(pressOf(button, held)));
  return told.at(-1)?.defaultPrevented ?? false;
}

const touch = (id: string) =>
  act(async () => void byId(id).dispatchEvent(new Event("pointerdown", { bubbles: true })));

const focused = () => document.activeElement?.id;

// Long enough after an opening for a press to be its user's.
const aMomentLater = () => vi.spyOn(Date, "now").mockReturnValue(Date.now() + 200);

const box = (
  <Target>
    <Target id="card" />
  </Target>
);

const draw = (sides: QuickAccessSides, side: "left" | "right", element: Element, node?: unknown) =>
  act(async () => sides.draw(side, { element, node: node ?? box }));

async function opened(side: "left" | "right" = "left", options: MenuOptions = {}) {
  const c = await client(options);
  await draw(c.sides, side, c.element);
  await open(true);
  return c;
}

const clock = performance.now.bind(performance);

beforeEach(() => {
  hidden = true;
  // The window was made long before.
  vi.spyOn(window.performance, "now").mockImplementation(() => clock() + 60_000);
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.hidden ? 0 : 300;
  });
});

afterEach(async () => {
  await act(async () => made.splice(0).forEach((sides) => void sides.stop()));
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "hidden");
});

describe("an area beside the Quick Access", () => {
  it("is drawn as a child of the menu's root, inside the contexts of its content", async () => {
    const c = await opened();
    expect(c.tree.m_Root?.m_rgChildren.at(-1)?.m_element?.contains(byId("card"))).toBe(true);
    expect(byId("card").dataset.activity).toBe("active");
    expect(c.sides.state("left")).toBe("ready");
    expect(c.sides.state("right")).toBe("off");
  });

  it.each(["tab-0", "tab-1"])("takes the focus left of %s and gives it back", async (tab) => {
    const c = await opened();
    await focusOn(tab, c.tree);
    expect(await press(LEFT)).toBe(true);
    expect(focused()).toBe("card");
    expect(await press(RIGHT)).toBe(true);
    expect(focused()).toBe(tab);
    await press(LEFT);
    expect(await press(B)).toBe(true);
    expect(focused()).toBe(tab);
  });

  it("takes the focus right of the content and gives it back", async () => {
    const c = await opened("right");
    await focusOn("row-0", c.tree);
    expect(await press(RIGHT)).toBe(true);
    expect(focused()).toBe("card");
    expect(await press(LEFT)).toBe(true);
    expect(focused()).toBe("row-0");
  });

  it("leaves a press the menu used", async () => {
    const c = await opened("right", { row: (button) => button === RIGHT });
    await draw(c.sides, "left", document.body.appendChild(document.createElement("div")));
    await focusOn("row-0", c.tree);
    expect(await press(RIGHT)).toBe(true);
    expect(focused()).toBe("row-0");
    await press(LEFT);
    expect(focused()).toBe("row-0");
  });

  it("never crosses on a button held down", async () => {
    const c = await opened();
    await focusOn("tab-0", c.tree);
    expect(await press(LEFT, true)).toBe(false);
    expect(focused()).toBe("tab-0");
    await press(LEFT);
    expect(await press(RIGHT, true)).toBe(false);
    expect(await press(B, true)).toBe(false);
    expect(focused()).toBe("card");
  });

  it("leaves a way back its content used", async () => {
    const c = await client();
    const uses = (button: number) => button === RIGHT;
    await draw(c.sides, "left", c.element, <Target id="card" uses={uses} />);
    await open(true);
    await focusOn("tab-0", c.tree);
    await press(LEFT);
    await press(RIGHT);
    expect(focused()).toBe("card");
  });

  it("leaves B to the content that uses it", async () => {
    const c = await client();
    await draw(c.sides, "left", c.element, <Target id="card" uses={(button) => button === B} />);
    await open(true);
    await focusOn("tab-0", c.tree);
    await press(LEFT);
    expect(await press(B)).toBe(true);
    expect(focused()).toBe("card");
  });

  it("has each press treated once, by the menu's tree", async () => {
    const c = await opened();
    const outside = vi.fn();
    document.body.addEventListener("vgp_onbuttondown", outside);
    await focusOn("tab-0", c.tree);
    await press(LEFT);
    const treated = vi.spyOn(c.tree, "OnRootButtonDown");
    await press(LEFT);
    document.body.removeEventListener("vgp_onbuttondown", outside);
    expect(told.map((event) => event.type)).toEqual(["vgp_ondirection"]);
    expect([treated.mock.calls.length, outside.mock.calls.length]).toEqual([1, 0]);
  });

  it.each([
    undefined,
    () => {
      throw new Error("no way");
    },
  ])("keeps nobody in when the tree no longer treats a press", async (OnRootButtonDown) => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    Object.assign(c.tree, { OnRootButtonDown });
    await press(LEFT);
    expect(focused()).toBe("tab-1");
  });

  it("leaves the press when the client turns the focus down or nothing takes it", async () => {
    const c = await opened();
    await focusOn("tab-0", c.tree);
    c.tree.refuses = true;
    expect(await press(LEFT)).toBe(false);
    c.tree.refuses = false;
    await draw(c.sides, "left", c.element, <span>text</span>);
    expect(c.sides.state("left")).toBe("no-focus-target");
    expect(await press(LEFT)).toBe(false);
    expect(focused()).toBe("tab-0");
  });

  it("gives the focus to the selected tab when what had it is gone", async () => {
    const c = await opened("right");
    await focusOn("row-0", c.tree);
    await press(RIGHT);
    await c.render({ selected: 1 });
    expect(await press(LEFT)).toBe(true);
    expect(focused()).toBe("tab-1");
  });

  it("gives the focus back when asked, only while it has it", async () => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    expect(c.sides.back()).toBe(false);
    await press(LEFT);
    expect(c.sides.back()).toBe(true);
    expect(focused()).toBe("tab-1");
    await press(LEFT);
    await act(async () => c.sides.draw("left", null));
    expect(focused()).toBe("tab-1");
    expect(byId("card")).toBeNull();
  });
});

describe("the focus of an area whose content leaves", () => {
  async function entered(options: MenuOptions = {}) {
    const c = await opened("left", options);
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    expect(focused()).toBe("card");
    return c;
  }

  it("goes back when another node is drawn in the same element", async () => {
    const c = await entered();
    await draw(c.sides, "left", c.element, <Target key="other" id="other" />);
    expect(byId("other")).not.toBeNull();
    expect(focused()).toBe("tab-1");
  });

  it("goes back when the area's content takes away what had it", async () => {
    const c = await client();
    let leave = () => {};
    function Card() {
      const [isThere, setThere] = useState(true);
      leave = () => setThere(false);
      return isThere ? <Target id="card" /> : null;
    }
    await draw(c.sides, "left", c.element, <Card />);
    await open(true);
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await act(async () => leave());
    expect(focused()).toBe("tab-1");
  });

  it("goes back when the element is taken out before the area", async () => {
    const c = await entered();
    await act(async () => {
      c.element.remove();
      c.sides.draw("left", null);
    });
    expect(focused()).toBe("tab-1");
  });

  it.each(["the element", "what holds it"])("goes back when only %s is taken out", async (what) => {
    const c = await client();
    const holder = document.body.appendChild(document.createElement("div"));
    holder.append(c.element);
    await draw(c.sides, "left", c.element);
    await open(true);
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await act(async () => (what === "the element" ? c.element : holder).remove());
    expect([focused(), c.sides.state("left")]).toEqual(["tab-1", "no-focus-target"]);
    await act(async () => document.body.append(c.element));
    expect(c.sides.state("left")).toBe("ready");
  });

  it("goes back when the element moved and is taken out of its new place", async () => {
    const c = await entered();
    const holder = document.body.appendChild(document.createElement("div"));
    const place = holder.appendChild(document.createElement("div"));
    await act(async () => place.append(c.element));
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await act(async () => place.remove());
    expect(focused()).toBe("tab-1");
  });

  it("goes back when the root is not read for a moment", async () => {
    const c = await entered();
    const tab = byId("tab-0");
    await act(async () => {
      tab.setAttribute("aria-selected", "false");
      byId("card").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect([focused(), c.sides.state("left")]).toEqual(["tab-1", "not-found"]);
    await act(async () => tab.setAttribute("aria-selected", "true"));
    expect(c.sides.state("left")).toBe("ready");
    expect(focused()).toBe("tab-1");
  });

  it("stays in the menu once it went there by itself", async () => {
    const c = await entered();
    await focusOn("row-0", c.tree);
    await act(async () => c.sides.draw("left", null));
    expect(focused()).toBe("row-0");
  });

  it("goes to the selected tab when what had it is in a content not shown", async () => {
    const c = await opened("right", { kept: true });
    await focusOn("row-0", c.tree);
    await press(RIGHT);
    await c.render({ kept: true, selected: 1 });
    expect(await press(LEFT)).toBe(true);
    expect(focused()).toBe("tab-1");
  });
});

// What a dialog over the menu does to its navigation.
const over: [string, (tree: Tree) => void][] = [
  [
    "another tree",
    (tree) => {
      const other = new Tree();
      other.m_context = tree.m_context;
      tree.m_context.m_rgGamepadNavigationTrees.push(other);
      other.Activate();
    },
  ],
  [
    "another context",
    (tree) => {
      tree.m_Controller = { m_ActiveContext: { m_rgGamepadNavigationTrees: [] } };
    },
  ],
];

describe("the focus the page takes as an area's content leaves", () => {
  // The page below the menu: a target of its own navigation, which takes the document's focus, and
  // nothing else, when a focused card leaves.
  async function beside(inPage?: React.ReactNode) {
    const c = await opened();
    const page = new Tree();
    page.m_context = c.tree.m_context;
    page.m_context.m_rgGamepadNavigationTrees.push(page);
    const root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () =>
      root.render(
        <Navigation.Provider value={nodeOf(page)}>
          <Target id="home">{inPage}</Target>
        </Navigation.Provider>,
      ),
    );
    c.tree.Activate();
    await focusOn("tab-1", c.tree);
    function Leaving() {
      const leave = () => byId("one") === document.activeElement && byId("home").focus();
      useLayoutEffect(() => () => void leave(), []);
      return <Target id="one" />;
    }
    const cards = (isOne: boolean) => (
      <Target>
        {isOne && <Leaving />}
        <Target key="two" id="two" />
      </Target>
    );
    await draw(c.sides, "left", c.element, cards(true));
    await press(LEFT);
    expect(focused()).toBe("one");
    return { ...c, page, cards };
  }

  it.each([
    ["another with no focus target", () => <span>text</span>],
    ["nothing", () => []],
    ["the other targets alone", (cards: (isOne: boolean) => unknown) => cards(false)],
  ])("goes back to the menu with %s drawn", async (_name, next) => {
    const c = await beside();
    await draw(c.sides, "left", c.element, next(c.cards));
    expect(byId("one")).toBeNull();
    expect(focused()).toBe("tab-1");
  });

  it("stays in the page once its navigation is the active one", async () => {
    const c = await beside();
    c.page.Activate();
    await draw(c.sides, "left", c.element, []);
    expect(focused()).toBe("home");
  });

  it("stays in the menu, or in what no navigation of the client's holds", async () => {
    const c = await beside();
    await focusOn("row-0", c.tree);
    await draw(c.sides, "left", c.element, []);
    expect(focused()).toBe("row-0");
    await draw(c.sides, "left", c.element, c.cards(true));
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    const field = document.body.appendChild(document.createElement("input"));
    await act(async () => {
      c.tree.focused = undefined;
      field.focus();
    });
    await act(async () => c.sides.draw("left", null));
    expect(document.activeElement).toBe(field);
  });

  // The element of the page has the document's focus, with the menu's navigation still active.
  async function leftWith(inPage: React.ReactNode, inner = () => byId("inner")) {
    const c = await beside(inPage);
    await act(async () => {
      c.tree.focused = undefined;
      inner().tabIndex = 0;
      inner().focus();
    });
    expect(c.tree.BIsActive()).toBe(true);
    await draw(c.sides, "left", c.element, <span>text</span>);
  }

  it.each([
    ["an input", <input key="" id="inner" />],
    ["a search input", <input key="" id="inner" type="search" />],
    ["a textarea", <textarea key="" id="inner" />],
    ["a frame", <iframe key="" id="inner" title="frame" />],
    ["an editable element", <div key="" id="inner" contentEditable />],
    [
      "what is inside an editable element",
      <div key="" contentEditable>
        <button id="inner" type="button" />
      </div>,
    ],
  ])("stays in %s inside a target of the page", async (_name, field) => {
    await leftWith(field);
    expect(document.activeElement).toBe(byId("inner"));
  });

  it.each([
    ["a button", <button key="" id="inner" type="button" />],
    ["a checkbox", <input key="" id="inner" type="checkbox" />],
    [
      "what is kept from editing",
      <div key="" contentEditable>
        <span contentEditable={false}>
          <button id="inner" type="button" />
        </span>
      </div>,
    ],
  ])("goes back to the menu from %s inside a target of the page", async (_name, element) => {
    await leftWith(element);
    expect(focused()).toBe("tab-1");
  });

  // An element to draw, with the one named two shadow roots below it.
  function inShadow(name: string) {
    const host = document.createElement("div");
    const inner = host.attachShadow({ mode: "open" }).appendChild(document.createElement(name));
    return {
      inner,
      held: <div ref={(at) => void at?.attachShadow({ mode: "open" }).append(host)} />,
    };
  }

  it.each(["input", "iframe"])("stays in an %s inside open shadow roots", async (name) => {
    const { inner, held } = inShadow(name);
    await leftWith(held, () => inner);
    expect((inner.getRootNode() as ShadowRoot).activeElement).toBe(inner);
  });

  it("goes back to the menu from a button inside open shadow roots", async () => {
    const { inner, held } = inShadow("button");
    await leftWith(held, () => inner);
    expect(focused()).toBe("tab-1");
  });

  it("stays in a frame outside any target", async () => {
    const frame = document.body.appendChild(document.createElement("iframe"));
    await leftWith(null, () => frame);
    expect(document.activeElement).toBe(frame);
  });
});

describe("the focus somewhere else", () => {
  it.each(over)("stays in %s as the area changes or goes", async (_name, open) => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    open(c.tree);
    const taken = ["tab-0", "tab-1"].map((tab) => vi.spyOn(byId(tab), "focus"));
    expect(c.sides.back()).toBe(false);
    await draw(c.sides, "left", c.element, <Target key="other" id="other" />);
    expect(byId("other")).not.toBeNull();
    c.tree.focused = byId("other");
    await act(async () => c.sides.draw("left", null));
    expect(byId("other")).toBeNull();
    for (const taking of taken) expect(taking).not.toHaveBeenCalled();
  });

  it.each(over)("is not told to be in an area under %s", async (_name, open) => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    expect(c.sides.enter("left")).toBe(true);
    open(c.tree);
    c.tree.refuses = true;
    expect(c.sides.enter("left")).toBe(false);
  });

  it.each(over)("stays in %s as the menu opens", async (_name, open) => {
    const c = await opened();
    open(c.tree);
    const taking = vi.spyOn(byId("tab-0"), "focus");
    await focusOn("card", c.tree);
    expect(taking).not.toHaveBeenCalled();
  });

  it.each(["of the same reader", "of another reader"])("stays in an area %s", async (of) => {
    const c = await opened();
    const element = document.body.appendChild(document.createElement("div"));
    const other = of === "of the same reader" ? c : await another(c);
    await draw(other.sides, "right", element, <Target id="other" />);
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await focusOn("other", c.tree);
    await draw(c.sides, "left", c.element, <Target key="new" id="new" />);
    expect(focused()).toBe("other");
    await act(async () => c.sides.draw("left", null));
    expect(focused()).toBe("other");
    expect(await press(LEFT)).toBe(true);
    expect(focused()).toBe(of === "of the same reader" ? "tab-1" : "tab-0");
  });
});

describe("an element that holds an area", () => {
  it("takes no other of another reader, whose end leaves it as it is", async () => {
    const c = await opened();
    const other = await another(c);
    await draw(other.sides, "left", c.element, <Target id="other" />);
    expect([byId("other"), other.sides.state("left")]).toEqual([null, "no-focus-target"]);
    await act(async () => other.sides.stop());
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await focusOn("card", c.tree);
    expect(c.sides.state("left")).toBe("ready");
    expect(c.element.dataset.quickAccessSide).toBe("left");
  });

  it("holds one side's, and goes from one to the other", async () => {
    const c = await opened("right");
    await draw(c.sides, "left", c.element);
    expect(["left", "right"].map((side) => c.sides.state(side as "left"))).toEqual([
      "no-focus-target",
      "ready",
    ]);
    await act(async () => c.sides.draw("right", null));
    expect(c.sides.state("left")).toBe("ready");
    await focusOn("tab-0", c.tree);
    await press(LEFT);
    await press(LEFT);
    expect(told).toHaveLength(1);
  });
});

describe("what an area is not taken for", () => {
  it("keeps tabs of its own apart from the menu's", async () => {
    const c = await client();
    document.body.prepend(c.element);
    const tabs = (
      <div data-react-nav-root="">
        <Target id="card" role="tab" selected />
        <div role="tabpanel" />
      </div>
    );
    await draw(c.sides, "left", c.element, tabs);
    await open(true);
    await touch("card");
    await focusOn("card", c.tree);
    expect(c.sides.state("left")).toBe("ready");
    expect(await press(LEFT)).toBe(false);
    expect(await press(RIGHT)).toBe(true);
    expect(focused()).toBe("tab-0");
  });

  it("leaves a slider its directions", async () => {
    const c = await opened("right", { slider: true });
    await focusOn("row-0", c.tree);
    expect(await press(RIGHT)).toBe(false);
    expect(focused()).toBe("row-0");
  });
});

describe("what the areas tell", () => {
  type Told = [string, string];

  function hear(sides: QuickAccessSides) {
    const changes: Told[] = [];
    const stop = sides.subscribe(({ side, state }) => void changes.push([side, state]));
    return { changes, stop };
  }

  it("tells each state once, from the first drawing to the last", async () => {
    const c = await client();
    const { changes, stop } = hear(c.sides);
    await draw(c.sides, "left", c.element);
    await open(true);
    await focusOn("tab-1", c.tree);
    await draw(c.sides, "left", c.element);
    await open(false);
    await act(async () => c.sides.draw("left", null));
    expect(changes.filter(([, state]) => state !== "no-focus-target")).toEqual([
      ["left", "closed"],
      ["left", "ready"],
      ["left", "closed"],
      ["left", "off"],
    ]);
    stop();
    await draw(c.sides, "left", c.element);
    expect(changes.at(-1)).toEqual(["left", "off"]);
  });

  it("tells the root lost and found, and a content with no focus target", async () => {
    const c = await opened();
    const { changes } = hear(c.sides);
    await c.render(null);
    expect(changes).toEqual([["left", "not-found"]]);
    await c.render({});
    expect(changes.at(-1)).toEqual(["left", "ready"]);
    await draw(c.sides, "left", c.element, <span>text</span>);
    expect(changes.at(-1)).toEqual(["left", "no-focus-target"]);
    await draw(c.sides, "left", c.element);
    expect(changes.at(-1)).toEqual(["left", "ready"]);
  });

  it("tells targets the area's content takes away and brings by itself", async () => {
    const c = await client();
    let show = (_on: boolean) => {};
    function Content() {
      const [isOn, setOn] = useState(true);
      show = setOn;
      return isOn ? box : null;
    }
    await draw(c.sides, "left", c.element, <Content />);
    await open(true);
    const { changes } = hear(c.sides);
    await act(async () => show(false));
    await act(async () => show(true));
    expect(changes).toEqual([
      ["left", "no-focus-target"],
      ["left", "ready"],
    ]);
  });

  it("tells a side asked for, with no area drawn, and enters it once drawn", async () => {
    const c = await client();
    const asks = vi.fn((side: "left" | "right") =>
      c.sides.draw(side, { element: c.element, node: box }),
    );
    const stop = c.sides.subscribeAsks(asks);
    c.sides.subscribe(({ side, state }) => void (state === "ready" && c.sides.enter(side)));
    await open(true);
    await focusOn("row-0", c.tree);
    expect(await press(RIGHT)).toBe(false);
    expect(asks.mock.calls.map(([side]) => side)).toEqual(["right"]);
    expect(focused()).toBe("card");
    await press(LEFT);
    expect(focused()).toBe("row-0");
    await press(RIGHT);
    expect([focused(), asks.mock.calls.length]).toEqual(["card", 1]);
    stop();
  });

  it.each(["before", "after"])(
    "tells no press the area of a reader that came %s used",
    async (on) => {
      const c = await client();
      const other = await another(c);
      const element = document.body.appendChild(document.createElement("div"));
      const asks = vi.fn();
      const ask = () => act(async () => void c.sides.subscribeAsks(asks));
      if (on === "after") await ask();
      await draw(other.sides, "right", element);
      if (on === "before") await ask();
      await open(true);
      await focusOn("row-0", c.tree);
      expect(await press(RIGHT)).toBe(true);
      expect([focused(), asks.mock.calls.length]).toEqual(["card", 0]);
      await press(LEFT);
      await act(async () => other.sides.stop());
      await press(RIGHT);
      expect(asks.mock.calls).toEqual([["right"]]);
    },
  );

  it("tells the root not found of a side with no area, only while asks are heard", async () => {
    const c = await client({ navigated: false });
    const { changes } = hear(c.sides);
    const stop = c.sides.subscribeAsks(() => {});
    await act(async () => {});
    expect(c.sides.state("right")).toBe("off");
    await open(true);
    expect(c.sides.state("right")).toBe("not-found");
    await c.render(null);
    await c.render({});
    expect(c.sides.state("right")).toBe("off");
    expect(changes.filter(([side]) => side === "right")).toEqual([
      ["right", "not-found"],
      ["right", "off"],
    ]);
    await c.render(null);
    await act(async () => stop());
    expect(c.sides.state("right")).toBe("off");
  });

  it("tells the menu's window not found with the menu closed", async () => {
    const c = await client();
    c.places.quickAccess = null;
    const { changes } = hear(c.sides);
    c.sides.subscribeAsks(() => {});
    await act(async () => {});
    expect(changes).toEqual([
      ["left", "not-found"],
      ["right", "not-found"],
    ]);
  });

  it("tells no press that closed the menu", async () => {
    const c = await client();
    const asks = vi.fn();
    c.sides.subscribeAsks(asks);
    await open(true);
    await focusOn("row-0", c.tree);
    const close = () => void (hidden = true);
    document.body.addEventListener("vgp_ondirection", close);
    await press(RIGHT);
    document.body.removeEventListener("vgp_ondirection", close);
    expect(asks).not.toHaveBeenCalled();
  });

  it("forgets what was asked for when the menu closes before it is drawn", async () => {
    const c = await client();
    let isAsked = false;
    c.sides.subscribeAsks((side) => {
      isAsked = true;
      c.sides.draw(side, { element: c.element, node: box });
    });
    c.sides.subscribe(({ side, state }) => {
      if (state === "ready" && isAsked) c.sides.enter(side);
      isAsked &&= state === "no-focus-target";
    });
    await open(true);
    await focusOn("row-0", c.tree);
    await act(async () => {
      document.activeElement?.dispatchEvent(pressOf(RIGHT));
      await Promise.resolve();
      hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(isAsked).toBe(false);
    await open(true);
    expect([c.sides.state("right"), focused()]).toEqual(["ready", "row-0"]);
  });

  it("tells nobody else once a listener stopped the areas", async () => {
    const c = await opened();
    const right = document.body.appendChild(document.createElement("div"));
    await draw(c.sides, "right", right);
    const told: unknown[] = [];
    c.sides.subscribe((change) => {
      told.push(change);
      c.sides.stop();
    });
    c.sides.subscribe((change) => void told.push(change));
    await open(false);
    expect(told).toEqual([{ side: "left", state: "closed" }]);
  });

  it("tells the element taken out of the page and put back", async () => {
    const c = await opened();
    const { changes } = hear(c.sides);
    const holder = document.createElement("div");
    await act(async () => c.element.remove());
    await act(async () => holder.append(c.element));
    await act(async () => document.body.append(holder));
    await act(async () => holder.remove());
    expect(changes).toEqual([
      ["left", "no-focus-target"],
      ["left", "ready"],
      ["left", "no-focus-target"],
    ]);
  });

  it.each([
    ["used by the menu", { row: () => true }, false],
    ["on a slider", { slider: true }, false],
    ["held down", {}, true],
  ] as const)("tells no press %s", async (_name, options, isHeld) => {
    const c = await client(options);
    const asks = vi.fn();
    c.sides.subscribeAsks(asks);
    await open(true);
    await focusOn("row-0", c.tree);
    await press(RIGHT, isHeld);
    await press(LEFT);
    expect(asks).not.toHaveBeenCalled();
  });

  it("hears nothing once the last listener left, and tells nothing once stopped", async () => {
    const c = await client();
    const asks = vi.fn();
    const stop = c.sides.subscribeAsks(asks);
    await open(true);
    await focusOn("tab-0", c.tree);
    await act(async () => stop());
    await press(LEFT);
    c.sides.subscribeAsks(asks);
    const { changes } = hear(c.sides);
    await draw(c.sides, "right", c.element);
    changes.length = 0;
    await act(async () => c.sides.stop());
    c.sides.subscribeAsks(asks);
    await press(LEFT);
    expect([asks.mock.calls.length, changes, hear(c.sides).changes]).toEqual([0, [], []]);
    expect(c.listeners.size).toBe(0);
  });

  it("goes back from a target the focus moved to right after it entered", async () => {
    const c = await opened("right");
    const two = (
      <Target>
        <Target id="one" />
        <Target id="two" />
      </Target>
    );
    await draw(c.sides, "right", c.element, two);
    await focusOn("row-0", c.tree);
    await act(async () => {
      expect(c.sides.enter("right")).toBe(true);
      expect(createNativeFocus({ global: {} }).focus(byId("two")).ok).toBe(true);
    });
    expect(focused()).toBe("two");
    await press(LEFT);
    expect(focused()).toBe("row-0");
  });
});

describe("what the areas observe", () => {
  // The nodes each live observer is on.
  function observed() {
    const live = new Map<MutationObserver, globalThis.Node[]>();
    const { observe, disconnect } = MutationObserver.prototype;
    vi.spyOn(MutationObserver.prototype, "observe").mockImplementation(function (
      this: MutationObserver,
      node,
      options,
    ) {
      live.set(this, [...(live.get(this) ?? []), node]);
      observe.call(this, node, options);
    });
    vi.spyOn(MutationObserver.prototype, "disconnect").mockImplementation(function (
      this: MutationObserver,
    ) {
      live.delete(this);
      disconnect.call(this);
    });
    return () => Array.from(live.values());
  }

  it("is the menu, each area and what is around one with content", async () => {
    const live = observed();
    const c = await client();
    await draw(c.sides, "left", c.element);
    expect(live()).toEqual([]);
    await open(true);
    const own = [[document], [c.element], [c.element]];
    expect(live()).toEqual([...own, [document.body, document.documentElement, document]]);
    await act(async () => c.element.remove());
    expect(live()).toEqual([...own, [document]]);
    await open(false);
    expect(live()).toEqual([]);
  });

  it("is nothing around an area with no content, until it has some", async () => {
    const live = observed();
    const c = await client();
    const element = document.createElement("div");
    await draw(c.sides, "left", element, []);
    await open(true);
    const own = [[document], [element], [element]];
    expect(live()).toEqual(own);
    await draw(c.sides, "left", element);
    expect(live()).toEqual([...own, [document]]);
    await act(async () => document.body.append(element));
    expect(c.sides.state("left")).toBe("ready");
    await draw(c.sides, "left", element, []);
    expect(live()).toEqual(own);
  });

  it("is the menu alone for what is asked for, and nothing with nobody there", async () => {
    const live = observed();
    const c = await client();
    await open(true);
    expect(live()).toEqual([]);
    const stop = c.sides.subscribeAsks(() => {});
    await act(async () => {});
    expect(live()).toEqual([[document]]);
    await act(async () => stop());
    expect(live()).toEqual([]);
  });
});

describe("the life of an area beside the Quick Access", () => {
  it("takes the content away after the caller's own task", async () => {
    const c = await opened();
    await act(async () => {
      c.sides.draw("left", null);
      expect(byId("card")).not.toBeNull();
    });
    expect(byId("card")).toBeNull();
  });

  it("is closed until the menu was looked for", async () => {
    const c = await client();
    const place = c.places.quickAccess;
    c.places.quickAccess = null;
    c.sides.draw("left", { element: c.element, node: <Target id="card" /> });
    expect(c.sides.state("left")).toBe("closed");
    await act(async () => {});
    expect(c.sides.state("left")).toBe("not-found");
    c.places.quickAccess = place;
    await c.tell();
    expect(c.sides.state("left")).toBe("closed");
  });

  it("joins the open menu made anew by itself", async () => {
    const c = await opened();
    await c.render(null);
    expect(c.sides.state("left")).toBe("not-found");
    await c.render({});
    expect(c.sides.state("left")).toBe("ready");
    await focusOn("tab-0", c.tree);
    expect(await press(LEFT)).toBe(true);
    expect(focused()).toBe("card");
  });

  it("joins once a tab is selected with no element drawn", async () => {
    const c = await opened("left", { selected: 5 });
    expect(c.sides.state("left")).toBe("not-found");
    await act(async () => byId("tab-1").setAttribute("aria-selected", "true"));
    expect(c.sides.state("left")).toBe("ready");
  });

  it("draws nothing while the menu is closed and leaves the element in place", async () => {
    const c = await client();
    await draw(c.sides, "left", c.element);
    expect([byId("card"), c.sides.state("left")]).toEqual([null, "closed"]);
    await open(true);
    expect(byId("card")).not.toBeNull();
    await open(false);
    expect([byId("card"), c.sides.state("left")]).toEqual([null, "closed"]);
    expect(c.element.isConnected).toBe(true);
    await open(true);
    expect(c.sides.state("left")).toBe("ready");
  });

  it("closes with the focus in it and moves no focus", async () => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await open(false);
    expect(focused()).not.toBe("tab-1");
    expect(c.tree.m_Root?.m_rgChildren).toHaveLength(1);
  });

  it.each(["focusin", "class"])("opens in the menu after that, told by %s", async (by) => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await open(false);
    await open(true);
    const taking = vi.spyOn(byId("card"), "focus");
    if (by === "class") taking.mockImplementation(() => {});
    await focusOn("card", c.tree);
    await act(async () => byId("card").classList.add("gpfocus"));
    expect(focused()).toBe("tab-1");
    await focusOn("card", c.tree);
    await act(async () => byId("card").classList.toggle("gpfocus"));
    expect(c.tree.focused).toBe(byId("tab-1"));
  });

  it("opens in the menu when the client passes by an area it did not close in", async () => {
    const c = await opened();
    await focusOn("card", c.tree);
    expect(focused()).toBe("tab-0");
  });

  it("opens where the menu had the focus last when what had it is gone", async () => {
    const c = await opened("left", { selected: 1 });
    await focusOn("row-1", c.tree);
    await act(async () => void c.sides.enter("left"));
    await open(false);
    await c.render({});
    await open(true);
    await focusOn("card", c.tree);
    expect(focused()).toBe("tab-0");
  });

  it("leaves the focus in an area once the menu has been open a while", async () => {
    const c = await opened();
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 1_100);
    await focusOn("card", c.tree);
    expect(focused()).toBe("card");
  });

  it("opens in the area asked for", async () => {
    const c = await opened("right");
    await focusOn("row-0", c.tree);
    expect(c.sides.enter("left")).toBe(false);
    await act(async () => expect(c.sides.enter("right")).toBe(true));
    await focusOn("card", c.tree);
    expect([focused(), c.sides.enter("right")]).toEqual(["card", true]);
    await press(LEFT);
    expect(focused()).toBe("row-0");
  });

  it("stays in the area asked for after the client put it there", async () => {
    const c = await opened();
    await act(async () => {
      c.tree.focused = byId("card");
      byId("card").focus();
      expect(c.sides.enter("left")).toBe(true);
    });
    expect(focused()).toBe("card");
    await press(RIGHT);
    expect(focused()).toBe("tab-0");
  });

  it("opens in the area whose content asks for it", async () => {
    const c = await client();
    function Asking() {
      useEffect(() => void c.sides.enter("left"), []);
      return box;
    }
    await draw(c.sides, "left", c.element, <Asking />);
    await open(true);
    expect(focused()).toBe("card");
  });

  it("forgets where it closed from once it closes with the focus in the menu", async () => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await open(false);
    await open(true);
    await focusOn("tab-0", c.tree);
    await open(false);
    await open(true);
    await focusOn("card", c.tree);
    expect(focused()).toBe("tab-0");
  });

  it("opens in the menu with a button still held", async () => {
    const c = await opened();
    byId("card").dispatchEvent(
      new CustomEvent("vgp_onbuttondown", {
        bubbles: true,
        detail: { button: LEFT, is_repeat: true },
      }),
    );
    await focusOn("card", c.tree);
    expect(focused()).toBe("tab-0");
  });

  it.each(["press", "touch"])("leaves the focus in an area after a %s", async (by) => {
    const c = await opened("left", { row: () => true });
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await open(false);
    await open(true);
    if (by === "press") {
      await focusOn("row-0", c.tree);
      await press(RIGHT);
    } else await touch("card");
    await focusOn("card", c.tree);
    expect(focused()).toBe("card");
  });

  it("leaves the focus the client gave the page as the menu closes", async () => {
    const c = await opened();
    const page = document.body.appendChild(document.createElement("button"));
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await act(async () => {
      c.tree.focused = undefined;
      page.focus();
      c.sides.draw("left", null);
    });
    expect(document.activeElement).toBe(page);
  });

  it.each(["focusin", "class"])("takes the area from a closing menu, told by %s", async (by) => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    over[0]?.[1](c.tree);
    const taking = vi.spyOn(byId("tab-1"), "focus");
    const card = byId("card");
    if (by === "class") vi.spyOn(card, "focus").mockImplementation(() => {});
    await focusOn("card", c.tree);
    await act(async () => card.classList.add("gpfocus"));
    expect([byId("card"), c.sides.state("left")]).toEqual([null, "closed"]);
    expect(taking).not.toHaveBeenCalled();
    c.tree.Activate();
    await focusOn("tab-0", c.tree);
    expect(c.sides.state("left")).toBe("ready");
  });

  // The areas left as the menu was closing, and it stayed open with the focus where it was.
  async function folded() {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    over[0]?.[1](c.tree);
    vi.spyOn(byId("card"), "focus").mockImplementation(() => {});
    await focusOn("card", c.tree);
    await act(async () => byId("card").classList.add("gpfocus"));
    expect([byId("card"), focused()]).toEqual([null, "tab-1"]);
    c.tree.focused = byId("tab-1");
    c.tree.Activate();
    return c;
  }

  it("brings the area back at the first press in a menu that stayed open", async () => {
    const c = await folded();
    await press(LEFT);
    expect(c.sides.state("left")).toBe("ready");
    expect(focused()).toBe("tab-1");
    await press(LEFT);
    expect(focused()).toBe("card");
  });

  it("brings the area back when asked for in a menu that stayed open", async () => {
    const c = await folded();
    await act(async () => expect(c.sides.enter("left")).toBe(false));
    expect(c.sides.state("left")).toBe("ready");
    await act(async () => expect(c.sides.enter("left")).toBe(true));
    aMomentLater();
    await press(B);
    expect(focused()).toBe("tab-1");
  });

  it("keeps an area touched with another navigation active", async () => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    over[0]?.[1](c.tree);
    await touch("card");
    await focusOn("card", c.tree);
    expect([focused(), c.sides.state("left")]).toEqual(["card", "ready"]);
  });

  it("forgets a touch at the next press in the menu", async () => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    await touch("card");
    await press(RIGHT);
    over[0]?.[1](c.tree);
    await focusOn("card", c.tree);
    expect([byId("card"), c.sides.state("left")]).toEqual([null, "closed"]);
  });

  it("goes back to where the menu had the focus as the area was asked for", async () => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    await open(false);
    await open(true);
    await focusOn("row-0", c.tree);
    await act(async () => void c.sides.enter("left"));
    aMomentLater();
    await press(B);
    expect(focused()).toBe("row-0");
  });

  it("keeps an area in use until the menu is closed", async () => {
    const c = await opened();
    await focusOn("tab-1", c.tree);
    await press(LEFT);
    over[0]?.[1](c.tree);
    await act(async () => byId("card").dispatchEvent(new FocusEvent("focusin", { bubbles: true })));
    expect(c.sides.state("left")).toBe("ready");
  });

  it("hears no press in the closed menu", async () => {
    await opened();
    const root = document.querySelector("[data-react-nav-root]") as Element;
    const [added, removed] = [new Map<string, number>(), new Map<string, number>()];
    const count = (of: Map<string, number>) => (name: string) =>
      void of.set(name, (of.get(name) ?? 0) + 1);
    vi.spyOn(root, "addEventListener").mockImplementation(count(added));
    vi.spyOn(root, "removeEventListener").mockImplementation(count(removed));
    await open(false);
    expect([...removed.keys()].sort()).toEqual([
      "focusin",
      "vgp_onbuttondown",
      "vgp_ondirection",
      "vgp_onfocus",
    ]);
    await open(true);
    await open(false);
    expect([...added.values()]).toEqual([1, 1, 1, 1]);
  });

  it("changes nothing in a menu whose root it does not find", async () => {
    const c = await opened("left", { navigated: false });
    expect(quickAccessMenuRootOf(document)).toBeNull();
    expect([byId("card"), c.sides.state("left")]).toEqual([null, "not-found"]);
    await focusOn("tab-0", c.tree);
    expect(await press(LEFT)).toBe(false);
  });

  it("changes nothing in a menu whose tree treats no press", async () => {
    const c = await client();
    Object.assign(c.tree, { OnRootButtonDown: undefined });
    await draw(c.sides, "left", c.element);
    await open(true);
    expect([byId("card"), c.sides.state("left")]).toEqual([null, "not-found"]);
  });

  it("joins a menu that draws its first tab after it opens", async () => {
    const c = await client();
    await c.render(null);
    await draw(c.sides, "left", c.element);
    await open(true);
    expect(c.sides.state("left")).toBe("not-found");
    await c.render({});
    expect(c.sides.state("left")).toBe("ready");
  });

  it("asks for a read when the open menu's place is gone, and joins once it is back", async () => {
    const c = await opened();
    await open(false);
    const place = c.places.quickAccess;
    c.places.quickAccess = null;
    c.places.read.mockClear();
    await open(true);
    expect(c.places.read).toHaveBeenCalledTimes(1);
    expect(c.sides.state("left")).toBe("not-found");
    c.places.quickAccess = place;
    await c.tell();
    expect(c.sides.state("left")).toBe("ready");
  });

  it("reads nothing before the first area and leaves nothing once stopped", async () => {
    const c = await client();
    expect([c.places.read.mock.calls.length, c.listeners.size]).toEqual([0, 0]);
    c.sides.stop();
    expect([c.places.read.mock.calls.length, c.listeners.size]).toEqual([0, 0]);
    const other = await opened();
    await act(async () => other.sides.stop());
    expect([byId("card"), other.listeners.size]).toEqual([null, 0]);
    await draw(other.sides, "left", other.element);
    expect(other.sides.state("left")).toBe("off");
  });
});

describe("the ring of what has the focus in an area", () => {
  const two = (
    <Target>
      <Target id="card" />
      <Target id="other" />
    </Target>
  );
  const ringed = () => Array.from(document.querySelectorAll(".gpfocus"), ({ id }) => id);
  const tellFocus = (id: string, name = "vgp_onfocus") =>
    act(async () => void byId(id).dispatchEvent(new CustomEvent(name, { bubbles: true })));
  const tellBlur = (id: string) => tellFocus(id, "vgp_onblur");

  // The menu opened again on the area's own target, which its content asked for.
  async function reopened() {
    const c = await opened();
    await draw(c.sides, "left", c.element, two);
    await act(async () => void c.sides.enter("left"));
    await open(false);
    await open(true);
    await act(async () => void c.sides.enter("left"));
    await tellFocus("card");
    return c;
  }

  it("shows on the target told of the focus with no class from the client", async () => {
    const c = await reopened();
    expect([ringed(), focused()]).toEqual([["card"], "card"]);
    expect(c.sides.state("left")).toBe("ready");
  });

  it.each(["blur first", "focus first"])(
    "goes with the focus to another target, %s",
    async (by) => {
      await reopened();
      if (by === "blur first") await tellBlur("card");
      await tellFocus("other");
      if (by === "focus first") await tellBlur("card");
      expect(ringed()).toEqual(["other"]);
    },
  );

  it("goes as the focus leaves the area", async () => {
    await reopened();
    await tellBlur("card");
    expect(ringed()).toEqual([]);
  });

  it("goes as the menu is told of the focus", async () => {
    await reopened();
    await tellFocus("tab-0");
    expect(ringed()).toEqual([]);
  });

  it("goes to the other area with the focus", async () => {
    const c = await reopened();
    const panel = document.body.appendChild(document.createElement("div"));
    await draw(c.sides, "right", panel, <Target id="far" />);
    await tellFocus("far");
    expect(ringed()).toEqual(["far"]);
  });

  it.each(["closes", "stops", "leaves"])(
    "goes, with what hears it, once the area %s",
    async (by) => {
      const c = await reopened();
      const card = byId("card");
      const left = vi.spyOn(c.element, "removeEventListener");
      if (by === "closes") await open(false);
      else await act(async () => (by === "stops" ? c.sides.stop() : c.sides.draw("left", null)));
      expect(card.classList.contains("gpfocus")).toBe(false);
      expect(left.mock.calls.map(([name]) => name)).toEqual(
        expect.arrayContaining(["vgp_onfocus", "vgp_onblur"]),
      );
      c.element.append(card);
      await tellFocus("card");
      expect(ringed()).toEqual([]);
    },
  );

  it("is the client's again once the client writes its own", async () => {
    await reopened();
    const card = byId("card");
    await act(async () => void card.setAttribute("class", "gpfocus mine"));
    await act(async () => void card.setAttribute("class", ""));
    expect(ringed()).toEqual([]);
    await act(async () => void card.setAttribute("class", "gpfocus mine"));
    await tellFocus("other");
    expect(ringed()).toEqual(["other"]);
  });

  it("leaves a target the client already put the class on", async () => {
    await reopened();
    await tellBlur("card");
    byId("other").className = "gpfocus mine";
    await tellFocus("other");
    await tellBlur("other");
    expect(byId("other").className).toBe("gpfocus mine");
  });

  it("does not come back when the client takes it off alone", async () => {
    await reopened();
    await act(async () => byId("card").classList.remove("gpfocus"));
    expect(ringed()).toEqual([]);
  });

  it("stays as the target's other classes are drawn anew", async () => {
    await reopened();
    for (const name of ["on", "", "off"]) {
      await act(async () => void byId("card").setAttribute("class", name));
      expect(ringed()).toEqual(["card"]);
    }
    await tellBlur("card");
    expect(byId("card").className).toBe("off");
  });

  it("does not show under a dialog, and comes back with the menu", async () => {
    const c = await reopened();
    over[0]?.[1](c.tree);
    await draw(c.sides, "left", c.element, two);
    expect(ringed()).toEqual([]);
    c.tree.Activate();
    await draw(c.sides, "left", c.element, two);
    expect(ringed()).toEqual(["card"]);
  });

  it("does not show on the target a closing menu hands the focus to", async () => {
    const c = await opened();
    over[0]?.[1](c.tree);
    await tellFocus("card");
    expect(ringed()).toEqual([]);
  });

  it("goes with the focus to another program's area, told of nothing else", async () => {
    await reopened();
    const foreign = document.body.appendChild(document.createElement("div"));
    foreign.id = "foreign";
    await tellFocus("foreign");
    expect(ringed()).toEqual([]);
  });

  it("shows where the focus stays when the menu turns it down", async () => {
    const c = await opened();
    c.tree.refuses = true;
    c.tree.focused = byId("card");
    await tellFocus("card");
    expect([ringed(), c.tree.focused]).toEqual([["card"], byId("card")]);
  });

  it("still hears a class of the client's put just before it", async () => {
    const c = await opened();
    await act(async () => {
      c.tree.focused = byId("card");
      byId("card").classList.add("other");
      byId("card").dispatchEvent(new CustomEvent("vgp_onfocus"));
    });
    expect(c.tree.focused).toBe(byId("tab-0"));
  });
});

describe("the focus the client gives an area as the menu opens", () => {
  const A = 1;
  const ORIGINS = [
    ["left", "tab-1", LEFT, "tab-1"],
    ["right", "row-0", RIGHT, "tab-0"],
  ] as const;
  const ringed = () => document.querySelectorAll(".gpfocus").length;

  // The client tells the target alone; with `isLate` it ends its own move after that.
  function give(tree: Tree, isLate = false) {
    const card = byId("card");
    tree.focused = card;
    card.dispatchEvent(new CustomEvent("vgp_onfocus", { bubbles: true }));
    if (isLate) tree.focused = card;
  }

  // A press the client sends to what its navigation has the focus on.
  const sendA = (to: Element | undefined) => act(async () => void to?.dispatchEvent(pressOf(A)));

  function heardIn(id: string) {
    const heard = vi.fn();
    byId(id).addEventListener("vgp_onbuttondown", heard);
    return heard;
  }

  // Closed with the focus in the area, and opened with it on nothing.
  async function again(side: "left" | "right", from: string, way: number) {
    const c = await opened(side);
    await focusOn(from, c.tree);
    await press(way);
    expect(focused()).toBe("card");
    await open(false);
    c.tree.focused = undefined;
    await open(true);
    return c;
  }

  it.each(ORIGINS)("is a tab's before the %s one is given it", async (side, from, way, tab) => {
    const c = await again(side, from, way);
    const heard = heardIn("card");
    await sendA(c.tree.focused);
    expect([c.tree.focused?.id, heard.mock.calls.length]).toEqual([tab, 0]);
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual([tab, 0]);
  });

  it.each(ORIGINS)("goes from the %s one to a tab at once", async (side, from, way, tab) => {
    const c = await again(side, from, way);
    const heard = heardIn("card");
    await act(async () => {
      give(c.tree);
      expect([c.tree.focused?.id, ringed()]).toEqual([tab, 0]);
    });
    await sendA(c.tree.focused);
    expect([c.tree.focused?.id, ringed(), heard.mock.calls.length]).toEqual([tab, 0, 0]);
  });

  it.each(ORIGINS)("goes from the %s one when it ends there late", async (side, from, way, tab) => {
    const c = await again(side, from, way);
    await act(async () => give(c.tree, true));
    expect([c.tree.focused?.id, ringed()]).toEqual([tab, 0]);
  });

  it.each(ORIGINS)("has no activation reach the %s one", async (side, from, way, tab) => {
    const c = await again(side, from, way);
    const [heard, treated] = [heardIn("card"), vi.spyOn(c.tree, "OnRootButtonDown")];
    c.tree.focused = byId("card");
    await sendA(byId("card"));
    expect([heard.mock.calls.length, treated.mock.calls.length]).toEqual([0, 0]);
    expect(c.tree.focused?.id).toBe(tab);
  });

  it.each(ORIGINS)("goes back to the %s one by the way there", async (side, from, way) => {
    const c = await again(side, from, way);
    await act(async () => give(c.tree));
    await focusOn(from, c.tree);
    await press(way);
    const heard = heardIn("card");
    await sendA(c.tree.focused);
    expect([c.tree.focused?.id, ringed(), heard.mock.calls.length]).toEqual(["card", 1, 1]);
  });

  it.each(ORIGINS)("stays in the %s one once entered, and goes back", async (side, from, way) => {
    const c = await again(side, from, way);
    await act(async () => {
      give(c.tree);
      expect(c.sides.enter(side)).toBe(true);
    });
    aMomentLater();
    const heard = heardIn("card");
    await sendA(c.tree.focused);
    expect([c.tree.focused?.id, ringed(), heard.mock.calls.length]).toEqual(["card", 1, 1]);
    await act(async () => void c.sides.back());
    expect(focused()).toBe(from);
  });

  it("moves nowhere with another navigation active", async () => {
    const c = await opened();
    over[0]?.[1](c.tree);
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["card", 0]);
  });

  it("leaves the menu's own focus when it closed from the menu", async () => {
    const c = await opened();
    await focusOn("row-0", c.tree);
    await open(false);
    await open(true);
    expect(c.tree.focused?.id).toBe("row-0");
  });

  it("stays once the menu has been open a while", async () => {
    const c = await opened();
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 1_100);
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["card", 1]);
  });

  it("goes to the tab each time the client ends late", async () => {
    const c = await again("left", "tab-1", LEFT);
    for (const _ of [1, 2, 3]) {
      await act(async () => give(c.tree, true));
      expect([c.tree.focused?.id, ringed()]).toEqual(["tab-1", 0]);
    }
  });

  it("stops going to the tab when the client puts it back every time", async () => {
    const c = await again("left", "tab-1", LEFT);
    const taking = vi.spyOn(byId("tab-1"), "focus");
    byId("tab-1").addEventListener("vgp_onfocus", () => queueMicrotask(() => give(c.tree)));
    await act(async () => give(c.tree));
    expect(taking.mock.calls.length).toBeLessThan(10);
    const heard = heardIn("card");
    await sendA(byId("card"));
    expect([c.tree.focused?.id, heard.mock.calls.length]).toEqual(["card", 0]);
  });

  // The area is taken away with the menu closed, which opens then with none.
  async function without() {
    const c = await again("left", "tab-1", LEFT);
    await open(false);
    await open(true);
    await act(async () => void c.sides.enter("left"));
    await open(false);
    await act(async () => c.sides.draw("left", null));
    await open(true);
    return c;
  }

  it.each(["a row", "a text field"])("leaves %s of a menu open for long", async (what) => {
    const c = await without();
    const row = byId("row-0");
    const field = row.appendChild(document.createElement("input"));
    await focusOn("row-0", c.tree);
    if (what === "a text field") field.focus();
    const active = document.activeElement;
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 30_000);
    await draw(c.sides, "left", c.element);
    expect(c.sides.state("left")).toBe("ready");
    expect([c.tree.focused, document.activeElement]).toEqual([row, active]);
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["card", 1]);
  });

  it("goes to a tab again at the next opening", async () => {
    const c = await without();
    await draw(c.sides, "left", c.element);
    await open(false);
    await open(true);
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["tab-0", 0]);
  });

  it("goes to a tab in a menu the client made anew as it opened", async () => {
    const c = await again("left", "tab-1", LEFT);
    await open(false);
    const { quickAccess } = c.places;
    c.places.quickAccess = null;
    await open(true);
    c.places.quickAccess = quickAccess;
    await c.tell();
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["tab-0", 0]);
  });

  // The area is taken away as the menu closes and drawn again some time after it opens.
  async function drawnAfter(ms: number) {
    const c = await again("left", "tab-1", LEFT);
    await act(async () => void c.sides.enter("left"));
    await open(false);
    await act(async () => c.sides.draw("left", null));
    c.tree.focused = undefined;
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    await open(true);
    clock.mockReturnValue(now + ms);
    await draw(c.sides, "left", c.element);
    return c;
  }

  it.each([0, 5, 20, 100, 800])("goes to a tab with the area drawn %i ms later", async (ms) => {
    const c = await drawnAfter(ms);
    expect(c.tree.focused?.id).toBe("tab-1");
    const heard = heardIn("card");
    await sendA(byId("card"));
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed(), heard.mock.calls.length]).toEqual(["tab-1", 0, 0]);
  });

  it("is left alone with the area drawn once the second is over", async () => {
    const c = await drawnAfter(1_100);
    expect(c.tree.focused).toBeUndefined();
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["card", 1]);
  });

  it("stays in the menu once somebody went there before the area was drawn", async () => {
    const c = await again("left", "tab-1", LEFT);
    await act(async () => void c.sides.enter("left"));
    await open(false);
    await act(async () => c.sides.draw("left", null));
    await open(true);
    await focusOn("row-0", c.tree);
    await draw(c.sides, "left", c.element);
    expect(c.tree.focused?.id).toBe("row-0");
  });

  it("stays in another reader's area entered before the area was drawn", async () => {
    const c = await again("left", "tab-1", LEFT);
    await act(async () => void c.sides.enter("left"));
    const { sides } = await another(c);
    const panel = document.body.appendChild(document.createElement("div"));
    await draw(sides, "right", panel, <Target id="far" />);
    await open(false);
    await act(async () => c.sides.draw("left", null));
    c.tree.focused = undefined;
    await open(true);
    await act(async () => expect(sides.enter("right")).toBe(true));
    await draw(c.sides, "left", c.element);
    expect([c.sides.state("left"), focused()]).toEqual(["ready", "far"]);
  });

  it("goes to a tab with the area drawn by whoever hears the menu open first", async () => {
    const shown = vi.fn();
    const first = () => void shown();
    document.addEventListener("visibilitychange", first);
    const c = await again("left", "tab-1", LEFT);
    await act(async () => void c.sides.enter("left"));
    await open(false);
    await act(async () => c.sides.draw("left", null));
    shown.mockImplementation(() => c.sides.draw("left", { element: c.element, node: box }));
    await open(true);
    document.removeEventListener("visibilitychange", first);
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["tab-1", 0]);
  });

  it("goes to a tab at the first opening after an empty area drawn before it", async () => {
    const c = await client();
    await draw(c.sides, "left", c.element, "");
    await open(true);
    await draw(c.sides, "left", c.element);
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["tab-0", 0]);
  });

  // The client made the menu's window anew with no area drawn, and it is found open.
  async function foundOpen() {
    const c = await client();
    const old = document.implementation.createHTMLDocument();
    c.places.quickAccess = { panelDocument: () => old };
    await draw(c.sides, "left", c.element);
    await act(async () => c.sides.draw("left", null));
    await open(true);
    c.places.quickAccess = { panelDocument: () => document };
    return c;
  }

  it.each(["made", "shown"])("goes to a tab in a window just %s anew", async (by) => {
    if (by === "made") vi.spyOn(window.performance, "now").mockReturnValue(50);
    else {
      const { performance } = window;
      const shown = [{ startTime: 59_950 }] as PerformanceEntry[];
      vi.spyOn(performance, "now").mockReturnValue(60_000);
      performance.getEntriesByType = () => shown;
    }
    const c = await foundOpen();
    await draw(c.sides, "left", c.element);
    Reflect.deleteProperty(window.performance, "getEntriesByType");
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["tab-0", 0]);
  });

  it("is left alone, with the area drawn, in a window that fails to tell since when", async () => {
    window.performance.getEntriesByType = () => {
      throw new Error("no entries");
    };
    const c = await foundOpen();
    await draw(c.sides, "left", c.element);
    Reflect.deleteProperty(window.performance, "getEntriesByType");
    expect(c.sides.state("left")).toBe("ready");
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["card", 1]);
  });

  it("is left alone in a window made anew and open for long", async () => {
    const c = await foundOpen();
    await draw(c.sides, "left", c.element);
    await act(async () => give(c.tree));
    expect([c.tree.focused?.id, ringed()]).toEqual(["card", 1]);
  });

  it("is heard for, with no area drawn, until the areas stop", async () => {
    const [added, removed] = [
      vi.spyOn(document, "addEventListener"),
      vi.spyOn(document, "removeEventListener"),
    ];
    const ofPage = (spy: typeof added | typeof removed) =>
      spy.mock.calls.filter(([name]) => name === "visibilitychange").length;
    const c = await opened();
    await act(async () => c.sides.draw("left", null));
    await open(false);
    await open(true);
    expect([ofPage(added), ofPage(removed)]).toEqual([1, 0]);
    await act(async () => c.sides.stop());
    expect([ofPage(added), ofPage(removed)]).toEqual([1, 1]);
  });
});

describe("an A or a B nobody pressed as the menu opens", () => {
  const A = 1;

  // Opened again some time ago; `heard` is told of each press that reaches the menu.
  async function openFor(ms: number) {
    const c = await opened();
    await focusOn("tab-0", c.tree);
    await open(false);
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    await open(true);
    clock.mockReturnValue(now + ms);
    const heard = vi.fn();
    byId("menu").addEventListener("vgp_onbuttondown", heard);
    return { ...c, heard };
  }

  it("leaves the menu open, and the next one closes it", async () => {
    const { heard } = await openFor(50);
    await press(B);
    await press(B, true);
    expect([heard.mock.calls.length, told.length]).toEqual([0, 0]);
    await press(B);
    expect([heard.mock.calls.length, told.map(({ type }) => type)]).toEqual([1, ["vgp_oncancel"]]);
  });

  it("is its user's a moment later", async () => {
    const { heard } = await openFor(200);
    await press(B);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("is its user's once they moved in the menu", async () => {
    const { heard } = await openFor(50);
    await press(RIGHT);
    await press(B);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("is used up with no area drawn, one of each", async () => {
    const c = await openFor(50);
    await act(async () => c.sides.draw("left", null));
    await press(A);
    await press(B);
    expect(c.heard).not.toHaveBeenCalled();
    await press(A);
    await press(B);
    expect(c.heard).toHaveBeenCalledTimes(2);
  });

  it.each(["tab-0", "row-0"])("leaves the focus on %s, and the next A counts", async (id) => {
    const c = await openFor(50);
    await focusOn(id, c.tree);
    await press(A);
    await press(A, true);
    expect([focused(), c.heard.mock.calls.length]).toEqual([id, 0]);
    await press(A);
    expect(c.heard).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a moment later", 200, false],
    ["once its user moved", 50, true],
  ])("leaves the first A %s", async (_, ms, hasMoved) => {
    const c = await openFor(ms);
    if (hasMoved) await press(RIGHT);
    c.heard.mockClear();
    await press(A);
    expect(c.heard).toHaveBeenCalledTimes(1);
  });

  it("is one A at most, in the menu and in an area", async () => {
    const c = await openFor(50);
    await press(A);
    c.tree.refuses = true;
    const card = byId("card");
    const heard = vi.fn();
    card.addEventListener("vgp_onbuttondown", heard);
    await act(async () => void card.dispatchEvent(pressOf(A)));
    expect([c.heard.mock.calls.length, heard.mock.calls.length]).toEqual([0, 1]);
  });

  it("leaves the first A in an area entered at once", async () => {
    await openFor(50);
    await press(LEFT);
    const heard = vi.fn();
    byId("card").addEventListener("vgp_onbuttondown", heard);
    await press(A);
    expect([focused(), heard.mock.calls.length]).toEqual(["card", 1]);
  });

  it("is its user's once they moved in a menu with no area drawn", async () => {
    const c = await openFor(50);
    await act(async () => c.sides.draw("left", null));
    await press(RIGHT, true);
    await press(RIGHT);
    await press(B);
    expect(c.heard).toHaveBeenCalledTimes(3);
  });

  it("is used up at each opening, and by nobody once the areas stop", async () => {
    const c = await openFor(50);
    await press(B);
    await open(false);
    await open(true);
    await press(B);
    expect(c.heard).not.toHaveBeenCalled();
    await open(false);
    await open(true);
    await act(async () => c.sides.stop());
    await press(B);
    expect(c.heard).toHaveBeenCalledTimes(1);
  });

  // The area's content takes the focus as it is mounted, and `card` is told of what reaches it.
  async function enteredAtOnce(ms: number) {
    const c = await openFor(ms);
    await act(async () => expect(c.sides.enter("left")).toBe(true));
    const card = vi.fn();
    byId("card").addEventListener("vgp_onbuttondown", card);
    return { ...c, card };
  }

  it("leaves the focus in an area entered as the menu opens, and the next A counts", async () => {
    const { card } = await enteredAtOnce(50);
    await press(A);
    await press(A, true);
    expect([focused(), card.mock.calls.length]).toEqual(["card", 0]);
    await press(A);
    expect([focused(), card.mock.calls.length]).toEqual(["card", 1]);
  });

  it("leaves the focus in an area entered as the menu opens, and the next B counts", async () => {
    const { card } = await enteredAtOnce(50);
    await press(B);
    expect([focused(), card.mock.calls.length]).toEqual(["card", 0]);
    await press(B);
    expect([focused(), card.mock.calls.length]).toEqual(["tab-0", 1]);
  });

  it.each([
    ["A a moment later", 200, A, "card"],
    ["B a moment later", 200, B, "tab-0"],
    ["A once they touched it", 50, A, "card"],
    ["B once they touched it", 50, B, "tab-0"],
  ])("is its user's in an area entered as the menu opens: %s", async (_, ms, button, at) => {
    const { card } = await enteredAtOnce(ms);
    if (ms === 50) await touch("card");
    await press(button);
    expect([focused(), card.mock.calls.length]).toEqual([at, 1]);
  });

  it("is its user's once they moved in an area entered as the menu opens", async () => {
    const { card } = await enteredAtOnce(50);
    await press(DOWN);
    card.mockClear();
    await press(A);
    expect(card).toHaveBeenCalledTimes(1);
  });

  it("is used up in an area nobody entered, after one of its user's in the menu", async () => {
    const c = await openFor(200);
    await press(A);
    c.tree.refuses = true;
    const card = byId("card");
    const heard = vi.fn();
    card.addEventListener("vgp_onbuttondown", heard);
    await act(async () => void card.dispatchEvent(pressOf(A)));
    await act(async () => void card.dispatchEvent(pressOf(A)));
    expect([c.heard.mock.calls.length, heard.mock.calls.length]).toEqual([1, 1]);
  });
});
