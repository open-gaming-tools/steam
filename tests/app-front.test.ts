import { describe, expect, it, vi } from "vitest";
import { appFrontOver } from "../src/engine";
import { type AppFront, createAppFront } from "../src/index";

const APP = 620;
const SHORTCUT = 3_000_000_001;
const CLIENT = 769;

const overviewOf = (appid: number, status: unknown = 4) => ({
  appid,
  gameid: `long-${appid}`,
  local_per_client_data: { display_status: status },
});

// A client with the app behind the Home; `asked` keeps each call with what it was given.
function client() {
  const asked: unknown[][] = [];
  const noted = (name: string, then: () => unknown = () => undefined) =>
    vi.fn((...args: unknown[]) => {
      asked.push([name, ...args]);
      return then();
    });
  const focused = { m_currentValue: CLIENT };
  const location = { pathname: "/library/home" };
  const settle = () => {
    if (location.pathname === "/apprunning" && menus.m_eOpenSideMenu === 0)
      focused.m_currentValue = APP;
  };
  const menus = {
    m_eOpenSideMenu: 0,
    CloseSideMenus: noted("close", () => {
      menus.m_eOpenSideMenu = 0;
      settle();
    }),
  };
  const instance = {
    m_MenuStore: menus,
    m_history: { location },
    m_CompositionStateStore: { m_currentlyFocusedAppid: focused },
    NavigateToRunningApp: noted("page", () => {
      location.pathname = "/apprunning";
      settle();
    }),
  };
  const overlays: unknown[] = [];
  const windows = {
    GamepadUIMainWindowInstance: instance,
    GetOverlayInstances: vi.fn((): unknown => overlays),
  };
  const ui = {
    RunningApps: [overviewOf(APP)] as unknown,
    WindowStore: windows,
    SetRunningApp: noted("app"),
  };
  const apps = { RaiseWindowForGame: noted("raise") };
  const global = { SteamUIStore: ui, SteamClient: { Apps: apps } };
  return { asked, noted, focused, location, menus, instance, overlays, windows, ui, apps, global };
}

type Client = ReturnType<typeof client>;

// Two seconds pass in no time; `waited` is called at each look.
function frontOf(c: Client, waited: () => void = () => {}): AppFront {
  let time = 0;
  return appFrontOver({
    global: c.global,
    isGameMode: () => true,
    scope: { now: () => time },
    after: (ms, task) => {
      time += ms;
      waited();
      task();
      return () => {};
    },
  });
}

const refused = (reason: string) => ({ ok: false, reason });

// Neither question asks the client for anything.
async function expectMiss(c: Client, reason: string, appId = APP) {
  const front = frontOf(c);
  expect(front.check(appId)).toEqual(refused(reason));
  expect(await front.bring(appId)).toEqual(refused(reason));
  expect(c.asked).toEqual([]);
}

