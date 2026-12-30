// A stand-in for what the client mounts, built from the recorded shapes and nothing of the
// client's: the focus target, the members' rows as a build that runs ES modules draws them,
// the client's own rows around the generic ones, a plugin's root holding lookalikes, the Quick
// Access panel under its box, an open game menu, and a tree of plain records whose reads cost time.
import * as React from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { onTestFinished } from "vitest";
import type { CriteriaRecord, VerifiedBuild } from "../src/criteria";
import { MEMBER_RECORDS } from "../src/members";
import type { ClientScope } from "../src/scope";
import { rootContainersOf } from "../src/tree";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Props = Record<string, unknown>;
type Children = React.ReactNode;

const h = React.createElement;

export const BUILD = "1795048523";
export const USER_AGENT = `Mozilla/5.0 (X11; Linux x86_64; Valve Steam Client [Steam Deck]/default/${BUILD}) Chrome/126.0.6478.183`;

export const agentOf = (build: string | null) =>
  build === null
    ? "Mozilla/5.0 (X11; Linux x86_64) Chrome/126.0"
    : USER_AGENT.replace(BUILD, build);

// The focus target as the client draws it: its navigation node in a ref, given to a context
// provider, under which a component draws the element.
const NavigationNode = React.createContext<object | null>(null);

function FocusDraw(props: { role?: string; children?: Children }) {
  return h("div", { role: props.role }, props.children);
}

export function FocusTarget(props: { role?: string; children?: Children }) {
  const parent = React.useContext(NavigationNode);
  const node = React.useRef({ parent }).current;
  return h(
    NavigationNode.Provider,
    { value: node },
    h(FocusDraw, { role: props.role }, props.children),
  );
}

// Mounted as often as the focus target, drawing its element at once.
export function Plain(props: { children?: Children }) {
  return h("div", null, props.children);
}

export const repeated = (type: unknown, count: number, prefix: string): React.ReactElement[] =>
  Array.from({ length: count }, (_, i) => h(type as React.FC, { key: `${prefix}${i}` }));

// The class every tree of the client's has above its content.
export class Shell extends React.Component<{ children?: Children }> {
  render() {
    return this.props.children;
  }
}

export interface RowsOptions {
  // A relied prop the toggle row no longer passes on.
  readonly toggleDrops?: string;
  // The slider row draws something new at each render.
  readonly sliderUnstable?: boolean;
  // Told each time one of the members renders.
  readonly onRender?: () => void;
}

const without = (props: Props, name?: string): Props => {
  const { [name ?? ""]: _dropped, ...kept } = props;
  return kept;
};

