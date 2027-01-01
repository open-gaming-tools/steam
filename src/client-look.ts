// The client's look, read from samples drawn with the client's own classes in a document: they
// take every stylesheet the document holds, so they follow a sheet added over the client's, and
// they need none of the client's elements on screen. The badge on a game new to the library is
// the one piece read from the client's own element, where the document shows one.
import {
  type ClassGroupName,
  type ClientClasses,
  classesOver,
  RECORDED_CLASSES,
} from "./client-classes";
import { held, noticesOver } from "./client-reads";
import { readAfterChanges } from "./sheet-changes";
import { endKeyframe, namedInSheets } from "./stylesheets";

/**
 * The client's switch, as its toggle draws it.
 * @since 0.5.0
 */
export interface ClientToggleLook {
  /** The track's color while the switch is off. */
  readonly track?: string;
  /** The track's color while the switch is on. */
  readonly trackOn?: string;
  /** The color of the switch's knob while it is off. */
  readonly thumb?: string;
  /** The color of the switch's knob while it is on. */
  readonly thumbOn?: string;
  /** The color that fills the track while the switch is on. */
  readonly fill?: string;
  /** The image that fills the track while the switch is on, such as a gradient. */
  readonly fillImage?: string;
}

/**
 * The client's button, as its dialogs draw it.
 * @since 0.5.0
 */
export interface ClientButtonLook {
  /** The button's background color. */
  readonly background?: string;
  /** The color of the button's text. */
  readonly text?: string;
  /** The button's background color while it has the focus or is pressed. */
  readonly focusBackground?: string;
  /** The color of the button's text while it has the focus or is pressed. */
  readonly focusText?: string;
}

/**
 * How the client shows the controller's focus on a settings row and its switch.
 * @since 0.5.0
 */
export interface ClientFocusLook {
  /** The background color of the row that holds the focus. */
  readonly rowBackground?: string;
  /** How long the row takes to show the focus, as a CSS time. */
  readonly duration?: string;
  /** The color of the label of the row that holds the focus. */
  readonly text?: string;
  /** The color of the description of the row that holds the focus. */
  readonly mutedText?: string;
  /** The color of the switch's track in the row that holds the focus. */
  readonly track?: string;
  /** The color of the ring drawn around the switch that has the focus. */
  readonly ring?: string;
  /** The border of the switch's knob while the switch has the focus, as a CSS border. */
  readonly thumbBorder?: string;
}

/**
 * The badge the client puts on the card of a game new to the library, as the one on screen is
 * drawn.
 * @since 0.6.0
 */
export interface ClientNewBadgeLook {
  /** The badge's corner radius; left out where the client draws its corners square. */
  readonly radius?: string;
}

/**
 * The ring the client draws around what has the controller's focus, once it has settled.
 * @since 0.8.0
 */
export interface ClientFocusRingLook {
  /** The color of its line; left out while the client shows no ring. */
  readonly color?: string;
  /** The width of its line, as a CSS length: `0px` while the client shows no ring. */
  readonly width: string;
}

/**
 * The client's look, as CSS values its computed styles give, frozen. What could not be read is
 * left out, and so is a color the client leaves transparent.
 * @since 0.5.0
 */
export interface ClientLook {
  /** The client's highlight color, as its switch fills when on. */
  readonly accent?: string;
  /** The highlight as an image, when the switch fills with one, such as a gradient. */
  readonly accentImage?: string;
  /** The color of a settings row's label. */
  readonly text?: string;
  /** The color of a settings row's description, dimmer than the label. */
  readonly mutedText?: string;
  /** The font family of a settings row's label. */
  readonly fontFamily?: string;
  /** The font size of a settings row's label. */
  readonly fontSize?: string;
  /** The background color of a settings row on a page. */
  readonly surface?: string;
  /** The corner radius of the client's controls, as its button draws it. */
  readonly radius?: string;
  /** The client's button; left out when nothing of it was read. */
  readonly button?: ClientButtonLook;
  /** The client's switch; left out when nothing of it was read. */
  readonly toggle?: ClientToggleLook;
  /** The client's focus; left out when nothing of it was read. */
  readonly focus?: ClientFocusLook;
  /**
   * The ring around what has the focus. A width of `0px` and no color is a client with no ring, as
   * a theme may leave it; the field itself is left out when the ring could not be read.
   * @since 0.8.0
   */
  readonly focusRing?: ClientFocusRingLook;
  /**
   * The client's badge on a game new to the library, read from the first one the document shows;
   * left out while it shows none, whatever its stylesheets hold.
   * @since 0.6.0
   */
  readonly newBadge?: ClientNewBadgeLook;
}

