import { describe, expect, it } from "vitest";
import {
  type IdleTimeouts,
  idleTimeoutsMessage,
  idleTimeoutsOf,
  settingsOver,
  slideshowScreenshotsOf,
} from "../src/client-settings";
import { createClientSettings } from "../src/index";
import { throwingOn } from "./throwing";

const AC = "system_idle_screensaver_ac_sec";
const BATTERY = "system_idle_screensaver_battery_sec";
const SUSPEND_AC = "system_idle_suspend_ac_sec";
const SUSPEND_BATTERY = "system_idle_suspend_battery_sec";

const screensaverTimeoutsOf = (settings: unknown) => idleTimeoutsOf(settings, "screensaver");
const screensaverTimeoutsMessage = (timeouts: IdleTimeouts) =>
  idleTimeoutsMessage("screensaver", timeouts);

interface ClientOptions {
  readonly settings?: Record<string, unknown>;
  readonly writer?: (message: string) => unknown;
  readonly trees?: unknown;
}

// One of the client's navigation trees, mounted or not.
const tree = (id: unknown, mounted: unknown) => ({
  m_ID: id,
  m_valueIsMounted: { m_currentValue: mounted },
});

// A stand-in for the client's settings store, its gamepad navigation and the scripting object's
// settings writer, which notes each message it is sent and the object it was called on.
function standIn(options: ClientOptions = {}) {
  const sent: { message: string; self: unknown }[] = [];
  const Settings = {
    SetSetting(this: unknown, message: string) {
      sent.push({ message, self: this });
      return options.writer?.(message);
    },
  };
  const global = {
    settingsStore: {
      clientSettings: options.settings ?? {
        [AC]: 300,
        [BATTERY]: 120,
        [SUSPEND_AC]: 0,
        [SUSPEND_BATTERY]: 600,
        other: 1,
      },
    },
    SteamClient: { Settings },
    FocusNavController: {
      m_rgAllContexts: [{ m_rgGamepadNavigationTrees: options.trees ?? [tree("Root", true)] }],
    },
  };
  return { global, sent, Settings };
}

// The fields of a message: each one's number and value, read back from its varint bytes.
function fieldsOf(message: string): [number, number][] {
  const bytes = [...Buffer.from(message, "base64")];
  const numbers: number[] = [];
  let value = 0;
  let scale = 1;
  for (const byte of bytes) {
    value += (byte & 0x7f) * scale;
    scale *= 0x80;
    if (byte < 0x80) {
      numbers.push(value);
      value = 0;
      scale = 1;
    }
  }
  const fields: [number, number][] = [];
  for (let i = 0; i < numbers.length; i += 2) fields.push([numbers[i] / 8, numbers[i + 1]]);
  return fields;
}

describe("reading the screensaver timeouts", () => {
  it("gives both sides the client holds", () => {
    const { global } = standIn();
    expect(settingsOver({ global }).screensaverTimeouts()).toEqual({
      onPower: 300,
      onBattery: 120,
    });
  });

  it("leaves out a side that is missing or not a whole number of seconds", () => {
    for (const odd of [undefined, "300", -1, 1.5, Number.NaN, 2 ** 31, null]) {
      const settings = { [AC]: odd, [BATTERY]: 0 };
      expect(screensaverTimeoutsOf(settings), String(odd)).toEqual({ onBattery: 0 });
    }
  });

  it("answers nothing when the client holds neither side, or no store", () => {
    expect(screensaverTimeoutsOf({ other: 1 })).toBeUndefined();
    expect(screensaverTimeoutsOf(undefined)).toBeUndefined();
    expect(settingsOver({ global: {} }).screensaverTimeouts()).toBeUndefined();
    expect(settingsOver({ global: { settingsStore: 7 } }).screensaverTimeouts()).toBeUndefined();
  });

  it("takes a read that throws for a missing side", () => {
    const settings = {
      get [AC](): number {
        throw new Error("gone");
      },
      [BATTERY]: 60,
    };
    expect(screensaverTimeoutsOf(settings)).toEqual({ onBattery: 60 });
    const store = {
      get clientSettings(): object {
        throw new Error("gone");
      },
    };
    expect(
      settingsOver({ global: { settingsStore: store } }).screensaverTimeouts(),
    ).toBeUndefined();
  });

  it("reads the store again at each ask", () => {
    const { global } = standIn();
    const settings = settingsOver({ global });
    expect(settings.screensaverTimeouts()?.onPower).toBe(300);
    global.settingsStore.clientSettings[AC] = 0;
    expect(settings.screensaverTimeouts()?.onPower).toBe(0);
  });
});