export function clientRows(options: RowsOptions = {}) {
  // What the reader must never do: build a class or call a function it had no reason to run.
  const touched: string[] = [];
  let renders = 0;
  const rendered = () => options.onRender?.();

  const LabeledRow = (props: Props) => h("div", { "data-field": "" }, props.children as Children);

  class ToggleRow extends React.Component<Props> {
    toggle() {
      return undefined;
    }
    render() {
      rendered();
      return h(LabeledRow, without(this.props, options.toggleDrops));
    }
  }
  // One of the client's own toggles: a function given the row's props that draws it.
  const QuickToggle = (props: Props) => h(ToggleRow, props);

  // The slider itself: a class given the range, below the row.
  class Slider extends React.Component<Props> {
    render() {
      return h("div", { role: "slider" });
    }
  }
  const SliderRow = (props: Props) => {
    rendered();
    return h(
      LabeledRow,
      {
        label: props.label,
        description: props.description,
        icon: props.icon,
        disabled: props.disabled,
        ...(options.sliderUnstable ? { drawn: ++renders } : {}),
      },
      h(Slider, {
        min: props.min,
        max: props.max,
        step: props.step,
        value: props.value,
        onChange: props.onChange,
      }),
    );
  };
  // Two of the client's own rows: given the range too, they draw the generic row first.
  const BrightnessRow = (props: Props) => h(SliderRow, { ...props, label: "one" });
  const VolumeRow = (props: Props) => h(SliderRow, { ...props, label: "two" });

  class Picker extends React.Component<Props> {
    render() {
      return h("button", { role: "combobox" });
    }
  }
  // What a window tells the rows below it; the picker row complains when it reads none of it.
  const Window = React.createContext<Props>({});
  const PickerRow = (props: Props) => {
    rendered();
    if (React.useContext(Window).wide === undefined) touched.push("a picker row outside a window");
    return h(
      LabeledRow,
      { label: props.label, disabled: props.disabled },
      h(Picker, {
        rgOptions: [...(props.rgOptions as unknown[])],
        selectedOption: props.selectedOption,
        onChange: props.onChange,
      }),
    );
  };
  const LanguageRow = (props: Props) => h(PickerRow, props);

  const BaseButton = React.forwardRef<HTMLButtonElement, Props>((props, ref) =>
    h("button", { ...props, ref }),
  );
  const ActionButton = React.forwardRef<HTMLButtonElement, Props>((props, ref) => {
    rendered();
    return h(
      BaseButton,
      { onClick: props.onClick, disabled: props.disabled, ref },
      props.children as Children,
    );
  });
  const ButtonRow = React.forwardRef<HTMLButtonElement, Props>((props, ref) =>
    h(ActionButton, { onClick: props.onClick, ref }, props.children as Children),
  );

  const TextInput = React.forwardRef<HTMLInputElement, Props>((props, ref) => {
    rendered();
    return h("input", {
      value: props.value,
      placeholder: props.placeholder,
      className: `field ${String(props.className)}`,
      onChange: props.onChange,
      ref,
    });
  });

  const Tag = (props: { children?: Children }) => h("p", null, props.children);
  const RichText = (props: Props) => {
    rendered();
    const tagged = /^\[p\](.*)\[\/p\]$/.exec(String(props.text ?? ""));
    return tagged ? h(Tag, null, tagged[1]) : (props.text as Children);
  };

  const ControlGroup = (props: Props) => {
    rendered();
    return h("div", null, h("div", null, props.title as Children), props.children as Children);
  };

  // The row the client draws every setting in: it takes a ref beside its props, and what it
  // receives changes from one record to the next.
  const RowBody = (props: Props) =>
    h(
      "div",
      { "data-field": "" },
      h("div", null, props.label as Children, props.description as Children),
      props.children as Children,
    );
  const FieldRow = (props: Props, _ref?: unknown) => {
    rendered();
    return h(RowBody, props);
  };
  const fields = Array.from({ length: 12 }, (_, at) =>
    h(FieldRow as React.FC<Props>, at % 2 ? { key: at, label: "f" } : { key: at, children: "f" }),
  );

  const noop = () => undefined;
  const options3 = [
    { data: 1, label: "a" },
    { data: 2, label: "b" },
  ];
  // The places as the client draws them, each inside its window.
  const places = {
    toggle: h(QuickToggle, { key: "toggle", label: "t", checked: true, onChange: noop }),
    sliders: [
      h(BrightnessRow, { key: "s1", min: 0, max: 1, step: 0.1, value: 0, onChange: noop }),
      h(VolumeRow, { key: "s2", min: 0, max: 9, step: 1, value: 3, onChange: noop }),
    ],
    picker: h(
      Window.Provider,
      { key: "picker", value: { wide: false } },
      h(LanguageRow, { label: "l", rgOptions: options3, selectedOption: 1, onChange: noop }),
    ),
    button: h(ButtonRow, { key: "button", onClick: noop }, "press"),
    input: h(TextInput, { key: "input", value: "", onChange: noop }),
    text: h(RichText, { key: "text", text: "[p]notes[/p]" }),
    group: h(ControlGroup, { key: "group", title: "group" }, h(Plain, null)),
    fields: h("div", { key: "fields" }, fields),
  };

  return {
    ToggleRow,
    SliderRow,
    PickerRow,
    ActionButton,
    LabeledRow: FieldRow,
    TextInput,
    RichText,
    ControlGroup,
    Window,
    places,
    all: Object.values(places).flat(),
    touched,
  };
}

