import { describe, expect, it } from "vitest";
import { batteryReportOf } from "../src/battery";
import { createAccountStore, createBattery } from "../src/index";

const ID = "76561198000000001";

describe("the account reader", () => {
  it("gives the signed-in user's id and country", () => {
    const global = {
      App: { GetCurrentUser: () => ({ strSteamID: ID, strCountryCode: "BR" }) },
      g_strCountryCode: "US",
    };
    const account = createAccountStore({ global });
    expect(account.user()).toEqual({ steamId: ID, countryCode: "BR" });
    expect(account.clientCountryCode()).toBe("US");
    expect(account.report()).toEqual({ state: true, signedIn: true });
  });

  it("falls back to the state's own user when the call is missing or throws", () => {
    const throwing = {
      GetCurrentUser: () => {
        throw new Error("starting");
      },
      m_CurrentUser: { strSteamID: ID, strCountry: "pt" },
    };
    expect(createAccountStore({ global: { App: throwing } }).user()).toEqual({
      steamId: ID,
      countryCode: "pt",
    });
  });

  it("gives nobody while no account is signed in", () => {
    const ids = ["76561197960265728", "123", "", 76561198000000000, "7656119800000000x"];
    for (const strSteamID of ids) {
      const account = createAccountStore({ global: { App: { m_CurrentUser: { strSteamID } } } });
      expect(account.user()).toBeUndefined();
    }
    const none = createAccountStore({ global: {} });
    expect(none.user()).toBeUndefined();
    expect(none.clientCountryCode()).toBeUndefined();
    expect(none.report()).toEqual({ state: false, signedIn: false });
  });

  it("gives the id alone where the client holds no country", () => {
    // The client's user as it is now holds no country, and the client names none of its own.
    const user = { strSteamID: ID };
    const account = createAccountStore({ global: { App: { GetCurrentUser: () => user } } });
    expect(account.user()).toEqual({ steamId: ID });
    expect(account.clientCountryCode()).toBeUndefined();
  });

  it("leaves out a country that is not two letters", () => {
    const user = { strSteamID: ID, strCountryCode: "BRA" };
    const global = { App: { m_CurrentUser: user }, g_strCountryCode: 7 };
    expect(createAccountStore({ global }).user()).toEqual({ steamId: ID });
    expect(createAccountStore({ global }).clientCountryCode()).toBeUndefined();
  });
});

function standIn(handle: unknown = undefined) {
  const told: ((notice: unknown) => void)[] = [];
  const global = {
    SteamClient: {
      System: {
        RegisterForBatteryStateChanges(listener: (notice: unknown) => void) {
          told.push(listener);
          return handle;
        },
      },
    },
  };
  return { global, told };
}

const NOTICE = { bHasBattery: true, eBatteryState: 2, eACState: 2, flLevel: 0.5 };

describe("the battery reader", () => {
  it("reads a notice of the client's", () => {
    expect(batteryReportOf({ ...NOTICE, nSecondsRemaining: 600 })).toEqual({
      hasBattery: true,
      state: 2,
      power: 2,
      level: 0.5,
      secondsLeft: 600,
    });
    expect(batteryReportOf({ bHasBattery: "yes", flLevel: "1" })).toEqual({ hasBattery: false });
    expect(batteryReportOf(null)).toBeUndefined();
    expect(batteryReportOf(3)).toBeUndefined();
  });

  it("registers with the first listener and tells each notice", () => {
    const { global, told } = standIn();
    const battery = createBattery({ global });
    expect(told).toHaveLength(0);
    expect(battery.last()).toBeUndefined();
    const heard: unknown[] = [];
    battery.subscribe((report) => heard.push(report.level));
    battery.subscribe(() => {
      throw new Error("a listener's own");
    });
    expect(told).toHaveLength(1);
    told[0]?.(NOTICE);
    told[0]?.("nothing");
    expect(heard).toEqual([0.5]);
    expect(battery.last()?.state).toBe(2);
  });

  it("keeps a registration the client gives no way to take off", () => {
    const { global, told } = standIn();
    const battery = createBattery({ global });
    battery.subscribe(() => {})();
    battery.subscribe(() => {});
    expect(told).toHaveLength(1);
    expect(battery.report()).toEqual({ notice: true, registered: true });
  });

  it("takes the registration off with the last listener when the client allows it", () => {
    let taken = 0;
    const { global, told } = standIn({ unregister: () => taken++ });
    const battery = createBattery({ global });
    const stop = battery.subscribe(() => {});
    told[0]?.(NOTICE);
    stop();
    stop();
    expect(taken).toBe(1);
    expect(battery.last()).toBeUndefined();
    expect(battery.report().registered).toBe(false);
    battery.subscribe(() => {});
    expect(told).toHaveLength(2);
  });

  it("registers nothing on a client without the notice", () => {
    const battery = createBattery({ global: { SteamClient: {} } });
    battery.subscribe(() => {})();
    expect(battery.report()).toEqual({ notice: false, registered: false });
  });
});
