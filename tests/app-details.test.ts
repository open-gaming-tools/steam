import { describe, expect, it } from "vitest";
import { appDescriptionsOf, appDetailsOf } from "../src/app-details";
import { createAppDetailsStore } from "../src/index";
import { throwingOn } from "./throwing";

// Details as the client loads them: art files under a folder of its own, the hero art as a whole
// address, and no hero file.
const HERO = "https://steamloopback.host/clientassets/libraryhero/620/f00d/library_hero.jpg";
const DETAILS = {
  strDeveloperName: "Valve",
  strPublisherName: "Valve",
  libraryAssets: {
    strCapsuleImage: "f00d/library_capsule.jpg",
    strHeaderImage: "f00d/library_header.jpg",
    strHeaderImage_2x: "f00d/library_header_2x.jpg",
    strLogoImage: "",
    strHeroURL: HERO,
    strHeroBlurURL: HERO.replace("library_hero", "library_hero_blur"),
  },
};

function standIn() {
  const asked: [string, unknown][] = [];
  const store = {
    m_mapAppData: new Map<number, unknown>([[620, { details: DETAILS }]]),
    GetDescriptions: (appId: number) =>
      appId === 620 ? { strSnippet: "Puzzles.", strFullDescription: "<p>Puzzles.</p>" } : null,
    RequestAppDetails: async (appId: unknown) => void asked.push(["details", appId]),
    RequestDescriptionsData: (appId: unknown) => {
      asked.push(["descriptions", appId]);
      return Promise.reject(new Error("offline"));
    },
  };
  return { global: { appDetailsStore: store }, store, asked };
}

describe("an app's details", () => {
  it("gives the names and the art the client loaded, typed", () => {
    const read = appDetailsOf(DETAILS);
    expect(read).toEqual({
      developer: "Valve",
      publisher: "Valve",
      assets: {
        header: "f00d/library_header.jpg",
        header2x: "f00d/library_header_2x.jpg",
        heroAddress: HERO,
        heroBlurAddress: HERO.replace("library_hero", "library_hero_blur"),
      },
    });
    expect(Object.isFrozen(read)).toBe(true);
  });

  it("keeps the hero file and the hero address apart, each as the client gives it", () => {
    const both = { libraryAssets: { strHeroImage: "library_hero.jpg", strHeroURL: HERO } };
    expect(appDetailsOf(both)?.assets).toEqual({ hero: "library_hero.jpg", heroAddress: HERO });
    const older = { libraryAssets: { strHeaderImage: "header.jpg", strHeroURL: HERO } };
    expect(appDetailsOf(older)?.assets).toEqual({ header: "header.jpg", heroAddress: HERO });
  });

  it("leaves out what is missing, of another kind or throws", () => {
    const odd = throwingOn(
      { strDeveloperName: 3, libraryAssets: { strLogoImage: 4, strHeroURL: 5 } },
      "strPublisherName",
    );
    expect(appDetailsOf(odd)).toEqual({});
    expect(appDetailsOf(null)).toBeUndefined();
    expect(appDetailsOf("Valve")).toBeUndefined();
    expect(appDescriptionsOf({ strSnippet: "", strFullDescription: 1 })).toEqual({});
    expect(appDescriptionsOf(undefined)).toBeUndefined();
  });
});

describe("the app details reader", () => {
  it("reads the details and descriptions the client loaded", () => {
    const details = createAppDetailsStore(standIn());
    expect(details.details(620)?.developer).toBe("Valve");
    expect(details.details(7)).toBeUndefined();
    expect(details.details(-1)).toBeUndefined();
    expect(details.descriptions(620)).toEqual({ short: "Puzzles.", full: "<p>Puzzles.</p>" });
    expect(details.descriptions(7)).toBeUndefined();
    expect(details.descriptions(1.5)).toBeUndefined();
  });

  it("reads the store anew at each ask", () => {
    const { global, store } = standIn();
    const details = createAppDetailsStore({ global });
    expect(details.details(7)).toBeUndefined();
    store.m_mapAppData.set(7, { details: { strDeveloperName: "Someone" } });
    expect(details.details(7)).toEqual({ developer: "Someone" });
  });

  it("asks the client to load, and settles whatever it answers", async () => {
    const { global, asked } = standIn();
    const details = createAppDetailsStore({ global });
    await expect(details.requestDetails(620)).resolves.toBeUndefined();
    await expect(details.requestDescriptions(620)).resolves.toBeUndefined();
    await expect(details.requestDetails(0)).resolves.toBeUndefined();
    expect(asked).toEqual([
      ["details", 620],
      ["descriptions", 620],
    ]);
  });

  it("answers nothing on a client without the store or whose members throw", async () => {
    const none = createAppDetailsStore({ global: {} });
    expect(none.details(620)).toBeUndefined();
    expect(none.descriptions(620)).toBeUndefined();
    await expect(none.requestDetails(620)).resolves.toBeUndefined();
    expect(none.report()).toEqual({
      store: false,
      loaded: false,
      descriptions: false,
      detailsRequest: false,
      descriptionsRequest: false,
    });
    const { global, store } = standIn();
    throwingOn(store, "m_mapAppData", "RequestAppDetails");
    const odd = createAppDetailsStore({ global });
    expect(odd.details(620)).toBeUndefined();
    await expect(odd.requestDetails(620)).resolves.toBeUndefined();
    expect(odd.report()).toMatchObject({ store: true, loaded: false, descriptions: true });
  });
});