/**
 * Reads the client's look in a document and tells when it changes.
 * @since 0.5.0
 */
export interface ClientLookReader {
  /**
   * Reads the look now; empty without a document or with nothing read. It never throws. The first
   * read in a document goes through every rule of its stylesheets and is the costly one; later
   * reads keep what each sheet holds and go through only a sheet that is new or whose rules grew
   * or shrank. Read the look once and keep it, with `subscribe` for its changes, rather than for
   * each card or each draw.
   */
  read(): ClientLook;
  /**
   * Tells `listener` the look read after the document's stylesheets change, when it differs from
   * the one read before: a sheet put in or taken out, its text, its media or a linked sheet
   * loading. Changes made in one task bring one read, in the next. The first listener starts
   * following the document, the last one to leave stops; a document the client makes again is
   * followed from the next first listener. Subscribing reads nothing.
   */
  subscribe(listener: (look: ClientLook) => void): () => void;
}

/**
 * What the reader of the client's look is made over.
 * @category Look
 */
export interface ClientLookDeps {
  /** The document whose look is read; null when there is none. */
  readonly document: () => Document | null;
  /** Values that may be the client's class maps, such as the exports of its style modules. */
  readonly maps?: () => Iterable<unknown>;
  /** Calls a task after the current one. */
  readonly later: (task: () => void) => void;
}

// A class of the client's: a key of one of its class groups, or a name its sheets use as it is.
type SampleClass = readonly [group: ClassGroupName, key: string] | string;

type SampleName =
  | "row"
  | "label"
  | "description"
  | "track"
  | "trackOn"
  | "thumb"
  | "thumbOn"
  | "focusRow"
  | "focusLabel"
  | "focusDescription"
  | "focusSwitch"
  | "focusTrack"
  | "focusThumb"
  | "button"
  | "focusButton"
  | "focusRing";

interface Sample {
  readonly name?: SampleName;
  readonly tag?: "button";
  readonly classes: readonly SampleClass[];
  /** Drawn with no animation, as the client's piece is once its own has ended. */
  readonly settled?: boolean;
  readonly within?: readonly Sample[];
}

const row = (key: string): SampleClass => ["settingRow", key];
const button = (key: string): SampleClass => ["dialogButton", key];
const toggle = (key: string): SampleClass => ["toggle", key];

interface SwitchNames {
  readonly self?: SampleName;
  readonly track: SampleName;
  readonly thumb: SampleName;
}

const switchSample = (classes: readonly SampleClass[], names: SwitchNames): Sample => ({
  name: names.self,
  classes,
  within: [
    { name: names.track, classes: [toggle("ToggleRail")] },
    { name: names.thumb, classes: [toggle("ToggleSwitch")] },
  ],
});

const ROW = [row("Field"), row("HighlightOnFocus"), row("Background")];

// The layer the client draws its focus ring with, in builds 1797911173 and 1798075442. The client
// gives its class under no key.
const RING_LAYER = "bXqaBMkoZYQ-";