// A plugin's own rows, taking the props of the client's and drawing their own elements.
export function lookalikes() {
  class OwnToggle extends React.Component<Props> {
    toggle() {
      return undefined;
    }
    render() {
      return h("div", { role: "checkbox", "aria-checked": this.props.checked === true });
    }
  }
  const OwnSlider = (props: Props) => h("div", { role: "slider", "aria-valuenow": props.value });
  const OwnInput = React.forwardRef<HTMLInputElement, Props>((props, ref) =>
    h("input", { ...props, ref }),
  );
  const noop = () => undefined;
  return {
    OwnToggle,
    OwnSlider,
    OwnInput,
    all: [
      h(OwnToggle, { key: "t", label: "t", checked: false, onChange: noop }),
      h(OwnSlider, { key: "s", min: 0, max: 1, step: 0.5, value: 0, onChange: noop }),
      h(OwnInput, { key: "i", value: "", onChange: noop }),
    ],
  };
}

// A plugin's root: one element carrying the test's own mark, and the rule that tells it.
export const pluginRoot = (...children: Children[]) =>
  h("div", { "data-test-plugin": "org.example.plugin" }, ...children);

export const isPluginRoot = (element: Element) => element.hasAttribute("data-test-plugin");

export interface Mounted {
  readonly container: HTMLElement;
  render(content: Children): void;
}

// A root of the client's in the document, with the shell every tree has and enough focus targets
// for the record to tell them.
export function mountClient(content: Children, focusTargets = 60): Mounted {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const render = (next: Children) =>
    React.act(() => {
      root.render(h(Shell, null, ...repeated(FocusTarget, focusTargets, "focus"), next));
    });
  render(content);
  onTestFinished(() => {
    React.act(() => root.unmount());
    container.remove();
  });
  return { container, render };
}

export interface TestScope extends ClientScope {
  // How many tasks the reader asked the scheduler for, and how many of them have not run yet.
  readonly scheduled: () => number;
  readonly outstanding: () => number;
}

// A clock that moves one millisecond at each call, so no test depends on how busy the machine is.
function steadyClock(): () => number {
  let at = 0;
  return () => ++at;
}

// The reader's scope over the test document, with a real scheduler that counts its tasks.
export function scopeOver(userAgent = USER_AGENT, now: () => number = steadyClock()) {
  let scheduled = 0;
  let outstanding = 0;
  const scope: TestScope = {
    document,
    userAgent,
    now,
    later: (task) => {
      scheduled++;
      outstanding++;
      setTimeout(() => {
        outstanding--;
        task();
      }, 0);
    },
    scheduled: () => scheduled,
    outstanding: () => outstanding,
  };
  return scope;
}

const VERIFIED: readonly VerifiedBuild[] = [{ build: BUILD }];

// The package's records with every searched one verified; `except` leaves those as the package
// holds them.
export const verifiedRecords = (...except: string[]): CriteriaRecord[] =>
  MEMBER_RECORDS.map((record) => {
    const path = record.capability;
    if (record.withheld !== undefined) return record;
    if (except.includes(path)) return { ...record, verified: [] };
    return {
      ...record,
      verified: VERIFIED,
      groups: record.groups.map((group) => ({ ...group, verified: VERIFIED })),
    };
  });

export interface PanelOptions {
  // How many inputs the root memoizes its tab list over.
  readonly inputs?: number;
  // The root is drawn by a function of another party's that runs the client's inside it.
  readonly party?: boolean;
  // No portal: the root draws in the main window's tree.
  readonly portal?: boolean;
  // No dimming layer's element above the view.
  readonly layer?: boolean;
  readonly key?: string;
  // The panel is open: the root's `active`.
  readonly shown?: boolean;
  // The root's `visible`; the same as `shown` unless given.
  readonly visible?: boolean;
  // The tab keys the root's list holds, and those whose content is mounted.
  readonly tabs?: readonly number[];
  // One of the list's inputs: another value makes the root build a new list.
  readonly generation?: number;
  readonly mounted?: readonly number[];
  // The performance tab draws no level control.
  readonly noLevel?: boolean;
  // The tabs' contents give no navigation node.
  readonly noNavigation?: boolean;
  // What the side menus' container gives the root: the panel wide, its header shown.
  readonly expanded?: boolean;
  readonly header?: boolean;
  // The strip's selected tab.
  readonly selected?: number;
}

