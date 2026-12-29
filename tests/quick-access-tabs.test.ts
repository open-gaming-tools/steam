import { createContext, createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { type ClientPlaces, PLACES_READ_ALONE, placesOver } from "../src/client-places";
import type { CriteriaRecord } from "../src/criteria";
import { validateCriteriaRecord } from "../src/criteria-validation";
import { GAME_MENU_RECORD } from "../src/game-menu";
import { PANEL_ROOT_RECORD } from "../src/quick-access";
import {
  anchorPlaceOf,
  contextsAbove,
  QUICK_ACCESS_TABS_RECORD,
  type QuickAccessAnchorPoint,
  type QuickAccessTabRows,
  overlayLevelOf,
  SECTION_MARK,
  tabNavigationOf,
  tabRowsOf,
} from "../src/quick-access-tabs";
import { BUILD, isPluginRoot, mountClient, quickAccessPanel, scopeOver } from "./stand-in";

const VERIFIED = [{ build: BUILD }];
const verified = (record: CriteriaRecord): CriteriaRecord => ({
  ...record,
  verified: VERIFIED,
  groups: record.groups.map((group) => ({ ...group, verified: VERIFIED })),
});
const RECORDS = {
  quickAccess: verified(PANEL_ROOT_RECORD),
  gameMenu: verified(GAME_MENU_RECORD),
  quickAccessTabs: verified(QUICK_ACCESS_TABS_RECORD),
};

const reader = (): ClientPlaces =>
  placesOver({ scope: scopeOver(), records: RECORDS, pluginRoot: isPluginRoot });

const tabsLine = (places: ClientPlaces) =>
  places.report().places.find((place) => place.name === "quickAccessTabs");

const rowsOf = (read: QuickAccessTabRows | string): QuickAccessTabRows => {
  if (typeof read === "string") throw new Error(`no rows: ${read}`);
  return read;
};

const pointOf = (read: QuickAccessAnchorPoint | string | undefined): QuickAccessAnchorPoint => {
  if (typeof read !== "object") throw new Error(`no point: ${read}`);
  return read;
};

const filled = (rows: QuickAccessTabRows) => rows.rows.filter((row) => row.childNodes.length > 0);

// The client's six keys with two of other parties' among them, in a strip's order.
const ALL_KEYS = [0, 3, 4, 5, 900, 7, 6, 999];

describe("the Quick Access tabs", () => {
  it("hands out the tabs as published, and searches them without handing out once unverified", async () => {
    mountClient(quickAccessPanel().draw({ mounted: [5] }));
    const published = placesOver({ scope: scopeOver() });
    await published.read();
    const builds = ["1797035034", "1797911173", "1798075442"];
    expect(PLACES_READ_ALONE.quickAccessTabs.map((one) => one.build)).toEqual(builds);
    expect(published.quickAccessTabs).not.toBeNull();
    expect(tabsLine(published)).toMatchObject({ found: true, verifiedBuilds: builds });
    expect(validateCriteriaRecord(QUICK_ACCESS_TABS_RECORD)).toEqual([]);

    const unverified = placesOver({
      scope: scopeOver(),
      records: { ...RECORDS, quickAccessTabs: { ...QUICK_ACCESS_TABS_RECORD, verified: [] } },
    });
    await unverified.read();
    expect(unverified.quickAccessTabs).toBeNull();
    expect(tabsLine(unverified)).toMatchObject({ reason: "unverified", readsLeft: 0 });

    const places = reader();
    await places.read();
    expect(places.quickAccessTabs).not.toBeNull();
    expect(tabsLine(places)).toMatchObject({ found: true, verifiedBuilds: [BUILD] });
  });

  it("names the client's tabs the strip holds, in its order, and none of another party's", async () => {
    mountClient(quickAccessPanel().draw({ tabs: ALL_KEYS }));
    const places = reader();
    await places.read();
    expect(places.quickAccessTabs?.inStrip()).toEqual([
      "notifications",
      "friends",
      "quick-settings",
      "performance",
      "soundtrack",
      "help",
    ]);
  });

  it("reads a mounted tab's rows and says why for the others", async () => {
    mountClient(quickAccessPanel().draw({ mounted: [0] }));
    const places = reader();
    await places.read();
    const tabs = places.quickAccessTabs;
    expect(tabs?.inStrip()).toEqual(["notifications", "performance"]);
    expect(tabs?.rows("help")).toBe("not-in-strip");
    expect(tabs?.rows("performance")).toBe("not-mounted");
    expect(tabs?.overlayLevel()).toBe("not-mounted");
    const rows = rowsOf(tabs?.rows("notifications") ?? "gone");
    expect(rows.rows.map((row) => row.textContent)).toEqual(["", "123"]);
    expect(rows.holder.getAttribute("role")).toBe("tabpanel");
  });

  it("finds the level control's row in the performance tab, and says when it has none", async () => {
    const panel = quickAccessPanel();
    const mounted = mountClient(panel.draw({ mounted: [0, 5] }));
    const places = reader();
    await places.read();
    const rows = rowsOf(places.quickAccessTabs?.rows("performance") ?? "gone");
    const level = rows.rows[1]?.children[2];
    expect(filled(rows)).toHaveLength(2);
    expect(places.quickAccessTabs?.overlayLevel()).toBe(level);
    expect(level?.nextElementSibling?.nextElementSibling?.querySelector("button")).not.toBeNull();

    mounted.render(panel.draw({ mounted: [5], noLevel: true }));
    expect(places.quickAccessTabs?.overlayLevel()).toBe("no-level-control");
  });

  it("answers nothing once the root left the tree, and the place is looked for again", async () => {
    const panel = quickAccessPanel();
    const mounted = mountClient(panel.draw({ key: "first", mounted: [5] }));
    const places = reader();
    await places.read();
    const tabs = places.quickAccessTabs;
    mounted.render(panel.draw({ key: "second", mounted: [5] }));
    expect(tabs?.inStrip()).toEqual([]);
    expect(tabs?.rows("performance")).toBe("gone");
    expect(tabs?.overlayLevel()).toBe("gone");
    const told = vi.fn();
    places.subscribe(told);
    await places.read();
    expect(places.quickAccessTabs).not.toBe(tabs);
    expect(places.quickAccessTabs?.rows("performance")).not.toBe("gone");
    expect(told).toHaveBeenCalledOnce();
  });

  it("refuses a root whose list holds none of the client's tabs", async () => {
    mountClient(quickAccessPanel().draw({ tabs: [900, 999] }));
    const places = reader();
    await places.read();
    expect(places.quickAccessTabs).toBeNull();
    expect(tabsLine(places)).toMatchObject({ reason: "confirmation-failed" });
    expect(places.quickAccess).not.toBeNull();
  });

  it("puts each anchor's point among the tab's rows, under the tab's navigation", async () => {
    mountClient(quickAccessPanel().draw({ mounted: [0, 5] }));
    const places = reader();
    await places.read();
    const tabs = places.quickAccessTabs;
    const rows = rowsOf(tabs?.rows("performance") ?? "gone");
    const top = pointOf(tabs?.anchor("performance", "top"));
    expect(top.holder).toBe(rows.holder);
    expect(top.before).toBe(rows.rows[1]);
    expect((top.navigation.value as { m_element?: unknown }).m_element).toBe(rows.holder);
    const end = pointOf(tabs?.anchor("notifications", "end"));
    expect(end.holder).toBe(rowsOf(tabs?.rows("notifications") ?? "gone").holder);
    expect(end.before).toBeNull();
    const level = tabs?.overlayLevel() as Element;
    const after = pointOf(tabs?.anchor("performance", "after-overlay-level"));
    expect(after.holder).toBe(level.parentElement);
    expect(after.before).toBe(level.nextElementSibling);
    expect(after.navigation.value).toBe(top.navigation.value);
    expect(after.navigation.context).toBe(top.navigation.context);
    expect(top.contexts).toContainEqual(top.navigation);
    expect(new Set(top.contexts.map((one) => one.context)).size).toBe(top.contexts.length);
  });

  it("gives the contexts above an element, the nearest value of each first", () => {
    const Window = createContext("none");
    const Tree = createContext("none");
    const inner = createElement(Tree.Provider, { value: "panel" }, createElement("p"));
    const { container } = mountClient(
      createElement(
        Tree.Provider,
        { value: "main" },
        createElement(Window.Provider, { value: "deck" }, inner),
      ),
    );
    const contexts = contextsAbove(container.querySelector("p") as Element);
    expect(contexts.filter(({ context }) => context === Window || context === Tree)).toEqual([
      { context: Tree, value: "panel" },
      { context: Window, value: "deck" },
    ]);
  });

  it("takes no section of any copy for a row, and puts the top point at the client's first", async () => {
    mountClient(quickAccessPanel().draw({ mounted: [0, 5] }));
    const places = reader();
    await places.read();
    const tabs = places.quickAccessTabs;
    const before = rowsOf(tabs?.rows("performance") ?? "gone");
    const section = document.createElement("div");
    section.setAttribute(SECTION_MARK, "performance/top");
    section.innerHTML = "<p>s</p>";
    before.holder.insertBefore(section, before.rows[1] ?? null);
    const rows = rowsOf(tabs?.rows("performance") ?? "gone");
    expect(rows.rows).toEqual(before.rows);
    expect(pointOf(tabs?.anchor("performance", "top")).before).toBe(before.rows[1]);
    section.remove();
  });

  it("gives the same point while the tab is unchanged, and changes nothing", async () => {
    const panel = quickAccessPanel();
    mountClient(panel.draw({ mounted: [0, 5] }));
    const places = reader();
    await places.read();
    const tabs = places.quickAccessTabs;
    const drawn = panel.panelDocument.body.innerHTML;
    const anchors = ["top", "end", "before-overlay-level", "after-overlay-level"] as const;
    const first = anchors.map((anchor) => pointOf(tabs?.anchor("performance", anchor)));
    const again = anchors.map((anchor) => pointOf(tabs?.anchor("performance", anchor)));
    for (const [i, point] of first.entries()) {
      expect(again[i]?.holder).toBe(point.holder);
      expect(again[i]?.before).toBe(point.before);
      expect(again[i]?.navigation.value).toBe(point.navigation.value);
    }
    expect(panel.panelDocument.body.innerHTML).toBe(drawn);
  });

  it("puts the level control's point right after it in its block, and none without one", () => {
    const holder = document.createElement("div");
    holder.innerHTML =
      '<div></div><div><p>b</p><p><i role="slider"></i></p><div></div><p><button></button></p></div>';
    const rows = { holder, rows: Array.from(holder.children) };
    const block = holder.children[1] as Element;
    expect(anchorPlaceOf(rows, "after-overlay-level")).toEqual({
      holder: block,
      before: block.children[2],
    });
    block.append(block.children[1] as Element);
    block.prepend(block.children[2] as Element);
    expect(anchorPlaceOf(rows, "after-overlay-level")).toBeNull();
    expect(anchorPlaceOf({ holder, rows: [] }, "top")).toEqual({ holder, before: null });
  });

  it("finds the level control with sections drawn among the rows, and takes none for a row", () => {
    const holder = document.createElement("div");
    holder.innerHTML = [
      "<div></div>",
      `<div ${SECTION_MARK}="performance/top">`,
      '<p><i role="slider"></i></p><p><button></button></p></div>',
      '<div><p>b</p><p><i role="slider"></i></p>',
      `<div ${SECTION_MARK}="performance/after-overlay-level"><p>s</p></div>`,
      `<div ${SECTION_MARK}="performance/after-overlay-level"><p><i role="slider"></i></p></div>`,
      "<div></div><p><button></button></p></div>",
    ].join("");
    const rows = { holder, rows: Array.from(holder.children) };
    const block = holder.children[2] as Element;
    expect(overlayLevelOf(rows)).toBe(block.children[1]);
    expect(anchorPlaceOf(rows, "after-overlay-level")).toEqual({
      holder: block,
      before: block.children[2],
    });
  });

  it("keeps the level control's point with a section at it in the client's tab", async () => {
    mountClient(quickAccessPanel().draw({ mounted: [5] }));
    const places = reader();
    await places.read();
    const tabs = places.quickAccessTabs;
    const level = tabs?.overlayLevel() as Element;
    const section = document.createElement("div");
    section.setAttribute(SECTION_MARK, "performance/after-overlay-level");
    section.innerHTML = "<p>s</p>";
    level.after(section);
    expect(tabs?.overlayLevel()).toBe(level);
    const after = pointOf(tabs?.anchor("performance", "after-overlay-level"));
    expect(after.holder).toBe(level.parentElement);
    expect(after.before).toBe(section);
  });

  it("puts the point before the level control right before its row, past sections there", () => {
    const holder = document.createElement("div");
    holder.innerHTML = [
      "<div></div>",
      '<div><p>b</p><div></div><p><i role="slider"></i></p>',
      "<div></div><p><button></button></p></div>",
    ].join("");
    const rows = { holder, rows: Array.from(holder.children) };
    const block = holder.children[1] as Element;
    const level = block.children[2] as Element;
    expect(anchorPlaceOf(rows, "before-overlay-level")).toEqual({ holder: block, before: level });
    const section = document.createElement("div");
    section.setAttribute(SECTION_MARK, "performance/before-overlay-level");
    section.innerHTML = '<p><i role="slider"></i></p><p><button></button></p>';
    level.before(section);
    expect(overlayLevelOf(rows)).toBe(level);
    expect(anchorPlaceOf(rows, "before-overlay-level")).toEqual({ holder: block, before: level });
    level.querySelector('[role="slider"]')?.remove();
    expect(anchorPlaceOf(rows, "before-overlay-level")).toBeNull();
  });

  it("puts the point before the level control in the client's tab", async () => {
    mountClient(quickAccessPanel().draw({ mounted: [0, 5] }));
    const places = reader();
    await places.read();
    const tabs = places.quickAccessTabs;
    const level = tabs?.overlayLevel() as Element;
    const before = pointOf(tabs?.anchor("performance", "before-overlay-level"));
    expect(before.holder).toBe(level.parentElement);
    expect(before.before).toBe(level);
    expect(before.navigation.value).toBe(
      pointOf(tabs?.anchor("performance", "top")).navigation.value,
    );
    expect(tabs?.anchor("notifications", "before-overlay-level")).toBe("no-level-control");
  });

  it("says why an anchor has no point", async () => {
    const panel = quickAccessPanel();
    const mounted = mountClient(panel.draw({ mounted: [0] }));
    const places = reader();
    await places.read();
    const tabs = places.quickAccessTabs;
    expect(tabs?.anchor("help", "top")).toBe("not-in-strip");
    expect(tabs?.anchor("performance", "top")).toBe("not-mounted");
    expect(tabs?.anchor("notifications", "after-overlay-level")).toBe("no-level-control");

    mounted.render(panel.draw({ key: "second", mounted: [0] }));
    expect(tabs?.anchor("notifications", "end")).toBe("gone");
  });

  it("says when the tab's content gives no navigation node", async () => {
    mountClient(quickAccessPanel().draw({ mounted: [0, 5], noNavigation: true }));
    const places = reader();
    await places.read();
    expect(places.quickAccessTabs?.anchor("notifications", "top")).toBe("no-navigation");
    expect(places.quickAccessTabs?.anchor("performance", "after-overlay-level")).toBe(
      "no-navigation",
    );
  });

  it("takes the tab's navigation only from a node of the tab's own content", () => {
    const content = document.createElement("div");
    content.innerHTML = "<div><p>a</p><p>b</p></div>";
    const holder = content.firstElementChild as Element;
    const context = { $$typeof: Symbol.for("react.context") };
    const provider = (value: object, above?: object) => ({
      type: context,
      memoizedProps: { value },
      return: above,
    });
    const at = (record: object) =>
      Object.assign(holder, { record: { stateNode: holder, ...record } });
    const node = (element: Element) => ({ m_element: element, m_rgChildren: [] });

    at({ return: provider(node(content)) });
    expect(tabNavigationOf(holder, content)?.value).toEqual(node(content));
    at({ return: provider(node(document.body), provider(node(holder))) });
    expect(tabNavigationOf(holder, content)?.value).toEqual(node(holder));
    at({ return: provider({ m_element: holder }) });
    expect(tabNavigationOf(holder, content)).toBeNull();
    const legacy = { $$typeof: Symbol.for("react.provider"), _context: context };
    at({ return: { type: legacy, memoizedProps: { value: node(holder) } } });
    expect(tabNavigationOf(holder, content)?.context).toBe(context);
  });

  it("goes down single children to the rows and needs two of them", () => {
    const content = document.createElement("div");
    content.innerHTML = "<div><div><p>a</p><p>b</p></div></div>";
    expect(tabRowsOf(content)?.rows.map((row) => row.textContent)).toEqual(["a", "b"]);
    const one = document.createElement("div");
    one.innerHTML = "<div><p>a</p></div>";
    expect(tabRowsOf(one)).toBeNull();
  });
});