// A settings row on a page with its label, its description and a switch off and on; the same row
// holding the focus, on its switch; a dialog's button, and the same with the focus; the ring.
const SAMPLES: readonly Sample[] = [
  {
    name: "row",
    classes: ROW,
    within: [
      { name: "label", classes: [row("FieldLabel")] },
      { name: "description", classes: [row("FieldDescription")] },
      switchSample([toggle("Toggle")], { track: "track", thumb: "thumb" }),
      switchSample([toggle("Toggle"), toggle("On")], { track: "trackOn", thumb: "thumbOn" }),
    ],
  },
  {
    name: "focusRow",
    classes: [...ROW, "gpfocuswithin"],
    within: [
      { name: "focusLabel", classes: [row("FieldLabel")] },
      { name: "focusDescription", classes: [row("FieldDescription")] },
      switchSample([toggle("Toggle"), "gpfocus", "gpfocuswithin"], {
        self: "focusSwitch",
        track: "focusTrack",
        thumb: "focusThumb",
      }),
    ],
  },
  { name: "button", tag: "button", classes: ["DialogButton", button("Button")] },
  { name: "focusButton", tag: "button", classes: ["DialogButton", button("Button"), "gpfocus"] },
  { name: "focusRing", classes: [RING_LAYER], settled: true },
];

const classesIn = (samples: readonly Sample[]): SampleClass[] =>
  samples.flatMap((sample) => [...sample.classes, ...classesIn(sample.within ?? [])]);

// The name a sample's class has in the page now; none unless a sheet of the document uses it.
function namesIn(document: Document, classes: ClientClasses) {
  const nameOf = (one: SampleClass) =>
    typeof one === "string" ? one : classes.className(one[0], one[1]);
  const wanted = classesIn(SAMPLES).map(nameOf);
  const seen = namedInSheets(
    document,
    wanted.filter((name) => name !== undefined),
  );
  return (one: SampleClass) => {
    const name = nameOf(one);
    return name !== undefined && seen.has(name) ? name : undefined;
  };
}

function elementOf(document: Document, sample: Sample, className: string): Element {
  const element = document.createElement(sample.tag ?? "div");
  element.className = className;
  if (sample.settled) element.style.setProperty("animation", "none", "important");
  return element;
}

// Draws a sample and the ones within it; one with a class not in the page is left out with them.
function drawSample(
  sample: Sample,
  nameOf: (one: SampleClass) => string | undefined,
  parent: Element,
  drawn: Map<SampleName, Element>,
): void {
  const names = sample.classes.map(nameOf);
  if (names.includes(undefined)) return;
  const element = elementOf(parent.ownerDocument, sample, names.join(" "));
  parent.append(element);
  if (sample.name) drawn.set(sample.name, element);
  for (const one of sample.within ?? []) drawSample(one, nameOf, element, drawn);
}

// An alpha of zero, in the forms computed colors take.
const ZERO_ALPHA = /^rgba\((?:[^,]+,){3}\s*0(?:\.0+)?\s*\)$|\/\s*0(?:\.0+)?%?\s*\)$/;
const COLOR = /rgba?\([^)]*\)/g;

const isTransparent = (value: string) => value === "transparent" || ZERO_ALPHA.test(value);
const filled = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);
const colorOf = (value: string | undefined) =>
  value === undefined || isTransparent(value) ? undefined : value;
const imageOf = (value: string | undefined) => (value === "none" ? undefined : value);
const firstColor = (image: string | undefined) =>
  image?.match(COLOR)?.find((color) => !isTransparent(color));

// The fields read, frozen; undefined when none was.
function partOf<T extends object>(fields: T): T | undefined {
  const kept = held(fields);
  return Object.keys(kept).length > 0 ? kept : undefined;
}

interface Reads {
  // A computed value of a sample, or of one of its pseudo-elements.
  value(name: SampleName, property: string, pseudo?: string): string | undefined;
  // A custom property of the document's root.
  root(property: string): string | undefined;
  // The background color the sample's animation ends on, when it stays there.
  animationEnd(name: SampleName): string | undefined;
}

type ColorRead = (name: SampleName, property?: string, pseudo?: string) => string | undefined;

const KEEPS_END = /forwards|both/;

// The sample's first animation, when it stays on its last frame once it ends.
function animationOf(reads: Reads, name: SampleName): string | undefined {
  const animation = reads.value(name, "animation-name")?.split(",")[0]?.trim();
  const fill = reads.value(name, "animation-fill-mode") ?? "";
  return animation && animation !== "none" && KEEPS_END.test(fill) ? animation : undefined;
}

