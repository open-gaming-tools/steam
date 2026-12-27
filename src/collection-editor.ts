// Changes to the static collections the user made: one is made, renamed, filled, emptied of some
// apps or deleted when the caller asks, and the answer is read from the client after. The client's
// own collections, a partner's and the dynamic ones are refused before anything is called; a
// dynamic one can only be made.
import { accountStoreOver } from "./account-store";
import { clientIdentityOf } from "./build";
import { callOf, held, idOf, memberOf, offers, quietly, textOf, wholeListOf } from "./client-reads";
import { STORED, isReady } from "./collection-store";
import {
  type CollectionFilter,
  type CollectionFilterForm,
  type CollectionFilterRefusal,
  collectionFilterFormOf,
} from "./collection-filter";
import type { VerifiedBuild } from "./criteria";
import { type SystemInfo, systemInfoOver } from "./system-info";

/**
 * Why a change was refused or did not hold.
 *
 * Before anything is called: `unconfirmed-build`, the package has no record of this client build on
 * this system;
 * `account-changed`, nobody is signed in or another account is; `not-offered`, the client lacks a
 * call the change needs; `not-ready`, the client has not loaded the user's collections, or they
 * cannot all be read;
 * `not-found`, no collection has the id; `clients`, one the client makes, favorites and hidden
 * included; `partners`, one that comes with a subscription; `dynamic`, one a filter fills;
 * `not-editable`, one the client lets nobody change; `bad-name`, an empty name; `name-taken`,
 * another collection has the name, in any case; `bad-apps`, an empty list or one with something
 * that is no app id; `bad-filter`, a filter that asks for nothing or is not in its form;
 * `not-exact`, a filter that asks for something the client's own is not known to choose exactly.
 *
 * After it: `failed`, nothing asked was read back within two seconds, which does not prove that
 * nothing changed: read the collection again before asking again; `account-changed`, another
 * account signed in meanwhile.
 * @since 0.7.0
 */
export type CollectionRefusal =
  | "unconfirmed-build"
  | "account-changed"
  | "not-offered"
  | "not-ready"
  | "not-found"
  | "clients"
  | "partners"
  | "dynamic"
  | "not-editable"
  | "bad-name"
  | "name-taken"
  | "bad-apps"
  | CollectionFilterRefusal
  | "failed";

/**
 * What a change came to, by what the client keeps after it: `done`, everything asked was read
 * back; `no-effect`, it was kept already and nothing was called; `partial`, some of the apps asked
 * are as asked and `left` lists the others.
 * @since 0.7.0
 */
export type CollectionChange =
  | { readonly ok: true; readonly result: "done" | "no-effect"; readonly id: string }
  | {
      readonly ok: true;
      readonly result: "partial";
      readonly id: string;
      readonly left: readonly number[];
    }
  | { readonly ok: false; readonly reason: CollectionRefusal };

/**
 * What the client offers the editor now.
 * @since 0.7.0
 */
export interface CollectionEditorReport {
  /** Whether the client holds its collection store. */
  readonly store: boolean;
  /** Whether the store has loaded the user's collections. */
  readonly ready: boolean;
  /**
   * Whether the package has a record of this client build on this system, without which every
   * change answers `unconfirmed-build`; left out until the client told its build.
   */
  readonly confirmed?: boolean;
  /** The same for `createDynamic`, which has a record of its own. */
  readonly confirmedDynamic?: boolean;
  /** Whether the client offers what `create` calls. */
  readonly create: boolean;
  /** Whether the client offers what `createDynamic` calls. */
  readonly createDynamic: boolean;
  /** Whether the client offers what `rename` calls. */
  readonly rename: boolean;
  /** Whether the client offers what `add` calls. */
  readonly add: boolean;
  /** Whether the client offers what `remove` calls. */
  readonly remove: boolean;
  /** Whether the client offers what `delete` calls. */
  readonly delete: boolean;
}

/**
 * Changes the static collections of the user's, one at a time and only when asked. The client
 * syncs them with the account, so a change reaches every device of the user's: ask the user
 * first. Changes asked together are made in the order asked, and no promise rejects.
 * @since 0.7.0
 */
