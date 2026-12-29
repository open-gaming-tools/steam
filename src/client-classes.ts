// The client's class names by its own keys, in groups the package names: for drawing pieces that
// take the client's look, and for telling which of the client's pieces a class stands for. A group
// comes from the class maps the caller gives, or from the names recorded for the client's builds,
// once the page's own stylesheets hold them. The controller's focus is a group of its own: its two
// names are the client's in every build, under no key of the client's.
import { type ClassMap, classMapsOf, holdsKeys } from "./class-maps";
import { type Registration, noticesOver } from "./client-reads";
import type { VerifiedBuild } from "./criteria";
import { readAfterChanges } from "./sheet-changes";
import { namedInSheets } from "./stylesheets";

/**
 * The groups of the client's classes the package names; `focus` since 0.7.0.
 * @since 0.4.0
 */
export type ClassGroupName =
  | "libraryItem"
  | "gameRow"
  | "settingRow"
  | "toggle"
  | "dialogButton"
  | "focus";

/**
 * Why a group is not handed out: no map holds its keys, more than one does with other names, or
 * the names recorded for it are not in the page.
 * @since 0.4.0
 */
export type ClassGroupMiss = "not-found" | "ambiguous" | "not-in-page";

/**
 * Where a group's names came from: the maps the caller gave, or the names recorded for a build.
 * @since 0.4.0
 */
export type ClassGroupSource = "given" | "recorded";

/**
 * What the reader of the client's classes finds now, group by group.
 * @since 0.4.0
 */
export interface ClientClassesReport {
  /** The class maps among the values the caller gave, at the last read. */
  readonly maps: number;
  /** Each group, with where its names came from or why it is missing. */
  readonly groups: Readonly<Record<ClassGroupName, ClassGroupSource | ClassGroupMiss>>;
}

/**
 * Reads the client's class names by the client's own keys.
 * @since 0.4.0
 */
export interface ClientClasses {
  /** A group's class names by key, frozen; undefined while the group is missing. */
  group(name: ClassGroupName): Readonly<Record<string, string>> | undefined;
  /** One class name of a group, by the client's key. */
  className(group: ClassGroupName, key: string): string | undefined;
  /** The group and key a class name in the client now stands for, among the groups found. */
  keyOf(className: string): { readonly group: ClassGroupName; readonly key: string } | undefined;
  /**
   * Tells `listener` each time a group that was missing is found, after the document's stylesheets
   * change; answers the remover. The document is followed only while someone listens and a group is
   * missing.
   * @since 0.7.0
   */
  subscribe(listener: () => void): () => void;
  /** What the reader finds now. */
  report(): ClientClassesReport;
}

/**
 * What the reader of the client's classes is made over.
 * @category Classes
 */
export interface ClassesDeps {
  /** Values that may be class maps, such as the exports of the client's style modules. */
  readonly maps?: () => Iterable<unknown>;
  /** The document whose stylesheets confirm recorded names. */
  readonly document: Document | null;
  /** The names recorded per build; the package's own by default. */
  readonly recorded?: readonly RecordedClasses[];
  /** Calls a task after the current one; without it no missing group is followed. */
  readonly later?: (task: () => void) => void;
}

/**
 * Class names recorded for the client's builds.
 * @category Classes
 */
export interface RecordedClasses {
  /** The builds the names are recorded for. */
  readonly builds: readonly VerifiedBuild[];
  /** Each group's names by key. */
  readonly groups: Readonly<Partial<Record<ClassGroupName, Readonly<Record<string, string>>>>>;
}

/**
 * Each group, with the keys that tell its map from the client's others: the map of a group is the
 * one that holds them all. No map holds `focus`.
 * @category Classes
 */
export const CLASS_GROUPS: Readonly<Record<ClassGroupName, readonly string[]>> = Object.freeze({
  libraryItem: Object.freeze(["LibraryItemBox", "Draggable"]),
  gameRow: Object.freeze(["BasicGameCarousel", "CarouselGameLabel"]),
  settingRow: Object.freeze(["Field", "FieldLabel", "FieldDescription"]),
  toggle: Object.freeze(["Toggle", "ToggleRail", "ToggleSwitch"]),
  dialogButton: Object.freeze(["Button"]),
  focus: Object.freeze(["focused"]),
});