export interface RootProps {
  readonly active: boolean;
  readonly visible: boolean;
  readonly inputs: number;
  readonly tabs: readonly number[];
  readonly generation: number;
  readonly mounted: readonly number[];
  readonly level: boolean;
  readonly navigation: boolean;
  readonly expanded?: boolean;
  readonly showHeaderAndFooter?: boolean;
  readonly selected?: number;
}

// What the client's focusable elements read their place in the gamepad navigation from.
const NavigationContext = React.createContext<object | null>(null);
const Group = (props: { children?: Children }) => h(React.Fragment, null, props.children);

// A tab's content as the panel's container draws it: under the tab's navigation, a wrapper with
// the tab panel role holding an empty first child and then blocks of rows, an empty element
// between some of them. The performance tab's first block: the battery, the level control and the
// button to the other view; its second: a heading and a slider of its own.
function TabContent(props: { tabKey: number; level: boolean; navigation: boolean }) {
  const node = React.useMemo(() => ({ m_element: null as Element | null, m_rgChildren: [] }), []);
  const row = (key: string, ...children: Children[]) => h("div", { key }, ...children);
  const gap = (key: string) => h("div", { key });
  const slider = () => h("div", { role: "slider" });
  const blocks =
    props.tabKey === 5
      ? [
          h(
            "div",
            { key: "overlay" },
            row("battery", "b"),
            gap("after-battery"),
            props.level ? row("level", slider()) : row("level", "l"),
            gap("after-level"),
            row("view", h("button", null, "v")),
          ),
          h("div", { key: "limits" }, row("heading", "h"), row("limit", slider())),
        ]
      : [h("div", { key: "list" }, row("one", "1"), row("two", "2"), row("three", "3"))];
  const panel = h(
    "div",
    {
      role: "tabpanel",
      ref: (element: Element | null) => {
        node.m_element = element;
      },
    },
    gap("first"),
    ...blocks,
  );
  return h(
    NavigationContext.Provider,
    { value: props.navigation ? node : {} },
    h(Group, null, panel),
  );
}

// The Quick Access panel as the client draws it: the box drawn by a view beside a portal into the
// panel's own window, under the dimming layer's element, and the panel's root in that window
// memoizing its tab list.
// A root's subscription to a store: told of a change, React reads the version and renders again
// when it differs.
function storeSubscription() {
  const subscription = {
    stateVersion: Symbol(),
    onStoreChange: undefined as (() => void) | undefined,
    subscribe(changed: () => void) {
      subscription.onStoreChange = changed;
      return () => {
        subscription.onStoreChange = undefined;
      };
    },
    getSnapshot: () => subscription.stateVersion,
  };
  return subscription;
}

// The menu manager of the panel's window: the menu it shows, and the list it calls, in order,
// each time a menu shows or hides.
function panelMenus() {
  const listeners: (() => void)[] = [];
  const changed = {
    Register(listener: () => void) {
      listeners.push(listener);
      return {
        Unregister: () => {
          listeners.splice(listeners.indexOf(listener), 1);
        },
      };
    },
    Dispatch() {
      for (const listener of [...listeners]) listener();
    },
  };
  const manager = {
    ActiveMenu: undefined as object | undefined,
    get OnMenusChanged() {
      return changed;
    },
  };
  const showing = (menu: object | undefined) => {
    manager.ActiveMenu = menu;
    changed.Dispatch();
  };
  return {
    manager,
    show: () => showing({}),
    hide: () => showing(undefined),
    listeners: () => listeners.length,
    // The first listener, the container's, registers again and is called last.
    listenAgain: () => listeners.push(...listeners.splice(0, 1)),
  };
}

