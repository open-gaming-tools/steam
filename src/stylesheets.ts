// Reads of a document's stylesheets: the class names their selectors use and their keyframes. A
// sheet of another origin keeps its rules to itself and is passed over. Each sheet is gone through
// once and what it holds is kept for it, so a later read costs no walk of its rules; a sheet the
// document gets anew, or one whose list of rules grows or shrinks, is gone through again. A sheet
// that swaps rules without changing their count keeps what was read from it.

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

interface SheetHolds {
  readonly rules: number;
  readonly classes: ReadonlySet<string>;
  readonly keyframes: ReadonlyMap<string, CSSKeyframesRule>;
}

const HOLDS = new WeakMap<CSSStyleSheet, SheetHolds>();

// A class in a selector: a dot and the name, up to the first character no name holds.
const CLASS = /\.([\w-]+)/g;

function note(rule: CSSRule, classes: Set<string>, keyframes: Map<string, CSSKeyframesRule>) {
  const selector = (rule as Partial<CSSStyleRule>).selectorText;
  if (selector) for (const [, name] of selector.matchAll(CLASS)) classes.add(name as string);
  const name = (rule as Partial<CSSKeyframesRule>).name;
  if (typeof name === "string") keyframes.set(name, rule as CSSKeyframesRule);
}

function holdsOf(sheet: CSSStyleSheet): SheetHolds {
  const rules = rulesOf(sheet);
  const known = HOLDS.get(sheet);
  if (known?.rules === rules.length) return known;
  const classes = new Set<string>();
  const keyframes = new Map<string, CSSKeyframesRule>();
  for (const rule of rulesIn(rules)) note(rule, classes, keyframes);
  const holds = { rules: rules.length, classes, keyframes };
  HOLDS.set(sheet, holds);
  return holds;
}

const sheetsIn = (document: Document): SheetHolds[] =>
  Array.from(document.styleSheets, (sheet) => holdsOf(sheet));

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
