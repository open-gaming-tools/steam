import { describe, expect, it } from "vitest";
import { collectionFilterFormOf } from "../src/engine";

// The options a filter asks of each group that holds any, with "any" where one is enough.
function optionsOf(filter: unknown) {
  const form = collectionFilterFormOf(filter);
  if (typeof form === "string") return form;
  const asked = form.filterGroups.map(({ rgOptions, bAcceptUnion }, at) => [
    at,
    bAcceptUnion ? "any" : "all",
    ...rgOptions,
  ]);
  return asked.filter((group) => group.length > 2);
}

describe("a dynamic collection's filter", () => {
  it("is nine groups, the first one open, with no text", () => {
    const form = collectionFilterFormOf({ tags: { all: [19] } });
    expect(form).toMatchObject({ nFormatVersion: 2, strSearchText: "", setSuggestions: {} });
    const groups = typeof form === "string" ? [] : form.filterGroups;
    expect(groups.map((group) => group.bAcceptUnion)).toEqual([true, ...Array(8).fill(false)]);
  });

  it("asks each part of its own group, every option once", () => {
    const filter = {
      states: { any: ["installed", "played"] },
      features: { all: ["deck-playable", "local-multiplayer"] },
      tags: { any: [19, 492, 19] },
      languages: { all: ["en", "pt-BR"] },
      categories: { all: [22] },
    };
    expect(optionsOf(filter)).toEqual([
      [1, "any", 1, 3],
      [2, "all", 13, 27],
      [4, "any", 19, 492],
      [7, "all", 0, 22],
      [8, "all", 22],
    ]);
  });

  it("asks for the client's own Simplified Chinese, not the one of Steam China", () => {
    expect(optionsOf({ languages: { any: ["zh-CN"] } })).toEqual([[7, "any", 6]]);
  });

  it("is refused when it asks for what no option chooses exactly", () => {
    const inexact = [
      { text: { all: ["portal"] } },
      { kinds: { all: ["game"] } },
      { features: { all: ["deck-verified", "vr"] } },
      { states: { all: ["toString"] } },
      { languages: { all: ["ar"] } },
      { tags: { all: [0] } },
      { categories: { any: ["22"] } },
    ];
    for (const filter of inexact) expect(optionsOf(filter)).toBe("not-exact");
  });

  it("is refused when it asks for nothing or is not in its form", () => {
    const bad = [
      undefined,
      {},
      { tags: undefined },
      { tags: [19] },
      { tags: { all: [] } },
      { tags: { some: [19] } },
      { tags: { all: Object.assign([19], { 2: 492 }) } },
      { states: { any: Array(1) } },
      { tags: { all: [19, undefined] } },
      { tags: { any: [492], all: [19] } },
      { tags: { all: [19] }, states: null },
    ];
    for (const filter of bad) expect(optionsOf(filter)).toBe("bad-filter");
  });
});
