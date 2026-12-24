// Reads of a document's stylesheets: the class names their selectors use and their keyframes. A
// sheet of another origin keeps its rules to itself and is passed over. Each sheet is read once and
// what it holds is kept for it, so a later read of the same sheet costs nothing; a sheet the
// document gets anew, or one whose list of rules grows or shrinks, is read again. A sheet
// that swaps rules without changing their count keeps what was read from it.
import { type Selector, marksIn, marksOf, selectorOf } from "./selectors";

function rulesOf(sheet: CSSStyleSheet): ArrayLike<CSSRule> {
  try {
    return sheet.cssRules;
  } catch {
    return [];
  }
}

// Every rule of a sheet, the ones held in other rules included.
function* rulesIn(rules: ArrayLike<CSSRule>): Generator<CSSRule> {
  for (const rule of Array.from(rules)) {
    yield rule;
    const { cssRules } = rule as Partial<CSSGroupingRule>;
    if (cssRules) yield* rulesIn(cssRules);
  }
}

// What a read of a sheet's rules gives, kept for the sheet until their count changes.
function keptPerSheet<T>(read: (rules: Iterable<CSSRule>) => T): (sheet: CSSStyleSheet) => T {
  const kept = new WeakMap<CSSStyleSheet, { readonly count: number; readonly holds: T }>();
  return (sheet) => {
    const rules = rulesOf(sheet);
    const known = kept.get(sheet);
    if (known?.count === rules.length) return known.holds;
    const holds = read(rulesIn(rules));
    kept.set(sheet, { count: rules.length, holds });
    return holds;
  };
}

interface SheetHolds {
  readonly classes: ReadonlySet<string>;
  readonly keyframes: ReadonlyMap<string, CSSKeyframesRule>;
  // The custom properties its rules for the document's root declare.
  readonly rootProperties: ReadonlySet<string>;
  // The ids and the attributes its selectors use.
  readonly marks: ReadonlySet<string>;
}

// A class in a selector: a dot and the name, up to the first character no name holds.
const CLASS = /\.((?:\\.|[\w-])+)/g;

const ROOT = /(?:^|,)\s*:root\s*(?:,|$)/;

const customProperties = (rule: CSSRule): string[] =>
  Array.from((rule as Partial<CSSStyleRule>).style ?? []).filter((name) => name.startsWith("--"));

type Noted = {
  readonly [Kind in "classes" | "rootProperties" | "marks"]: Set<string>;
};

const addAll = (names: Set<string>, more: Iterable<string>) => {
  for (const name of more) names.add(name);
};

function noteSelector(rule: CSSRule, noted: Noted) {
  const selector = (rule as Partial<CSSStyleRule>).selectorText;
  if (!selector) return;
  for (const [, name] of selector.matchAll(CLASS)) noted.classes.add(name as string);
  if (ROOT.test(selector)) addAll(noted.rootProperties, customProperties(rule));
  if (/[#[]/.test(selector)) addAll(noted.marks, marksIn(selector));
}

const holdsOf = keptPerSheet((rules): SheetHolds => {
  const noted: Noted = { classes: new Set(), rootProperties: new Set(), marks: new Set() };
  const keyframes = new Map<string, CSSKeyframesRule>();
  for (const rule of rules) {
    noteSelector(rule, noted);
    const { name } = rule as Partial<CSSKeyframesRule>;
    if (typeof name === "string") keyframes.set(name, rule as CSSKeyframesRule);
  }
  return { ...noted, keyframes };
});

/** The custom properties a rule sets, and the selectors an element has to match for them, all. */
export interface Declared {
  readonly over: readonly Selector[];
  readonly properties: readonly string[];
}

// A scope with no start is of the element its sheet sits in, which no selector tells.
const NOWHERE: Selector = [];

// A rule's own selector, the start of a scope, and nothing for the rules that only group others.
function selectorIn(rule: CSSRule): Selector | undefined {
  const { selectorText } = rule as Partial<CSSStyleRule>;
  if (selectorText) return selectorOf(selectorText);
  if (!("start" in rule)) return undefined;
  return typeof rule.start === "string" ? selectorOf(rule.start) : NOWHERE;
}

function selectorsOver(rule: CSSRule): Selector[] {
  const found: Selector[] = [];
  for (let at: CSSRule | null | undefined = rule; at; at = at.parentRule) {
    const selector = selectorIn(at);
    if (selector) found.push(selector);
  }
  return found;
}

/** What a sheet dresses: the names its selectors ask for, and the custom properties it sets. */
export const dressedBy = keptPerSheet((rules) => {
  const names = new Set<string>();
  const declared: Declared[] = [];
  for (const rule of rules) {
    addAll(names, marksOf(selectorIn(rule) ?? NOWHERE));
    const properties = customProperties(rule);
    if (properties.length > 0) declared.push({ over: selectorsOver(rule), properties });
  }
  return { names: names as ReadonlySet<string>, declared: declared as readonly Declared[] };
});

const sheetsIn = (document: Document): SheetHolds[] =>
  Array.from(document.styleSheets, (sheet) => holdsOf(sheet));

/** One of a document's stylesheets, with what is kept of it. */
export interface SheetRead {
  readonly sheet: CSSStyleSheet;
  readonly holds: SheetHolds;
  /** Whether the client put it there, rather than another party. */
  readonly clients: boolean;
  readonly readable: boolean;
}

// The client links its own sheets from the address it serves its interface at.
const CLIENT_SHEETS = "https://steamloopback.host/";

const isClients = (sheet: CSSStyleSheet) =>
  sheet.ownerNode?.nodeName === "LINK" && (sheet.href ?? "").startsWith(CLIENT_SHEETS);

function isReadable(sheet: CSSStyleSheet): boolean {
  try {
    return sheet.cssRules !== null;
  } catch {
    return false;
  }
}

/** The document's stylesheets that are not turned off. */
export const sheetsOf = (document: Document): SheetRead[] =>
  Array.from(document.styleSheets)
    .filter((sheet) => !sheet.disabled)
    .map((sheet) => ({
      sheet,
      holds: holdsOf(sheet),
      clients: isClients(sheet),
      readable: isReadable(sheet),
    }));

/**
 * Which of the class names a selector of the document's stylesheets uses.
 * @category Classes
 */
export function namedInSheets(
  document: Document | null,
  names: Iterable<string>,
): ReadonlySet<string> {
  const sheets = document ? sheetsIn(document) : [];
  return new Set([...names].filter((name) => sheets.some((sheet) => sheet.classes.has(name))));
}

const endsAt = (frame: CSSKeyframeRule) =>
  frame.keyText.split(",").some((key) => ["100%", "to"].includes(key.trim()));

/**
 * The frame the document's keyframes of this name end on: its `100%` or `to` frame, else its last
 * one; undefined without them.
 * @category Look
 */
export function endKeyframe(document: Document, name: string): CSSKeyframeRule | undefined {
  const found = sheetsIn(document)
    .map((sheet) => sheet.keyframes.get(name))
    .filter(Boolean)
    .at(-1);
  const frames = Array.from(found?.cssRules ?? []) as CSSKeyframeRule[];
  return frames.filter(endsAt).at(-1) ?? frames.at(-1);
}