function durationOf(reads: Reads, name: SampleName): string | undefined {
  const animated = reads.value(name, "animation-name") !== "none";
  const times = [animated ? reads.value(name, "animation-duration") : undefined];
  times.push(reads.value(name, "transition-duration"));
  return times.find((time) => time !== undefined && time !== "0s");
}

function borderOf(reads: Reads, name: SampleName): string | undefined {
  const style = reads.value(name, "border-top-style");
  return style && style !== "none" ? reads.value(name, "border-top") : undefined;
}

const focusLook = (reads: Reads, color: ColorRead) =>
  partOf<ClientFocusLook>({
    rowBackground: colorOf(reads.animationEnd("focusRow")) ?? color("focusRow"),
    duration: durationOf(reads, "focusRow"),
    text: color("focusLabel", "color"),
    mutedText: color("focusDescription", "color"),
    track: color("focusTrack"),
    ring: color("focusSwitch", "background-color", "::after"),
    thumbBorder: borderOf(reads, "focusThumb"),
  });

const buttonLook = (color: ColorRead) =>
  partOf<ClientButtonLook>({
    background: color("button"),
    text: color("button", "color"),
    focusBackground: color("focusButton"),
    focusText: color("focusButton", "color"),
  });

const LINES = ["solid", "double", "dashed", "dotted", "groove", "ridge", "inset", "outset"];
const LENGTH = /^\d*\.?\d+px$/;

const NO_RING: ClientFocusRingLook = held({ width: "0px" });

// A theme may still name a class the client gave up: the client's own rule lays the layer over its
// target and lets every touch through, and without that what the sample shows is not the client's.
const isRingLayer = (reads: Reads): boolean =>
  reads.value("focusRing", "position") === "absolute" &&
  reads.value("focusRing", "pointer-events") === "none";

function ringLine(reads: Reads): ClientFocusRingLook | undefined {
  const width = reads.value("focusRing", "outline-width") ?? "";
  const color = reads.value("focusRing", "outline-color");
  if (!LENGTH.test(width) || !color) return undefined;
  return Number.parseFloat(width) === 0 || isTransparent(color) ? NO_RING : held({ color, width });
}

// A theme may hide the whole layer rather than its line.
const isRingHidden = (reads: Reads, style: string): boolean =>
  style === "none" || reads.value("focusRing", "display") === "none";

// The line's style comes before its color: with none, its color is the text's and tells nothing.
function ringLook(reads: Reads): ClientFocusRingLook | undefined {
  if (!isRingLayer(reads)) return undefined;
  const style = reads.value("focusRing", "outline-style") ?? "";
  if (isRingHidden(reads, style)) return NO_RING;
  return LINES.includes(style) ? ringLine(reads) : undefined;
}

function lookFrom(reads: Reads): ClientLook {
  const color: ColorRead = (name, property = "background-color", pseudo) =>
    colorOf(reads.value(name, property, pseudo));
  const fill = color("trackOn", "background-color", "::before");
  const fillImage = imageOf(reads.value("trackOn", "background-image", "::before"));
  const radius = reads.value("button", "border-radius") ?? reads.root("--control-radius");
  return held<ClientLook>({
    accent: fill ?? firstColor(fillImage),
    accentImage: fillImage,
    text: color("label", "color"),
    mutedText: color("description", "color"),
    fontFamily: reads.value("label", "font-family") ?? reads.root("--font-family"),
    fontSize: reads.value("label", "font-size"),
    surface: color("row"),
    radius: radius ?? reads.root("--radius-sm"),
    button: buttonLook(color),
    toggle: partOf<ClientToggleLook>({
      track: color("track"),
      trackOn: color("trackOn"),
      thumb: color("thumb"),
      thumbOn: color("thumbOn"),
      fill,
      fillImage,
    }),
    focus: focusLook(reads, color),
    focusRing: ringLook(reads),
  });
}

