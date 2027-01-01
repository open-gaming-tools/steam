import { describe, expect, it, onTestFinished, vi } from "vitest";
import { lookOver } from "../src/client-look";
import { createClientLook } from "../src/index";
import { followStylesheets } from "../src/sheet-changes";

// The client's classes for a settings row, a switch and a dialog's button.
const settingRow = {
  Field: "fA1-",
  FieldLabel: "fB2-",
  FieldDescription: "fC3-",
  HighlightOnFocus: "fD4-",
  Background: "fE5-",
};
const toggle = { Toggle: "tA1-", ToggleRail: "tB2-", ToggleSwitch: "tC3-", On: "tD4-" };
const dialogButton = { Button: "fF6-", Disabled: "fF7-" };
// The classes of a game's card, with the package's key for the badge on a game new to the library.
const libraryItem = { LibraryItemBox: "lA1-", Draggable: "lB2-", NewGameBadge: "lC3-" };

const CLIENT_SHEET = `
  :root { --font-family: "Root Sans", sans-serif; --control-radius: 4px; --radius-sm: 3px; }
  .fB2- { color: rgb(220, 222, 223); font-family: Plain Sans, sans-serif; font-size: 16px; }
  .fC3- { color: rgb(184, 188, 191); }
  .fE5- { background-color: rgb(35, 38, 46); }
  .fA1-.fD4-.gpfocuswithin { background-color: rgb(61, 68, 80); animation: lift 0.5s forwards; }
  @keyframes lift {
    from { background-color: rgb(35, 38, 46); }
    to { background-color: #383a41; }
  }
  .gpfocuswithin .fB2- { color: rgb(255, 255, 255); }
  .gpfocuswithin .fC3- { color: rgb(220, 222, 223); }
  .tB2- { background-color: rgba(255, 255, 255, 0.15); }
  .tB2-::before { background-color: rgb(26, 159, 255); }
  .gpfocuswithin .tB2- { background-color: rgb(35, 38, 46); }
  .tC3- { background-color: rgb(255, 255, 255); }
  .tA1-.tD4- .tC3- { transform: translate(16px); }
  .tA1-.gpfocus::after { background-color: rgb(139, 146, 154); }
  .tA1-.gpfocus .tC3- { border: 2px solid rgb(103, 112, 123); }
  button.DialogButton.fF6- {
    background-color: rgba(255, 255, 255, 0.15);
    color: rgb(220, 222, 223);
    border-radius: 2px;
  }
  button.DialogButton.fF6-.gpfocus { background-color: rgb(255, 255, 255); color: rgb(35, 38, 46); }
`;

function sheet(text: string): HTMLStyleElement {
  const style = document.createElement("style");
  style.textContent = text;
  document.head.append(style);
  onTestFinished(() => style.remove());
  return style;
}

// A reader over the test document; the tasks it leaves for later are called when the test says.
function reader(maps: () => Iterable<unknown> = () => [settingRow, toggle, dialogButton]) {
  const tasks: (() => void)[] = [];
  const look = lookOver({ document: () => document, maps, later: (task) => tasks.push(task) });
  const callTasks = async () => {
    await Promise.resolve();
    for (const task of tasks.splice(0)) task();
  };
  return { look, tasks, callTasks };
}

