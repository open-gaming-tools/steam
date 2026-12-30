// The types of the members on the map, taken from the props the member table confirms for each:
// what a caller passes without a cast is what the reader checked the component takes. They are
// types only, since the package holds no React.
import type { CalledKind, ReliedKind } from "./confirm";
import type { RELIED_PROPS } from "./members";

/**
 * A button of the controller as the client tells it to a focus target.
 * @since 0.7.0
 */
export interface ClientButton {
  /** The client's code of the button, one of the map's `focus.buttonCodes`. */
  readonly button: number;
  /** The client's number for what the press came from. */
  readonly source: number;
  /** Whether the button is being held and the client tells it again. */
  readonly is_repeat: boolean;
}

/**
 * An option of the picker row's list, as given in `rgOptions` and as the client hands it back once
 * chosen.
 * @since 0.7.0
 */
export interface ClientOption {
  /** What the option stands for; the row's `selectedOption` is the one shown. */
  readonly data: unknown;
  /** What the list shows. */
  readonly label: unknown;
}

// What an argument of each kind holds.
interface CalledValues {
  readonly boolean: boolean;
  readonly number: number;
  readonly option: ClientOption;
  readonly button: ClientButton;
  readonly "button-event": CustomEvent<ClientButton>;
}

// What a prop of each kind holds. What the client's React draws as a node is the client's to say,
// and so is what it calls a function with where the table names no argument: both stay unknown.
interface KindValues {
  readonly text: string;
  readonly number: number;
  readonly boolean: boolean;
  readonly function: (...args: unknown[]) => void;
  readonly node: unknown;
  readonly list: readonly unknown[];
}

type Row = (typeof RELIED_PROPS)[number];
type RowOf<Path extends string> = Extract<Row, { readonly path: Path }>;
// A member confirmed by other means has no row, and so no prop to name.
type ReliedOf<Path extends string> = [RowOf<Path>] extends [never]
  ? Record<never, never>
  : RowOf<Path>["props"];

type CallsOf<Path extends string> =
  RowOf<Path> extends { readonly calls: infer Calls } ? Calls : Record<never, never>;
type ArgumentsOf<Kinds> = Kinds extends readonly CalledKind[]
  ? { readonly [At in keyof Kinds]: CalledValues[Kinds[At] & CalledKind] }
  : [];
type Called<Kinds> = (...args: [...ArgumentsOf<Kinds>, ...unknown[]]) => void;

/**
 * The props of the member at `Path`: the ones the reader confirms it takes, each by its kind, and
 * any other prop of the client's as `unknown`. None is required. A function is typed by what the
 * client calls it with, where that is known, and takes anything it calls it with besides as
 * `unknown`.
 */
export type MemberProps<Path extends string> = {
  readonly [Name in keyof ReliedOf<Path>]?: Name extends keyof CallsOf<Path>
    ? Called<CallsOf<Path>[Name]>
    : KindValues[Extract<ReliedOf<Path>[Name], ReliedKind>];
} & { readonly [prop: string]: unknown };

/**
 * A component of the client's, typed by the props it takes. Draw it as an element with the React
 * you gave the reader and never call it: it may be a class or a forwarded ref.
 */
export type ClientComponent<Props> = (props: Props) => null;