export interface CollectionEditor {
  /**
   * Makes a collection with the name, trimmed, and the apps given, and answers its id. A name
   * another collection has is refused, whatever its case.
   */
  create(name: string, appIds?: readonly number[]): Promise<CollectionChange>;
  /**
   * Makes a collection the client keeps filled by a filter, on every device of the account, and
   * answers its id. The other changes refuse it as `dynamic`.
   */
  createDynamic(name: string, filter: CollectionFilter): Promise<CollectionChange>;
  /** Changes a collection's name and nothing else. */
  rename(id: string, name: string): Promise<CollectionChange>;
  /** Puts apps in a collection, beside the ones it holds. */
  add(id: string, appIds: readonly number[]): Promise<CollectionChange>;
  /** Takes apps out of a collection; one left empty stays. */
  remove(id: string, appIds: readonly number[]): Promise<CollectionChange>;
  /** Deletes a collection. Its apps stay in the library. */
  delete(id: string): Promise<CollectionChange>;
  /** What the client offers now. */
  report(): CollectionEditorReport;
}

/**
 * A client build on the system it runs on, a Steam Deck or a Mac.
 * @category Collections
 */
export interface CollectionEditorBuild extends VerifiedBuild {
  /** The system the build runs on. */
  readonly system: "deck" | "macos";
}

/**
 * What the editor of the user's collections is made over.
 * @category Collections
 */
export interface CollectionEditorDeps {
  /** The object the client keeps its stores on. */
  readonly global: object;
  /** The client's user agent. */
  readonly userAgent: string;
  /** The client builds the editor changes collections on, each on its system. */
  readonly builds: readonly CollectionEditorBuild[];
  /** The client builds the editor makes dynamic collections on, each on its system. */
  readonly dynamicBuilds: readonly CollectionEditorBuild[];
  /** A clock in milliseconds. */
  now(): number;
  /** Calls `task` after `ms` milliseconds; answers the call that cancels it. */
  after(ms: number, task: () => void): () => void;
}

/**
 * Who fills a collection: the user, app by app (`static`), a filter (`dynamic`), the client
 * itself (`clients`) or a subscription (`partners`).
 * @category Collections
 */
export type CollectionKind = "static" | "dynamic" | "clients" | "partners";

/**
 * The client builds the package's editor changes collections on.
 * @category Collections
 */
export const COLLECTION_EDITOR_BUILDS: readonly CollectionEditorBuild[] = Object.freeze([
  { build: "1797911173", system: "macos" },
]);

/**
 * The client builds the package's editor makes dynamic collections on.
 * @category Collections
 */
export const DYNAMIC_COLLECTION_BUILDS: readonly CollectionEditorBuild[] = Object.freeze([
  { build: "1797911173", system: "macos" },
]);

const STORE = "collectionStore";
const APPS = "appStore";
const FIND = "GetCollection";
const NEW = "NewUnsavedCollection";
const READ_FILTER = "FromStorageFormat";
const SAVE = "SaveCollection";
const DELETE = "DeleteCollection";
const PUT_OR_TAKE = "AddOrRemoveApp";
const OVERVIEW = "GetAppOverviewByAppID";
const CLIENTS = "BIsSystemCollectionId";
const CLIENTS_NAME = "BIsSystemCollectionName";
const BY_NAME = "GetUserCollectionsByName";
const PARTNERS = "BIsPartnerCollectionId";
// What the account keeps of each collection, by id, as the text the client wrote.
const KEPT = "m_cloudStorageMap";
// The non-Steam games of each collection, by its id, which the client keeps on this device alone.
const KEPT_HERE = "m_shortcutCollectionInfo";
const FORM = "ToStorageFormat";

const ANSWER_MS = 2000;
const READ_MS = 20;

type Operation = Exclude<keyof CollectionEditor, "report">;

const CALLS: Readonly<Record<Operation, readonly string[]>> = {
  create: [NEW, SAVE, CLIENTS_NAME, BY_NAME],
  createDynamic: [NEW, SAVE, CLIENTS_NAME, BY_NAME],
  rename: [SAVE, CLIENTS_NAME, BY_NAME],
  add: [PUT_OR_TAKE],
  remove: [PUT_OR_TAKE],
  delete: [DELETE],
};

// A change about to be asked of the client, and what of it is read back at any moment.
interface Change {
  readonly id: string;
  /** Whether all that the client is asked for is kept. */
  isWhole(): boolean;
  /** Whether the change is kept, whole or in part. */
  holds(): boolean;
  /** The apps asked for that are not as asked. */
  left(): readonly number[];
  call(): unknown;
  /** Takes back what a call that threw left unsaved in the client's own object. */
  undo?(): void;
}

type Planned = Change | CollectionChange;

const refused = (reason: CollectionRefusal): CollectionChange =>
  Object.freeze({ ok: false, reason });

