// The focus of an area's targets, shown by the class the client's navigation puts on what has the
// focus. The client may tell a target of the focus and put no class on it: it is put here then,
// and is the client's again as soon as the client writes its own.
import { FOCUS_CLASS } from "./native-focus";

/** What the client tells a target that took the focus. */
export const FOCUSED = "vgp_onfocus";
const BLURRED = "vgp_onblur";

export interface FocusRing {
  /** Shows or hides the ring by what `mayShow` answers now. */
  check(): void;
  /** Takes the ring away until a target of the area is told of the focus again. */
  off(): void;
  /** Takes the ring away and stops hearing the area. */
  stop(): void;
}

export interface FocusRingDeps {
  readonly mayShow: () => boolean;
  /** Called as a target of the area is told of the focus, before its ring shows; answers whether
   *  the focus stays there. */
  readonly focused: () => boolean;
  /** Called after the nodes or the classes below the area change, but for the ring's own. */
  readonly changed: () => void;
}

interface Lit {
  readonly element: Element;
  /** Its classes without the ring; left out once the client writes the ring itself. */
  bare?: string | undefined;
  /** Its classes as the ring was put; left out while there is none. */
  ringed?: string | undefined;
}

const classesOf = (element: Element): string => element.getAttribute("class") ?? "";

const isRinged = (element: Element): boolean => element.classList.contains(FOCUS_CLASS);

const isClients = (at: Lit, now: string): boolean => isRinged(at.element) && now !== at.ringed;

/** Shows which target in the area has the focus from what the client tells the targets. */
export function focusRingIn(area: Element, deps: FocusRingDeps): FocusRing {
  const page = area.ownerDocument;
  const Observer = page.defaultView?.MutationObserver;
  const observer = Observer && new Observer(() => changed());
  let lit: Lit | undefined;

  // The ring's own change is told to nobody; one of somebody else's just before it still is.
  const write = (element: Element, isOn: boolean) => {
    const isPending = (observer?.takeRecords().length ?? 0) > 0;
    element.classList.toggle(FOCUS_CLASS, isOn);
    observer?.takeRecords();
    if (isPending) deps.changed();
  };
  const put = (at: Lit) => {
    at.bare = classesOf(at.element);
    write(at.element, true);
    at.ringed = classesOf(at.element);
  };
  const clear = (at: Lit) => {
    if (at.ringed !== undefined) write(at.element, false);
    at.ringed = undefined;
  };
  const off = () => {
    const at = lit;
    lit = undefined;
    if (at) clear(at);
  };
  const settle = (at: Lit) => {
    if (!deps.mayShow()) clear(at);
    else if (at.ringed === undefined) put(at);
  };
  const check = () => {
    if (lit?.bare !== undefined) settle(lit);
  };
  // Another class drawn on the target takes the ring with it; the client takes the ring alone.
  const lost = (at: Lit, now: string) => {
    at.ringed = undefined;
    at.bare = now === at.bare ? undefined : now;
    check();
  };
  const keep = (at: Lit, now: string) => {
    if (isClients(at, now)) at.bare = undefined;
    else if (at.ringed !== undefined && now !== at.ringed) lost(at, now);
  };
  const changed = () => {
    if (lit?.bare !== undefined) keep(lit, classesOf(lit.element));
    deps.changed();
  };
  const focused = ({ target }: Event) => {
    off();
    const element = target as Element;
    if (!deps.focused() || isRinged(element)) return;
    lit = { element, bare: classesOf(element) };
    check();
  };
  // Another program's area is told of the focus too, and nothing of it is heard here otherwise.
  const elsewhere = ({ target }: Event) => {
    if (!area.contains(target as Element)) off();
  };
  const blurred = ({ target }: Event) => {
    if (target === lit?.element) off();
  };

  observer?.observe(area, { childList: true, subtree: true, attributeFilter: ["class"] });
  page.addEventListener(FOCUSED, elsewhere, true);
  area.addEventListener(FOCUSED, focused, true);
  area.addEventListener(BLURRED, blurred, true);
  const stop = () => {
    observer?.disconnect();
    page.removeEventListener(FOCUSED, elsewhere, true);
    area.removeEventListener(FOCUSED, focused, true);
    area.removeEventListener(BLURRED, blurred, true);
    off();
  };
  return { check, off, stop };
}
