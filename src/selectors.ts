// What a CSS selector asks of an element, in the form a stylesheet gives its rules' selectors back:
// the names it cannot match without, and the choices its parentheses leave.

/** One way a selector can match, between its commas. */
interface Way {
  // The selector with its parentheses taken out.
  text: string;
  // The selectors in its parentheses, less what `:not()` turns away.
  readonly choices: (readonly Way[])[];
}

/** A selector's list: it matches when one of its ways does. */
export type Selector = readonly Way[];

const ATTRIBUTE = String.raw`\[(?:"(?:\\.|[^"\\])*"|[^\]"])*\]`;
const NAME = String.raw`(?:\\.|[\w-]|[^\x00-\x7f])+`;

const TOKENS = new RegExp(String.raw`${ATTRIBUTE}|\\.|:[\w-]+\(|[(),]|[^\[\\:(),]+|.`, "g");

// The ones whose parentheses hold no selector, but for what follows the `of` of `:nth-child()`.
const ARGUMENT = /^:(?:lang|dir|nth-[\w-]+|state|part|highlight|view-transition[\w-]*)\($/;
const BEFORE_OF = /^[\w+\s-]*?\sof\s/;

function choiceIn(token: string, list: Way[]): Way[] {
  if (token === ":not(") return [];
  if (!ARGUMENT.test(token)) return list;
  const [first, ...others] = list as [Way, ...Way[]];
  const text = first.text.replace(BEFORE_OF, "");
  return text === first.text ? [] : [{ ...first, text }, ...others];
}

function take(ways: Way[], token: string, rest: string[]): void {
  const way = ways.at(-1) as Way;
  if (token === ",") ways.push({ text: "", choices: [] });
  else if (!token.endsWith("(")) way.text += token;
  else {
    const list = choiceIn(token, waysIn(rest));
    if (list.length > 0) way.choices.push(list);
  }
}

function waysIn(rest: string[]): Way[] {
  const ways: Way[] = [{ text: "", choices: [] }];
  for (;;) {
    const token = rest.shift();
    if (token === undefined || token === ")") return ways;
    take(ways, token, rest);
  }
}

export const selectorOf = (text: string): Selector => waysIn(text.match(TOKENS) ?? []);

// Classes, ids and attributes, with the pseudo-classes and elements beside them told apart.
const MARKS = new RegExp(`${ATTRIBUTE}|[.#]${NAME}|:+${NAME}|${NAME}`, "g");
// An element only a page of its author's has.
const OWN_ELEMENT = /^[a-z][^:]*-/;
const isMark = (mark: string) => /^[.#[]/.test(mark) || OWN_ELEMENT.test(mark);

// An attribute stands by its name, but for the class and the id, whose text says whose they are.
const attributeOf = (mark: string) =>
  /^\[(?:class|id)\b/.test(mark) ? mark : (/^\[[^\]~|^$*=\s]+/.exec(mark)?.[0] ?? mark);

/**
 * The names a text of selectors uses: `.class`, `#id`, `[attribute` and an element of its author's
 * own, such as `my-panel`.
 */
export const marksIn = (text: string): string[] =>
  (text.match(MARKS) ?? []).filter(isMark).map(attributeOf);

/** Whether one of a selector's ways asks for no name but the ones `known` tells. */
export const asksOnly = (selector: Selector, known: (mark: string) => boolean): boolean =>
  selector.some(
    ({ text, choices }) =>
      marksIn(text).every(known) && choices.every((choice) => asksOnly(choice, known)),
  );

/** Every name a selector asks for, in any of its ways. */
export const marksOf = (selector: Selector): string[] =>
  selector.flatMap(({ text, choices }) => [...marksIn(text), ...choices.flatMap(marksOf)]);
