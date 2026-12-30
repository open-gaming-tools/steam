// Whether another party's visual theme is on in a document: a sheet that is not the client's and
// restyles the client, by a custom property the client declares at its root or by one of the
// client's own classes. Nothing of such a sheet leaves this file but how many there are.
import { RECORDED_CLASSES } from "./client-classes";
import { changesOver } from "./client-reads";
import { asksOnly } from "./selectors";
import { readAfterChanges } from "./sheet-changes";
import { type Declared, type SheetRead, dressedBy, sheetsOf } from "./stylesheets";

/**
 * What the reader of a theme finds in the document now, in counts alone.
 * @since 0.7.0
 */
export interface ThemePresenceReport {
  /** The client's own stylesheets. */
  readonly clientSheets: number;
  /**
   * The class names the package records that the client's stylesheets use. With none the client has
   * renamed them, and only a theme that sets the client's root properties can be told.
   */
  readonly knownClasses: number;
  /** Every other stylesheet, a plugin's for its own pieces included. */
  readonly otherSheets: number;
  /** The other stylesheets that restyle the client. */
  readonly restyling: number;
  /** The other stylesheets that cannot be read, which count as restyling nothing. */
  readonly unreadable: number;
  /** Whether the reader follows the document now. */
  readonly following: boolean;
}

/**
 * Tells whether a visual theme is on in one document of the client's.
 * @since 0.7.0
 */
export interface ThemePresence {
  /**
   * Whether another party's theme is on: a stylesheet that is not the client's sets one of the
   * client's root properties for the client, or styles one of its classes the package records.
   * Undefined without a document, until the client's own stylesheets are in it, and where they use
   * none of those classes and no root property tells a theme.
   */
  present(): boolean | undefined;
  /**
   * Tells the answer each time it changes, once for the changes made in one task. The first
   * listener starts following the document's stylesheets, the last one to leave stops.
   */
  subscribe(listener: (present: boolean | undefined) => void): () => void;
  /** What the reader finds now, with no name, address or content of a stylesheet. */
  report(): ThemePresenceReport;
}

/**
 * What the reader of a theme is made over.
 * @category Themes
 */
export interface ThemePresenceDeps {
  /** The document read; null when there is none. */
  readonly document: () => Document | null;
  /** Calls a task after the current one. */
  readonly later: (task: () => void) => void;
}

const CLASS_NAMES = [
  ...new Set(
    RECORDED_CLASSES.flatMap((record) =>
      Object.values(record.groups).flatMap((names) => Object.values(names)),
    ),
  ),
];

type Clients = readonly SheetRead[];

// Whether the client's own sheets use a name: a class, an id or an attribute.
const knownTo = (clients: Clients) => (mark: string) =>
  clients.some(({ holds }) =>
    mark.startsWith(".") ? holds.classes.has(mark.slice(1)) : holds.marks.has(mark),
  );
const areAtRoot = (clients: Clients, property: string) =>
  clients.some(({ holds }) => holds.rootProperties.has(property));

// Set on the page or on elements of the client's. Under a name the client does not use it stays
// with the pieces of whoever wrote the sheet.
const reachesClient = (clients: Clients, { over, properties }: Declared) =>
  over.length > 0 &&
  properties.some((property) => areAtRoot(clients, property)) &&
  over.every((selector) => asksOnly(selector, knownTo(clients)));

const recordedIn = (clients: Clients) =>
  CLASS_NAMES.filter((name) => clients.some(({ holds }) => holds.classes.has(name)));

function restyles(clients: Clients, recorded: readonly string[], { sheet }: SheetRead) {
  const { names, declared } = dressedBy(sheet);
  return (
    recorded.some((name) => names.has(`.${name}`)) ||
    declared.some((one) => reachesClient(clients, one))
  );
}

function countsIn(document: Document | null) {
  const sheets = document ? sheetsOf(document) : [];
  const clients = sheets.filter((one) => one.clients);
  const others = sheets.filter((one) => !one.clients);
  const recorded = recordedIn(clients);
  return {
    clientSheets: clients.length,
    knownClasses: recorded.length,
    otherSheets: others.length,
    restyling: others.filter((one) => restyles(clients, recorded, one)).length,
    unreadable: others.filter((one) => !one.readable).length,
  };
}

/**
 * The reader of whether a theme is on, over what it is given.
 * @category Themes
 */
export function themePresenceOver(deps: ThemePresenceDeps): ThemePresence {
  const present = () => {
    const { knownClasses, restyling } = countsIn(deps.document());
    if (restyling > 0) return true;
    return knownClasses > 0 ? false : undefined;
  };
  const changes = changesOver(present, [
    (check) => {
      const document = deps.document();
      return document ? readAfterChanges(document, check, deps.later) : [];
    },
  ]);
  return {
    present,
    subscribe: (listener) => changes.subscribe(listener),
    report: () => Object.freeze({ ...countsIn(deps.document()), following: changes.live() }),
  };
}
