// The client's game menu: the class that draws the context menu of one app, the entry and submenu
// components its top-level list holds, and the check that finds that list, with its app, among the
// arrays of an output. Reads only; a read that throws answers nothing.
import { isAppId } from "./app-id";
import type { CriteriaRecord, Criterion, VerifiedBuild } from "./criteria";
import type { Candidate, EvaluationContext } from "./criteria-evaluation";
import { isElement, kindOf } from "./inspect";
import { propsOf } from "./mounted";

/**
 * The props a game menu's parts receive: the app's overview and its id on the menu's class and on
 * an element that names the app, and the list of target apps on the two components that carry it.
 * @category Game menu
 */
export const GAME_MENU_PROPS = Object.freeze({
  overview: "overview",
  appId: "appid",
  apps: "rgApps",
});

/**
 * The names of the props a game menu's parts receive.
 * @category Game menu
 */
export interface GameMenuProps {
  /** The prop that holds the app's overview. */
  readonly overview: string;
  /** The overview's member that holds the app's id. */
  readonly appId: string;
  /** The prop that holds the list of target apps. */
  readonly apps: string;
}

/**
 * The props that make an entry or a submenu of the client's menus the one the focus starts on
 * each time its menu or submenu opens. Give them to one per list: the client takes the first it
 * meets. A disabled one is passed over, and the focus starts on the first entry that can take it,
 * as it does without them.
 * @category Game menu
 * @since 0.7.0
 */
export const MENU_INITIAL_ITEM: Readonly<Record<string, unknown>> = Object.freeze({
  preferredFocus: true,
});

/**
 * The client's entry and submenu components.
 * @category Game menu
 */
export interface MenuParts {
  /** The component of an entry. */
  readonly entry: unknown;
  /** The component of a submenu. */
  readonly submenu: unknown;
}

/**
 * A game menu's top-level list and the app it is about.
 * @category Game menu
 */
export interface MenuList {
  /** The list itself, as the menu's class drew it. */
  readonly list: readonly unknown[];
  /** The app the menu is about. */
  readonly appId: number;
  /**
   * How many of the list's elements are yours, as `ownElement` tells them. While it is 0 your
   * entries are not in the list.
   * @since 0.7.0
   */
  readonly own: number;
  /**
   * How many are not: the client's and any other party's, which nothing tells apart. It stays the
   * same through a change of yours that takes nothing of theirs out.
   * @since 0.7.0
   */
  readonly others: number;
}

/**
 * Tells the elements a caller put in a game menu's list itself.
 * @category Game menu
 */
export type OwnElement = (element: unknown) => boolean;

const OTHERS_MOST = 64;
// How far into an output the check looks for the list.
const DEPTH = 8;
const ELEMENTS = 500;
const OTHER_KINDS = new Set(["function", "memo", "forward-ref"]);

// A plain read: a getter that throws ends the whole check, which then answers nothing.
const read = (holder: unknown, name: string): unknown =>
  (typeof holder === "object" || typeof holder === "function") && holder !== null
    ? (holder as Record<string, unknown>)[name]
    : undefined;

/**
 * The app id an overview holds; null when it holds none.
 * @category Game menu
 */
export function appOfOverview(overview: unknown, props: GameMenuProps = GAME_MENU_PROPS) {
  const id = read(overview, props.appId);
  return isAppId(id) ? id : null;
}

// The app an element's props name: its overview's, or the one item of its app list's. A list of
// more names several.
function evidenceOf(element: unknown, props: GameMenuProps): number | "several" | null {
  const given = read(element, "props");
  const overview = appOfOverview(read(given, props.overview), props);
  if (overview !== null) return overview;
  const apps = read(given, props.apps);
  if (!Array.isArray(apps) || apps.length === 0) return null;
  return apps.length > 1 ? "several" : appOfOverview(apps[0], props);
}

const othersIn = (list: readonly unknown[], own?: OwnElement) =>
  list.filter((item) => isElement(item) && own?.(item) !== true);

const typeOf = (element: unknown) => read(element, "type");