export function quickAccessPanel() {
  const frame = document.createElement("iframe");
  document.body.appendChild(frame);
  const panelDocument = frame.contentDocument as Document;
  onTestFinished(() => frame.remove());

  function PanelRoot(props: RootProps) {
    // The root follows one of the client's stores, as the client's does.
    const store = React.useRef(storeSubscription()).current;
    React.useSyncExternalStore(store.subscribe, store.getSnapshot);
    const inputs = Array.from({ length: props.inputs }, (_, i) => (i === 0 ? props.generation : i));
    // The list is memoized over its inputs as the client's is.
    const tabs = React.useMemo(() => props.tabs.map((key) => ({ key })), inputs);
    return h(
      "div",
      { className: "tabs" },
      h(
        "div",
        { role: "tablist" },
        ...tabs.map((tab) =>
          h("button", {
            key: tab.key,
            id: `quickaccess_tab_${tab.key}`,
            role: "tab",
            "aria-selected": tab.key === props.selected,
          }),
        ),
      ),
      ...props.mounted.map((key) =>
        h(TabContent, { key, tabKey: key, level: props.level, navigation: props.navigation }),
      ),
    );
  }
  const PartyRoot = (props: RootProps) => PanelRoot(props);
  const PortalContext = React.createContext<object | null>(null);
  const View = (props: { portal: boolean; children?: Children }) => [
    h("div", { key: "box", className: "box" }),
    h(
      PortalContext.Provider,
      { key: "portal", value: {} },
      props.portal
        ? createPortal(props.children, panelDocument.body)
        : h("div", null, props.children),
    ),
  ];
  const Layer = (props: { children?: Children }) =>
    h("div", { className: "layer" }, props.children);
  const menus = panelMenus();
  // The side menus' container: its boolean states are an unused one, whether the header shows and
  // whether the panel is wide, which the root receives. It keeps the window's menu manager, and
  // turns the panel wide while a menu shows and narrow once none does.
  const Container = React.memo(function Container(props: {
    active: boolean;
    ModalManager: object;
    draw: (wide: boolean, header: boolean) => React.ReactElement;
  }) {
    React.useState(false);
    const [header] = React.useState(true);
    const [wide, setWide] = React.useState(false);
    const [manager] = React.useState(() => menus.manager);
    React.useLayoutEffect(() => {
      const told = manager.OnMenusChanged.Register(() => setWide(manager.ActiveMenu !== undefined));
      return () => told.Unregister();
    }, [manager]);
    return props.draw(wide, header);
  });
  const modals = {};

  const draw = ({
    inputs = 12,
    party = false,
    portal = true,
    layer = true,
    key = "root",
    shown = true,
    visible = shown,
    tabs = [0, 5],
    generation = 0,
    mounted = [],
    noLevel = false,
    noNavigation = false,
    expanded,
    header,
    selected,
  }: PanelOptions = {}) => {
    const view = h(
      View,
      { portal },
      h(party ? PartyRoot : PanelRoot, {
        key,
        active: shown,
        visible,
        inputs,
        tabs,
        generation,
        mounted,
        level: !noLevel,
        navigation: !noNavigation,
        expanded,
        showHeaderAndFooter: header,
        selected,
      }),
    );
    return h(layer ? Layer : React.Fragment, { key: "layer" }, view);
  };
  // The panel under the side menus' container, which gives the root its wide state.
  const drawContained = (options: PanelOptions = {}) =>
    h(Container, {
      key: "container",
      active: false,
      ModalManager: modals,
      draw: (wide: boolean, shows: boolean) => draw({ ...options, expanded: wide, header: shows }),
    });
  const lay = (box: Element, rect: Partial<DOMRect>) =>
    Object.defineProperty(box, "getBoundingClientRect", { configurable: true, value: () => rect });
  // The box lies `left` pixels into the main window, as wide as the panel's window.
  const place = (box: Element, left: number) =>
    lay(box, { left, right: left + 854, width: 854, height: 454 });
  // Out of layout, as while the panel is closed, the box has no size.
  const hide = (box: Element) => lay(box, { left: 0, right: 0, width: 0, height: 0 });
  return { draw, drawContained, panelDocument, place, hide, menus, PanelRoot, PartyRoot };
}

