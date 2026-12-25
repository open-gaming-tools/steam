import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createThemePresence } from "../src/index";

const FIELD = "kwxrGJQL5-4-";
const CLIENT = `
  :root { --radius-sm: 2px; }
  .${FIELD} { color: white; }
  .row { --row-gap: 4px; }
  .GamepadMode [dir="rtl"], #popup [class*="big"] { color: white; }
`;

function put(page: Document, text: string, media = ""): HTMLStyleElement {
  const style = page.createElement("style");
  style.media = media;
  style.textContent = text;
  page.head.append(style);
  return style;
}

// The client's sheets come linked from its own address, which the test page cannot load: one sheet
// of the page stands for them, with a link as its owner.
function linked(page: Document, text: string, href: string) {
  const { cssRules } = put(page, text).sheet as CSSStyleSheet;
  return { cssRules, href, ownerNode: page.createElement("link"), disabled: false };
}

const ADDRESS = "https://steamloopback.host/css/library.css";

// A page with a window, the client's sheet in it, and the sheets a test puts there.
function clientPage(text = CLIENT, href = ADDRESS) {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  onTestFinished(() => frame.remove());
  const page = frame.contentDocument as Document;
  const client = linked(page, text, href);
  const stand = page.querySelector("style") as HTMLStyleElement;
  const more: unknown[] = [];
  Object.defineProperty(page, "styleSheets", {
    get: () => [
      client,
      ...more,
      ...Array.from(page.querySelectorAll("style"))
        .filter((style) => style !== stand)
        .map((style) => style.sheet),
    ],
  });
  return { page, more };
}

const presentWith = (text: string) => {
  const { page } = clientPage();
  put(page, text);
  return createThemePresence({ document: page }).present();
};

describe("whether a theme is on", () => {
  it("is false with the client's own sheets alone", () => {
    const { page } = clientPage();
    const theme = createThemePresence({ document: page });
    expect(theme.present()).toBe(false);
    expect(theme.report()).toEqual({
      clientSheets: 1,
      knownClasses: 1,
      otherSheets: 0,
      restyling: 0,
      unreadable: 0,
      following: false,
    });
  });

  it("is false beside a sheet that dresses pieces of its own", () => {
    expect(presentWith(".mine { --mine: 1px; --row-gap: 0; } :root { --other: red; }")).toBe(false);
    expect(presentWith(".row .mine { --radius-sm: 9px; }")).toBe(false);
    expect(presentWith("#mine { --radius-sm: 9px; }")).toBe(false);
  });

  it("is true with a sheet that sets a root property of the client's", () => {
    expect(presentWith(":root { --radius-sm: 9px; }")).toBe(true);
    expect(presentWith(".mine, body { --radius-sm: 9px; }")).toBe(true);
    expect(presentWith(".row { --radius-sm: 9px; }")).toBe(true);
  });

  it("is true with a sheet that styles a class of the client's", () => {
    expect(presentWith(`.mine .${FIELD}:hover { color: red; }`)).toBe(true);
    expect(presentWith(`@media all { .${FIELD} { color: red; } }`)).toBe(true);
    expect(presentWith(`.${FIELD}x { color: red; }`)).toBe(false);
  });

  it.each([
    ":root",
    "html.GamepadMode",
    ":root:where(:not(.GamepadMode))",
    ":root:not(.mine, #mine)",
    "body",
    "*",
    '[dir="ltr"] body',
    "#popup",
    ".mine, body",
    ":is(.mine, body)",
    ":root:lang(pt-BR)",
    "body:nth-child(n-1)",
    "div:nth-child(2n of .row)",
    ":root:not(:lang(pt-BR))",
  ])("is true with a root property set by %s", (selector) => {
    expect(presentWith(`${selector} { --radius-sm: 9px; }`)).toBe(true);
  });

  it.each([
    ".mine :is(a, button)",
    ":is(.mine, #mine) button",
    "[data-mine]",
    '[class^="mine_"]',
    "#mine",
    "my-panel span",
    ".mine:lang(pt-BR)",
    ":nth-child(2n of .mine)",
    ":nth-last-child(even of .mine, my-panel)",
    ".mine\\:row",
    ".row\\:mine",
    '.mine[title=".row, body"]',
  ])("is false with a root property set by %s", (selector) => {
    expect(presentWith(`${selector} { --radius-sm: 9px; }`)).toBe(false);
  });

  describe("with rules held in others", () => {
    // The test page's own parser leaves out what a rule nested in another holds.
    const SETS = { style: ["--radius-sm"] };
    // The rule comes first, then the ones above it.
    const presentUnder = (...holders: object[]) => {
      const { page, more } = clientPage();
      const rule = holders.reduceRight<object | null>(
        (above, one) => ({ ...one, parentRule: above }),
        null,
      );
      const cssRules = [{ ...rule, ...SETS }];
      more.push({ cssRules, ownerNode: page.createElement("style") });
      return createThemePresence({ document: page }).present();
    };

    it("asks for the names of every selector and scope above", () => {
      const button = { selectorText: "& button" };
      expect(presentUnder(button, { selectorText: ".mine" })).toBe(false);
      expect(presentUnder(button, {}, { selectorText: ".mine" })).toBe(false);
      expect(presentUnder(button, { selectorText: "body" })).toBe(true);
      expect(presentUnder({ selectorText: ":scope" }, { start: ".mine", end: null })).toBe(false);
      expect(presentUnder({ selectorText: ":scope" }, { start: null, end: null })).toBe(false);
      expect(presentUnder({ selectorText: "span" }, { start: "body", end: null })).toBe(true);
    });

    it("reads what a layer, a condition or a rule's own block holds", () => {
      expect(presentUnder({ selectorText: ":root" }, { name: "theme" })).toBe(true);
      expect(presentUnder({ selectorText: ":root" }, { conditionText: "all" })).toBe(true);
      expect(presentUnder({}, { selectorText: ".mine" })).toBe(false);
      expect(presentUnder({}, { selectorText: "body" })).toBe(true);
      expect(presentUnder({ keyText: "to" }, { name: "glow" })).toBe(false);
    });
  });

  it("takes no class a selector only turns away or quotes for one it styles", () => {
    expect(presentWith(`.mine:not(.${FIELD}) { color: red; }`)).toBe(false);
    expect(presentWith(`.mine[title=".${FIELD}"] { color: red; }`)).toBe(false);
    expect(presentWith(`.mine:is(.${FIELD}, a) { color: red; }`)).toBe(true);
  });

  it("is not known where the client uses none of the recorded classes", () => {
    const { page } = clientPage(":root { --radius-sm: 2px; }");
    const theme = createThemePresence({ document: page });
    expect(theme.present()).toBeUndefined();
    expect(theme.report()).toMatchObject({ clientSheets: 1, knownClasses: 0 });
    const sheet = put(page, `.${FIELD} { color: red; }`);
    expect(theme.present()).toBeUndefined();
    sheet.textContent = ":root { --radius-sm: 9px; }";
    expect(theme.present()).toBe(true);
  });

  it("counts a sheet linked from elsewhere as another party's, and none that is off", () => {
    const { page, more } = clientPage();
    const other = linked(page, ":root { --radius-sm: 9px; }", "https://example.com/a.css");
    page.querySelectorAll("style")[1]?.remove();
    more.push({ ...other, disabled: true });
    const theme = createThemePresence({ document: page });
    expect(theme.present()).toBe(false);
    more[0] = other;
    expect(theme.present()).toBe(true);
  });

  it("counts a sheet that cannot be read as no theme, and says how many there are", () => {
    const { page, more } = clientPage();
    more.push({
      ownerNode: page.createElement("style"),
      get cssRules() {
        throw new Error("denied");
      },
    });
    const theme = createThemePresence({ document: page });
    expect(theme.present()).toBe(false);
    expect(theme.report()).toMatchObject({ otherSheets: 1, unreadable: 1, restyling: 0 });
  });

  it("is not known without a document, nor before the client's sheets are in it", () => {
    expect(createThemePresence({ global: {} }).present()).toBeUndefined();
    const { page } = clientPage(CLIENT, "https://example.com/a.css");
    expect(createThemePresence({ document: page }).present()).toBeUndefined();
  });
});

