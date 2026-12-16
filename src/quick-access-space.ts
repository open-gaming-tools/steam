// The room beside the narrow Quick Access panel. The panel's window already holds it, and the
// client shows it only while the panel is wide: opening the space asks the client for the wide
// state, the space is followed while it is open, and at its end the wide state is given back.
import {
  type ClientPlaces,
  type QuickAccessBox,
  type QuickAccessMeasure,
  boxRootOf,
} from "./client-places";
import { memberOf, quietly, registerWith } from "./client-reads";
import { tell } from "./client-ui";
import { PANEL_MENUS, asRecord, panelMenusOf, wideStateOf } from "./quick-access";
import { recordOf } from "./tree";

/**
 * The room beside the panel, in CSS pixels of the panel's window, whose document it lies in.
 * @since 0.4.0
 */
export interface QuickAccessArea {
  /** The panel window's document: draw in an element of your own put in it. */
  readonly document: Document;
  /** Where the room begins, from the window's left edge. */
  readonly left: number;
  /** How wide the room is. */
  readonly width: number;
  /** How tall the room is: the window's height. */
  readonly height: number;
}

/**
 * Whether the space is closed, asked for while the client has not drawn the panel wide yet, or
 * open with its area.
 * @since 0.4.0
 */
export type QuickAccessSpaceState = "closed" | "opening" | "open";

/**
 * Why the space did not open: the places reader holds no panel box, the panel is closed, the
 * panel is wide already and its room is the client's, the room is narrower than asked, the
 * container that keeps the wide state is not where the package reads it, or the client threw as
 * it was asked or as the space began to follow it; the wide state is then given back.
 * @since 0.4.0
 */
export type SpaceRefusal =
  | "not-found"
  | "closed"
  | "taken"
  | "too-narrow"
  | "no-writer"
  | "refused";

/**
 * What opening the space answers: open, with the call that ends the space; or why nothing was
 * asked.
 * @since 0.4.0
 */
export type SpaceOpening =
  | {
      readonly ok: true;
      /**
       * Ends the space and turns the panel narrow again if it is still wide. Once the space has
       * ended, by this call or by the client, it does nothing.
       */
      undo(): void;
    }
  | { readonly ok: false; readonly reason: SpaceRefusal };

/**
 * The room beside the Quick Access panel, opened when you ask.
 * @since 0.4.0
 */
export interface QuickAccessSpace {
  /**
   * Asks the client to draw the panel wide, from your own panel while it shows, as after the
   * user's press on one of its buttons. While the space is open it answers the same opening.
   */
  open(): SpaceOpening;
  /** The area now; null until the client has drawn the panel wide, and once the space ended. */
  area(): QuickAccessArea | null;
  /** Where the space stands now. */
  state(): QuickAccessSpaceState;
  /**
   * Tells `listener` after the space opened, its area changed or it ended: the panel closed, it
   * turned narrow, another tab was selected, the room turned too narrow. Answers the remover.
   */
  subscribe(listener: () => void): () => void;
}

/**
 * What the space is made over.
 * @category Quick Access space
 */
export interface QuickAccessSpaceDeps {
  /** The places reader whose box holds the panel's root. */
  readonly places: ClientPlaces;
  /** The narrowest room the space opens in and stays open in, in CSS pixels. */
  readonly minWidth: number;
  /** Calls `changed` after the box or the panel's window changes; answers the remover. */
  readonly follow: (box: Element, panel: Document, changed: () => void) => () => void;
  /** Gives the focus back to the main window, as the client does once the panel closes. */
  readonly focusMain: () => void;
}

interface Held {
  readonly box: QuickAccessBox;
  // The tab the strip had selected as the space opened: the space is that tab's.
  readonly tab: unknown;
  readonly narrow: number;
  readonly setWide: (wide: boolean) => void;
  readonly answer: SpaceOpening;
  area: QuickAccessArea | null;
  shown: boolean;
  stop: () => void;
}

interface SpaceState {
  readonly deps: QuickAccessSpaceDeps;
  readonly listeners: Set<() => void>;
  held: Held | null;
}

const SELECTED_TAB = '[role="tab"][aria-selected="true"]';
// The panel's documents heard until they hide, after the panel closed over a menu of its own.
const hiding = new WeakSet<Document>();
const KEY_LINKS = 8;

// The key of the record that draws a tab of the strip.
function keyAbove(node: Node): string | null {
  let record = asRecord(recordOf(node));
  for (let link = 0; record && link < KEY_LINKS; link++) {
    const key = (record as { key?: unknown }).key;
    if (typeof key === "string" && /^\d+$/.test(key)) return key;
    record = asRecord(record.return);
  }
  return null;
}

