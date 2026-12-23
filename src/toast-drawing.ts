// The toaster's own drawing of a toast, in plain DOM, since the client's ES-module build keeps no
// root of React DOM's to render into: a logo, a title and a body under it. The look is the
// client's own when its class names are found in the toast window's stylesheets and paint a
// panel there; otherwise inline styles close to it. Only the toaster's own elements are written.
import { namedInSheets } from "./stylesheets";
import type { ToastFrame } from "./native-toasts";

/**
 * Class names of the client's own toast, by part, for the toaster's default drawing. A part
 * may hold more than one name, apart by spaces; the panel's are needed.
 * @since 0.6.0
 */
export interface NativeToasterClasses {
  /** The panel the toast is drawn on. */
  readonly panel: string;
  /** The logo beside the text. */
  readonly logo?: string;
  /** The title. */
  readonly title?: string;
  /** The body under the title. */
  readonly body?: string;
}

/**
 * The look the toaster's default drawing took: the class names you gave (`given`) or those on the
 * client's own toast element (`client`), each only once the toast window's stylesheets name them
 * and they paint a panel there; or inline styles close to the client's toast (`fallback`). For the
 * kind of notification the toasts hand the client, its toast element paints nothing of its own,
 * so without class names given the look is `fallback`.
 * @since 0.6.0
 */
export type NativeToasterLook = "given" | "client" | "fallback";

/**
 * What the default drawing shows.
 * @category Native toasts
 */
export interface ToastContent {
  /** The title, on one line. */
  readonly title: string;
  /** The text under the title, up to two lines. */
  readonly body?: string;
  /** The address of an image left of the text. */
  readonly logo?: string;
}

type Part = "panel" | "logo" | "text" | "title" | "body";
type Style = Readonly<Record<string, string>>;
type Names = Partial<Record<Part, readonly string[]>>;
type Parts = { readonly [part in Part]?: HTMLElement };

/**
 * The mark on each element the default drawing makes, naming its part.
 * @category Native toasts
 */
export const TOAST_PART_MARK = "data-native-toaster";

const SPACE = { padding: 10, logoMax: 48 };

// What every part keeps whatever its look: its place and size inside the frame.
const LAYOUT: Readonly<Record<Part, Style>> = {
  panel: {
    "box-sizing": "border-box",
    position: "relative",
    inset: "auto",
    margin: "0",
    transform: "none",
    animation: "none",
    transition: "none",
    width: "100%",
    height: "100%",
    display: "flex",
    "align-items": "center",
    gap: "12px",
    overflow: "hidden",
  },
  logo: { flex: "none", "object-fit": "cover" },
  text: {
    flex: "1 1 auto",
    "min-width": "0",
    display: "flex",
    "flex-direction": "column",
    gap: "2px",
  },
  title: { "white-space": "nowrap", overflow: "hidden", "text-overflow": "ellipsis" },
  body: {
    display: "-webkit-box",
    "-webkit-line-clamp": "2",
    "-webkit-box-orient": "vertical",
    overflow: "hidden",
  },
};

// What a part without a class name of the client's takes: sizes and weights, no colours.
const TYPE: Readonly<Partial<Record<Part, Style>>> = {
  panel: { padding: `${SPACE.padding}px 14px` },
  logo: { "border-radius": "4px" },
  title: { "font-size": "15px", "font-weight": "700", "line-height": "1.25" },
  body: { "font-size": "13px", "line-height": "1.3" },
};

// The look close to the client's toast, when its own is not found.
const FALLBACK: Readonly<Partial<Record<Part, Style>>> = {
  panel: {
    "background-color": "rgb(35, 38, 46)",
    "border-radius": "6px",
    "box-shadow": "0 4px 16px rgba(0, 0, 0, 0.5)",
    color: "rgb(255, 255, 255)",
    "font-family": '"Motiva Sans", Arial, Helvetica, sans-serif',
  },
  title: { color: "rgb(255, 255, 255)" },
  body: { color: "rgb(184, 188, 191)" },
};

const PARTS: readonly Part[] = ["panel", "logo", "text", "title", "body"];
const CLEAR = /^(?:transparent|rgba\(.*,\s*0(?:\.0+)?\))?$/;

const namesIn = (text: string | undefined): string[] => text?.split(/\s+/).filter(Boolean) ?? [];

function styled(element: HTMLElement | undefined, style: Style | undefined): void {
  for (const [name, value] of Object.entries(style ?? {})) element?.style.setProperty(name, value);
}

