// The folders the client installs apps into, from its install folder store, read anew at each ask;
// the scripting object tells when one is added, taken off or changes.
import {
  flagOf,
  held,
  itemsOf,
  madeOf,
  memberOf,
  noticesOver,
  numberOf,
  offers,
  registerWith,
  textOf,
} from "./client-reads";

/**
 * One folder the client installs apps into.
 * @since 0.7.0
 */
export interface InstallFolder {
  /** The client's number for it. */
  readonly index: number;
  /** Where it is on the device. */
  readonly path?: string;
  /** The name the user gave it; absent while the user gave none. */
  readonly label?: string;
  /** The drive it is on, as the client names it. */
  readonly drive?: string;
  /** Whether the client installs new apps into it. */
  readonly isDefault: boolean;
  /** Whether its drive is mounted now. */
  readonly mounted?: boolean;
  /** Whether its drive is a fixed one of the device, rather than one that comes out. */
  readonly fixed?: boolean;
  /** The size of its drive, in bytes. */
  readonly capacityBytes?: number;
  /** The free space of its drive, in bytes, as the client last read it. */
  readonly freeBytes?: number;
  /** The bytes the apps in it take, as the client counts them. */
  readonly usedBytes?: number;
  /** How many apps it holds. */
  readonly apps?: number;
}

/**
 * What the client offers the install folders reader now.
 * @since 0.7.0
 */
export interface InstallFoldersReport {
  /** Whether the client holds its install folder store. */
  readonly store: boolean;
  /** How many folders the store lists. */
  readonly listed: number;
  /** Whether the scripting object offers the notice of a folder changing. */
  readonly notice: boolean;
}

/**
 * Reads the folders the client installs apps into.
 * @since 0.7.0
 */
export interface InstallFolders {
  /** Every folder, in the client's order; undefined while the store holds no list. */
  list(): readonly InstallFolder[] | undefined;
  /** The folder the client installs new apps into; undefined while none is marked. */
  defaultFolder(): InstallFolder | undefined;
  /**
   * Tells each time the client says a folder was added, taken off or changed; read them again
   * with `list()`. The first listener registers with the client, the last one to leave takes the
   * registration off.
   */
  subscribe(listener: () => void): () => void;
  /** What the client offers now. */
  report(): InstallFoldersReport;
}

/**
 * What the reader of the install folders is made over.
 * @category Install folders
 */
export interface InstallFoldersDeps {
  /** The object the client keeps its install folder store and scripting object on. */
  readonly global: object;
}

const STORE = "installFolderStore";
const LIST = "m_InstallFolders";
const SCRIPTING = "SteamClient";
const FOLDERS = "InstallFolder";
const NOTICE = "RegisterForInstallFolderChanges";

function indexOf(value: unknown): number | undefined {
  const number = numberOf(value);
  return number !== undefined && Number.isInteger(number) && number >= 0 ? number : undefined;
}

const bytesOf = indexOf;

const appsOf = (value: unknown) => (Array.isArray(value) ? value.length : undefined);

/**
 * A folder of the client's as an `InstallFolder`; undefined for one with no number.
 * @category Install folders
 */
export function installFolderOf(raw: unknown): InstallFolder | undefined {
  const index = indexOf(memberOf(raw, "nFolderIndex"));
  if (index === undefined) return undefined;
  return held({
    index,
    path: textOf(memberOf(raw, "strFolderPath")),
    label: textOf(memberOf(raw, "strUserLabel")),
    drive: textOf(memberOf(raw, "strDriveName")),
    isDefault: flagOf(memberOf(raw, "bIsDefaultFolder")) === true,
    mounted: flagOf(memberOf(raw, "bIsMounted")),
    fixed: flagOf(memberOf(raw, "bIsFixed")),
    capacityBytes: bytesOf(memberOf(raw, "nCapacity")),
    freeBytes: bytesOf(memberOf(raw, "nFreeSpace")),
    usedBytes: bytesOf(memberOf(raw, "nUsedSize")),
    apps: appsOf(memberOf(raw, "vecApps")),
  });
}

/**
 * The reader of the install folders, over the object given rather than the global one.
 * @category Install folders
 */
export function installFoldersOver(deps: InstallFoldersDeps): InstallFolders {
  const { global } = deps;
  const raw = () => memberOf(memberOf(global, STORE), LIST);
  const list = () => {
    const folders = raw();
    if (!Array.isArray(folders)) return undefined;
    return Object.freeze(itemsOf(folders).flatMap((one) => installFolderOf(one) ?? []));
  };
  const scripting = () => memberOf(memberOf(global, SCRIPTING), FOLDERS);
  const notices = noticesOver<void>((tell) =>
    madeOf(registerWith(scripting(), NOTICE, () => tell())),
  );
  return {
    list,
    defaultFolder: () => list()?.find((folder) => folder.isDefault),
    subscribe: (listener) => notices.subscribe(() => listener()),
    report: () => ({
      store: memberOf(global, STORE) !== undefined,
      listed: list()?.length ?? 0,
      notice: offers(scripting(), NOTICE),
    }),
  };
}
