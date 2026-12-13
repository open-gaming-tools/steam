import { describe, expect, it, vi } from "vitest";

// The client's own objects on the global object, each a getter that notes a read.
const CLIENT_GLOBALS = [
  "FocusNavController",
  "SteamClient",
  "SteamUIStore",
  "appStore",
  "collectionStore",
  "settingsStore",
];

function trapClient(read: string[]): void {
  for (const name of CLIENT_GLOBALS)
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get: () => {
        read.push(name);
        return undefined;
      },
    });
}

const untrap = () => {
  for (const name of CLIENT_GLOBALS) Reflect.deleteProperty(globalThis, name);
};

describe("importing the package", () => {
  it("reads nothing of the client and leaves no global, listener or timer", async () => {
    const globals = Object.getOwnPropertyNames(globalThis).sort();
    const read: string[] = [];
    trapClient(read);
    const nodes = document.querySelectorAll("*").length;
    const spies = [
      vi.spyOn(window, "addEventListener"),
      vi.spyOn(document, "addEventListener"),
      vi.spyOn(globalThis, "setTimeout"),
      vi.spyOn(globalThis, "setInterval"),
    ];
    vi.resetModules();
    const main = await import("../src/index");
    const engine = await import("../src/engine");
    untrap();

    expect(Object.keys(main).sort()).toEqual([
      "createAppLifecycle",
      "createClientPlaces",
      "createClientSettings",
      "createClientUi",
      "createCompatibilityMark",
      "createQuickAccessSections",
    ]);
    expect(Object.keys(engine).length).toBeGreaterThan(80);
    expect(read).toEqual([]);
    expect(Object.getOwnPropertyNames(globalThis).sort()).toEqual(globals);
    expect(document.querySelectorAll("*").length).toBe(nodes);
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });
});