export interface MenuOptions {
  readonly appId?: number;
  // The app the list's carriers name.
  readonly listApp?: number;
  readonly submenu?: boolean;
  // Another class of entries beside the client's.
  readonly otherEntries?: boolean;
  // An entry of the caller's own, of a class of its own.
  readonly ownEntry?: boolean;
}

// The client's game menu as the client draws it: a class given the app's overview draws the menu
// component with the top-level list as children; the list holds entries (a class given a text),
// a submenu (a function given its own list), the components carrying the target apps, a falsy
// slot and a closing fragment.
export function gameMenu() {
  class MenuEntry extends React.Component<{ children?: Children }> {
    render() {
      return h("div", { role: "menuitem" }, this.props.children);
    }
  }
  const Submenu = (props: { label: string; children?: Children }) =>
    h("div", { role: "group" }, props.label, props.children);
  const AppList = (props: { rgApps: readonly unknown[]; appid?: number; app?: object }) =>
    h(Submenu, { label: String(props.rgApps.length) }, []);
  const MenuBody = (props: { children?: Children }) => h("div", { role: "menu" }, props.children);
  class OtherEntry extends React.Component<{ children?: Children }> {
    render() {
      return h("div", null, this.props.children);
    }
  }
  class OwnEntry extends React.Component<{ children?: Children; overview?: object }> {
    render() {
      return h("div", null, this.props.children);
    }
  }
  const ownKey = "own:entry";

  const listOf = ({
    appId = 400,
    listApp = appId,
    submenu = true,
    otherEntries = false,
    ownEntry = false,
  }: MenuOptions = {}): React.ReactNode[] => [
    h(MenuEntry, { key: "play" }, "play"),
    submenu
      ? h(Submenu, { key: "manage", label: "manage" }, [h(MenuEntry, { key: "m1" }, "one")])
      : null,
    h(AppList, { key: "add", rgApps: [{ appid: listApp }] }),
    otherEntries && h(OtherEntry, { key: "other" }, "other"),
    ownEntry && h(OwnEntry, { key: ownKey }, "own"),
    h(
      React.Fragment,
      { key: "end" },
      h("hr", null),
      h(MenuEntry, { key: "properties" }, "properties"),
    ),
  ];

  class AppMenu extends React.Component<{ overview: { appid: number }; list: React.ReactNode[] }> {
    render() {
      return h(MenuBody, null, this.props.list);
    }
  }
  // A class of an app's page, given the same overview, that draws no menu.
  class AppPage extends React.Component<{ overview: { appid: number } }> {
    render() {
      return h("section", null, "page");
    }
  }

  const draw = (options: MenuOptions = {}, key = "menu") =>
    h(AppMenu, { key, overview: { appid: options.appId ?? 400 }, list: listOf(options) });
  const page = (appid = 400) => h(AppPage, { key: "page", overview: { appid } });
  const own = (element: unknown) => (element as { key?: unknown }).key === ownKey;
  return { draw, page, listOf, own, AppMenu, MenuEntry, Submenu, AppList, MenuBody, OwnEntry };
}

// A clock only the test moves: by hand, and by what a read of a plain record costs.
export interface TestClock {
  at: number;
  advance: number;
}

const PLAIN_RECORDS = 6_000;
const PLAIN_TYPES = 300;
const BELOW_EACH = 10;

