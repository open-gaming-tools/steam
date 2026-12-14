// Criteria records as data: what a value must offer, in independent groups, and how a found value
// is confirmed. The evaluator judges a candidate by its shape and by where its records sit, never
// by names, module numbers or source text. What only a host knows (a window, a panel, how it tied
// a value to the client) is a host criterion, which the host's reader answers.
import type { ValueKind } from "./inspect";

/**
 * A client build a record was verified on.
 * @category Criteria records
 */
export interface VerifiedBuild {
  /** The build as the client's user agent names it. */
  readonly build: string;
}

export type PropToken = "$text" | "$element" | "$callback" | "$number";
export type PropValue = PropToken | string | number | boolean | null;

export interface RenderExpectation {
  // What the render must return: an element (a portal around one counts), or nothing.
  readonly returns?: "element" | "nothing";
  // The root element's type: another capability's value, by identity, or a host tag.
  readonly typeIs?: string;
  // The kind of the root element's type.
  readonly rootKind?: RecordKind;
  // The names of the props the root element holds, all of them.
  readonly rootProps?: readonly string[];
  // Tokens of the given props that the output must carry, by identity.
  readonly carries?: readonly PropToken[];
  // An element of a class whose props hold these names.
  readonly holdsClass?: readonly string[];
}

/**
 * The kind of a record's type: a host element's tag is "host".
 * @category Criteria records
 */
export type RecordKind = ValueKind | "host";

/**
 * The kind of value a prop holds.
 * @category Criteria records
 */
export type PropKind = "text" | "element" | "function" | "number" | "boolean" | "object" | "list";

/**
 * A criterion the reader's caller judges, under a name of its own.
 * @category Criteria records
 */
export interface CustomCriterion {
  /** Marks the criterion as the caller's. */
  readonly is: "custom";
  /** The name the caller judges it by. */
  readonly name: string;
  readonly [key: string]: unknown;
}

/**
 * One thing a candidate must meet: its kind, how many parameters it declares, the members of a
 * public library, or a criterion of the caller's.
 * @category Criteria records
 */
export type Criterion =
  | { readonly is: "kind"; readonly oneOf: readonly ValueKind[] }
  | {
      readonly is: "parameters";
      readonly count?: number;
      readonly min?: number;
      readonly max?: number;
    }
  // The documented members of a public library the client bundles; only with `library`.
  | {
      readonly is: "members";
      readonly functions?: readonly string[];
      readonly texts?: readonly string[];
      readonly objects?: readonly string[];
      readonly symbols?: readonly string[];
    }
  | {
      readonly is: "own-properties";
      readonly min?: number;
      readonly max?: number;
      readonly keys?: readonly string[];
      readonly values?: "text";
    }
  // An enumeration as compiled: the integer keys 0 to members - 1, each holding a name, and the
  // names, each holding its key.
  | { readonly is: "numeric-enum"; readonly members: number }
  | { readonly is: "extensible" }
  // A memo's inner function, or a forward ref's render, held as a data property with these flags.
  | { readonly is: "inner-slot"; readonly writable: boolean; readonly configurable: boolean }
  | {
      readonly is: "render";
      readonly props: Readonly<Record<string, PropValue>>;
      readonly expect: RenderExpectation;
    }
  // A class whose prototype holds exactly this many own members besides its constructor.
  | { readonly is: "class-members"; readonly own: number }
  // An instance of a class: an object whose prototype is a class's, not Object's.
  | { readonly is: "instance" }
  // At least these own accessors, own methods and own values.
  | {
      readonly is: "own-members";
      readonly getters?: number;
      readonly methods?: number;
      readonly values?: number;
    }
  // At least these accessors and methods declared on the prototype chain.
  | { readonly is: "prototype-members"; readonly getters?: number; readonly methods?: number }
  // At least these own arrays and maps or sets among its own data values, and an own function of
  // exactly this many parameters.
  | {
      readonly is: "own-data";
      readonly arrays?: number;
      readonly collections?: number;
      readonly arity?: number;
    }
  // A type with this many records, the ones counted having these kinds first below them, and all
  // its records drawing into documents of one class, as the reader names its documents.
  | {
      readonly is: "mounted";
      readonly min?: number;
      readonly max?: number;
      readonly chain?: readonly RecordKind[];
      readonly in?: string;
    }
  // A record whose parent is a portal into a document of this class; with `boundary`, a suspense
  // boundary's records between them are not counted.
  | { readonly is: "portal-child"; readonly in: string; readonly boundary?: boolean }
  // A record whose subtree holds a record of another capability's type.
  | { readonly is: "holds"; readonly type: string }
  // A record below another capability's record.
  | { readonly is: "below"; readonly capability: string }
  // A record whose parent is another capability's record.
  | { readonly is: "child-of"; readonly capability: string }
  // A value held as a prop by a record below, or above, another capability's record.
  | { readonly is: "held-by"; readonly below?: string; readonly above?: string }
  // A record whose props hold another capability's value.
  | { readonly is: "props-hold"; readonly capability: string }
  // Records receiving these props, each of its kind: every record of a type, or the record.
  | { readonly is: "props"; readonly kinds: Readonly<Record<string, PropKind>> }
  // A record holding, in a hook's ref, the value the context provider below it gives.
  | { readonly is: "node-ref" }
  // Records whose first record below is of this kind, receiving the same values for `same` and
  // holding the props `holds` names.
  | {
      readonly is: "first-below";
      readonly kind: RecordKind;
      readonly same?: readonly string[];
      readonly holds?: readonly string[];
    }
  // An array of keyed elements in the props of a record: below the candidate record, of another
  // capability's type; or above a type's first record, of that type.
  | {
      readonly is: "keyed-list";
      readonly type?: string;
      readonly min: number;
      readonly ofType: number;
    }
  // A record holding, among its hooks, a list memoized over exactly this many inputs.
  | { readonly is: "memoized-list"; readonly inputs: number }
  // Records receiving, under `prop`, an object whose `id` is a valid app id.
  | { readonly is: "names-app"; readonly prop: string; readonly id: string }
  // Records one of which has below it a record receiving, as its children, the top-level list of
  // the app it names: the app's overview and id, and the list of target apps, by these props.
  | {
      readonly is: "menu-list";
      readonly overview: string;
      readonly id: string;
      readonly apps: string;
    }
  | CustomCriterion;

