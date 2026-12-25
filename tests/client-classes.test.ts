import { describe, expect, it, onTestFinished } from "vitest";
import { classMapOf, classMapsOf } from "../src/class-maps";
import { RECORDED_CLASSES, type RecordedClasses, classesOver } from "../src/client-classes";
import { createClientClasses } from "../src/index";

const item = {
  LibraryItemBox: "_8yMpZzQWXLQ-",
  Draggable: "t6zEpkXPr10-",
  Focused: "x1Ab2Cd3E4F-",
};
const row = { BasicGameCarousel: "a1b2c3d4e5f-", CarouselGameLabel: "b2c3d4e5f6g-" };

// The test document with one stylesheet naming the classes given, taken off when the test ends.
function sheetWith(...names: string[]): Document {
  const style = document.createElement("style");
  style.textContent = names.map((name) => `.${name} > .other:hover { color: red; }`).join("\n");
  document.head.append(style);
  onTestFinished(() => style.remove());
  return document;
}

describe("class maps", () => {
  it("takes an object of class names, frozen, with their shared start", () => {
    expect(classMapOf({ Box: "panel_Box_1x", Row: "panel_Row_2y" })).toEqual({
      prefix: "panel_",
      classes: { Box: "panel_Box_1x", Row: "panel_Row_2y" },
    });
    expect(classMapOf(item)?.prefix).toBe("");
    expect(Object.isFrozen(classMapOf(item)?.classes)).toBe(true);
  });

  it("leaves out the values that are not class names, as a style module's breakpoints", () => {
    const module = {
      BreakNarrow: 854,
      narrowWidth: "854px",
      Card: "a1b2-",
      Row: "c3d4-",
      Wide: "",
    };
    expect(classMapOf(module)?.classes).toEqual({ Card: "a1b2-", Row: "c3d4-" });
    const classes = classesOver({ maps: () => [{ ...item, BreakWide: 1280 }], document: null });
    expect(classes.report().groups.libraryItem).toBe("given");
  });

  it("leaves out what is not one", () => {
    const getter = Object.defineProperty({ Box: "a1-" }, "Row", {
      get: () => "b2-",
      enumerable: true,
    });
    for (const value of [
      null,
      "a1-",
      ["a1-", "b2-"],
      { Box: "a1-" },
      { Box: "a1-", Row: "two words" },
      { Box: "a1-", Row: 3 },
      getter,
      new (class {
        Box = "a1-";
        Row = "b2-";
      })(),
    ])
      expect(classMapOf(value)).toBeUndefined();
  });

  it("tells maps that share a start apart by their order, and takes each value once", () => {
    const a = { Box: "panel_Box_1x", Row: "panel_Row_2y" };
    const b = { Tab: "panel_Tab_3z", Bar: "panel_Bar_4w" };
    expect(classMapsOf([a, b, a, {}]).map((map) => [map.prefix, map.order])).toEqual([
      ["panel_", 0],
      ["panel_", 1],
    ]);
  });
});

