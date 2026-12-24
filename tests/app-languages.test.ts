import { describe, expect, it } from "vitest";
import { appLanguagesOf } from "../src/app-languages";
import { CLIENT_LANGUAGES } from "../src/client-locale";
import { GAME_LANGUAGES, gameLanguageOf } from "../src/game-languages";
import { createAppLanguages } from "../src/index";
import { throwingOn } from "./throwing";

const flagsOf = (...numbers: number[]) =>
  String(numbers.reduce((flags, number) => flags + 2 ** number, 0));

function library(flags: Record<number, unknown>) {
  const asked: unknown[] = [];
  const appStore = {
    GetAppOverviewByAppID: (appId: number) => {
      asked.push(appId);
      return appId in flags ? { bitfield_supported_languages: flags[appId] } : null;
    },
  };
  return { reader: createAppLanguages({ global: { appStore } }), asked };
}

describe("the languages of the library's apps", () => {
  it("gives a tag for each language the overview lists", () => {
    const { reader } = library({ 620: flagsOf(0, 11, 22, 27), 400: flagsOf(31) });
    expect(reader.languages(620)).toEqual(["en", "pt-PT", "pt-BR", "es-419"]);
    expect(reader.languages(400)).toEqual(["ms"]);
    expect(Object.isFrozen(reader.languages(620))).toBe(true);
    expect(reader.report()).toEqual({ store: true, lookup: true });
  });

  it("names every language an overview can list, once", () => {
    const every = appLanguagesOf({ bitfield_supported_languages: "4294967295" });
    expect(every).toEqual([...new Set(Object.values(CLIENT_LANGUAGES))]);
    expect(every).toContain("ar");
  });

  it("tells Brazil's Portuguese from Portugal's", () => {
    const { reader } = library({ 620: flagsOf(0, 22) });
    expect(reader.support(620, "pt-BR")).toBe("supported");
    expect(reader.support(620, "pt-PT")).toBe("unsupported");
  });

  it("does not know a language the overview has no place for", () => {
    const { reader } = library({ 620: flagsOf(0) });
    for (const language of ["ca", "pt", "", "PT-br"])
      expect(reader.support(620, language)).toBe("unknown");
  });

  it("knows nothing of an app the client gives no list for", () => {
    const flags = ["0", "", "-1", "1.5", "4294967296", "x", 1, undefined, null];
    const { reader } = library({ ...flags });
    for (const appId of [...flags.keys(), 99]) {
      expect(reader.languages(appId)).toBeUndefined();
      expect(reader.support(appId, "en")).toBe("unknown");
    }
  });

  it("asks nothing for an id that is no app's", () => {
    const { reader, asked } = library({});
    for (const appId of [0, -1, 1.5, Number.NaN]) reader.languages(appId);
    expect(asked).toEqual([]);
  });

  it("reads as unknown where the client keeps no store", () => {
    for (const global of [{}, throwingOn({}, "appStore")]) {
      const reader = createAppLanguages({ global });
      expect(reader.support(620, "en")).toBe("unknown");
      expect(reader.report()).toEqual({ store: false, lookup: false });
    }
  });
});

describe("the languages only games come in", () => {
  it("have tags the platform knows", () => {
    for (const tag of Object.values(GAME_LANGUAGES))
      expect(Intl.getCanonicalLocales(tag)).toEqual([tag]);
  });

  it("keep the store's number when the package has no tag", () => {
    expect(gameLanguageOf(56)).toBe("und-x-steam-more-56");
    expect(Intl.getCanonicalLocales(gameLanguageOf(56))).toEqual([gameLanguageOf(56)]);
  });
});
