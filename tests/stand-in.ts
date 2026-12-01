// A stand-in for what the client mounts, built from the recorded shapes and nothing of the
// client's: the focus target, the members' rows as a build that runs ES modules draws them,
// the client's own rows around the generic ones, a plugin's root holding lookalikes, the Quick
// Access panel under its box and an open game menu.
import * as React from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { onTestFinished } from "vitest";
import type { CriteriaRecord, VerifiedBuild } from "../src/criteria";
import { MEMBER_RECORDS } from "../src/members";
import type { ClientScope } from "../src/scope";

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
}

const without = (props: Props, name?: string): Props => {
  const { [name ?? ""]: _dropped, ...kept } = props;
  return kept;
};

export function clientRows(options: RowsOptions = {}) {
  // What the reader must never do: build a class or call a function it had no reason to run.
  const touched: string[] = [];
  let renders = 0;

  const LabeledRow = (props: Props) => h("div", { "data-field": "" }, props.children as Children);

  class ToggleRow extends React.Component<Props> {
    toggle() {
      return undefined;
    }
    render() {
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
  const SliderRow = (props: Props) =>
    h(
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
  const ActionButton = React.forwardRef<HTMLButtonElement, Props>((props, ref) =>
    h(
      BaseButton,
      { onClick: props.onClick, disabled: props.disabled, ref },
      props.children as Children,
    ),
  );
  const ButtonRow = React.forwardRef<HTMLButtonElement, Props>((props, ref) =>
    h(ActionButton, { onClick: props.onClick, ref }, props.children as Children),
  );

  const TextInput = React.forwardRef<HTMLInputElement, Props>((props, ref) =>
    h("input", {
      value: props.value,
      placeholder: props.placeholder,
      className: `field ${String(props.className)}`,
      onChange: props.onChange,
      ref,
    }),
  );

  const Tag = (props: { children?: Children }) => h("p", null, props.children);
  const RichText = (props: Props) => {
    const tagged = /^\[p\](.*)\[\/p\]$/.exec(String(props.text ?? ""));
    return tagged ? h(Tag, null, tagged[1]) : (props.text as Children);
  };

  const ControlGroup = (props: Props) =>
    h("div", null, h("div", null, props.title as Children), props.children as Children);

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
  };

  return {
    ToggleRow,
    SliderRow,
    PickerRow,
    ActionButton,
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
  // How many tasks the reader asked to run later.
  readonly scheduled: () => number;
}

// The reader's scope over the test document, with a real scheduler that counts its tasks.
export function scopeOver(userAgent = USER_AGENT, now: () => number = () => performance.now()) {
  let scheduled = 0;
  const scope: TestScope = {
    document,
    userAgent,
    now,
    later: (task) => {
      scheduled++;
      setTimeout(task, 0);
    },
    scheduled: () => scheduled,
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
  readonly shown?: boolean;
}

// The Quick Access panel as the client draws it: the box drawn by a view beside a portal into the
// panel's own window, under the dimming layer's element, and the panel's root in that window
// memoizing its tab list.
export function quickAccessPanel() {
  const frame = document.createElement("iframe");
  document.body.appendChild(frame);
  const panelDocument = frame.contentDocument as Document;
  onTestFinished(() => frame.remove());

  function PanelRoot(props: { visible: boolean; inputs: number }) {
    const inputs = Array.from({ length: props.inputs }, (_, i) => i);
    // biome-ignore lint/correctness/useExhaustiveDependencies: the list is memoized over its inputs as the client's is
    const tabs = React.useMemo(() => [{ key: 0 }, { key: 5 }], inputs);
    return h("div", { className: "tabs" }, String(tabs.length));
  }
  const PartyRoot = (props: { visible: boolean; inputs: number }) => PanelRoot(props);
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

  const draw = (options: PanelOptions = {}) => {
    const view = h(
      View,
      { portal: options.portal ?? true },
      h(options.party ? PartyRoot : PanelRoot, {
        key: options.key ?? "root",
        visible: options.shown ?? true,
        inputs: options.inputs ?? 12,
      }),
    );
    return h(options.layer === false ? React.Fragment : Layer, { key: "layer" }, view);
  };
  // The box lies `left` pixels into the main window, as wide as the panel's window.
  const place = (box: Element, left: number) =>
    Object.defineProperty(box, "getBoundingClientRect", {
      configurable: true,
      value: () => ({ left, right: left + 854, width: 854 }),
    });
  return { draw, panelDocument, place, PanelRoot, PartyRoot };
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

  const listOf = (options: MenuOptions = {}): React.ReactNode[] => {
    const appid = options.listApp ?? options.appId ?? 400;
    return [
      h(MenuEntry, { key: "play" }, "play"),
      options.submenu === false
        ? null
        : h(Submenu, { key: "manage", label: "manage" }, [h(MenuEntry, { key: "m1" }, "one")]),
      h(AppList, { key: "add", rgApps: [{ appid }] }),
      options.otherEntries ? h(OtherEntry, { key: "other" }, "other") : false,
      options.ownEntry ? h(OwnEntry, { key: ownKey }, "own") : false,
      h(
        React.Fragment,
        { key: "end" },
        h("hr", null),
        h(MenuEntry, { key: "properties" }, "properties"),
      ),
    ];
  };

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