// The app two pieces of evidence name together: either one when the other names none, several
// when they differ.
function joinEvidence(
  app: number | null,
  named: number | "several" | null,
): number | "several" | null {
  if (named === null) return app;
  return app === null || app === named ? named : "several";
}

interface ListCount {
  entries: number;
  submenus: number;
  app: number | null;
}

function countPart(count: ListCount, type: unknown, parts: MenuParts): void {
  if (type === parts.entry) count.entries++;
  else if (type === parts.submenu) count.submenus++;
}

// The elements that are not the caller's counted by part, with the app they name; null once two
// name different apps or one names several.
function countList(
  others: readonly unknown[],
  parts: MenuParts,
  props: GameMenuProps,
): ListCount | null {
  const count: ListCount = { entries: 0, submenus: 0, app: null };
  for (const element of others) {
    countPart(count, typeOf(element), parts);
    const joined = joinEvidence(count.app, evidenceOf(element, props));
    if (joined === "several") return null;
    count.app = joined;
  }
  return count;
}

// Whether this very array is a top-level list: at most 64 elements that are not the caller's, an
// entry and a submenu among them, and exactly one app named.
function listPasses(
  list: readonly unknown[],
  parts: MenuParts,
  props: GameMenuProps,
  own?: OwnElement,
): MenuList | null {
  const others = othersIn(list, own);
  if (others.length === 0 || others.length > OTHERS_MOST) return null;
  const app = appOfList(countList(others, parts, props));
  if (app === null) return null;
  const elements = list.filter(isElement).length;
  return { list, appId: app, own: elements - others.length, others: others.length };
}

// The app of a list that holds an entry and a submenu.
const appOfList = (count: ListCount | null): number | null =>
  count && count.entries > 0 && count.submenus > 0 ? count.app : null;

interface ListSearch {
  readonly parts: MenuParts;
  readonly props: GameMenuProps;
  readonly own: OwnElement | undefined;
  // Props may lead back to an array already read, which is not read again.
  readonly seen: Set<unknown>;
  elements: number;
}

function searchValue(search: ListSearch, value: unknown, depth: number): MenuList | null {
  if (depth > DEPTH || search.elements >= ELEMENTS) return null;
  if (Array.isArray(value)) return searchArray(search, value, depth);
  return searchElement(search, value, depth);
}

function searchArray(search: ListSearch, array: unknown[], depth: number): MenuList | null {
  if (search.seen.has(array)) return null;
  search.seen.add(array);
  return (
    listPasses(array, search.parts, search.props, search.own) ??
    firstListIn(search, array, depth + 1)
  );
}

function searchElement(search: ListSearch, value: unknown, depth: number): MenuList | null {
  if (!isElement(value) || search.own?.(value) === true) return null;
  search.elements++;
  const given = read(value, "props");
  if (typeof given !== "object" || given === null) return null;
  return firstListIn(search, Object.values(given), depth + 1);
}

function firstListIn(
  search: ListSearch,
  values: readonly unknown[],
  depth: number,
): MenuList | null {
  for (const value of values) {
    const found = searchValue(search, value, depth);
    if (found) return found;
  }
  return null;
}

/**
 * A game menu's top-level list among the arrays of `value` (the value itself, and the arrays the
 * props of the elements it holds carry), with the app it is about.
 * @category Game menu
 */
export function topLevelListOf(
  value: unknown,
  parts: MenuParts,
  props: GameMenuProps = GAME_MENU_PROPS,
  own?: OwnElement,
): MenuList | null {
  if (parts.entry == null || parts.submenu == null || parts.entry === parts.submenu) return null;
  try {
    return searchValue({ parts, props, own, seen: new Set(), elements: 0 }, value, 0);
  } catch {
    return null;
  }
}

interface PartsMet {
  readonly entries: Set<unknown>;
  readonly submenus: Set<unknown>;
}

// Sorts an own element of a list by what it draws: an entry is a class given a text, a submenu a
// component of another kind given a list.
function sortPart(element: unknown, met: PartsMet): void {
  const type = typeOf(element);
  const children = read(read(element, "props"), "children");
  const kind = kindOf(type);
  if (kind === "class" && typeof children === "string") met.entries.add(type);
  else if (OTHER_KINDS.has(kind) && Array.isArray(children)) met.submenus.add(type);
}