// What the client's navigation puts on the element with the controller's focus, and on each
// focusable element around it.
const FOCUS_CLASSES: Readonly<Record<string, string>> = Object.freeze({
  focused: "gpfocus",
  within: "gpfocuswithin",
});

/**
 * The names the package records for the client's builds.
 * @category Classes
 */
export const RECORDED_CLASSES: readonly RecordedClasses[] = Object.freeze([
  Object.freeze({
    builds: Object.freeze([
      { build: "1797291921" },
      { build: "1797451042" },
      { build: "1797808375" },
      { build: "1797911173" },
      { build: "1798075442" },
    ]),
    groups: Object.freeze({
      libraryItem: Object.freeze({
        LibraryItemBox: "_8yMpZzQWXLQ-",
        Draggable: "E6FHi-jyiIw-",
        PortraitImage: "u3hyiCLBqlw-",
        Portrait: "rAPr2sikM5g-",
        Landscape: "LhH5J207YUM-",
        Capsule: "muOqHbgrcmc-",
        CapsuleVisible: "vycpy--cq74-",
        NoTransitions: "ensUviVgy5E-",
        LibraryItemBoxShine: "v5XBFr0lxVs-",
        LibraryItemBoxTitle: "WKrR3a09Des-",
        ShowAsHovered: "tA9AB-m3NW0-",
        HoversEnabled: "gk1GWMw9Zas-",
        Featured: "L-qVVb9WhE8-",
        FeaturedCapsule: "SyVelFS-IFg-",
        // The badge on a game new to the library. These builds give its class under no key:
        // this one is the package's.
        NewGameBadge: "lQZUTlSqfik-",
      }),
      gameRow: Object.freeze({
        BasicGameCarousel: "eOVDqb2TKgI-",
        BasicGameCarouselItem: "fM-KufRuWbQ-",
        BasicGameCarouselItemMediaContainer: "UkS643S252c-",
        TextBoxCarouselContents: "vBiGF8lDUsk-",
        Featured: "Q3LQtVW-hN0-",
        IsFocused: "u-g2pNbrO0g-",
        ShowAsHovered: "JH7QSldt8Pw-",
        CarouselGameLabelWrapper: "bxuznikjijI-",
        CarouselGameLabel: "t6zEpkXPr10-",
        CarouselGameLabelMessage: "wClSnbWsCHk-",
      }),
    }),
  }),
  // The client gives these under no key of its own: they keep the keys of its earlier builds.
  Object.freeze({
    builds: Object.freeze([
      { build: "1797451042" },
      { build: "1797911173" },
      { build: "1798075442" },
    ]),
    groups: Object.freeze({
      settingRow: Object.freeze({
        Field: "kwxrGJQL5-4-",
        FieldLabel: "ApdBYSq-TZo-",
        FieldDescription: "_7IQ7dO6JJsQ-",
        HighlightOnFocus: "ypXE1Kh2LZY-",
        Background: "-ELZx7BKnW4-",
      }),
      toggle: Object.freeze({
        Toggle: "afIqIzaVohw-",
        ToggleRail: "mF7P-GaWW84-",
        ToggleSwitch: "MGJwtg4H5Gw-",
        On: "kYWJ-fTvdPQ-",
      }),
      dialogButton: Object.freeze({ Button: "VCubv9Yx4Q0-" }),
    }),
  }),
]);

const GROUP_NAMES = Object.keys(CLASS_GROUPS) as ClassGroupName[];

type Found = { names: Readonly<Record<string, string>>; source: ClassGroupSource };
type GroupRead = Found | { miss: ClassGroupMiss };

const sameNames = (a: ClassMap, b: ClassMap) =>
  JSON.stringify(a.classes) === JSON.stringify(b.classes);

function fromMaps(maps: readonly ClassMap[], name: ClassGroupName): GroupRead {
  const holding = name === "focus" ? [] : maps.filter((map) => holdsKeys(map, CLASS_GROUPS[name]));
  const [first] = holding;
  if (first === undefined) return { miss: "not-found" };
  if (!holding.every((map) => sameNames(map, first))) return { miss: "ambiguous" };
  return { names: first.classes, source: "given" };
}

