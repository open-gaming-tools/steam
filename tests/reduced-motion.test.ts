import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createReducedMotion } from "../src/index";

function listeners() {
  const heard = new Set<() => void>();
  const tell = () => {
    for (const one of heard) one();
  };
  return { heard, tell };
}

type Asks = boolean | undefined;

// The client's settings store, with its setting and the box that tells of it, and a main window
// that answers for the system. A side left undefined is one the client lacks.
function client(asks: { client?: Asks; system?: Asks; box?: boolean }) {
  const page = document.implementation.createHTMLDocument("main");
  const settings = listeners();
  const preference = listeners();
  const box = {
    observe_: (listener: () => void) => {
      settings.heard.add(listener);
      return () => settings.heard.delete(listener);
    },
  };
  const boxes = new Map(asks.box === false ? [] : [["m_ClientSettings", box]]);
  const store = {
    clientSettings: { accessibility_reduce_motion: asks.client as unknown },
    [Symbol("mobx administration")]: { values_: boxes },
  };
  const query = {
    matches: asks.system,
    addEventListener: (_kind: string, listener: () => void) => preference.heard.add(listener),
    removeEventListener: (_kind: string, listener: () => void) => preference.heard.delete(listener),
  };
  const matchMedia = (text: string) =>
    text === "(prefers-reduced-motion: reduce)" ? query : undefined;
  const view = asks.system === undefined ? { document: page } : { document: page, matchMedia };
  const global = {
    settingsStore: store,
    SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: { BrowserWindow: view } } },
  };
  const setClient = (asked: unknown) => {
    store.clientSettings = { accessibility_reduce_motion: asked };
    settings.tell();
  };
  const setSystem = (asked: boolean) => {
    query.matches = asked;
    preference.tell();
  };
  const registered = () => [settings.heard.size, preference.heard.size];
  const motion = createReducedMotion({ global });
  return { motion, page, store, setClient, setSystem, registered };
}

describe("whether the user asked for less motion", () => {
  it.each<[Asks, Asks, Asks]>([
    [false, false, false],
    [true, false, true],
    [false, true, true],
    [true, true, true],
    [undefined, true, true],
    [undefined, false, false],
    [true, undefined, true],
    [false, undefined, false],
    [undefined, undefined, undefined],
  ])("client %s, system %s: %s", (own, system, reduced) => {
    const { motion } = client({ client: own, system });
    expect(motion.reduced()).toBe(reduced);
    const report = motion.report();
    expect([report.client, report.system]).toEqual([own, system]);
  });

  it("does not take a setting of another kind for an answer", () => {
    const { motion, setClient } = client({ client: false });
    setClient(1);
    expect(motion.reduced()).toBeUndefined();
  });

  it("is not known on a client with neither", () => {
    const motion = createReducedMotion({ global: {} });
    expect(motion.reduced()).toBeUndefined();
    motion.subscribe(() => {})();
    expect(motion.report()).toEqual({ clientNotice: false, systemNotice: false, listening: false });
  });
});

describe("the notice of a change in it", () => {
  it("tells the first that asks and the last that stops", () => {
    const { motion, setClient, setSystem } = client({ client: false, system: false });
    const heard = vi.fn();
    onTestFinished(motion.subscribe(heard));
    setClient(true);
    setSystem(true);
    expect(motion.report()).toMatchObject({ client: true, system: true, listening: true });
    setClient(false);
    expect(heard.mock.calls).toEqual([[true]]);
    expect(motion.report()).toMatchObject({ client: false, system: true });
    setSystem(false);
    expect(heard.mock.calls).toEqual([[true], [false]]);
  });

  it("registers with the first listener and leaves nothing with the last", () => {
    const { motion, registered, setSystem } = client({ client: false, system: false });
    expect(registered()).toEqual([0, 0]);
    const heard = vi.fn();
    const stopFirst = motion.subscribe(() => {
      throw new Error("mine");
    });
    const stopSecond = motion.subscribe(heard);
    expect(registered()).toEqual([1, 1]);
    setSystem(true);
    expect(heard).toHaveBeenCalledTimes(1);
    stopFirst();
    stopSecond();
    expect(registered()).toEqual([0, 0]);
  });

  it("does without the client's notice when the store refuses it", () => {
    const { motion, page, store, registered } = client({ client: false, system: false });
    const boxes = Object.getOwnPropertySymbols(store)[0] as unknown as keyof typeof store;
    const { values_ } = store[boxes] as unknown as { values_: Map<string, object> };
    values_.set("m_ClientSettings", {
      observe_: () => {
        throw new Error("refused");
      },
    });
    Object.defineProperty(page, "visibilityState", { value: "visible" });
    const heard = vi.fn();
    const stop = motion.subscribe(heard);
    store.clientSettings = { accessibility_reduce_motion: true };
    page.dispatchEvent(new Event("visibilitychange"));
    expect(heard.mock.calls).toEqual([[true]]);
    const left = vi.spyOn(page, "removeEventListener");
    stop();
    expect(left).toHaveBeenCalledTimes(1);
    expect(registered()).toEqual([0, 0]);
  });

  it("reads the setting again on the user's return where the client tells nothing of it", () => {
    const { motion, page, store } = client({ client: false, system: false, box: false });
    const heard = vi.fn();
    onTestFinished(motion.subscribe(heard));
    expect(motion.report()).toMatchObject({ clientNotice: false, systemNotice: true });
    store.clientSettings = { accessibility_reduce_motion: true };
    expect(heard).not.toHaveBeenCalled();
    Object.defineProperty(page, "visibilityState", { value: "visible" });
    page.dispatchEvent(new Event("visibilitychange"));
    expect(heard.mock.calls).toEqual([[true]]);
  });
});