describe("the notice of a theme put on or taken off", () => {
  function followed() {
    const { page } = clientPage();
    const tasks: (() => void)[] = [];
    const theme = createThemePresence({ document: page, later: (task) => tasks.push(task) });
    const callTasks = async () => {
      await Promise.resolve();
      for (const task of tasks.splice(0)) task();
    };
    return { page, theme, tasks, callTasks };
  }

  it("tells once as the first sheet comes and once as the last one goes", async () => {
    const { page, theme, callTasks } = followed();
    const heard = vi.fn();
    onTestFinished(theme.subscribe(heard));
    expect(theme.report().following).toBe(true);
    const first = put(page, ":root { --radius-sm: 9px; }");
    await callTasks();
    const second = put(page, `.${FIELD} { color: red; }`);
    first.textContent = ":root { --radius-sm: 8px; }";
    await callTasks();
    first.remove();
    await callTasks();
    expect(heard.mock.calls).toEqual([[true]]);
    second.remove();
    await callTasks();
    expect(heard.mock.calls).toEqual([[true], [false]]);
  });

  it("tells the change even when the answer was asked for before it", async () => {
    const { page, theme, callTasks } = followed();
    const heard = vi.fn();
    onTestFinished(theme.subscribe(heard));
    put(page, ":root { --radius-sm: 9px; }");
    expect(theme.present()).toBe(true);
    await callTasks();
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("tells the readers of that document alone", async () => {
    const dressed = followed();
    const plain = followed();
    const heard = vi.fn();
    onTestFinished(plain.theme.subscribe(heard));
    put(dressed.page, ":root { --radius-sm: 9px; }");
    await plain.callTasks();
    expect(heard).not.toHaveBeenCalled();
    expect([dressed.theme.present(), plain.theme.present()]).toEqual([true, false]);
  });

  it("follows nothing once the last listener left, and one that throws stops nobody", async () => {
    const { page, theme, tasks, callTasks } = followed();
    const heard = vi.fn();
    const stopFirst = theme.subscribe(() => {
      throw new Error("mine");
    });
    const stopSecond = theme.subscribe(heard);
    const sheet = put(page, ":root { --radius-sm: 9px; }");
    await callTasks();
    expect(heard).toHaveBeenCalledTimes(1);
    stopFirst();
    stopSecond();
    sheet.remove();
    await Promise.resolve();
    expect(tasks).toHaveLength(0);
    expect(theme.report().following).toBe(false);
  });
});