// Maps the caller's function cannot give count as none.
function givenMaps(deps: ClassesDeps): Iterable<unknown> {
  try {
    return deps.maps?.() ?? [];
  } catch {
    return [];
  }
}

const recordedFor = (deps: ClassesDeps, name: ClassGroupName) =>
  name === "focus"
    ? FOCUS_CLASSES
    : (deps.recorded ?? RECORDED_CLASSES).map((record) => record.groups[name]).find(Boolean);

// The names of the group's own keys stand for the rest: some classes have no rule of their own.
function fromRecord(deps: ClassesDeps, name: ClassGroupName) {
  const names = recordedFor(deps, name);
  if (names === undefined) return { miss: "not-found" } as const;
  const wanted = CLASS_GROUPS[name].map((key) => names[key] ?? "");
  const named = namedInSheets(deps.document, wanted.filter(Boolean));
  const shown = wanted.every((one) => one !== "" && named.has(one));
  return shown ? { names, source: "recorded" as const } : ({ miss: "not-in-page" } as const);
}

// Names recorded stand in for maps that hold none; maps that disagree stay the reason.
const orRecorded = (given: { miss: ClassGroupMiss }, recorded: GroupRead): GroupRead =>
  "miss" in recorded && given.miss === "ambiguous" ? given : recorded;

// Reads after each change of the document's stylesheets, until one read says it is done.
function followUntil({ document, later }: ClassesDeps, done: () => boolean): Registration[] {
  if (!document || !later) return [];
  const read = () => {
    if (done()) for (const one of following) one.off();
  };
  const following = readAfterChanges(document, read, later);
  return following;
}

/**
 * The reader of the client's classes, over what it is given.
 * @category Classes
 */
export function classesOver(deps: ClassesDeps): ClientClasses {
  const found = new Map<ClassGroupName, Found>();
  let last: { maps: number; groups: Map<ClassGroupName, GroupRead> } | undefined;

  // A group found stays for the reader's life; the missing ones are read again at the next ask.
  function groupNow(name: ClassGroupName, maps: readonly ClassMap[]) {
    const given = found.get(name) ?? fromMaps(maps, name);
    const now = "miss" in given ? orRecorded(given, fromRecord(deps, name)) : given;
    if (!("miss" in now)) found.set(name, now);
    return now;
  }

  function read(): Map<ClassGroupName, GroupRead> {
    if (last && found.size === GROUP_NAMES.length) return last.groups;
    const maps = classMapsOf(givenMaps(deps));
    const groups = new Map(GROUP_NAMES.map((name) => [name, groupNow(name, maps)] as const));
    last = { maps: maps.length, groups };
    return groups;
  }

  const complete = () => found.size === GROUP_NAMES.length;
  const notices = noticesOver<void>((tell) => {
    read();
    let told = found.size;
    const readMissing = () => {
      read();
      if (found.size > told) tell();
      told = found.size;
      return complete();
    };
    return complete() ? [] : followUntil(deps, readMissing);
  });

  const namesOf = (name: ClassGroupName) => {
    const group = read().get(name);
    return group && "names" in group ? group.names : undefined;
  };

  return {
    group: namesOf,
    className: (group, key) => {
      const names = namesOf(group);
      return names && Object.hasOwn(names, key) ? names[key] : undefined;
    },
    keyOf: (className) => {
      read();
      const keyIn = (names: Readonly<Record<string, string>>) =>
        Object.keys(names).find((key) => names[key] === className);
      const [group, key] =
        [...found]
          .map(([name, { names }]) => [name, keyIn(names)] as const)
          .find(([, one]) => one) ?? [];
      return group && key ? Object.freeze({ group, key }) : undefined;
    },
    subscribe: (listener) => notices.subscribe(() => listener()),
    report: () => {
      const groups = read();
      const lines = GROUP_NAMES.map((name) => {
        const group = groups.get(name) as GroupRead;
        return [name, "miss" in group ? group.miss : group.source] as const;
      });
      return {
        maps: last?.maps ?? 0,
        groups: Object.freeze(Object.fromEntries(lines)),
      } as ClientClassesReport;
    },
  };
}
