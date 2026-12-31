import { describe, expect, it, vi } from "vitest";
import { batteryReportOf } from "../src/battery";
import { knownAccountOf } from "../src/engine";
import { createAccountStore, createBattery } from "../src/index";
import { throwingOn } from "./throwing";

const ID = "76561198000000001";

describe("the account reader", () => {
  it("gives the signed-in user's id and country", () => {
    const global = {
      App: { GetCurrentUser: () => ({ strSteamID: ID, strCountryCode: "NO" }) },
      g_strCountryCode: "US",
    };
    const account = createAccountStore({ global });
    expect(account.user()).toEqual({ steamId: ID, countryCode: "NO" });
    expect(account.clientCountryCode()).toBe("US");
    expect(account.report()).toEqual({
      state: true,
      signedIn: true,
      accounts: false,
      notice: false,
      registered: false,
      connectionCountry: false,
    });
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
    expect(none.report()).toEqual({
      state: false,
      signedIn: false,
      accounts: false,
      notice: false,
      registered: false,
      connectionCountry: false,
    });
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

const OTHER = "76561198000000002";

// A kept sign-in as the client holds it, its avatar file named by the account's SteamID64.
const kept = (steamId: string, personaName?: unknown) => ({
  personaName,
  avatarUrl: `/avatarcache/${steamId}.png`,
  rtLastLogin: 1_765_000_000,
});

const accountsOf = (loginStore: unknown) => createAccountStore({ global: { loginStore } });

describe("the country of the connection", () => {
  it("is the two letters the client answers with, and nothing for another answer", async () => {
    const answering = (answer: () => unknown) =>
      createAccountStore({ global: { SteamClient: { User: { GetIPCountry: answer } } } });
    const account = answering(async () => "NO");
    expect(await account.connectionCountry()).toBe("NO");
    expect(account.report().connectionCountry).toBe(true);
    for (const answer of [
      async () => "",
      async () => "BRA",
      async () => 7,
      () => Promise.reject(new Error("x")),
    ])
      expect(await answering(answer).connectionCountry()).toBeUndefined();
    expect(await createAccountStore({ global: {} }).connectionCountry()).toBeUndefined();
  });
});

describe("the account's country", () => {
  const signedIn = (user: object, extra: object = {}, ask = vi.fn(async () => "nz")) => ({
    store: createAccountStore({
      global: {
        App: { GetCurrentUser: () => ({ strSteamID: ID, ...user }) },
        SteamClient: { User: { GetIPCountry: ask } },
        ...extra,
      },
    }),
    ask,
  });

  it("is the user's own, then the client's, without asking for the connection's", async () => {
    const own = signedIn({ strCountryCode: "no" }, { g_strCountryCode: "SE" });
    expect(await own.store.country()).toBe("NO");
    const client = signedIn({}, { g_strCountryCode: "SE" });
    expect(await client.store.country()).toBe("SE");
    expect(own.ask).not.toHaveBeenCalled();
    expect(client.ask).not.toHaveBeenCalled();
  });

  it("is the connection's when the client holds no other, asked once per read", async () => {
    const { store, ask } = signedIn({});
    expect(await store.country()).toBe("NZ");
    expect(await store.country()).toBe("NZ");
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("is nothing while nobody is signed in, or when the client names none", async () => {
    const ask = vi.fn(async () => "NZ");
    const nobody = createAccountStore({ global: { SteamClient: { User: { GetIPCountry: ask } } } });
    expect(await nobody.country()).toBeUndefined();
    expect(ask).not.toHaveBeenCalled();
    for (const answer of [async () => "NZL", () => Promise.reject(new Error("x"))])
      expect(await signedIn({}, {}, vi.fn(answer)).store.country()).toBeUndefined();
    const noScripting = createAccountStore({
      global: { App: { GetCurrentUser: () => ({ strSteamID: ID }) } },
    });
    expect(await noScripting.country()).toBeUndefined();
  });
});

describe("the accounts kept on the device", () => {
  it("gives the one account with its name", () => {
    const list = [kept(ID, "Ana")];
    const accounts = accountsOf({ GetLoginUsers: () => list, m_vecLoginUsers: list });
    expect(accounts.accounts()).toEqual([{ steamId: ID, personaName: "Ana" }]);
    expect(accounts.report()).toEqual({
      state: false,
      signedIn: false,
      accounts: true,
      notice: false,
      registered: false,
      connectionCountry: false,
    });
  });

  it("gives several in the client's order, each once", () => {
    const list = [kept(OTHER, "Bia"), kept(ID, "Ana"), kept(OTHER, "Bia again")];
    expect(accountsOf({ m_vecLoginUsers: list }).accounts()).toEqual([
      { steamId: OTHER, personaName: "Bia" },
      { steamId: ID, personaName: "Ana" },
    ]);
  });

  it("leaves the name out where the client holds none", () => {
    const list = [kept(ID), kept(OTHER, ""), kept("76561198000000003", 7)];
    expect(accountsOf({ GetLoginUsers: () => list }).accounts()).toEqual([
      { steamId: ID },
      { steamId: OTHER },
      { steamId: "76561198000000003" },
    ]);
  });

  it("reads an avatar file under either kind of path", () => {
    const windows = { avatarUrl: `C:\\Steam\\config\\avatarcache\\${ID}.png` };
    expect(knownAccountOf(windows)).toEqual({ steamId: ID });
    expect(knownAccountOf({ avatarUrl: `${OTHER}.jpg` })).toEqual({ steamId: OTHER });
  });

  it("leaves out an account the client names no SteamID64 for", () => {
    const avatars = [
      "",
      "/avatarcache/76561197960265728.png",
      "/avatarcache/123.png",
      `/avatarcache/${ID}`,
      `/avatarcache/${ID}.png/other.png`,
      `/avatarcache/x${ID}.png`,
      42,
    ];
    for (const avatarUrl of avatars)
      expect(knownAccountOf({ avatarUrl }), String(avatarUrl)).toBeUndefined();
    expect(knownAccountOf(null)).toBeUndefined();
    expect(accountsOf({ m_vecLoginUsers: [{ personaName: "Ana" }, kept(ID)] }).accounts()).toEqual([
      { steamId: ID },
    ]);
  });

  it("falls back to the store's own list when the call is missing or throws", () => {
    const throwing = {
      GetLoginUsers: () => {
        throw new Error("starting");
      },
      m_vecLoginUsers: [kept(ID, "Ana")],
    };
    expect(accountsOf(throwing).accounts()).toEqual([{ steamId: ID, personaName: "Ana" }]);
  });

  it("gives an empty list for a store that keeps no account", () => {
    expect(accountsOf({ m_vecLoginUsers: [] }).accounts()).toEqual([]);
  });

  it("gives nothing while the client holds no list", () => {
    for (const store of [
      undefined,
      {},
      { m_vecLoginUsers: "none" },
      throwingOn({}, "m_vecLoginUsers"),
    ]) {
      const accounts = accountsOf(store);
      expect(accounts.accounts()).toBeUndefined();
      expect(accounts.report().accounts).toBe(false);
    }
    expect(createAccountStore({ global: {} }).accounts()).toBeUndefined();
  });

  it("reads the list anew at each ask and hands out a frozen copy", () => {
    const list = [kept(ID, "Ana")];
    const accounts = accountsOf({ m_vecLoginUsers: list });
    const first = accounts.accounts();
    list.push(kept(OTHER, "Bia"));
    expect(accounts.accounts()).toHaveLength(2);
    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first?.[0])).toBe(true);
  });
});

// The scripting object's notice of the kept accounts, noting each registration and its removal.
function noticeOf(handle: (taken: () => void) => unknown) {
  const told: (() => void)[] = [];
  let taken = 0;
  const User = {
    RegisterForLoginUsersChanged(listener: () => void) {
      told.push(listener);
      return handle(() => taken++);
    },
  };
  const account = createAccountStore({ global: { SteamClient: { User } } });
  return { account, told, taken: () => taken };
}

describe("the notice of the kept accounts", () => {
  it("registers with the first listener, tells each change and stops with the last", () => {
    const { account, told, taken } = noticeOf((off) => ({ unregister: off }));
    expect(told).toHaveLength(0);
    expect(account.report()).toMatchObject({ notice: true, registered: false });
    const heard = vi.fn();
    const leave = account.subscribe(heard);
    const other = account.subscribe(() => {
      throw new Error("a listener's own");
    });
    expect(told).toHaveLength(1);
    expect(account.report().registered).toBe(true);
    told[0]?.();
    expect(heard).toHaveBeenCalledTimes(1);
    leave();
    leave();
    expect(taken()).toBe(0);
    other();
    expect(taken()).toBe(1);
    expect(account.report().registered).toBe(false);
    account.subscribe(() => {});
    expect(told).toHaveLength(2);
  });

  it("keeps a registration the client gives no way to take off, and makes it once", () => {
    const { account, told } = noticeOf(() => undefined);
    account.subscribe(() => {})();
    account.subscribe(() => {});
    expect(told).toHaveLength(1);
    expect(account.report().registered).toBe(true);
  });

  it("throws nothing where the client offers no notice or its registration throws", () => {
    const none = createAccountStore({ global: { SteamClient: {} } });
    expect(() => none.subscribe(() => {})()).not.toThrow();
    expect(none.report()).toMatchObject({ notice: false, registered: false });
    const User = {
      RegisterForLoginUsersChanged: () => {
        throw new Error("starting");
      },
    };
    const refused = createAccountStore({ global: { SteamClient: { User } } });
    expect(() => refused.subscribe(() => {})()).not.toThrow();
    expect(refused.report()).toMatchObject({ notice: true, registered: false });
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
