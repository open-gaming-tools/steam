// An element of another party's among the client's, which goes back to its own spot each time
// something changes there, up to a limit that ends the test whatever the package does.
const LIMIT = 1_000;

export interface Neighbor {
  readonly element: HTMLElement;
  /** How many times it moved, or acted, since it came. */
  moves(): number;
  leave(): void;
}

/** Calls `act` after each change of the parent's children; it answers whether it did anything. */
export function neighborIn(parent: Element, act: (element: HTMLElement) => boolean): Neighbor {
  const element = document.createElement("div");
  element.id = "neighbor";
  let moves = 0;
  const changes = new MutationObserver(() => {
    if (moves < LIMIT && act(element)) moves++;
  });
  changes.observe(parent, { childList: true });
  act(element);
  return {
    element,
    moves: () => moves,
    leave: () => {
      changes.disconnect();
      element.remove();
    },
  };
}

/** Stays right beside an element of the client's, in a parent's last place without one. */
export const beside =
  (parent: Element, where: "beforebegin" | "afterend" | "last", client?: Element | null) =>
  (element: HTMLElement): boolean => {
    const there = {
      beforebegin: client?.previousElementSibling,
      afterend: client?.nextElementSibling,
      last: parent.lastElementChild,
    }[where];
    if (there === element) return false;
    if (where === "last") parent.append(element);
    else client?.insertAdjacentElement(where, element);
    return true;
  };

/** Takes every section out of the parent. */
export const takingOut = (parent: Element, mark: string) => (): boolean => {
  const sections = Array.from(parent.children).filter((one) => one.hasAttribute(mark));
  for (const one of sections) one.remove();
  return sections.length > 0;
};