describe("bringing the running app to the front", () => {
  it("goes to the running app's page, then says which app it is", async () => {
    const c = client();
    const front = frontOf(c);
    expect([front.offered(), front.check(APP)]).toEqual([true, { ok: true }]);
    expect(c.asked).toEqual([]);
    expect(await front.bring(APP)).toEqual({ ok: true });
    expect(c.asked).toEqual([["page"], ["app", APP]]);
  });

  it("is made over the client's own clock and timers", async () => {
    const c = client();
    c.instance.NavigateToRunningApp.mockImplementation(() => {});
    setTimeout(() => {
      c.focused.m_currentValue = APP;
    }, 10);
    const front = createAppFront({ global: c.global, isGameMode: () => true });
    expect(await front.bring(APP)).toEqual({ ok: true });
  });

  it("calls each of the client's methods on what holds it", async () => {
    const c = client();
    await frontOf(c).bring(APP);
    expect(c.instance.NavigateToRunningApp.mock.contexts).toEqual([c.instance]);
    expect(c.ui.SetRunningApp.mock.contexts).toEqual([c.ui]);
    expect(c.windows.GetOverlayInstances.mock.contexts).toEqual([c.windows]);
    expect(c.windows.GetOverlayInstances).toHaveBeenCalledWith(APP);
  });

  it.each([1, 2])("closes the side menu %i open over another page after it", async (menu) => {
    const c = client();
    c.menus.m_eOpenSideMenu = menu;
    expect(await frontOf(c).bring(APP)).toEqual({ ok: true });
    expect(c.asked).toEqual([["page"], ["app", APP], ["close"]]);
  });

  it("only closes the side menu that covers the app", async () => {
    const c = client();
    c.location.pathname = "/apprunning";
    c.menus.m_eOpenSideMenu = 2;
    expect(await frontOf(c).bring(APP)).toEqual({ ok: true });
    expect(c.asked).toEqual([["close"]]);
  });

  it("asks for nothing with the app in front", async () => {
    const c = client();
    c.location.pathname = "/apprunning";
    c.focused.m_currentValue = APP;
    expect(await frontOf(c).bring(APP)).toEqual({ ok: true });
    expect(c.asked).toEqual([]);
  });

  it.each([
    ["text", "98765432109876543210"],
    ["number", 98_765],
  ])(
    "raises the one overlay window by the long id as the client keeps it, a %s",
    async (_, gameid) => {
      const c = client();
      c.ui.RunningApps = [{ ...overviewOf(APP), gameid }];
      c.overlays.push({ NavigateToRunningApp: c.noted("overlay page") });
      expect(await frontOf(c).bring(APP)).toEqual({ ok: true });
      expect(c.asked).toEqual([["page"], ["app", APP], ["overlay page"], ["raise", gameid]]);
      expect(c.apps.RaiseWindowForGame.mock.contexts).toEqual([c.apps]);
    },
  );

  it("waits for the app to be in front", async () => {
    const c = client();
    c.instance.NavigateToRunningApp.mockImplementation(() => {});
    let looks = 0;
    const waited = () => {
      looks += 1;
      if (looks === 3) c.focused.m_currentValue = APP;
    };
    expect(await frontOf(c, waited).bring(APP)).toEqual({ ok: true });
    expect(looks).toBe(3);
  });

  it("says so when the app never is, having asked once", async () => {
    const c = client();
    c.instance.NavigateToRunningApp.mockImplementation(() => {});
    expect(await frontOf(c).bring(APP)).toEqual(refused("not-in-front"));
    expect(c.instance.NavigateToRunningApp).toHaveBeenCalledTimes(1);
  });

  it("asks once for the calls made meanwhile, and again after", async () => {
    const c = client();
    const front = frontOf(c);
    expect(await Promise.all([front.bring(APP), front.bring(APP)])).toEqual([
      { ok: true },
      { ok: true },
    ]);
    expect(c.asked).toEqual([["page"], ["app", APP]]);
    c.focused.m_currentValue = CLIENT;
    c.location.pathname = "/library/home";
    await front.bring(APP);
    expect(c.asked).toHaveLength(4);
  });
});

describe("an app that cannot be brought to the front", () => {
  it.each([
    ["not-running", [], APP],
    ["not-running", [overviewOf(70)], APP],
    ["not-running", [overviewOf(APP)], -1],
    ["several-running", [overviewOf(APP), overviewOf(70)], APP],
    ["shortcut", [overviewOf(SHORTCUT)], SHORTCUT],
    ["closing", [overviewOf(APP, 36)], APP],
    ["not-ready", [overviewOf(APP, 11)], APP],
    ["not-offered", [overviewOf(APP, null)], APP],
    ["not-offered", [{ ...overviewOf(APP), local_per_client_data: undefined }], APP],
    ["not-offered", [{ ...overviewOf(APP), gameid: undefined }], APP],
  ])("is %s: %j", async (reason, running, appId) => {
    const c = client();
    c.ui.RunningApps = running;
    await expectMiss(c, reason, appId);
  });

  it("has more than one overlay window", async () => {
    const c = client();
    const one = { NavigateToRunningApp: c.noted("overlay page") };
    c.overlays.push(one, one);
    await expectMiss(c, "several-windows");
  });

  it("is one that stopped since it was checked", async () => {
    const c = client();
    const front = frontOf(c);
    expect(front.check(APP)).toEqual({ ok: true });
    c.ui.RunningApps = [];
    expect(await front.bring(APP)).toEqual(refused("not-running"));
    expect(c.asked).toEqual([]);
  });

  it.each([
    ["not said", undefined],
    ["said not to be", () => false],
    ["said by something else", () => "yes" as unknown as boolean],
    [
      "not known",
      () => {
        throw new Error("no mode");
      },
    ],
  ])("is in no game mode, when that is %s", async (_, isGameMode) => {
    const c = client();
    const front = createAppFront({ global: c.global, ...(isGameMode && { isGameMode }) });
    expect([front.offered(), front.check(APP)]).toEqual([false, refused("not-game-mode")]);
    expect(await front.bring(APP)).toEqual(refused("not-game-mode"));
    expect(c.asked).toEqual([]);
  });
});