const changed = (result: "done" | "no-effect", id: string): CollectionChange =>
  Object.freeze({ ok: true, result, id });

const partial = (id: string, left: readonly number[]): CollectionChange =>
  Object.freeze({ ok: true, result: "partial", id, left: Object.freeze([...left]) });

const NOTHING = (): readonly number[] => [];

const nameIn = (name: unknown): string => (typeof name === "string" ? name.trim() : "");

// The app ids asked for, each once; undefined for a list with anything else in it.
function askedIn(appIds: unknown): readonly number[] | undefined {
  if (!Array.isArray(appIds)) return undefined;
  const ids = [...new Set(appIds)].filter((id) => idOf(id) !== undefined);
  return ids.length === new Set(appIds).size ? ids : undefined;
}

function filledIn(appIds: unknown): readonly number[] | undefined {
  const asked = askedIn(appIds);
  return asked?.length ? asked : undefined;
}

/**
 * Who fills the collection with the id, or undefined when the store has none with it. One the
 * store does not say is not its own counts as the client's.
 * @category Collections
 */
export function collectionKindOf(store: unknown, id: string): CollectionKind | undefined {
  if (textOf(id) === undefined || memberOf(callOf(store, FIND, id), "id") !== id) return undefined;
  if (callOf(store, CLIENTS, id) !== false) return "clients";
  if (callOf(store, PARTNERS, id) !== false) return "partners";
  return memberOf(callOf(store, FIND, id), "bIsDynamic") === false ? "static" : "dynamic";
}

function refusalOf(store: unknown, id: string, flag: string): CollectionRefusal | undefined {
  const kind = collectionKindOf(store, id);
  if (kind === undefined) return "not-found";
  if (kind !== "static") return kind;
  return memberOf(callOf(store, FIND, id), flag) === true ? undefined : "not-editable";
}

// Lowercase by the page's own language, as the client compares names, and by each of those that
// lower a letter in their own way.
const LOCALES = [undefined, "en", "tr", "az", "lt"];
const lowered = (name: string) => LOCALES.map((locale) => name.toLocaleLowerCase(locale));

function isSameName(name: string, other: string): boolean {
  const lower = lowered(other.trim());
  return lowered(name).some((text, at) => text === lower[at]);
}

// Whether another collection has the name, by the client's own search too; undefined unless every
// name is read.
function isTaken(store: unknown, name: string, id?: string): boolean | undefined {
  const isOther = (one: unknown) => memberOf(one, "id") !== id;
  const found = wholeListOf(callOf(store, BY_NAME, name));
  const names = wholeListOf(memberOf(store, STORED))
    ?.filter(isOther)
    .map((one) => memberOf(one, "displayName"));
  if (!found || !names?.every((one) => typeof one === "string")) return undefined;
  return found.some(isOther) || names.some((one) => isSameName(name, one));
}

// Saving a new collection makes the client delete every other of its name, so one that cannot be
// told free is refused.
function nameRefusalOf(store: unknown, name: string, id?: string): CollectionRefusal | undefined {
  if (name === "") return "bad-name";
  const taken = [isTaken(store, name, id), callOf(store, CLIENTS_NAME, name)];
  if (taken.includes(true)) return "name-taken";
  return taken.every((one) => one === false) ? undefined : "not-ready";
}

// Whether the store was read whole and has no collection with the id.
const isAbsent = (store: unknown, id: string): boolean =>
  wholeListOf(memberOf(store, STORED))?.every((one) => memberOf(one, "id") !== id) === true &&
  memberOf(callOf(store, FIND, id), "id") === undefined;

const isGone = (store: unknown, id: string): boolean =>
  isAbsent(store, id) && callOf(memberOf(store, KEPT), "has", id) === false;

interface Content {
  readonly name: unknown;
  readonly apps: ReadonlySet<unknown>;
}

// A collection's name and apps, from the account's part and this device's; undefined unless both
// are read whole.
function contentOf(account: unknown, here: unknown): Content | undefined {
  const lists = [account, here].map((part) => wholeListOf(memberOf(part, "added")));
  if (!lists.every((list) => list !== undefined)) return undefined;
  return { name: memberOf(account, "name"), apps: new Set(lists.flat()) };
}

function shownIn(store: unknown, id: string): Content | undefined {
  const form = callOf(callOf(store, FIND, id), FORM);
  return contentOf(memberOf(form, "roamingData"), memberOf(form, "localData"));
}

