import { describe, expect, it, vi } from "vitest";
import { createInstallFolders } from "../src/index";
import { installFolderOf } from "../src/install-folders";
import { throwingOn } from "./throwing";

const INTERNAL = {
  nFolderIndex: 0,
  strFolderPath: "/home/user/.local/share/Steam",
  strUserLabel: "",
  strDriveName: "/home",
  nCapacity: 400_000_000_000,
  nFreeSpace: 40_000_000_000,
  nUsedSize: 300_000_000_000,
  bIsDefaultFolder: true,
  bIsMounted: true,
  bIsFixed: true,
  vecApps: [{ nAppID: 620 }, { nAppID: 7 }],
};
const CARD = {
  nFolderIndex: 1,
  strFolderPath: "/run/media/card",
  strUserLabel: "Games",
  strDriveName: "/run/media/card",
  nCapacity: 1_000_000_000_000,
  nFreeSpace: 0,
  bIsDefaultFolder: false,
  bIsMounted: false,
  bIsFixed: false,
  vecApps: [],
};

const client = (folders: unknown, parts: Record<string, unknown> = {}) => ({
  installFolderStore: { m_InstallFolders: folders },
  SteamClient: { InstallFolder: parts },
});

describe("the install folders reader", () => {
  it("lists each folder with its drive and space, and finds the default one", () => {
    const folders = createInstallFolders({
      global: client([INTERNAL, CARD, { strFolderPath: "x" }]),
    });
    const internal = {
      index: 0,
      path: "/home/user/.local/share/Steam",
      drive: "/home",
      isDefault: true,
      mounted: true,
      fixed: true,
      capacityBytes: 400_000_000_000,
      freeBytes: 40_000_000_000,
      usedBytes: 300_000_000_000,
      apps: 2,
    };
    expect(folders.list()).toEqual([
      internal,
      {
        index: 1,
        path: "/run/media/card",
        label: "Games",
        drive: "/run/media/card",
        isDefault: false,
        mounted: false,
        fixed: false,
        capacityBytes: 1_000_000_000_000,
        freeBytes: 0,
        apps: 0,
      },
    ]);
    expect(Object.isFrozen(folders.list())).toBe(true);
    expect(folders.defaultFolder()).toEqual(internal);
    expect(folders.report()).toEqual({ store: true, listed: 2, notice: false });
  });

  it("leaves out what the client gives in another form, and reads the list anew", () => {
    expect(
      installFolderOf({ nFolderIndex: 2, nFreeSpace: -1, nCapacity: -1, vecApps: "x" }),
    ).toEqual({ index: 2, isDefault: false });
    for (const raw of [null, {}, { nFolderIndex: -1 }, { nFolderIndex: 0.5 }])
      expect(installFolderOf(raw)).toBeUndefined();
    const list: unknown[] = [CARD];
    const folders = createInstallFolders({ global: client(list) });
    expect(folders.defaultFolder()).toBeUndefined();
    list.push(INTERNAL);
    expect(folders.defaultFolder()?.index).toBe(0);
  });

  it("answers nothing on a client without the store or its list", () => {
    for (const global of [
      {},
      client(undefined),
      client({}),
      { installFolderStore: throwingOn({}, "m_InstallFolders") },
    ]) {
      const folders = createInstallFolders({ global });
      expect(folders.list()).toBeUndefined();
      expect(folders.defaultFolder()).toBeUndefined();
      expect(folders.report().listed).toBe(0);
    }
    expect(createInstallFolders({ global: {} }).report()).toEqual({
      store: false,
      listed: 0,
      notice: false,
    });
  });

  it("tells each change of a folder, and leaves the client's notice with the last listener", () => {
    const heard = new Set<() => void>();
    const register = (listener: () => void) => {
      heard.add(listener);
      return { unregister: () => heard.delete(listener) };
    };
    const folders = createInstallFolders({
      global: client([INTERNAL], { RegisterForInstallFolderChanges: register }),
    });
    const changed = vi.fn();
    const stop = folders.subscribe(changed);
    for (const one of heard) one();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(folders.report().notice).toBe(true);
    stop();
    expect(heard.size).toBe(0);
  });
});