/**
 * The entry and submenu components a list's own elements give: the one class whose elements have
 * a text as children, and the one component of another kind whose elements hold a list as
 * children. Anything else answers what it met.
 * @category Game menu
 */
export function menuPartsOf(list: readonly unknown[], own?: OwnElement): MenuParts | string {
  const met: PartsMet = { entries: new Set(), submenus: new Set() };
  try {
    for (const element of othersIn(list, own)) sortPart(element, met);
  } catch {
    return "the list could not be read";
  }
  const { entries, submenus } = met;
  if (entries.size === 1 && submenus.size === 1)
    return { entry: [...entries][0], submenu: [...submenus][0] };
  return `${entries.size} entry types and ${submenus.size} submenu types`;
}

function readMenuList(
  record: unknown,
  props: GameMenuProps,
  own?: OwnElement,
): (MenuList & { readonly parts: MenuParts }) | string {
  const app = appOfOverview(read(propsOf(record), props.overview), props);
  if (app === null) return "the record names no app";
  const list = read(propsOf(read(record, "child")), "children");
  if (!Array.isArray(list)) return "the record below holds no list";
  const parts = menuPartsOf(list, own);
  if (typeof parts === "string") return parts;
  const found = listPasses(list, parts, props, own);
  if (found === null) return "the list is no top-level list";
  return found.appId === app ? { ...found, parts } : "the list names another app";
}

/**
 * Of a mounted record of the menu's class, the list the record below it receives as children,
 * when it is the top-level list of the app the record names, with the parts it gives.
 * @category Game menu
 */
export function menuListOf(
  record: unknown,
  props: GameMenuProps = GAME_MENU_PROPS,
  own?: OwnElement,
): (MenuList & { readonly parts: MenuParts }) | string {
  try {
    return readMenuList(record, props, own);
  } catch {
    return "the record could not be read";
  }
}

const recordsOf = (candidate: Candidate, ctx: EvaluationContext) =>
  candidate.records ?? ctx.mounted().recordsOf(candidate.value);

export function namesAppPasses(
  criterion: Extract<Criterion, { is: "names-app" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const records = recordsOf(candidate, ctx);
  try {
    return (
      records.length > 0 &&
      records.every((record) => isAppId(read(read(propsOf(record), criterion.prop), criterion.id)))
    );
  } catch {
    return false;
  }
}

export function menuListPasses(
  criterion: Extract<Criterion, { is: "menu-list" }>,
  candidate: Candidate,
  ctx: EvaluationContext,
): boolean {
  const props = { overview: criterion.overview, appId: criterion.id, apps: criterion.apps };
  return recordsOf(candidate, ctx).some(
    (record) => typeof menuListOf(record, props, ctx.ownElement) !== "string",
  );
}

// The builds the menu's reading is verified on.
const MENU_BUILDS: readonly VerifiedBuild[] = Object.freeze([
  { build: "1795567705" },
  { build: "1798075442" },
]);

/**
 * A reader keeps its own list of the builds the menu is verified on as it finds it, and hands the
 * menu out on those alone.
 * @category Game menu
 */
export const GAME_MENU_RECORD = Object.freeze<CriteriaRecord>({
  capability: "game-menu",
  target: "mounted-type",
  mountsOnShow: true,
  groups: [
    { name: "shape", criteria: [{ is: "kind", oneOf: ["class"] }], verified: MENU_BUILDS },
    {
      name: "app",
      criteria: [{ is: "names-app", prop: GAME_MENU_PROPS.overview, id: GAME_MENU_PROPS.appId }],
      verified: MENU_BUILDS,
    },
    {
      name: "list",
      criteria: [
        {
          is: "menu-list",
          overview: GAME_MENU_PROPS.overview,
          id: GAME_MENU_PROPS.appId,
          apps: GAME_MENU_PROPS.apps,
        },
      ],
      verified: MENU_BUILDS,
    },
  ],
  required: 3,
  confirm: { by: "mounted" },
  verified: MENU_BUILDS,
  fingerprint: "b777c2ee",
});