function parsed(text: unknown): unknown {
  try {
    return JSON.parse(String(text));
  } catch {
    return undefined;
  }
}

function keptIn(store: unknown, id: string): Content | undefined {
  const here = memberOf(memberOf(store, KEPT_HERE), id);
  return contentOf(parsed(callOf(memberOf(store, KEPT), "get", id)), here ?? { added: [] });
}

// Whether the client both shows and keeps the name. What it shows changes before it is saved.
const isNamed = (store: unknown, id: string, name: string): boolean =>
  [shownIn(store, id), keptIn(store, id)].every((content) => content?.name === name);

// The apps that are not in the collection, or still are when taken out, as shown or as kept.
function notAsAsked(store: unknown, id: string, appIds: readonly number[], put: boolean) {
  const contents = [shownIn(store, id), keptIn(store, id)];
  return appIds.filter((appId) => contents.some((content) => content?.apps.has(appId) !== put));
}

const overviewOf = (global: object, appId: number): unknown =>
  callOf(memberOf(global, APPS), OVERVIEW, appId) ?? undefined;

const knownIn = (global: object, appIds: readonly number[]) =>
  appIds.filter((appId) => overviewOf(global, appId) !== undefined);

// A collection the client made, not saved yet, with what was asked of it.
interface Made {
  readonly made: unknown;
  readonly name: string;
  readonly isDynamic: boolean;
  readonly appIds: readonly number[];
  /** The apps asked for that the client knows. */
  readonly known: readonly number[];
  /** Whether what the account keeps has the filter asked for. */
  keepsFilter(): boolean;
}

// Whether the collection the client made is the one asked for, and is no other of the store's.
function isNewOwn(store: unknown, { made, name, isDynamic }: Made, id: string): boolean {
  const expected = {
    displayName: name,
    bIsDynamic: isDynamic,
    bIsEditable: true,
    bIsDeletable: true,
  };
  return (
    Object.entries(expected).every(([member, value]) => memberOf(made, member) === value) &&
    [CLIENTS, PARTNERS].every((check) => callOf(store, check, id) === false) &&
    isAbsent(store, id)
  );
}

// A method of the client's, called so that what it throws reaches the caller.
const method =
  (holder: unknown, name: string) =>
  (...args: unknown[]): unknown =>
    (memberOf(holder, name) as (...given: unknown[]) => unknown).apply(holder, args);

function creation(global: object, name: string, appIds: readonly number[] | undefined): Planned {
  const store = memberOf(global, STORE);
  if (appIds === undefined) return refused("bad-apps");
  const refusal = nameRefusalOf(store, name);
  if (refusal) return refused(refusal);
  const known = knownIn(global, appIds);
  if (known.length === 0 && appIds.length > 0) return refused("failed");
  const overviews = known.map((appId) => overviewOf(global, appId));
  const made = callOf(store, NEW, name, undefined, overviews);
  return saving(store, { made, name, isDynamic: false, appIds, known, keepsFilter: () => true });
}

// The client's kind of filter, taken from the one its library page holds.
const filtersIn = (global: object) =>
  memberOf(memberOf(memberOf(global, "uiStore"), "m_currentAppFilter"), "constructor");

// All that a filter asks for, as a text to compare: its options, its text and its suggestions.
const askedOf = (form: unknown) =>
  JSON.stringify([
    memberOf(form, "strSearchText"),
    Object.keys(Object(memberOf(form, "setSuggestions"))),
    wholeListOf(memberOf(form, "filterGroups"))?.map((group) => [
      memberOf(group, "rgOptions"),
      memberOf(group, "bAcceptUnion"),
    ]),
  ]);

function dynamicCreation(
  global: object,
  name: string,
  form: CollectionFilterForm | CollectionFilterRefusal,
): Planned {
  const store = memberOf(global, STORE);
  if (typeof form === "string") return refused(form);
  const refusal = nameRefusalOf(store, name);
  if (refusal) return refused(refusal);
  const wanted = askedOf(form);
  const made = callOf(store, NEW, name, callOf(filtersIn(global), READ_FILTER, form), []);
  const id = textOf(memberOf(made, "id"));
  const kept = () => parsed(callOf(memberOf(store, KEPT), "get", id));
  const keepsFilter = () => askedOf(memberOf(kept(), "filterSpec")) === wanted;
  return saving(store, { made, name, isDynamic: true, appIds: [], known: [], keepsFilter });
}