describe("the client's look", () => {
  it("reads the client's row, switch, button and focus from samples", () => {
    sheet(CLIENT_SHEET);
    const before = document.body.innerHTML;
    expect(reader().look.read()).toEqual({
      accent: "rgb(26, 159, 255)",
      text: "rgb(220, 222, 223)",
      mutedText: "rgb(184, 188, 191)",
      fontFamily: "Plain Sans, sans-serif",
      fontSize: "16px",
      surface: "rgb(35, 38, 46)",
      radius: "2px",
      button: {
        background: "rgba(255, 255, 255, 0.15)",
        text: "rgb(220, 222, 223)",
        focusBackground: "rgb(255, 255, 255)",
        focusText: "rgb(35, 38, 46)",
      },
      toggle: {
        track: "rgba(255, 255, 255, 0.15)",
        trackOn: "rgba(255, 255, 255, 0.15)",
        thumb: "rgb(255, 255, 255)",
        thumbOn: "rgb(255, 255, 255)",
        fill: "rgb(26, 159, 255)",
      },
      focus: {
        rowBackground: "rgb(56, 58, 65)",
        duration: "0.5s",
        text: "rgb(255, 255, 255)",
        mutedText: "rgb(220, 222, 223)",
        track: "rgb(35, 38, 46)",
        ring: "rgb(139, 146, 154)",
        thumbBorder: "2px solid rgb(103, 112, 123)",
      },
    });
    expect(document.body.innerHTML).toBe(before);
  });

  it("answers a frozen look", () => {
    sheet(CLIENT_SHEET);
    const look = reader().look.read();
    expect(Object.isFrozen(look)).toBe(true);
    expect(Object.isFrozen(look.focus)).toBe(true);
  });

  it("reads by the names recorded for the client's build, without maps", () => {
    sheet(`
      .kwxrGJQL5-4- {} .ypXE1Kh2LZY- {} ._7IQ7dO6JJsQ- {}
      .-ELZx7BKnW4- { background-color: rgb(35, 38, 46); }
      .ApdBYSq-TZo- { color: rgb(220, 222, 223); }
      .afIqIzaVohw-.kYWJ-fTvdPQ- .MGJwtg4H5Gw- { transform: translate(16px); }
      .mF7P-GaWW84-::before { background-color: rgb(26, 159, 255); }
    `);
    const look = reader(() => []).look.read();
    expect([look.text, look.surface, look.accent]).toEqual([
      "rgb(220, 222, 223)",
      "rgb(35, 38, 46)",
      "rgb(26, 159, 255)",
    ]);
  });

  it("follows a sheet over the client's that fills the switch with a gradient", () => {
    sheet(CLIENT_SHEET);
    sheet(`.tB2-::before {
      background-color: transparent !important;
      background-image: linear-gradient(90deg, rgb(10, 120, 200), rgb(200, 60, 90)) !important;
    }`);
    const look = reader().look.read();
    expect(look.accent).toBe("rgb(10, 120, 200)");
    expect(look.accentImage).toContain("linear-gradient");
    expect(look.toggle?.fill).toBeUndefined();
    expect(look.toggle?.fillImage).toBe(look.accentImage);
  });

  it("keeps colors with a blue of zero and leaves out the ones with no alpha", () => {
    sheet(`${CLIENT_SHEET}
      .fB2- { color: rgb(255, 255, 0) !important; }
      .fC3- { color: rgb(222, 54, 0) !important; }
      .fE5- { background-color: rgba(0, 0, 0, 0) !important; }
      .tC3- { background-color: rgb(0 0 0 / 0) !important; }
    `);
    const look = reader().look.read();
    expect([look.text, look.mutedText]).toEqual(["rgb(255, 255, 0)", "rgb(222, 54, 0)"]);
    expect([look.surface, look.toggle?.thumb]).toEqual([undefined, undefined]);
  });

  it("leaves out the samples whose classes no sheet of the page uses", () => {
    const style = sheet(".DialogButtonBar { color: red; } .fB2- { color: rgb(1, 2, 3); }");
    expect(reader().look.read()).toEqual({});
    style.textContent += " .fA1-, .fD4-, .fE5- { color: inherit; }";
    const look = reader().look.read();
    expect(look.text).toBe("rgb(1, 2, 3)");
    expect([look.mutedText, look.toggle, look.button]).toEqual([undefined, undefined, undefined]);
  });

  it("takes the font and radius from the root's tokens when no sample gives them", () => {
    sheet(":root { --font-family: Root Sans; --control-radius: 4px; }");
    expect(reader(() => []).look.read()).toEqual({ fontFamily: "Root Sans", radius: "4px" });
    sheet(":root { --control-radius: initial; --radius-sm: 3px; }");
    expect(reader(() => []).look.read().radius).toBe("3px");
  });

  it("reads the focused row's rule when its animation does not stay on its end", () => {
    sheet(`${CLIENT_SHEET}
      .fA1-.fD4-.gpfocuswithin { animation-fill-mode: none !important; }
      .tA1-.gpfocus .tC3- { border-style: none !important; }
    `);
    const focus = reader().look.read().focus;
    expect([focus?.rowBackground, focus?.duration]).toEqual(["rgb(61, 68, 80)", "0.5s"]);
    expect(focus?.thumbBorder).toBeUndefined();
  });

  it("gives the focus's duration from a transition when the row has no animation", () => {
    sheet(`${CLIENT_SHEET}
      .fA1-.fD4-.gpfocuswithin { animation: none !important; transition: background-color 0.3s; }
    `);
    const focus = reader().look.read().focus;
    expect([focus?.rowBackground, focus?.duration]).toEqual(["rgb(61, 68, 80)", "0.3s"]);
  });

  it("takes the end of an animation from its last frame when no frame is its end", () => {
    sheet(`${CLIENT_SHEET}
      .fA1-.fD4-.gpfocuswithin { animation-name: settle !important; }
      @keyframes settle {
        100% { background-color: rgb(1, 2, 3); }
        0% { background-color: rgb(4, 5, 6); }
      }
      @keyframes drift {
        0% { background-color: rgb(4, 5, 6); }
        60% { background-color: rgb(7, 8, 9); }
      }
    `);
    expect(reader().look.read().focus?.rowBackground).toBe("rgb(1, 2, 3)");
    sheet(".fA1-.fD4-.gpfocuswithin { animation-name: drift !important; }");
    expect(reader().look.read().focus?.rowBackground).toBe("rgb(7, 8, 9)");
  });

  it("leaves out the end of an animation whose keyframes it cannot find", () => {
    sheet(`${CLIENT_SHEET} .fA1-.fD4-.gpfocuswithin { animation-name: gone !important; }`);
    expect(reader().look.read().focus?.rowBackground).toBe("rgb(61, 68, 80)");
  });

  it("finds the classes in rules held in other rules", () => {
    sheet("@media (min-width: 1px) { button.DialogButton.fF6- { color: rgb(9, 9, 9); } }");
    expect(reader().look.read().button?.text).toBe("rgb(9, 9, 9)");
  });

  it("passes over a sheet whose rules it cannot read, and maps that throw", () => {
    const style = sheet(CLIENT_SHEET);
    Object.defineProperty(style.sheet, "cssRules", {
      get: () => {
        throw new Error("another origin");
      },
    });
    const look = reader(() => {
      throw new Error("no modules");
    }).look.read();
    expect(look).toEqual({ fontFamily: '"Root Sans", sans-serif', radius: "4px" });
  });

  it("reads nothing without a document, a body or a window", () => {
    const none = lookOver({ document: () => null, later: () => {} });
    expect(none.read()).toEqual({});
    const bare = document.implementation.createHTMLDocument("");
    bare.body.remove();
    expect(lookOver({ document: () => bare, later: () => {} }).read()).toEqual({});
    const stop = none.subscribe(() => {});
    stop();
  });

  it("reads the main window's document by default, nothing without one", () => {
    sheet(CLIENT_SHEET);
    expect(createClientLook({ global: {} }).read()).toEqual({});
    const global = {
      SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: { BrowserWindow: window } } },
    };
    expect(
      createClientLook({ global, maps: () => [settingRow, toggle, dialogButton] }).read().accent,
    ).toBe("rgb(26, 159, 255)");
    expect(createClientLook({ document }).read().radius).toBe("4px");
  });
});

