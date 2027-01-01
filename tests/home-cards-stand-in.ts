// Cards in a row of recent games, laid out by numbers of the tests' own.
import { RECORDED_CLASSES } from "../src/client-classes";

const names = RECORDED_CLASSES[0]?.groups.libraryItem ?? {};

export interface Card {
  kind?: "Portrait" | "Landscape" | "other";
  left: number;
  width: number;
  height?: number;
  /** How much larger it is drawn than it is laid out. */
  scale?: number;
  focus?: string;
}

const laid = (element: HTMLElement, name: string, value: number) =>
  Object.defineProperty(element, name, { value, configurable: true });

export function size(element: HTMLElement, { left, width, height = 30, scale = 1 }: Card): void {
  laid(element, "offsetWidth", Math.round(width));
  laid(element, "offsetHeight", Math.round(height));
  element.getBoundingClientRect = () => new DOMRect(left, 0, width * scale, height * scale);
}

function cardOf(card: Card): HTMLElement {
  const element = document.createElement("div");
  const kind = names[card.kind ?? "Portrait"] ?? "other";
  element.className = `${names.LibraryItemBox} ${kind} ${card.focus ?? ""}`;
  size(element, card);
  return element;
}

export function itemOf(card: Card | null): HTMLElement {
  const item = document.createElement("div");
  const inner = item.appendChild(document.createElement("div"));
  if (card) inner.append(cardOf(card));
  return item;
}

export function blockOf(cards: readonly (Card | null)[]): HTMLElement {
  const block = document.createElement("div");
  const row = block.appendChild(document.createElement("div"));
  row.setAttribute("role", "list");
  row.append(...cards.map(itemOf));
  document.body.replaceChildren(block);
  return block;
}

export const cardsIn = (block: Element) =>
  Array.from(block.querySelectorAll<HTMLElement>(`.${names.LibraryItemBox}`));

export const WIDE: Card = { kind: "Landscape", left: 0, width: 60 };
export const ONE: Card = { left: 75, width: 20 };
export const TWO: Card = { left: 100, width: 20 };
export const THREE: Card = { left: 125, width: 20 };
export const SIZES = {
  portrait: { width: 20, height: 30 },
  wide: { width: 60, height: 30 },
  gap: 5,
};
