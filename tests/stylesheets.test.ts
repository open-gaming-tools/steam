import { describe, expect, it } from "vitest";
import { endKeyframe, namedInSheets } from "../src/stylesheets";

// A sheet of plain rules that counts how often a rule's selector or name is read.
function countingSheet(selectors: string[]) {
  let reads = 0;
  const rule = (text: string) => ({
    get selectorText() {
      reads++;
      return text;
    },
  });
  const frames = { cssRules: [{ keyText: "0%" }, { keyText: "to" }] };
  const keyframes = {
    get name() {
      reads++;
      return "glow";
    },
    ...frames,
  };
  const sheet = { cssRules: [...selectors.map(rule), keyframes] };
  const document = { styleSheets: [sheet] } as unknown as Document;
  return { document, sheet, rule, reads: () => reads };
}

describe("the stylesheets", () => {
  it("goes through a sheet's rules once for every later read", () => {
    const { document, reads } = countingSheet([".a .b", ".c:hover", "div > .d-e"]);
    expect(namedInSheets(document, ["a", "d-e", "f"])).toEqual(new Set(["a", "d-e"]));
    const once = reads();
    expect(namedInSheets(document, ["b", "c"])).toEqual(new Set(["b", "c"]));
    expect(endKeyframe(document, "glow")?.keyText).toBe("to");
    expect(reads()).toBe(once);
  });

  it("goes through a sheet again once its rules change in number", () => {
    const { document, sheet, rule } = countingSheet([".a"]);
    expect(namedInSheets(document, ["g"]).size).toBe(0);
    sheet.cssRules.push(rule(".g") as never);
    expect(namedInSheets(document, ["g"])).toEqual(new Set(["g"]));
  });

  it("tells a class from the start of a longer name", () => {
    const { document } = countingSheet([".toggle-on", ".on_off"]);
    expect(namedInSheets(document, ["toggle", "on", "toggle-on", "on_off"])).toEqual(
      new Set(["toggle-on", "on_off"]),
    );
    expect(namedInSheets(null, ["toggle-on"]).size).toBe(0);
  });
});