describe("a client without what this needs", () => {
  const MISSING: [string, (c: Client) => object][] = [
    ["SteamUIStore", (c) => c.global],
    ["SteamClient", (c) => c.global],
    ["RunningApps", (c) => c.ui],
    ["WindowStore", (c) => c.ui],
    ["SetRunningApp", (c) => c.ui],
    ["GamepadUIMainWindowInstance", (c) => c.windows],
    ["GetOverlayInstances", (c) => c.windows],
    ["NavigateToRunningApp", (c) => c.instance],
    ["m_CompositionStateStore", (c) => c.instance],
    ["m_MenuStore", (c) => c.instance],
    ["m_history", (c) => c.instance],
    ["m_currentValue", (c) => c.focused],
    ["m_eOpenSideMenu", (c) => c.menus],
    ["CloseSideMenus", (c) => c.menus],
    ["RaiseWindowForGame", (c) => c.apps],
  ];

  it.each(MISSING)("offers nothing with no %s", async (name, holder) => {
    const c = client();
    Reflect.deleteProperty(holder(c), name);
    expect(frontOf(c).offered()).toBe(false);
    await expectMiss(c, "not-offered");
  });

  it.each([
    ["an overlay window with no page", [{}]],
    ["overlay windows that are no list", 1],
  ])("does not offer an app with %s", async (_, overlays) => {
    const c = client();
    c.windows.GetOverlayInstances.mockReturnValue(overlays);
    await expectMiss(c, "not-offered");
  });

  it("does not offer an app whose overlay windows fail to be read", async () => {
    const c = client();
    c.windows.GetOverlayInstances.mockImplementation(() => {
      throw new Error("no windows");
    });
    await expectMiss(c, "not-offered");
  });
});

describe("a client that throws", () => {
  const fail = () => {
    throw new Error("turned down");
  };

  it.each([
    ["the page", (c: Client) => c.instance.NavigateToRunningApp, []],
    ["the app", (c: Client) => c.ui.SetRunningApp, [["page"]]],
    [
      "the window",
      (c: Client) => c.apps.RaiseWindowForGame,
      [["page"], ["app", APP], ["overlay page"]],
    ],
    [
      "the menu",
      (c: Client) => c.menus.CloseSideMenus,
      [["page"], ["app", APP], ["overlay page"], ["raise", `long-${APP}`]],
    ],
  ])("is asked for nothing more after %s", async (_, method, before) => {
    const c = client();
    c.menus.m_eOpenSideMenu = 2;
    c.overlays.push({ NavigateToRunningApp: c.noted("overlay page") });
    method(c).mockImplementation(fail);
    expect(await frontOf(c).bring(APP)).toEqual(refused("refused"));
    expect(c.asked).toEqual(before);
  });

  it("leaves a promise of the client's that rejects", async () => {
    const c = client();
    c.ui.SetRunningApp.mockImplementation(() => Promise.reject(new Error("late")));
    expect(await frontOf(c).bring(APP)).toEqual({ ok: true });
  });
});