// The selected tab of the strip, by its key, or the element when it has none.
function selectedTabIn(document: Document | null): unknown {
  const tab = document?.querySelector(SELECTED_TAB) ?? null;
  return tab && (keyAbove(tab) ?? tab);
}

const refused = (reason: SpaceRefusal): SpaceOpening => ({ ok: false, reason });

const fits = (s: SpaceState, width: number): boolean => width > 0 && width >= s.deps.minWidth;

// The width the narrow panel shows, once the room beside it is wide enough. A panel that is wide
// already shows the client's own content there.
function narrowIn(s: SpaceState, read: QuickAccessMeasure): number | SpaceRefusal {
  if (read.wide || read.narrow === null) return "taken";
  const narrow = Math.round(read.narrow);
  return fits(s, read.window.width - narrow) ? narrow : "too-narrow";
}

function widen(box: QuickAccessBox): ((wide: boolean) => void) | SpaceRefusal {
  try {
    const state = wideStateOf(boxRootOf(box));
    if (typeof state === "string") return "no-writer";
    if (state.wide) return "taken";
    state.set(true);
    return state.set;
  } catch {
    return "refused";
  }
}

// The wide state goes back only while the panel is still wide; a root drawn anew since keeps
// nothing of it, and the setter held tells the old one.
function giveBack(held: Held): void {
  quietly(() => {
    const state = wideStateOf(boxRootOf(held.box));
    if (typeof state === "string") held.setWide(false);
    else if (state.wide) state.set(false);
  });
}

function end(s: SpaceState, held: Held): void {
  if (s.held !== held) return;
  s.held = null;
  held.stop();
  giveBack(held);
  tell(s.listeners);
}

function areaOf(s: SpaceState, held: Held, read: QuickAccessMeasure): QuickAccessArea | "ended" {
  const document = held.box.panelDocument();
  const width = read.window.width - held.narrow;
  if (!document || !fits(s, width)) return "ended";
  return { document, left: held.narrow, width, height: read.window.height };
}

// The area now; null while the panel has not turned wide yet; "ended" once the space is over.
function areaNow(s: SpaceState, held: Held): QuickAccessArea | null | "ended" {
  const read = held.box.measure();
  if (!read?.shown) return "ended";
  if (selectedTabIn(held.box.panelDocument()) !== held.tab) return "ended";
  if (read.wide) return areaOf(s, held, read);
  return held.shown ? "ended" : null;
}

const sameArea = (a: QuickAccessArea | null, b: QuickAccessArea | null): boolean =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.document === b.document &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height);

function check(s: SpaceState, held: Held): void {
  if (s.held !== held) return;
  const next = areaNow(s, held);
  if (next === "ended") {
    end(s, held);
    return;
  }
  held.shown ||= next !== null;
  if (sameArea(held.area, next)) return;
  held.area = next;
  tell(s.listeners);
}

interface Room {
  readonly box: QuickAccessBox;
  readonly narrow: number;
}

function hold(s: SpaceState, room: Room, setWide: (wide: boolean) => void): Held {
  const answer: SpaceOpening = { ok: true, undo: () => end(s, held) };
  const held: Held = {
    box: room.box,
    tab: selectedTabIn(room.box.panelDocument()),
    narrow: room.narrow,
    setWide,
    answer,
    area: null,
    shown: false,
    stop: () => {},
  };
  return held;
}

// The client hides a menu of the panel's own as the panel closes, and then leaves the focus in the
// panel's window, which hides, instead of giving it to the main window as after any other close.
// Once the panel's window is hidden, the client is asked to focus the main window. A document
// already heard is not heard twice, so the client is asked once.
function refocusMain(s: SpaceState, held: Held): void {
  const panel = held.box.panelDocument();
  const main = held.box.element()?.ownerDocument;
  if (!panel || !main || hiding.has(panel)) return;
  const hidden = () => {
    if (panel.visibilityState !== "hidden") return;
    hiding.delete(panel);
    panel.removeEventListener("visibilitychange", hidden);
    if (!main.hasFocus()) quietly(s.deps.focusMain);
  };
  hiding.add(panel);
  panel.addEventListener("visibilitychange", hidden);
  hidden();
}

function menuHidden(s: SpaceState, held: Held): void {
  if (held.box.measure()?.shown) held.setWide(true);
  else refocusMain(s, held);
}