// The save of a new collection, once it is told to be the one asked for.
function saving(store: unknown, asked: Made): Planned {
  const id = textOf(memberOf(asked.made, "id"));
  if (id === undefined || !isNewOwn(store, asked, id)) return refused("failed");
  const holds = () => isNamed(store, id, asked.name) && asked.keepsFilter();
  return {
    id,
    isWhole: () => holds() && notAsAsked(store, id, asked.known, true).length === 0,
    holds,
    left: () => notAsAsked(store, id, asked.appIds, true),
    call: () => method(store, SAVE)(asked.made),
  };
}

function renaming(global: object, id: string, name: string): Planned {
  const store = memberOf(global, STORE);
  const refusal = refusalOf(store, id, "bIsEditable") ?? nameRefusalOf(store, name, id);
  if (refusal) return refused(refusal);
  const holds = () => isNamed(store, id, name);
  if (holds()) return changed("no-effect", id);
  const before = textOf(keptIn(store, id)?.name);
  const write = (text: string) => {
    (callOf(store, FIND, id) as { displayName: string }).displayName = text;
  };
  return {
    id,
    isWhole: holds,
    holds,
    left: NOTHING,
    call: () => {
      write(name);
      return method(store, SAVE)(callOf(store, FIND, id));
    },
    undo: () => {
      if (before !== undefined && keptIn(store, id)?.name === before) write(before);
    },
  };
}

// Puts apps in a collection (`put`) or takes them out, in one call for the whole list.
function filling(
  global: object,
  id: string,
  appIds: readonly number[] | undefined,
  put: boolean,
): Planned {
  const store = memberOf(global, STORE);
  const refusal = refusalOf(store, id, "bIsEditable");
  if (refusal) return refused(refusal);
  if (appIds === undefined) return refused("bad-apps");
  const left = () => notAsAsked(store, id, appIds, put);
  const known = knownIn(global, left());
  const change: Change = {
    id,
    isWhole: () => notAsAsked(store, id, known, put).length === 0,
    holds: () => left().length < appIds.length,
    left,
    call: () => method(store, PUT_OR_TAKE)(known, put, id),
  };
  return known.length > 0 ? change : untouched(change);
}

// What a list comes to when the client knows no app of it that is not as asked.
const untouched = (change: Change): CollectionChange =>
  change.left().length === 0 ? changed("no-effect", change.id) : outcomeOf(change);

function deletion(global: object, id: string): Planned {
  const store = memberOf(global, STORE);
  const refusal = refusalOf(store, id, "bIsDeletable");
  if (refusal) return refused(refusal);
  const holds = () => isGone(store, id);
  return { id, isWhole: holds, holds, left: NOTHING, call: () => method(store, DELETE)(id) };
}

function outcomeOf(change: Change): CollectionChange {
  if (!change.holds()) return refused("failed");
  const left = change.left();
  return left.length === 0 ? changed("done", change.id) : partial(change.id, left);
}

// Asks the client for the change; answers a read of whether its call threw or rejected.
function asked(change: Change): () => boolean {
  let threw = true;
  quietly(() => {
    const answer = change.call();
    threw = false;
    Promise.resolve(answer).catch(() => {
      threw = true;
    });
  });
  return () => threw;
}

const offersAll = (global: object, operation: Operation): boolean => {
  const store = memberOf(global, STORE);
  const calls = [FIND, CLIENTS, PARTNERS, ...CALLS[operation]];
  return (
    calls.every((name) => offers(store, name)) &&
    ["get", "has"].every((name) => offers(memberOf(store, KEPT), name)) &&
    offers(memberOf(global, APPS), OVERVIEW) &&
    (operation !== "createDynamic" || offers(filtersIn(global), READ_FILTER))
  );
};

const buildsFor = (deps: CollectionEditorDeps, operation: Operation) =>
  operation === "createDynamic" ? deps.dynamicBuilds : deps.builds;

const isLoaded = (store: unknown): boolean =>
  isReady(store) && wholeListOf(memberOf(store, STORED)) !== undefined;

// What the client came to keep of a change, for as long as the same account is signed in. A call
// that threw may still have changed something, so its answer is read as any other's.
async function answerTo(
  deps: CollectionEditorDeps,
  change: Change,
  isSameAccount: () => boolean,
): Promise<CollectionChange> {
  const end = deps.now() + ANSWER_MS;
  const threw = asked(change);
  const isOver = () => !isSameAccount() || deps.now() >= end || change.isWhole();
  while (!isOver()) await new Promise<void>((next) => void deps.after(READ_MS, next));
  if (!isSameAccount()) return refused("account-changed");
  const outcome = outcomeOf(change);
  if (threw() && !outcome.ok) quietly(() => change.undo?.());
  return outcome;
}

