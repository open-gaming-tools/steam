import { describe, expect, it, vi } from "vitest";

// The client's own objects on the global object, each a getter that notes a read.
const CLIENT_GLOBALS = [
  "App",
  "ControllerStore",
  "FocusNavController",
  "LocalizationManager",
  "SP_REACT",
  "SP_REACTDOM",
  "SteamClient",
  "SteamUIStore",
  "StoreItemCache",
  "appDetailsStore",
  "appStore",
  "collectionStore",
  "downloadsStore",
  "friendStore",
  "g_strCountryCode",
  "loginStore",
  "settingsStore",
  "urlStore",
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
      "APP_ART_ORIGINS",
      "CLIENT_SCREEN_PAGES",
      "createAccountStore",
      "createAppArt",
      "createAppDetailsStore",
      "createAppFront",
      "createAppLanguages",
      "createAppLifecycle",
      "createAppStore",
      "createBattery",
      "createClientAddresses",
      "createClientClasses",
      "createClientLocale",
      "createClientLook",
      "createClientMounts",
      "createClientPages",
      "createClientPlaces",
      "createClientReact",
      "createClientScreens",
      "createClientSettings",
      "createClientTexts",
      "createClientUi",
      "createCollectionEditor",
      "createCollectionStore",
      "createCompatibilityMark",
      "createControllers",
      "createCurrentPlayers",
      "createDownloadQueue",
      "createFriendStore",
      "createGameMenu",
      "createGameMenuOpener",
      "createHomeSections",
      "createInstallFolders",
      "createMainWindow",
      "createNamedRoamingKeys",
      "createNativeFocus",
      "createNativeToaster",
      "createNativeToasts",
      "createOnScreenKeyboard",
      "createQuickAccessFold",
      "createQuickAccessSections",
      "createQuickAccessSides",
      "createQuickAccessSpace",
      "createQuickAccessTab",
      "createReducedMotion",
      "createRoamingKeys",
      "createRoamingStorage",
      "createScheduledUpdates",
      "createScreenshots",
      "createSideMenus",
      "createStoreLanguages",
      "createSystemInfo",
      "createThemePresence",
      "createWishlist",
      "ignoreStrayPress",
      "isClientRoamingKey",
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