describe("the settings message", () => {
  it("holds each side given as its field, varint encoded, in base64", () => {
    expect(fieldsOf(screensaverTimeoutsMessage({ onPower: 0, onBattery: 0 }))).toEqual([
      [24009, 0],
      [24008, 0],
    ]);
    expect(fieldsOf(screensaverTimeoutsMessage({ onBattery: 2_147_483_647 }))).toEqual([
      [24008, 2_147_483_647],
    ]);
  });

  it("matches the bytes of a field and its value", () => {
    const bytes = [0xc8, 0xdc, 0x0b, 0xac, 0x02];
    expect(screensaverTimeoutsMessage({ onPower: 300 })).toBe(
      Buffer.from(bytes).toString("base64"),
    );
    const two = [0xc8, 0xdc, 0x0b, 0x00, 0xc0, 0xdc, 0x0b, 0x78];
    expect(screensaverTimeoutsMessage({ onPower: 0, onBattery: 120 })).toBe(
      Buffer.from(two).toString("base64"),
    );
  });

  it("is empty with nothing given", () => {
    expect(screensaverTimeoutsMessage({})).toBe("");
  });
});

describe("writing the screensaver timeouts", () => {
  it("sends one message with the sides given, called on the writer's holder", () => {
    const { global, sent, Settings } = standIn();
    const answer = settingsOver({ global }).setScreensaverTimeouts({ onPower: 0, onBattery: 0 });
    expect(answer).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
    expect(sent[0].self).toBe(Settings);
    expect(fieldsOf(sent[0].message)).toEqual([
      [24009, 0],
      [24008, 0],
    ]);
  });

  it("sends a side alone, and leaves the store as it is", () => {
    const { global, sent } = standIn();
    const settings = settingsOver({ global });
    expect(settings.setScreensaverTimeouts({ onBattery: 600 })).toEqual({ ok: true });
    expect(fieldsOf(sent[0].message)).toEqual([[24008, 600]]);
    expect(settings.screensaverTimeouts()).toEqual({ onPower: 300, onBattery: 120 });
  });

  it("refuses without sending anything", () => {
    const cases: [unknown, Record<string, unknown> | undefined, string][] = [
      [{}, undefined, "nothing-given"],
      [undefined, undefined, "nothing-given"],
      [{ onPower: -1 }, undefined, "out-of-range"],
      [{ onPower: 0, onBattery: 1.5 }, undefined, "out-of-range"],
      [{ onBattery: 2 ** 31 }, undefined, "out-of-range"],
      [{ onPower: "60" }, undefined, "out-of-range"],
      [{ onPower: 0, onBattery: 0 }, { [AC]: 300 }, "unknown-setting"],
      [{ onPower: 0 }, { [AC]: "300" }, "unknown-setting"],
    ];
    for (const [timeouts, settings, reason] of cases) {
      const { global, sent } = standIn({ settings });
      const answer = settingsOver({ global }).setScreensaverTimeouts(timeouts as IdleTimeouts);
      expect(answer, JSON.stringify(timeouts)).toEqual({ ok: false, reason });
      expect(sent).toEqual([]);
    }
  });

  it("refuses when the client offers no writer, or its writer throws", () => {
    const store = { clientSettings: { [AC]: 300, [BATTERY]: 120 } };
    const without = settingsOver({
      global: { settingsStore: store, SteamClient: { Settings: {} } },
    });
    expect(without.setScreensaverTimeouts({ onPower: 0 })).toEqual({
      ok: false,
      reason: "no-writer",
    });
    const { global } = standIn({
      writer: () => {
        throw new Error("refused");
      },
    });
    expect(settingsOver({ global }).setScreensaverTimeouts({ onPower: 0 })).toEqual({
      ok: false,
      reason: "refused",
    });
  });

  it("leaves a promise the client answers with to the client, rejected or not", async () => {
    const rejections: unknown[] = [];
    const heard = (reason: unknown) => rejections.push(reason);
    process.on("unhandledRejection", heard);
    try {
      const { global } = standIn({ writer: () => Promise.reject(new Error("later")) });
      expect(settingsOver({ global }).setScreensaverTimeouts({ onPower: 0 })).toEqual({ ok: true });
      await new Promise((resolve) => setImmediate(resolve));
      expect(rejections).toEqual([]);
    } finally {
      process.off("unhandledRejection", heard);
    }
  });
});

describe("the suspend timeouts", () => {
  it("are read under their own keys, apart from the screensaver ones", () => {
    const { global } = standIn();
    const settings = settingsOver({ global });
    expect(settings.suspendTimeouts()).toEqual({ onPower: 0, onBattery: 600 });
    expect(idleTimeoutsOf({ [AC]: 300 }, "suspend")).toBeUndefined();
  });

  it("are sent as their own fields, and checked as the screensaver ones are", () => {
    const { global, sent } = standIn();
    const settings = settingsOver({ global });
    expect(settings.setSuspendTimeouts({ onPower: 900, onBattery: 0 })).toEqual({ ok: true });
    expect(fieldsOf(sent[0].message)).toEqual([
      [24004, 900],
      [24003, 0],
    ]);
    expect(settings.setSuspendTimeouts({ onBattery: -1 })).toEqual({
      ok: false,
      reason: "out-of-range",
    });
    expect(sent).toHaveLength(1);
  });

  it("refuses a side the store does not hold as a suspend timeout", () => {
    const { global, sent } = standIn({ settings: { [AC]: 300, [SUSPEND_BATTERY]: 600 } });
    expect(settingsOver({ global }).setSuspendTimeouts({ onPower: 0 })).toEqual({
      ok: false,
      reason: "unknown-setting",
    });
    expect(sent).toEqual([]);
  });
});