function made(document: Document, tag: string, part: Part): HTMLElement {
  const element = document.createElement(tag);
  element.setAttribute(TOAST_PART_MARK, part);
  styled(element, LAYOUT[part]);
  return element;
}

// A logo that does not load goes, and leaves the text the room.
function logoOf(frame: ToastFrame, address: string): HTMLElement {
  const image = made(frame.document, "img", "logo") as HTMLImageElement;
  const size = `${Math.max(0, Math.min(SPACE.logoMax, frame.height - 2 * SPACE.padding))}px`;
  styled(image, { width: size, height: size });
  image.alt = "";
  image.addEventListener("error", () => image.remove(), { once: true });
  image.src = address;
  return image;
}

function textOf(document: Document, part: "title" | "body", text: string): HTMLElement {
  const element = made(document, "div", part);
  element.textContent = text;
  return element;
}

function partsOf(frame: ToastFrame, content: ToastContent): Parts {
  const { document } = frame;
  const panel = made(document, "div", "panel");
  const text = made(document, "div", "text");
  const logo = content.logo ? logoOf(frame, content.logo) : undefined;
  const title = textOf(document, "title", content.title);
  const body = content.body ? textOf(document, "body", content.body) : undefined;
  text.append(...[title, body].filter((one) => one !== undefined));
  panel.append(...[logo, text].filter((one) => one !== undefined));
  return { panel, logo, text, title, body };
}

const allNames = (names: Names) => PARTS.flatMap((part) => names[part] ?? []);

// The names given, once the window's stylesheets name every one of them.
function givenNames(document: Document, classes: NativeToasterClasses | undefined): Names | null {
  if (!classes) return null;
  const names: Names = {
    panel: namesIn(classes.panel),
    logo: namesIn(classes.logo),
    title: namesIn(classes.title),
    body: namesIn(classes.body),
  };
  const wanted = allNames(names);
  const named = namedInSheets(document, wanted);
  return names.panel?.length && wanted.every((name) => named.has(name)) ? names : null;
}

// The names on the client's own toast element that the window's stylesheets name, for the panel.
function clientNames(frame: ToastFrame): Names | null {
  const own = Array.from(frame.clientToast?.classList ?? []);
  const named = namedInSheets(frame.document, own);
  const panel = own.filter((name) => named.has(name));
  return panel.length > 0 ? { panel } : null;
}

function dressed(parts: Parts, names: Names, on: boolean): void {
  for (const part of PARTS) {
    const list = names[part] ?? [];
    if (on) parts[part]?.classList.add(...list);
    else parts[part]?.classList.remove(...list);
  }
}

// Whether the panel paints anything of its own: a colour that is not clear, or an image.
function paints(document: Document, panel: HTMLElement): boolean {
  const style = document.defaultView?.getComputedStyle(panel);
  if (!style) return false;
  const image = style.backgroundImage;
  return !CLEAR.test(style.backgroundColor.trim()) || (image !== "" && image !== "none");
}

// The first look whose names paint a panel in the window, or none.
function nativeLook(frame: ToastFrame, parts: Parts, classes: NativeToasterClasses | undefined) {
  const candidates = [
    ["given", () => givenNames(frame.document, classes)],
    ["client", () => clientNames(frame)],
  ] as const;
  for (const [look, read] of candidates) {
    const names = read();
    if (!names) continue;
    dressed(parts, names, true);
    if (paints(frame.document, parts.panel as HTMLElement)) return { look, names };
    dressed(parts, names, false);
  }
  return null;
}

// A part without a class name of the client's takes the type's sizes; with no native look at
// all, the fallback's colours too.
function styledAs(element: HTMLElement | undefined, part: Part, names: Names | undefined): void {
  if (!names?.[part]?.length) styled(element, TYPE[part]);
  if (!names) styled(element, FALLBACK[part]);
}

/**
 * What the default drawing left in the frame.
 * @category Native toasts
 */
export interface DrawnToast {
  /** The look it took. */
  readonly look: NativeToasterLook;
  /** Removes what it drew. */
  readonly cleanup: () => void;
}

/**
 * Draws a toast's logo, title and body in its frame, in the client's own look when found.
 * @category Native toasts
 */
export function drawToast(
  frame: ToastFrame,
  content: ToastContent,
  classes?: NativeToasterClasses,
): DrawnToast {
  const parts = partsOf(frame, content);
  const panel = parts.panel as HTMLElement;
  frame.element.appendChild(panel);
  const native = nativeLook(frame, parts, classes);
  for (const part of PARTS) styledAs(parts[part], part, native?.names);
  return { look: native?.look ?? "fallback", cleanup: () => panel.remove() };
}