// The client turns the panel narrow as a menu of the panel's own hides. It tells the change to its
// listeners one after the other before it draws, so asking the wide state back from the last
// listener keeps the panel wide: the narrow state is never drawn.
function keepWide(s: SpaceState, held: Held): () => void {
  const menus = panelMenusOf(boxRootOf(held.box));
  const changed = () => {
    if (s.held === held && !memberOf(menus, PANEL_MENUS.active)) menuHidden(s, held);
  };
  const heard = registerWith(memberOf(menus, PANEL_MENUS.changed), PANEL_MENUS.register, () =>
    quietly(changed),
  );
  return heard ? heard.off : () => {};
}

// False when following throws: the space then never opens, so it can never stay open unheard.
function follow(s: SpaceState, held: Held): boolean {
  const element = held.box.element();
  const panel = held.box.panelDocument();
  if (!element || !panel) return true;
  const changed = () => quietly(() => check(s, held));
  let stop = () => {};
  try {
    stop = s.deps.follow(element, panel, changed);
    const kept = keepWide(s, held);
    held.stop = () => {
      stop();
      kept();
    };
    return true;
  } catch {
    quietly(stop);
    return false;
  }
}

// The open narrow panel's box and the room beside it, or why the space cannot open.
function roomFor(s: SpaceState): Room | SpaceRefusal {
  const box = s.deps.places.quickAccess;
  const read = box?.measure();
  if (!box || !read) return "not-found";
  if (!read.shown) return "closed";
  const narrow = narrowIn(s, read);
  return typeof narrow === "string" ? narrow : { box, narrow };
}

function open(s: SpaceState): SpaceOpening {
  if (s.held) return s.held.answer;
  const room = roomFor(s);
  if (typeof room === "string") return refused(room);
  const setWide = widen(room.box);
  if (typeof setWide === "string") return refused(setWide);
  const held = hold(s, room, setWide);
  // The client may not have drawn the wide state yet, so it is asked back by the setter itself.
  if (!follow(s, held)) {
    quietly(() => setWide(false));
    return refused("refused");
  }
  s.held = held;
  tell(s.listeners);
  check(s, held);
  return held.answer;
}

const stateOf = (held: Held | null): QuickAccessSpaceState => {
  if (!held) return "closed";
  return held.area ? "open" : "opening";
};

/**
 * The space beside the panel, made over the places reader given.
 * @category Quick Access space
 */
export function spaceOver(deps: QuickAccessSpaceDeps): QuickAccessSpace {
  const s: SpaceState = { deps, listeners: new Set(), held: null };
  return Object.freeze({
    open: () => open(s),
    area: () => s.held?.area ?? null,
    state: () => stateOf(s.held),
    subscribe: (listener: () => void) => {
      s.listeners.add(listener);
      return () => {
        s.listeners.delete(listener);
      };
    },
  });
}

// Crossing these shares of the box inside the main window tells the panel turning wide or narrow.
const SHARES = [0, 0.25, 0.5, 0.75, 1];

interface Disconnecting {
  disconnect(): void;
}

const resizing = (view: Window, changed: () => void): Disconnecting => {
  view.addEventListener("resize", changed);
  return { disconnect: () => view.removeEventListener("resize", changed) };
};

function boxObservers(box: Element, changed: () => void): Disconnecting[] {
  const view = box.ownerDocument.defaultView;
  if (!view) return [];
  const made = [resizing(view, changed)];
  if (typeof view.IntersectionObserver === "function") {
    const placed = new view.IntersectionObserver(changed, { threshold: SHARES });
    placed.observe(box);
    made.push(placed);
  }
  if (typeof view.ResizeObserver === "function") {
    const sized = new view.ResizeObserver(changed);
    sized.observe(box);
    made.push(sized);
  }
  return made;
}

function panelObservers(panel: Document, changed: () => void): Disconnecting[] {
  const view = panel.defaultView;
  if (!view) return [];
  const made = [resizing(view, changed)];
  if (typeof view.MutationObserver === "function") {
    const selected = new view.MutationObserver(changed);
    selected.observe(panel, { subtree: true, attributeFilter: ["aria-selected"] });
    made.push(selected);
  }
  return made;
}

/**
 * Calls `changed` after the box moves into or out of the main window or changes its size, after
 * another tab of the strip is selected, and after the main window or the panel's window is
 * resized; answers the remover.
 * @category Quick Access space
 */
export function followSpace(box: Element, panel: Document, changed: () => void): () => void {
  const tellChange = () => changed();
  const made = [...boxObservers(box, tellChange), ...panelObservers(panel, tellChange)];
  return () => {
    for (const one of made) one.disconnect();
  };
}
