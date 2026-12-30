import { describe, expect, it, onTestFinished, vi } from "vitest";
import { CLIENT_LANGUAGES, clientLocaleOver, platformTimeZone } from "../src/client-locale";
import { createClientLocale } from "../src/index";
import { throwingOn } from "./throwing";

// A list of the client's callbacks, whose registration hands back `off` as the way out.
function callbacks(off: string) {
  const heard = new Set<() => void>();
  const add = (listener: () => void) => {
    heard.add(listener);
    return { [off]: () => heard.delete(listener) };
  };
  const tell = () => {
    for (const one of heard) one();
  };
  return { heard, add, tell };
}

// A client that names its language by number, with its notices or without, and its main window.
function client(options: { readonly notices?: boolean } = {}) {
  const page = document.implementation.createHTMLDocument("main");
  let visibility = "visible";
  Object.defineProperty(page, "visibilityState", { get: () => visibility });
  const texts = callbacks("Unregister");
  const zones = callbacks("Unsubscribe");
  const wakes = callbacks("unregister");
  const friends = callbacks("unregister");
  const state = { languages: [22] as unknown, zone: "America/Recife" as unknown };
  const manager: Record<string, unknown> = { GetELanguageFallbackOrder: () => state.languages };
  const store: Record<string, unknown> = { m_FriendSettings: { b24HourClock: true } };
  if (options.notices !== false) {
    manager.GetTokensChangedCallbackList = () => ({ Register: texts.add });
    store.m_strTimeZoneID = { Subscribe: zones.add };
  }
  const global = {
    LocalizationManager: manager,
    settingsStore: store,
    SteamClient: {
      User: { RegisterForResumeSuspendedGamesProgress: wakes.add },
      FriendSettings: { RegisterForSettingsChanges: friends.add },
    },
    SteamUIStore: {
      WindowStore: { GamepadUIMainWindowInstance: { BrowserWindow: { document: page } } },
    },
  };
  const locale = clientLocaleOver({
    global,
    scope: { now: () => 0, later: (task) => task() },
    timeZone: () => state.zone,
  });
  const show = (now: string) => {
    visibility = now;
    page.dispatchEvent(new Event("visibilitychange"));
  };
  return { global, locale, page, state, texts, zones, wakes, friends, show };
}

describe("the client's language", () => {
  it("gives the tag of each language the table holds", () => {
    const { locale, state } = client();
    for (const [number, tag] of Object.entries(CLIENT_LANGUAGES)) {
      state.languages = [Number(number), 0];
      expect(locale.language()).toBe(tag);
      expect(Intl.getCanonicalLocales(tag)).toEqual([tag]);
    }
  });

  it("tells apart the languages of one name", () => {
    const { locale, state } = client();
    const tags = [5, 6, 7, 11, 22, 27].map((number) => {
      state.languages = [number];
      return locale.language();
    });
    expect(tags).toEqual(["es", "zh-CN", "zh-TW", "pt-PT", "pt-BR", "es-419"]);
  });

  it("does not guess a language the table lacks", () => {
    const { locale, state } = client();
    state.languages = [99, 0];
    expect(locale.language()).toBeUndefined();
    expect(locale.report()).toMatchObject({ language: true, known: false });
  });

  it("is not known where the client does not name it", () => {
    const { global, locale, state } = client();
    for (const languages of [[], ["pt-br"], undefined, "22"]) {
      state.languages = languages;
      expect(locale.language()).toBeUndefined();
    }
    global.LocalizationManager.GetELanguageFallbackOrder = () => {
      throw new Error("not ready");
    };
    expect(locale.language()).toBeUndefined();
    expect(locale.report()).toMatchObject({ language: false, known: false });
    expect(createClientLocale({ global: {} }).language()).toBeUndefined();
    const failing = throwingOn({}, "LocalizationManager");
    expect(createClientLocale({ global: failing }).language()).toBeUndefined();
  });
});

describe("the system's time zone", () => {
  it("is the one the platform's date functions name", () => {
    const { locale, state } = client();
    expect(locale.timeZone()).toBe("America/Recife");
    state.zone = undefined;
    expect(locale.timeZone()).toBeUndefined();
    expect(createClientLocale({ global: {} }).timeZone()).toBe(platformTimeZone());
  });
});