// A box the samples are drawn in: never shown, never focused, out of the accessibility tree.
function sampleBox(document: Document): Element {
  const box = document.createElement("div");
  box.setAttribute("style", "display: none");
  box.setAttribute("inert", "");
  box.setAttribute("aria-hidden", "true");
  return box;
}

// A color the sheets declare, as the box computes it.
function resolvedIn(box: Element, view: Window, declared: string): string | undefined {
  const swatch = box.ownerDocument.createElement("div");
  swatch.style.backgroundColor = declared;
  box.append(swatch);
  return filled(view.getComputedStyle(swatch).backgroundColor);
}

function readsIn(view: Window, box: Element, drawn: ReadonlyMap<SampleName, Element>): Reads {
  const document = box.ownerDocument;
  const reads: Reads = {
    value: (name, property, pseudo) => {
      const element = drawn.get(name);
      return element
        ? filled(view.getComputedStyle(element, pseudo).getPropertyValue(property))
        : undefined;
    },
    root: (property) =>
      filled(view.getComputedStyle(document.documentElement).getPropertyValue(property)),
    animationEnd: (name) => {
      const animation = animationOf(reads, name);
      const frame = animation ? endKeyframe(document, animation) : undefined;
      const declared = filled(frame?.style.getPropertyValue("background-color"));
      return declared ? resolvedIn(box, view, declared) : undefined;
    },
  };
  return reads;
}

// A radius of zero on every corner is no corner.
const isSquare = (radius: string) =>
  radius.split(/[\s/]+/).every((part) => Number.parseFloat(part) === 0);

// The builds the package records give the badge's class under no key, so their own maps never
// name it: the names recorded, under the package's key, stand in for them.
const badgeNames = (classes: ClientClasses) =>
  [
    classes.className("libraryItem", "NewGameBadge"),
    ...RECORDED_CLASSES.map((record) => record.groups.libraryItem?.NewGameBadge),
  ].filter((name) => name !== undefined);

// The client's badge on a game new to the library, as the first one in the document is drawn. A
// sheet over the client's may give it a radius only inside a card, so no sample stands in for it.
function newBadgeIn(view: Window, classes: ClientClasses): ClientNewBadgeLook | undefined {
  const badge = badgeNames(classes)
    .map((name) => view.document.getElementsByClassName(name)[0])
    .find(Boolean);
  if (!badge) return undefined;
  const radius = filled(view.getComputedStyle(badge).getPropertyValue("border-radius"));
  return held({ radius: radius === undefined || isSquare(radius) ? undefined : radius });
}

// The samples are drawn, read and taken out in the same task, so the client never paints them.
function lookIn(document: Document, classes: ClientClasses): ClientLook {
  const view = document.defaultView;
  const body = document.body;
  if (!view || !body) return held({});
  const nameOf = namesIn(document, classes);
  const box = sampleBox(document);
  const drawn = new Map<SampleName, Element>();
  for (const sample of SAMPLES) drawSample(sample, nameOf, box, drawn);
  body.append(box);
  try {
    const look = lookFrom(readsIn(view, box, drawn));
    return held<ClientLook>({ ...look, newBadge: newBadgeIn(view, classes) });
  } finally {
    box.remove();
  }
}

/**
 * The reader of the client's look, over what it is given.
 * @category Look
 */
export function lookOver(deps: ClientLookDeps): ClientLookReader {
  let classes: { document: Document; reader: ClientClasses } | undefined;
  let last = "";
  const classesOf = (document: Document) => {
    if (classes?.document !== document)
      classes = { document, reader: classesOver({ maps: deps.maps, document }) };
    return classes.reader;
  };
  const read = (): ClientLook => {
    const document = deps.document();
    const look = document ? lookIn(document, classesOf(document)) : held<ClientLook>({});
    last = JSON.stringify(look);
    return look;
  };
  const notices = noticesOver<ClientLook>((tell) => {
    const document = deps.document();
    const readAgain = () => {
      const before = last;
      const look = read();
      if (last !== before) tell(look);
    };
    return document ? readAfterChanges(document, readAgain, deps.later) : [];
  });
  return { read, subscribe: notices.subscribe };
}