describe("the client's classes", () => {
  it("gives a group from the maps given, by key and back", () => {
    const classes = classesOver({
      maps: () => [{ Other: "z9-", More: "y8-" }, item, row],
      document: null,
    });
    expect(classes.group("libraryItem")).toEqual(item);
    expect(classes.className("libraryItem", "Draggable")).toBe("t6zEpkXPr10-");
    expect(classes.className("libraryItem", "toString")).toBeUndefined();
    expect(classes.keyOf("b2c3d4e5f6g-")).toEqual({ group: "gameRow", key: "CarouselGameLabel" });
    expect(classes.keyOf("z9-")).toBeUndefined();
    expect(classes.report()).toEqual({
      maps: 3,
      groups: {
        libraryItem: "given",
        gameRow: "given",
        settingRow: "not-in-page",
        toggle: "not-in-page",
        dialogButton: "not-in-page",
      },
    });
  });

  it("gives no group two maps disagree on", () => {
    const other = { ...item, LibraryItemBox: "q1w2e3r4t5y-" };
    const classes = classesOver({ maps: () => [item, other, { ...item }], document: null });
    expect(classes.group("libraryItem")).toBeUndefined();
    expect(classes.report().groups.libraryItem).toBe("ambiguous");
  });

  it("asks for the maps again while a group is missing, and keeps a group found", () => {
    let given: unknown[] = [];
    let asked = 0;
    const classes = classesOver({
      maps: () => {
        asked++;
        return given;
      },
      document: null,
    });
    expect(classes.group("libraryItem")).toBeUndefined();
    given = [item];
    expect(classes.group("libraryItem")).toEqual(item);
    given = [];
    expect(classes.group("libraryItem")).toEqual(item);
    expect(asked).toBe(3);
  });

  it("gives the recorded names once the page's stylesheets hold those of the group's keys", () => {
    const recorded: RecordedClasses[] = [
      { builds: [{ build: "1" }], groups: { libraryItem: item } },
    ];
    const full = classesOver({
      document: sheetWith(item.LibraryItemBox, item.Draggable),
      recorded,
    });
    expect(full.group("libraryItem")).toEqual(item);
    expect(full.report().groups.libraryItem).toBe("recorded");
  });

  it("gives its own recorded names on a page that holds them", () => {
    const [own] = RECORDED_CLASSES;
    const names = [own?.groups.gameRow?.BasicGameCarousel, own?.groups.gameRow?.CarouselGameLabel];
    const classes = classesOver({ document: sheetWith(...names.map(String)) });
    expect(classes.report().groups).toEqual({
      libraryItem: "not-in-page",
      gameRow: "recorded",
      settingRow: "not-in-page",
      toggle: "not-in-page",
      dialogButton: "not-in-page",
    });
    expect(classes.keyOf(String(names[1]))).toEqual({ group: "gameRow", key: "CarouselGameLabel" });
  });

  it("records the card's and the row's names for the builds their names were read on", () => {
    const record = RECORDED_CLASSES.find((one) => one.groups.libraryItem && one.groups.gameRow);
    expect(record?.builds.map((one) => one.build)).toEqual([
      "1797291921",
      "1797451042",
      "1797808375",
      "1797911173",
      "1798075442",
    ]);
  });

  it("takes no recorded group that lacks a name for one of its keys", () => {
    const recorded: RecordedClasses[] = [
      { builds: [], groups: { libraryItem: { LibraryItemBox: item.LibraryItemBox } } },
    ];
    const classes = classesOver({ document: sheetWith(item.LibraryItemBox), recorded });
    expect(classes.report().groups.libraryItem).toBe("not-in-page");
  });

  it("gives no recorded names a page holds only some of", () => {
    const recorded: RecordedClasses[] = [
      { builds: [{ build: "1" }], groups: { libraryItem: item } },
    ];
    const part = classesOver({ document: sheetWith("_8yMpZzQWXLQ-"), recorded });
    expect(part.group("libraryItem")).toBeUndefined();
    expect(part.report().groups.libraryItem).toBe("not-in-page");
    expect(classesOver({ document: null, recorded }).report().groups.libraryItem).toBe(
      "not-in-page",
    );
  });

  it("gives the row and switch names recorded for a build once the page uses them", () => {
    const record = RECORDED_CLASSES.find((one) => one.groups.toggle);
    const keys = ["Toggle", "ToggleRail", "ToggleSwitch"] as const;
    const names = keys.map((key) => String(record?.groups.toggle?.[key]));
    const classes = classesOver({ document: sheetWith(...names) });
    expect(classes.report().groups.toggle).toBe("recorded");
    expect(classes.className("toggle", "On")).toBe(record?.groups.toggle?.On);
  });

  it("counts maps it cannot be given as none", () => {
    const classes = classesOver({
      maps: () => {
        throw new Error("no modules");
      },
      document: null,
    });
    expect(classes.report()).toMatchObject({ maps: 0, groups: { libraryItem: "not-in-page" } });
  });

  it("prefers the maps given to the recorded names", () => {
    const recorded: RecordedClasses[] = [
      { builds: [], groups: { libraryItem: { ...item, Draggable: "old1-" } } },
    ];
    const classes = classesOver({ maps: () => [item], document: sheetWith("old1-"), recorded });
    expect(classes.report().groups.libraryItem).toBe("given");
  });

  it("reads the global document by default and throws nothing on a sheet it cannot read", () => {
    const page = sheetWith("a1-");
    Object.defineProperty(page.styleSheets[0], "cssRules", {
      get: () => {
        throw new DOMException("cross-origin");
      },
    });
    expect(classesOver({ document: page }).report().maps).toBe(0);
    expect(createClientClasses().report().groups.gameRow).toBe("not-in-page");
  });
});
