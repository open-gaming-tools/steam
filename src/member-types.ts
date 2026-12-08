// The types of the members on the map, taken from the props the member table confirms for each:
// what a caller passes without a cast is what the reader checked the component takes. They are
// types only, since the package holds no React.
import type { ReliedKind } from "./confirm";
import type { RELIED_PROPS } from "./members";

// What a prop of each kind holds. What the client's React draws as a node and what the client
// calls a function with are the client's to say, so both stay unknown.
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

/**
 * The props of the member at `Path`: the ones the reader confirms it takes, each by its kind, and
 * any other prop of the client's as `unknown`. None is required.
 */
export type MemberProps<Path extends string> = {
  readonly [Name in keyof ReliedOf<Path>]?: KindValues[Extract<ReliedOf<Path>[Name], ReliedKind>];
} & { readonly [prop: string]: unknown };

/**
 * A component of the client's, typed by the props it takes. Draw it as an element with the React
 * you gave the reader and never call it: it may be a class or a forwarded ref.
 */
export type ClientComponent<Props> = (props: Props) => null;
