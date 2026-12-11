import { describe, expect, it, vi } from "vitest";
import { type ClientPlaces, PLACES_READ_ALONE, placesOver } from "../src/client-places";
import type { CriteriaRecord } from "../src/criteria";
import { validateCriteriaRecord } from "../src/criteria-validation";
import { GAME_MENU_RECORD } from "../src/game-menu";
import { PANEL_ROOT_RECORD } from "../src/quick-access";
import {
  QUICK_ACCESS_TABS_RECORD,
  type QuickAccessTabRows,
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

// The client's six keys with two of other parties' among them, in a strip's order.
const ALL_KEYS = [0, 3, 4, 5, 900, 7, 6, 999];

describe("the Quick Access tabs", () => {
  it("searches the tabs but hands them out only once verified", async () => {
    mountClient(quickAccessPanel().draw({ mounted: [5] }));
    const published = placesOver({ scope: scopeOver() });
    await published.read();
    expect(PLACES_READ_ALONE.quickAccessTabs).toEqual([]);
    expect(published.quickAccessTabs).toBeNull();
    expect(tabsLine(published)).toMatchObject({ reason: "unverified", readsLeft: 0 });
    expect(validateCriteriaRecord(QUICK_ACCESS_TABS_RECORD)).toEqual([]);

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
    expect(rows.rows.map((row) => row.textContent)).toEqual(["1", "2", "3"]);
    expect(rows.holder.closest('[role="tabpanel"]')).not.toBeNull();
  });

  it("finds the level control's row in the performance tab, and says when it has none", async () => {
    const panel = quickAccessPanel();
    const mounted = mountClient(panel.draw({ mounted: [0, 5] }));
    const places = reader();
    await places.read();
    const rows = rowsOf(places.quickAccessTabs?.rows("performance") ?? "gone");
    expect(rows.rows).toHaveLength(5);
    expect(places.quickAccessTabs?.overlayLevel()).toBe(rows.rows[1]);
    expect(rows.rows[1]?.nextElementSibling?.querySelector("button")).not.toBeNull();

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

  it("goes down single children to the rows and needs two of them", () => {
    const content = document.createElement("div");
    content.innerHTML = "<div><div><p>a</p><p>b</p></div></div>";
    expect(tabRowsOf(content)?.rows.map((row) => row.textContent)).toEqual(["a", "b"]);
    const one = document.createElement("div");
    one.innerHTML = "<div><p>a</p></div>";
    expect(tabRowsOf(one)).toBeNull();
  });
});
