// The reader of the client's own compatibility mark: the component that draws, on a game's art,
// the device's logo beside the verdict of how well the game runs on it. It is a function of one
// parameter whose records receive the verdict as a number and a class name, and that returns a
// host element holding two components, the logo and the verdict. Reads only: once found, it stays.
import { type PluginRoot, outsideRoots, tell } from "./client-ui";
import { isElement, kindOf } from "./inspect";
import type { ClientComponent } from "./member-types";
import { propsOf } from "./mounted";
import type { ClientScope } from "./scope";
import { rootContainersOf, startWalk, typesOf, walkOn } from "./tree";
import { CHECK_EVERY, type Work, perform, timerOf } from "./work";

/**
 * What the client's mark takes.
 * @since 0.4.0
 */
export interface CompatibilityMarkProps {
  /** The verdict: 1 unsupported, 2 playable, 3 verified, 0 unknown. */
  readonly category?: number;
  /** Joins the classes of the element the mark returns. */
  readonly className?: string;
}

/**
 * Why the mark is not found yet. A next read may find it once the client draws it.
 * @since 0.4.0
 */
export type CompatibilityMarkReason =
  | "not-read"
  | "no-tree"
  | "not-found"
  | "several-candidates"
  | "confirmation-failed";

/**
 * What the last read found.
 * @since 0.4.0
 */
export interface CompatibilityMarkReport {
  /** Whether the component is found. */
  readonly found: boolean;
  /** Why the mark is absent; only while it is. */
  readonly reason?: CompatibilityMarkReason;
  /** How many reads were made. */
  readonly reads: number;
  /** The mounted records the last read went through. */
  readonly records: number;
  /** What the last read took, in milliseconds. */
  readonly durationMs: number;
}

/**
 * Reads the client's mounted tree for its own compatibility mark.
 * @since 0.4.0
 */
export interface CompatibilityMark {
  /** The client's component, once found; draw it with the client's React and never call it. */
  readonly component: ClientComponent<CompatibilityMarkProps> | undefined;
  /**
   * Looks for the mark in what the client has mounted now, unless it is found already. Call it
   * while the client shows its game art; it never throws.
   */
  read(): Promise<CompatibilityMarkReport>;
  /** What the reads so far found, without reading again. */
  report(): CompatibilityMarkReport;
  /** Tells `listener` once the component is found; answers the remover. */
  subscribe(listener: () => void): () => void;
}

/** @category Readers */
export interface CompatibilityMarkDeps {
  readonly scope: ClientScope;
  readonly pluginRoot?: PluginRoot;
}

const MARK_RECORDS_LIMIT = 40_000;
// The verdict the confirming call asks for, and the class it must find in the output.
const VERIFIED = 3;
const SAMPLE_CLASS = "compatibility-mark-sample";

type Mark = (props: CompatibilityMarkProps) => unknown;

interface Drawn {
  readonly type: unknown;
  readonly props: Readonly<Record<string, unknown>>;
}

// A function of one parameter whose record receives the verdict and a class name.
function markOf(record: unknown): Mark | undefined {
  const { declared } = typesOf(record);
  if (kindOf(declared) !== "function" || (declared as Mark).length !== 1) return undefined;
  const props = propsOf(record);
  const takes = typeof props?.category === "number" && typeof props.className === "string";
  return takes ? (declared as Mark) : undefined;
}

// The types that pass, from the records below every root but the plugins' own.
function* candidates(roots: readonly unknown[], within: (record: unknown) => boolean) {
  const found = new Set<Mark>();
  let records = 0;
  const visit = (record: unknown) => {
    if (!within(record)) return false;
    const mark = markOf(record);
    if (mark) found.add(mark);
    return true;
  };
  for (const root of roots) {
    const walking = startWalk(root);
    while (walking?.next && records < MARK_RECORDS_LIMIT) {
      yield "check" as const;
      records += walkOn(walking, Math.min(CHECK_EVERY, MARK_RECORDS_LIMIT - records), visit);
    }
  }
  return { found: [...found], records };
}

const isFunctionElement = (value: unknown) =>
  isElement(value) && kindOf((value as Drawn).type) === "function";

// A host element carrying the class given and holding two components.
function drawsMark(output: unknown): boolean {
  if (!isElement(output)) return false;
  const { type, props } = output as Drawn;
  const children = props.children;
  return (
    typeof type === "string" &&
    typeof props.className === "string" &&
    props.className.includes(SAMPLE_CLASS) &&
    Array.isArray(children) &&
    children.length === 2 &&
    children.every(isFunctionElement)
  );
}

// Called once outside the client's tree: a mark that needs React's hooks throws and is refused.
function confirmed(mark: Mark): boolean {
  try {
    return drawsMark(mark({ category: VERIFIED, className: SAMPLE_CLASS }));
  } catch {
    return false;
  }
}

function judged(found: readonly Mark[]): { mark?: Mark; reason?: CompatibilityMarkReason } {
  const [mark] = found;
  if (!mark) return { reason: "not-found" };
  if (found.length > 1) return { reason: "several-candidates" };
  return confirmed(mark) ? { mark } : { reason: "confirmation-failed" };
}

function* reading(
  deps: CompatibilityMarkDeps,
): Work<ReturnType<typeof judged> & { records: number }> {
  const roots = deps.scope.document ? rootContainersOf(deps.scope.document) : [];
  if (roots.length === 0) return { reason: "no-tree", records: 0 };
  const { found, records } = yield* candidates(
    roots.map((root) => root.record),
    outsideRoots(deps.pluginRoot),
  );
  return { ...judged(found), records };
}

/** @category Readers */
export function compatibilityMarkOver(deps: CompatibilityMarkDeps): CompatibilityMark {
  const listeners = new Set<() => void>();
  let component: Mark | undefined;
  let last: CompatibilityMarkReport = {
    found: false,
    reason: "not-read",
    reads: 0,
    records: 0,
    durationMs: 0,
  };
  let nextReport: Promise<CompatibilityMarkReport> | undefined;

  async function readNow(): Promise<CompatibilityMarkReport> {
    const started = deps.scope.now();
    const read = await perform(reading(deps), timerOf(deps.scope, started));
    component = read.mark;
    last = {
      found: read.mark !== undefined,
      ...(read.reason ? { reason: read.reason } : {}),
      reads: last.reads + 1,
      records: read.records,
      durationMs: deps.scope.now() - started,
    };
    if (component) tell(listeners);
    return last;
  }

  return {
    get component() {
      return component as ClientComponent<CompatibilityMarkProps> | undefined;
    },
    read() {
      if (component) return Promise.resolve(last);
      nextReport ??= readNow()
        .catch(() => last)
        .finally(() => {
          nextReport = undefined;
        });
      return nextReport;
    },
    report: () => last,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