/**
 * Criteria a candidate meets together, independent of the record's other groups.
 * @category Criteria records
 */
export interface CriteriaGroup {
  /** The group's name, as reports give it. */
  readonly name: string;
  /** What a candidate must meet, every one. */
  readonly criteria: readonly Criterion[];
  /** The client builds the group was verified on. */
  readonly verified: readonly VerifiedBuild[];
  /** A candidate that fails this group fails the record, whatever `required` allows. */
  readonly essential?: boolean;
}

/**
 * A confirmation the reader's caller makes, under a name of its own.
 * @category Criteria records
 */
export interface CustomConfirmation {
  /** Marks the confirmation as the caller's. */
  readonly by: "custom";
  /** The name the caller makes it by. */
  readonly name: string;
  readonly [key: string]: unknown;
}

/**
 * How a found value is confirmed before it is handed out.
 * @category Criteria records
 */
export type Confirmation =
  | { readonly by: "react-marker" }
  | { readonly by: "react-bases" }
  | { readonly by: "version-equals"; readonly capability: string }
  | { readonly by: "jsx-marker" }
  | {
      readonly by: "render";
      readonly props: Readonly<Record<string, PropValue>>;
      readonly expect: RenderExpectation;
    }
  // Criteria the search did not read, met by the one candidate.
  | { readonly by: "criteria"; readonly criteria: readonly Criterion[] }
  // The props the member table names for the member show in a simulated render's
  // output; `samples` gives the values a prop needs to draw, as a range's numbers.
  | {
      readonly by: "relied-props";
      readonly member: string;
      readonly samples?: Readonly<Record<string, unknown>>;
    }
  | { readonly by: "kind-and-place" }
  | { readonly by: "mounted" }
  | CustomConfirmation;

/**
 * What a capability's value must offer, in groups, and how a found one is confirmed.
 * @category Criteria records
 */
export interface CriteriaRecord {
  /** The capability the record finds, by the path the map gives it. */
  readonly capability: string;
  /**
   * Where the reader takes the candidates from. The engine knows `mounted` (each record counts by
   * itself) and `mounted-type`; a host names its own places.
   */
  readonly target: string;
  /** Whether the value is a public library the client bundles. */
  readonly library?: boolean;
  /** Capabilities resolved before this one, whose values the criteria reference by identity. */
  readonly needs?: readonly string[];
  /** The capability whose value's own members are the candidates of a member record. */
  readonly of?: string;
  /** The groups of criteria a candidate is judged by. */
  readonly groups: readonly CriteriaGroup[];
  /** How many groups a candidate must pass: at least one, at most all. */
  readonly required: number;
  /** How the one candidate left is confirmed. */
  readonly confirm: Confirmation;
  /** The client builds the record was verified on. */
  readonly verified: readonly VerifiedBuild[];
  /**
   * The record's fingerprint as it was verified. A record that reads another was edited since,
   * and is refused until it is verified again.
   */
  readonly fingerprint?: string;
  /** A part whose absence does not make the capability unavailable. */
  readonly optional?: boolean;
  /** Why the record is not searched yet; it reads unavailable with this. */
  readonly withheld?: string;
  /**
   * How many candidates may reach a simulated render; a value whose siblings are not known is
   * rendered only when it is the one left.
   */
  readonly renders?: number;
  /**
   * Values whose numeric keys are the same count as one candidate: only the keys are handed
   * out.
   */
  readonly sameByKeys?: boolean;
  /**
   * The client mounts the value's place only once it shows it, so a record that found nothing is
   * looked for again at the next requests.
   */
  readonly mountsOnShow?: boolean;
  /**
   * A mounted type the client also draws inside its own rows: of the types that pass, one whose
   * records draw another of them is that one's wrapper and is passed over.
   */
  readonly innermost?: boolean;
}

export type CoreCriterion = Exclude<Criterion, CustomCriterion>;
