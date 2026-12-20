// Reads of a document's stylesheets: the class names their selectors use and their keyframes. A
// sheet of another origin keeps its rules to itself and is passed over.

function rulesOf(sheet: CSSStyleSheet): ArrayLike<CSSRule> {
  try {
    return sheet.cssRules;
  } catch {
    return [];
  }
}

// Every rule of the document's sheets, the ones held in other rules included.
function* rulesIn(rules: ArrayLike<CSSRule>): Generator<CSSRule> {
  for (const rule of Array.from(rules)) {
    yield rule;
    const { cssRules } = rule as Partial<CSSGroupingRule>;
    if (cssRules) yield* rulesIn(cssRules);
  }
}

function* documentRules(document: Document): Generator<CSSRule> {
  for (const sheet of Array.from(document.styleSheets)) yield* rulesIn(rulesOf(sheet));
}

// A class's own pattern in a selector, not the start of a longer name.
const classPattern = (name: string) => new RegExp(`\\.${name}(?![\\w-])`);

function seenIn(selector: string, left: Map<string, RegExp>, seen: Set<string>): void {
  for (const [name, pattern] of left) {
    if (!pattern.test(selector)) continue;
    seen.add(name);
    left.delete(name);
  }
}

/**
 * Which of the class names a selector of the document's stylesheets uses.
 * @category Classes
 */
export function namedInSheets(
  document: Document | null,
  names: Iterable<string>,
): ReadonlySet<string> {
  const left = new Map([...new Set(names)].map((name) => [name, classPattern(name)] as const));
  const seen = new Set<string>();
  if (document) seenInRules(documentRules(document), left, seen);
  return seen;
}

function seenInRules(rules: Iterable<CSSRule>, left: Map<string, RegExp>, seen: Set<string>) {
  for (const rule of rules) {
    if (left.size === 0) return;
    const selector = (rule as Partial<CSSStyleRule>).selectorText;
    if (selector) seenIn(selector, left, seen);
  }
}

const endsAt = (frame: CSSKeyframeRule) =>
  frame.keyText.split(",").some((key) => ["100%", "to"].includes(key.trim()));

/**
 * The frame the document's keyframes of this name end on: its `100%` or `to` frame, else its last
 * one; undefined without them.
 * @category Look
 */
export function endKeyframe(document: Document, name: string): CSSKeyframeRule | undefined {
  let found: CSSKeyframesRule | undefined;
  for (const rule of documentRules(document))
    if ((rule as Partial<CSSKeyframesRule>).name === name) found = rule as CSSKeyframesRule;
  const frames = Array.from(found?.cssRules ?? []) as CSSKeyframeRule[];
  return frames.filter(endsAt).at(-1) ?? frames.at(-1);
}
