// A stand-in of the client's collection store: collections that show a change at once, an account's
// store that keeps it later, and every call that changes something noted.
export interface StoredForm {
  id: string;
  name: string;
  added: number[];
  removed: number[];
}

class Filter {
  constructor(readonly form: unknown) {}
  static FromStorageFormat = (form: unknown) => new Filter(form);
}

type App = { readonly appid: number; readonly shortcut?: boolean };

const KINDS = { favorite: "clients", "recent-july": "clients", "partner-x": "partners" } as const;

export class CollectionStandIn {
  readonly apps = new Set<number>();
  bIsDynamic = false;
  filterSpec: unknown;
  bIsEditable = true;
  bIsDeletable = true;

  constructor(
    readonly id: string,
    public displayName: string,
    apps: readonly number[] = [],
    public isShortcut: (id: number) => boolean = () => false,
  ) {
    for (const app of apps) this.apps.add(app);
  }

  get allApps() {
    return [...this.apps].map((appid) => ({ appid }));
  }

  ToStorageFormat() {
    const ids = [...this.apps];
    return {
      roamingData: {
        id: this.id,
        name: this.displayName,
        added: ids.filter((id) => !this.isShortcut(id)),
        removed: [],
        ...(this.filterSpec ? { filterSpec: this.filterSpec } : {}),
      } as StoredForm,
      localData: { id: this.id, added: ids.filter((id) => this.isShortcut(id)), removed: [] },
    };
  }
}

export interface ClientOptions {
  readonly collections?: readonly CollectionStandIn[];
  /** The apps the client knows. */
  readonly apps?: readonly App[];
}

// How the client takes a write: how long until it is kept, what of a list it takes, the language
// it lowers names by, and how a save goes wrong: it throws, rejects or does nothing (`unsaved`),
// each with the change left in the client's own object, or the whole call does nothing.
export interface Manner {
  keptAfter: number;
  takes: (appIds: readonly number[]) => readonly number[];
  language?: string;
  fails?: "throws" | "rejects" | "unsaved" | "ignores";
}

export function collectionClient(options: ClientOptions = {}) {
  const apps = new Map((options.apps ?? []).map((app) => [app.appid, app]));
  const isShortcut = (id: number) => apps.get(id)?.shortcut === true;
  const live = new Map((options.collections ?? []).map((one) => [one.id, one]));
  const text = (one: CollectionStandIn) => JSON.stringify(one.ToStorageFormat().roamingData);
  const kept = new Map([...live].map(([id, one]) => [id, text(one)]));
  const calls: unknown[][] = [];
  live.forEach((one) => Object.assign(one, { isShortcut }));
  const manner: Manner = { keptAfter: 0, takes: (appIds) => appIds };
  const user = { strSteamID: "76561198000000001" };

  const failures = {
    throws: () => {
      throw new Error("the client threw");
    },
    rejects: () => Promise.reject(new Error("the client rejected")),
    unsaved: () => undefined,
    ignores: () => undefined,
  };
  // `change` is what the client's own object shows at once, and `save` what it then keeps.
  const write = (name: string, args: unknown[], change: () => void, save: () => void): unknown => {
    calls.push([name, ...args]);
    if (manner.fails !== "ignores") change();
    return (manner.fails ? failures[manner.fails] : save)();
  };
  const local: Record<string, unknown> = {};
  const keep = (id: string) => {
    const save = () => {
      const one = live.get(id);
      if (!one) return void (kept.delete(id) && delete local[id]);
      kept.set(id, text(one));
      local[id] = one.ToStorageFormat().localData;
    };
    if (manner.keptAfter === 0) save();
    else setTimeout(save, manner.keptAfter);
  };
  const remove = (id: string) => {
    live.delete(id);
    keep(id);
  };
  // The client's own comparison: lowercase by its language, spaces kept.
  const named = (name: string) => {
    const lower = (one: string) => one.toLocaleLowerCase(manner.language);
    return [...live.values()].filter((one) => lower(one.displayName) === lower(name));
  };
  const saveNew = (made: CollectionStandIn) => {
    for (const one of named(made.displayName)) remove(one.id);
    live.set(made.id, made);
  };

  let made = 0;
  const kindOf = (id: string) => (KINDS as Record<string, string>)[id];
  const store: Record<string, unknown> = {
    allAppsCollection: { apps: new Map() },
    m_mapCollectionsFromStorage: live,
    m_cloudStorageMap: kept,
    m_shortcutCollectionInfo: local,
    GetUserCollectionsByName: named,
    GetCollection: (id: string) => live.get(id),
    BIsSystemCollectionId: (id: string) => kindOf(id) === "clients",
    BIsSystemCollectionName: (name: string) => name === "Hidden",
    BIsPartnerCollectionId: (id: string) => kindOf(id) === "partners",
    NewUnsavedCollection: (name: string, filter: Filter | undefined, list: readonly App[]) => {
      made += 1;
      const ids = manner.takes(list.map((app) => app.appid));
      const one = new CollectionStandIn(`uc-new${made}`, name, ids, isShortcut);
      return Object.assign(one, { bIsDynamic: filter !== undefined, filterSpec: filter?.form });
    },
    SaveCollection: (one: CollectionStandIn) =>
      write(
        "save",
        [one.id, one.displayName],
        () => undefined,
        () => {
          if (!live.has(one.id)) saveNew(one);
          keep(one.id);
        },
      ),
    AddOrRemoveApp: (appIds: readonly number[], put: boolean, id: string) => {
      const change = put ? "add" : "delete";
      const apply = () => {
        for (const appId of manner.takes(appIds)) live.get(id)?.apps[change](appId);
      };
      return write(put ? "add" : "remove", [id, ...appIds], apply, () => keep(id));
    },
    DeleteCollection: (id: string) =>
      write(
        "delete",
        [id],
        () => undefined,
        () => remove(id),
      ),
  };
  const global: Record<string, unknown> = {
    collectionStore: store,
    appStore: { GetAppOverviewByAppID: (id: number) => apps.get(id) ?? null },
    App: { m_CurrentUser: user },
    uiStore: { m_currentAppFilter: new Filter({}) },
  };
  return { global, store, live, kept, local, calls, manner, user, apps };
}