// The client's own sheet for the badge: a fill and no radius.
const BADGE_SHEET = ".lA1- {} .lB2- {} .lC3- { background-color: rgb(26, 159, 255); }";

// A card with the client's badge on it, in the page until the test ends.
function badge(name = libraryItem.NewGameBadge): HTMLElement {
  const card = document.createElement("div");
  card.className = "card";
  const element = card.appendChild(document.createElement("div"));
  element.className = name;
  document.body.append(card);
  onTestFinished(() => card.remove());
  return element;
}

const cardReader = () => reader(() => [libraryItem]);

// The card's map with the client's own keys only: none for the badge.
const cardOnly = { LibraryItemBox: "lA1-", Draggable: "lB2-" };

describe("the client's badge on a game new to the library", () => {
  it("is read with no radius where the client draws its corners square", () => {
    sheet(BADGE_SHEET);
    badge();
    const look = cardReader().look.read();
    expect(look.newBadge).toEqual({});
    expect(Object.isFrozen(look.newBadge)).toBe(true);
    sheet(".lC3- { border-radius: 0px 0px !important; }");
    expect(cardReader().look.read().newBadge).toEqual({});
  });

  it("gives the radius a sheet over the client's sets on it", () => {
    sheet(BADGE_SHEET);
    badge();
    sheet(".card .lC3- { border-radius: 15px !important; }");
    expect(cardReader().look.read().newBadge).toEqual({ radius: "15px" });
    sheet(".card .lC3- { border-radius: 15px 15px 0px 0px !important; }");
    expect(cardReader().look.read().newBadge?.radius).toBe("15px 15px 0px 0px");
  });

  it("is not read while the page shows no badge, whatever its sheets hold", () => {
    sheet(`${BADGE_SHEET} .lC3- { border-radius: 15px; }`);
    expect(cardReader().look.read()).toEqual({});
  });

  it("is not read where neither the maps nor the names recorded name its class", () => {
    sheet(BADGE_SHEET);
    badge();
    expect(reader().look.read().newBadge).toBeUndefined();
    expect(reader(() => [cardOnly]).look.read()).toEqual({});
  });

  it("is read by the name recorded for the client's build, without maps", () => {
    sheet("._8yMpZzQWXLQ- {} .E6FHi-jyiIw- {} .lQZUTlSqfik- { border-radius: 15px; }");
    badge("lQZUTlSqfik-");
    expect(reader(() => []).look.read().newBadge).toEqual({ radius: "15px" });
  });

  it("is read by the name recorded where the maps given hold none for it", () => {
    sheet(".lA1- {} .lB2- {} .lQZUTlSqfik- { border-radius: 15px; }");
    badge("lQZUTlSqfik-");
    expect(reader(() => [cardOnly]).look.read().newBadge).toEqual({ radius: "15px" });
  });

  it("is told with the new look after a sheet gives it a radius", async () => {
    sheet(BADGE_SHEET);
    badge();
    const { look, callTasks } = cardReader();
    look.read();
    const heard = vi.fn();
    onTestFinished(look.subscribe(heard));
    sheet(".lC3- { border-radius: 15px !important; }");
    await callTasks();
    expect(heard.mock.calls).toEqual([[{ newBadge: { radius: "15px" } }]]);
  });
});