// A tree of 6,000 plain records under a root container of its own, ten below each, a third of
// them of a class. Every read of a record moves the clock on, so the work of a read shows on the
// clock it is given; each record holds `hooks` hooks, each as costly to read as a record. The last
// record memoizes the panel's tab list, below a portal and the element that holds the box.
export function plainTree(clock: TestClock, hooks = 0) {
  const costed = (fields: Props): Props =>
    new Proxy<Props>(fields, {
      get(target, key, receiver) {
        clock.at += clock.advance;
        return Reflect.get(target, key, receiver);
      },
    });
  const record = (fields: Props = {}): Props =>
    costed({
      child: null,
      sibling: null,
      return: null,
      alternate: null,
      stateNode: null,
      memoizedProps: {},
      memoizedState: null,
      type: null,
      elementType: null,
      ...fields,
    });
  const hooked = (): Props | null => {
    let next: Props | null = null;
    for (let i = 0; i < hooks; i++) next = costed({ memoizedState: i, next });
    return next;
  };
  const below = (parent: Props, child: Props, previous?: Props) => {
    child.return = parent;
    if (previous) previous.sibling = child;
    else parent.child = child;
  };

  const types = Array.from({ length: PLAIN_TYPES }, (_, i) =>
    i % 3 === 0 ? class extends Shell {} : () => i,
  );
  const plain = Array.from({ length: PLAIN_RECORDS - 5 }, (_, i) => {
    const type = types[i % PLAIN_TYPES];
    return record({ type, elementType: type, memoizedState: hooked() });
  });
  for (let i = 1; i < plain.length; i++) {
    const parent = Math.floor((i - 1) / BELOW_EACH);
    below(plain[parent], plain[i], i % BELOW_EACH === 1 ? undefined : plain[i - 1]);
  }

  const container = document.createElement("div");
  const layer = container.appendChild(document.createElement("div"));
  const box = layer.appendChild(document.createElement("div"));
  document.body.appendChild(container);
  onTestFinished(() => container.remove());
  const panel = document.implementation.createHTMLDocument("panel");

  const root = plain[0];
  const layerRecord = record({ stateNode: layer });
  const view = record();
  const context = record();
  const portal = record({ stateNode: { containerInfo: panel.body } });
  const panelRoot = record({
    memoizedState: { memoizedState: [[{ key: 0 }], Array.from({ length: 12 })], next: null },
  });
  below(root, layerRecord, plain[BELOW_EACH]);
  below(layerRecord, view);
  below(view, context);
  below(context, portal);
  below(portal, panelRoot);
  const tree = { containerInfo: container, current: root };
  root.stateNode = tree;
  Object.assign(container, { tree });

  // The first record below the root, and the last one a walk reaches.
  return { box, first: plain[1], last: panelRoot };
}

// What a caller goes on to do once its call for a read returned: more work in the task that
// asked, and more in a task it queues.
export function workOn(clock: TestClock): void {
  clock.at += 20;
  queueMicrotask(() => {
    clock.at += 20;
  });
}

export interface NotingScope extends ClientScope {
  // The clock's advance up to each task the read asked for: from the start, or from the task it
  // went on in, to the next one, or to now.
  taskTimes(): number[];
}

// What the client's other work takes between two tasks of a read.
const OTHER_WORK = 50;

// A scope on the test's clock. Its scheduler notes the clock as each task is asked for, and runs
// it once the client has taken its time, which counts against no task of the read.
export function notingScope(clock: TestClock): NotingScope {
  const taskTimes: number[] = [];
  let since = clock.at;
  return {
    document,
    userAgent: USER_AGENT,
    now: () => clock.at,
    later: (task) => {
      taskTimes.push(clock.at - since);
      setTimeout(() => {
        clock.at += OTHER_WORK;
        since = clock.at;
        task();
      }, 0);
    },
    taskTimes: () => [...taskTimes, clock.at - since],
  };
}

export interface LinkedRecord {
  child: LinkedRecord | null;
  sibling: LinkedRecord | null;
  memoizedProps: unknown;
}

// Every record below the document's root containers.
export function recordsBelow(): LinkedRecord[] {
  const queue = rootContainersOf(document).map((root) => root.record as LinkedRecord);
  const all: LinkedRecord[] = [];
  while (queue.length > 0) {
    const record = queue.shift() as LinkedRecord;
    all.push(record);
    for (let child = record.child; child; child = child.sibling) queue.push(child);
  }
  return all;
}

const refuse = (): never => {
  throw new Error("refused");
};

// A value every trap of which throws, as another party's proxy may.
export const refusing: object = new Proxy(
  {},
  {
    get: refuse,
    has: refuse,
    ownKeys: refuse,
    getOwnPropertyDescriptor: refuse,
    getPrototypeOf: refuse,
  },
);
