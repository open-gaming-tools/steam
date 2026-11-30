// The client's game menu: the class that draws the context menu of one app, the entry and submenu
// components its top-level list holds, and the check that finds that list, with its app, among the
// arrays of an output. Reads only; a read that throws answers nothing.
import type { Candidate, CriteriaRecord, Criterion, EvaluationContext } from "./criteria";
import { isElement, kindOf } from "./inspect";
import { propsOf } from "./mounted";

// The props a game menu's parts receive: the app's overview and its id
// on the menu's class and on an element that names the app, and the list of target apps on the
// two components that carry it.
export const GAME_MENU_PROPS = Object.freeze({
  overview: "overview",
  appId: "appid",
  apps: "rgApps",
});

export interface GameMenuProps {
  readonly overview: string;
  readonly appId: string;
  readonly apps: string;
}

// The client's entry and submenu components.
export interface MenuParts {
  readonly entry: unknown;
  readonly submenu: unknown;
}

/** A game menu's top-level list and the app it is about. */
export interface MenuList {
  readonly list: readonly unknown[];
  readonly appId: number;
}

/** Tells the elements a caller put in a game menu's list itself. */
export type OwnElement = (element: unknown) => boolean;

const OWN_MOST = 64;
// How far into an output the check looks for the list.
const DEPTH = 8;
const ELEMENTS = 500;
const APP_ID_MOST = 4_294_967_295;
const OTHER_KINDS = new Set(["function", "memo", "forward-ref"]);

export const isAppId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= APP_ID_MOST;

// A plain read: a getter that throws ends the whole check, which then answers nothing.
const read = (holder: unknown, name: string): unknown =>
  (typeof holder === "object" || typeof holder === "function") && holder !== null
    ? (holder as Record<string, unknown>)[name]
    : undefined;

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

const ownElementsOf = (list: readonly unknown[], own?: OwnElement) =>
  list.filter((item) => isElement(item) && own?.(item) !== true);

const typeOf = (element: unknown) => read(element, "type");

// Whether this very array is a top-level list: at most 64 own elements, an entry and a submenu
// among them, and exactly one app named.
function listPasses(
  list: readonly unknown[],
  parts: MenuParts,
  props: GameMenuProps,
  own?: OwnElement,
): MenuList | null {
  const owned = ownElementsOf(list, own);
  if (owned.length === 0 || owned.length > OWN_MOST) return null;
  let entries = 0;
  let submenus = 0;
  let app: number | null = null;
  for (const element of owned) {
    const type = typeOf(element);
    if (type === parts.entry) entries++;
    else if (type === parts.submenu) submenus++;
    const named = evidenceOf(element, props);
    if (named === "several" || (named !== null && app !== null && named !== app)) return null;
    app = named ?? app;
  }
  return entries > 0 && submenus > 0 && app !== null ? { list, appId: app } : null;
}

// A game menu's top-level list among the arrays of `value` (the value itself, and the arrays the
// props of the elements it holds carry), with the app it is about.
export function topLevelListOf(
  value: unknown,
  parts: MenuParts,
  props: GameMenuProps = GAME_MENU_PROPS,
  own?: OwnElement,
): MenuList | null {
  if (parts.entry == null || parts.submenu == null || parts.entry === parts.submenu) return null;
  const seen = new Set<unknown>();
  let elements = 0;
  const visit = (item: unknown, depth: number): MenuList | null => {
    if (depth > DEPTH || elements >= ELEMENTS) return null;
    if (Array.isArray(item)) {
      if (seen.has(item)) return null;
      seen.add(item);
      const found = listPasses(item, parts, props, own);
      if (found) return found;
      for (const inner of item) {
        const deeper = visit(inner, depth + 1);
        if (deeper) return deeper;
      }
      return null;
    }
    if (!isElement(item) || own?.(item) === true) return null;
    elements++;
    const given = read(item, "props");
    if (typeof given !== "object" || given === null) return null;
    for (const held of Object.values(given)) {
      const deeper = visit(held, depth + 1);
      if (deeper) return deeper;
    }
    return null;
  };
  try {
    return visit(value, 0);
  } catch {
    return null;
  }
}

// The entry and submenu components a list's own elements give: the one class whose elements have
// a text as children, and the one component of another kind whose elements hold a list as
// children. Anything else answers what it met.
export function menuPartsOf(list: readonly unknown[], own?: OwnElement): MenuParts | string {
  const entries = new Set<unknown>();
  const submenus = new Set<unknown>();
  try {
    for (const element of ownElementsOf(list, own)) {
      const type = typeOf(element);
      const children = read(read(element, "props"), "children");
      const kind = kindOf(type);
      if (kind === "class" && typeof children === "string") entries.add(type);
      else if (OTHER_KINDS.has(kind) && Array.isArray(children)) submenus.add(type);
    }
  } catch {
    return "the list could not be read";
  }
  if (entries.size === 1 && submenus.size === 1)
    return { entry: [...entries][0], submenu: [...submenus][0] };
  return `${entries.size} entry types and ${submenus.size} submenu types`;
}

// Of a mounted record of the menu's class, the list the record below it receives as children,
// when it is the top-level list of the app the record names, with the parts it gives.
export function menuListOf(
  record: unknown,
  props: GameMenuProps = GAME_MENU_PROPS,
  own?: OwnElement,
): (MenuList & { readonly parts: MenuParts }) | string {
  try {
    const app = appOfOverview(read(propsOf(record), props.overview), props);
    if (app === null) return "the record names no app";
    const list = read(propsOf(read(record, "child")), "children");
    if (!Array.isArray(list)) return "the record below holds no list";
    const parts = menuPartsOf(list, own);
    if (typeof parts === "string") return parts;
    const found = listPasses(list, parts, props, own);
    if (found === null) return "the list is no top-level list";
    return found.appId === app ? { ...found, parts } : "the list names another app";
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

const NEVER_VERIFIED = Object.freeze([]);

// The record is not verified on any client build that runs ES modules, so it is searched and
// reported there, never handed out.
export const GAME_MENU_RECORD = Object.freeze<CriteriaRecord>({
  capability: "game-menu",
  target: "mounted-type",
  mountsLater: true,
  groups: [
    { name: "shape", criteria: [{ is: "kind", oneOf: ["class"] }], verified: NEVER_VERIFIED },
    {
      name: "app",
      criteria: [{ is: "names-app", prop: GAME_MENU_PROPS.overview, id: GAME_MENU_PROPS.appId }],
      verified: NEVER_VERIFIED,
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
      verified: NEVER_VERIFIED,
    },
  ],
  required: 3,
  confirm: { by: "mounted" },
  verified: NEVER_VERIFIED,
});