// The layer the client draws its focus ring with: its line comes in from a clear one.
const RING = "bXqaBMkoZYQ-";
const ringSheet = (line = "solid", width = "3px", color = "rgba(250, 240, 230, 0.5)") => `
  .${RING} {
    position: absolute;
    pointer-events: none;
    outline-style: ${line};
    outline-width: ${width};
    outline-color: ${color};
  }`;

describe("the client's focus ring", () => {
  const ring = () => reader(() => []).look.read().focusRing;

  it("gives the color and the width of its line", () => {
    sheet(ringSheet());
    expect(ring()).toEqual({ color: "rgba(250, 240, 230, 0.5)", width: "3px" });
    expect(Object.isFrozen(ring())).toBe(true);
  });

  it("is read with no animation, whatever a sheet over the client's asks", () => {
    sheet(`${ringSheet()} .${RING} { animation: come-in 1s !important; }`);
    const view = vi.spyOn(window, "getComputedStyle");
    onTestFinished(() => view.mockRestore());
    ring();
    const layer = view.mock.calls.map(([one]) => one).find((one) => one.className === RING);
    expect((layer as HTMLElement).style.getPropertyValue("animation")).toBe("none");
    expect((layer as HTMLElement).style.getPropertyPriority("animation")).toBe("important");
  });

  it.each([
    ["no line", ringSheet("none")],
    ["a line of no width", ringSheet("solid", "0px")],
    ["a clear line", ringSheet("solid", "3px", "rgba(250, 240, 230, 0)")],
    ["a theme that hides the layer", `${ringSheet()} .${RING} { display: none !important; }`],
    ["a theme that takes its line", `${ringSheet()} .${RING} { outline-style: none !important; }`],
  ])("has a width of 0 and no color with %s", (_, text) => {
    sheet(text);
    expect(ring()).toEqual({ width: "0px" });
  });

  it.each([
    ["no sheet names its class", ".other- { outline-style: solid; }"],
    ["only a theme still names it", `.${RING} { outline-style: none !important; }`],
    ["only a theme still names it, to hide it", `.${RING} { display: none !important; }`],
    ["the layer takes the touch", `${ringSheet()} .${RING} { pointer-events: auto !important; }`],
    [
      "the layer is not over its target",
      `${ringSheet()} .${RING} { position: static !important; }`,
    ],
    ["its line is of no known kind", ringSheet("auto")],
  ])("is left out when %s", (_, text) => {
    sheet(text);
    expect(reader(() => []).look.read()).not.toHaveProperty("focusRing");
  });

  it("is left out when its width is no length in pixels", () => {
    sheet(ringSheet());
    const computed = window.getComputedStyle.bind(window);
    const view = vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
      const style = computed(element, pseudo);
      const value = style.getPropertyValue.bind(style);
      style.getPropertyValue = (name) => (name === "outline-width" ? "calc(1px)" : value(name));
      return style;
    });
    onTestFinished(() => view.mockRestore());
    expect(ring()).toBeUndefined();
  });

  it("is told as a theme takes it, and as its class comes with a later sheet", async () => {
    const { look, callTasks } = reader(() => []);
    look.read();
    const heard = vi.fn();
    onTestFinished(look.subscribe(heard));
    sheet(ringSheet());
    await callTasks();
    sheet(`.${RING} { outline-style: none !important; }`);
    await callTasks();
    expect(heard.mock.calls).toEqual([
      [{ focusRing: { color: "rgba(250, 240, 230, 0.5)", width: "3px" } }],
      [{ focusRing: { width: "0px" } }],
    ]);
  });
});