// Why nothing may be asked of the client for a change, whatever the collection.
function refusalBefore(
  global: object,
  operation: Operation,
  isConfirmed: boolean,
  isSameAccount: boolean,
): CollectionRefusal | undefined {
  if (!isConfirmed) return "unconfirmed-build";
  if (!isSameAccount) return "account-changed";
  if (!offersAll(global, operation)) return "not-offered";
  return isLoaded(memberOf(global, STORE)) ? undefined : "not-ready";
}

// The system's details, or undefined once the client took too long to give them.
async function systemInfoFrom(deps: CollectionEditorDeps): Promise<SystemInfo | undefined> {
  let cancel = () => {};
  const late = new Promise<undefined>((resolve) => {
    cancel = deps.after(ANSWER_MS, () => resolve(undefined));
  });
  const info = await Promise.race([systemInfoOver({ global: deps.global }).info(), late]);
  cancel();
  return info;
}

const MAC_MARK = "Macintosh";

// The build and the system the editor runs on; undefined until the client tells the build.
function clientOf(userAgent: string, info?: SystemInfo) {
  const { build, deck } = clientIdentityOf(userAgent, info);
  const mac = userAgent.includes(MAC_MARK) ? "macos" : undefined;
  return build === null ? undefined : { build, system: deck ? "deck" : mac };
}

const isRecorded = (
  builds: readonly CollectionEditorBuild[],
  client: ReturnType<typeof clientOf>,
): boolean => builds.some((one) => one.build === client?.build && one.system === client.system);

/**
 * The editor of the user's collections, over the object, the builds and the clock given.
 * @category Collections
 */
export function collectionEditorOver(deps: CollectionEditorDeps): CollectionEditor {
  const { global } = deps;
  const accounts = accountStoreOver({ global });
  const account = () => accounts.user()?.steamId;
  let client: ReturnType<typeof clientOf>;
  let last: Promise<unknown> = Promise.resolve();

  const readClient = async () => {
    client ??= clientOf(deps.userAgent);
    client ??= clientOf(deps.userAgent, await systemInfoFrom(deps));
  };

  const make = async (
    operation: Operation,
    isSameAccount: () => boolean,
    plan: () => Planned,
  ): Promise<CollectionChange> => {
    await readClient();
    const isConfirmed = isRecorded(buildsFor(deps, operation), client);
    const refusal = refusalBefore(global, operation, isConfirmed, isSameAccount());
    const planned = refusal ? refused(refusal) : plan();
    return "ok" in planned ? planned : answerTo(deps, planned, isSameAccount);
  };

  const inOrder = (operation: Operation, plan: () => Planned): Promise<CollectionChange> => {
    const asker = account();
    const isSameAccount = () => asker !== undefined && account() === asker;
    const answer = last
      .then(() => make(operation, isSameAccount, plan))
      .catch(() => refused("failed"));
    last = answer;
    return answer;
  };

  return {
    create: (name, appIds = []) => {
      const wanted = askedIn(appIds);
      return inOrder("create", () => creation(global, nameIn(name), wanted));
    },
    createDynamic: (name, filter) => {
      const form = collectionFilterFormOf(filter);
      return inOrder("createDynamic", () => dynamicCreation(global, nameIn(name), form));
    },
    rename: (id, name) => inOrder("rename", () => renaming(global, id, nameIn(name))),
    add: (id, appIds) => {
      const wanted = filledIn(appIds);
      return inOrder("add", () => filling(global, id, wanted, true));
    },
    remove: (id, appIds) => {
      const wanted = filledIn(appIds);
      return inOrder("remove", () => filling(global, id, wanted, false));
    },
    delete: (id) => inOrder("delete", () => deletion(global, id)),
    report: () => {
      void readClient();
      const store = memberOf(global, STORE);
      return held({
        store: store !== undefined,
        ready: isLoaded(store),
        confirmed: client && isRecorded(deps.builds, client),
        confirmedDynamic: client && isRecorded(deps.dynamicBuilds, client),
        create: offersAll(global, "create"),
        createDynamic: offersAll(global, "createDynamic"),
        rename: offersAll(global, "rename"),
        add: offersAll(global, "add"),
        remove: offersAll(global, "remove"),
        delete: offersAll(global, "delete"),
      });
    },
  };
}