describe("whether the client's screensaver shows", () => {
  it("is told by the screensaver popup's navigation tree while it is mounted", () => {
    const shown = settingsOver({
      global: standIn({ trees: [tree("Root", true), tree("ScreensaverPopup", true)] }).global,
    });
    expect(shown.screensaverShown()).toBe(true);
    const closed = [tree("ScreensaverPopup", false), tree("Root", true)];
    expect(settingsOver({ global: standIn({ trees: closed }).global }).screensaverShown()).toBe(
      false,
    );
    expect(settingsOver({ global: standIn().global }).screensaverShown()).toBe(false);
    const odd = [tree("ScreensaverPopup", "yes"), tree(7, true), "ScreensaverPopup"];
    expect(settingsOver({ global: standIn({ trees: odd }).global }).screensaverShown()).toBe(false);
  });

  it("looks at every window the navigation knows", () => {
    const navigation = {
      m_rgAllContexts: [
        { m_rgGamepadNavigationTrees: [tree("Root", true)] },
        {},
        { m_rgGamepadNavigationTrees: [tree("ScreensaverPopup", true)] },
      ],
    };
    const settings = settingsOver({ global: { FocusNavController: navigation } });
    expect(settings.screensaverShown()).toBe(true);
  });

  it("is unknown without the client's gamepad navigation", () => {
    expect(settingsOver({ global: {} }).screensaverShown()).toBeUndefined();
    const contexts = { m_rgAllContexts: new Set() };
    expect(settingsOver({ global: { FocusNavController: contexts } }).screensaverShown()).toBe(
      undefined,
    );
    const throwing = {
      get m_rgAllContexts(): unknown[] {
        throw new Error("gone");
      },
    };
    const global = { FocusNavController: throwing };
    expect(settingsOver({ global }).screensaverShown()).toBeUndefined();
  });

  it("reads the navigation again at each ask", () => {
    const popup = tree("ScreensaverPopup", false);
    const settings = settingsOver({ global: standIn({ trees: [popup] }).global });
    expect(settings.screensaverShown()).toBe(false);
    popup.m_valueIsMounted.m_currentValue = true;
    expect(settings.screensaverShown()).toBe(true);
  });
});

describe("the slideshow's screenshots", () => {
  const SETTINGS = "screensaver_settings";
  const text = (slideshow: unknown) => JSON.stringify({ gameslideshow: slideshow });

  it("are read from the screensaver's settings text", () => {
    const settings = { [SETTINGS]: text({ userscreenshots: "all", other: 1 }) };
    const { global } = standIn({ settings });
    const reader = settingsOver({ global });
    expect(reader.slideshowScreenshots()).toBe("all");
    expect(reader.report().screensaverSettings).toBe(true);
    settings[SETTINGS] = text({ userscreenshots: "none" });
    expect(reader.slideshowScreenshots()).toBe("none");
  });

  it("are none for a missing text, a text that is no JSON or a field of another kind", () => {
    const odd = [
      undefined,
      3,
      "",
      "{",
      "null",
      "[]",
      text(undefined),
      text({ userscreenshots: 1 }),
    ];
    for (const settings of odd) expect(slideshowScreenshotsOf(settings)).toBeUndefined();
    const { global } = standIn({ settings: { [SETTINGS]: 4 } });
    expect(settingsOver({ global }).slideshowScreenshots()).toBeUndefined();
    expect(settingsOver({ global }).report().screensaverSettings).toBe(false);
    expect(settingsOver({ global: {} }).slideshowScreenshots()).toBeUndefined();
    const throwing = standIn({ settings: throwingOn({}, SETTINGS) });
    expect(settingsOver(throwing).slideshowScreenshots()).toBeUndefined();
  });
});

describe("the settings report", () => {
  it("tells the store, the sides it holds and the writer", () => {
    const { global } = standIn({ settings: { [BATTERY]: 0 } });
    expect(settingsOver({ global }).report()).toEqual({
      store: true,
      screensaverTimeouts: ["onBattery"],
      suspendTimeouts: [],
      writer: true,
      navigation: true,
      screensaverSettings: false,
    });
    expect(settingsOver({ global: {} }).report()).toEqual({
      store: false,
      screensaverTimeouts: [],
      suspendTimeouts: [],
      writer: false,
      navigation: false,
      screensaverSettings: false,
    });
  });
});

describe("createClientSettings", () => {
  it("reads nothing until asked, then the object it is given", () => {
    let reads = 0;
    const global = {
      get settingsStore() {
        reads++;
        return { clientSettings: { [AC]: 30 } };
      },
    };
    const settings = createClientSettings({ global });
    expect(reads).toBe(0);
    expect(settings.screensaverTimeouts()).toEqual({ onPower: 30 });
    expect(reads).toBe(1);
  });

  it("reads the global object by default", () => {
    expect(createClientSettings().report()).toEqual({
      store: false,
      screensaverTimeouts: [],
      suspendTimeouts: [],
      writer: false,
      navigation: false,
      screensaverSettings: false,
    });
  });
});