describe("the notice of a change in the client's look", () => {
  it("tells the new look once after a stylesheet comes in", async () => {
    sheet(CLIENT_SHEET);
    const { look, callTasks } = reader();
    look.read();
    const heard = vi.fn();
    const stop = look.subscribe(heard);
    onTestFinished(stop);
    sheet(".tB2-::before { background-color: rgb(0, 200, 120) !important; }");
    await callTasks();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard.mock.calls[0]?.[0].accent).toBe("rgb(0, 200, 120)");
  });

  it("reads once for the changes made in one task", async () => {
    sheet(CLIENT_SHEET);
    const { look, tasks, callTasks } = reader();
    const heard = vi.fn();
    onTestFinished(look.subscribe(heard));
    const added = sheet(".fB2- { color: rgb(1, 1, 1) !important; }");
    added.textContent = ".fB2- { color: rgb(2, 2, 2) !important; }";
    added.setAttribute("media", "screen");
    await Promise.resolve();
    expect(tasks).toHaveLength(1);
    await callTasks();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard.mock.calls[0]?.[0].text).toBe("rgb(2, 2, 2)");
  });

  it("follows a sheet taken out, and tells nothing while the look stays the same", async () => {
    const added = sheet(`${CLIENT_SHEET} .fC3- { color: rgb(5, 5, 5) !important; }`);
    const { look, callTasks } = reader();
    look.read();
    const heard = vi.fn();
    onTestFinished(look.subscribe(heard));
    sheet(".unrelated { color: red; }");
    await callTasks();
    expect(heard).not.toHaveBeenCalled();
    added.remove();
    await callTasks();
    expect(heard).toHaveBeenCalledWith({});
  });

  it("counts no change of elements that hold no stylesheet", async () => {
    sheet(CLIENT_SHEET);
    const { look, tasks } = reader();
    onTestFinished(look.subscribe(() => {}));
    const element = document.createElement("div");
    document.body.append(element);
    document.head.append(document.createElement("meta"));
    look.read();
    await Promise.resolve();
    expect(tasks).toHaveLength(0);
    element.remove();
    document.head.querySelector("meta")?.remove();
  });

  it("counts a stylesheet that comes in inside an element of the body", async () => {
    const { look, tasks } = reader();
    onTestFinished(look.subscribe(() => {}));
    const holder = document.createElement("div");
    holder.append(document.createElement("style"));
    document.body.append(holder);
    onTestFinished(() => holder.remove());
    await Promise.resolve();
    expect(tasks).toHaveLength(1);
  });

  it("counts a linked stylesheet once it loads", async () => {
    const { look, tasks } = reader();
    const stop = look.subscribe(() => {});
    const link = document.createElement("link");
    link.rel = "stylesheet";
    document.head.append(link);
    onTestFinished(() => link.remove());
    await Promise.resolve();
    tasks.splice(0)[0]?.();
    link.dispatchEvent(new Event("load"));
    expect(tasks).toHaveLength(1);
    stop();
    tasks.splice(0);
    link.dispatchEvent(new Event("load"));
    expect(tasks).toHaveLength(0);
  });

  it("stops following once the last listener leaves, a read asked included", async () => {
    sheet(CLIENT_SHEET);
    const { look, tasks, callTasks } = reader();
    const heard = vi.fn();
    const stopFirst = look.subscribe(heard);
    const stopSecond = look.subscribe(heard);
    stopFirst();
    sheet(".fB2- { color: rgb(3, 3, 3) !important; }");
    await Promise.resolve();
    stopSecond();
    await callTasks();
    sheet(".fB2- { color: rgb(4, 4, 4) !important; }");
    await Promise.resolve();
    expect(tasks).toHaveLength(0);
    expect(heard).not.toHaveBeenCalled();
  });

  it("follows nothing in a document without a window", () => {
    const bare = document.implementation.createHTMLDocument("");
    const changed = vi.fn();
    followStylesheets(bare, changed)();
    bare.head.append(bare.createElement("style"));
    expect(changed).not.toHaveBeenCalled();
    const look = lookOver({ document: () => bare, later: () => {} });
    look.subscribe(() => {})();
  });
});