describe("the client's clock", () => {
  it("is 24 or 12 hours as the client's own choice says, and told when it changes", () => {
    const { global, locale, friends } = client();
    const clock = global.settingsStore.m_FriendSettings as { b24HourClock: unknown };
    expect(locale.timeFormat()).toBe("24h");
    expect(locale.report()).toMatchObject({ timeFormat: true, timeFormatNotice: true });
    const heard = vi.fn();
    onTestFinished(locale.subscribe(heard));
    clock.b24HourClock = false;
    friends.tell();
    expect(locale.timeFormat()).toBe("12h");
    expect(heard).toHaveBeenCalledTimes(1);
    friends.tell();
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("is not known where the client holds no such choice", () => {
    const { global, locale } = client();
    for (const value of [undefined, "true", 1]) {
      (global.settingsStore.m_FriendSettings as { b24HourClock: unknown }).b24HourClock = value;
      expect(locale.timeFormat()).toBeUndefined();
    }
    expect(locale.report().timeFormat).toBe(false);
    const none = createClientLocale({ global: {} });
    expect(none.timeFormat()).toBeUndefined();
    expect(none.report()).toMatchObject({ timeFormat: false, timeFormatNotice: false });
  });
});

describe("the notice of a change in the language or the time zone", () => {
  it("tells each change once, by the client's notices", () => {
    const { locale, state, texts, zones } = client();
    const heard = vi.fn();
    onTestFinished(locale.subscribe(heard));
    texts.tell();
    expect(heard).not.toHaveBeenCalled();
    state.languages = [0];
    texts.tell();
    texts.tell();
    expect(heard).toHaveBeenCalledTimes(1);
    state.zone = "Europe/Lisbon";
    zones.tell();
    expect(heard).toHaveBeenCalledTimes(2);
    expect(locale.report()).toMatchObject({
      languageNotice: true,
      timeZoneNotice: true,
      listening: true,
    });
  });

  it("reads again as the main window comes back into view, and on a wake", () => {
    const { locale, state, show, wakes } = client({ notices: false });
    const heard = vi.fn();
    onTestFinished(locale.subscribe(heard));
    expect(locale.report()).toMatchObject({ languageNotice: false, timeZoneNotice: false });
    state.languages = [0];
    show("hidden");
    expect(heard).not.toHaveBeenCalled();
    show("visible");
    expect(heard).toHaveBeenCalledTimes(1);
    state.zone = "Europe/Lisbon";
    wakes.tell();
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("leaves the window and the wake when the client gives no way out of its notices", () => {
    const { global, locale, page, state, wakes, texts } = client();
    global.settingsStore.m_strTimeZoneID = { Subscribe: () => undefined };
    const left = vi.spyOn(page, "removeEventListener");
    const heard = vi.fn();
    const stop = locale.subscribe(heard);
    expect(wakes.heard.size).toBe(1);
    stop();
    expect(left).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    expect([wakes.heard.size, texts.heard.size]).toEqual([0, 0]);
    state.languages = [0];
    onTestFinished(locale.subscribe(heard));
    state.languages = [22];
    texts.tell();
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("registers with the first listener and leaves nothing with the last", () => {
    const { locale, state, texts, zones, wakes, friends, show } = client();
    const registered = () => [texts, zones, wakes, friends].map(({ heard }) => heard.size);
    expect(registered()).toEqual([0, 0, 0, 0]);
    const heard = vi.fn();
    const stopFirst = locale.subscribe(() => {
      throw new Error("mine");
    });
    const stopSecond = locale.subscribe(heard);
    expect(registered()).toEqual([1, 1, 1, 1]);
    state.languages = [0];
    texts.tell();
    expect(heard).toHaveBeenCalledTimes(1);
    stopFirst();
    stopSecond();
    expect(registered()).toEqual([0, 0, 0, 0]);
    state.languages = [22];
    show("visible");
    expect(heard).toHaveBeenCalledTimes(1);
    expect(locale.report().listening).toBe(false);
  });
});
