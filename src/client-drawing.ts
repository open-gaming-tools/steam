// What the package draws with the caller's React inside the client's tree: elements, and a
// boundary around each piece of the caller's, so a piece that throws while it renders keeps its
// error to itself and the client draws on.
import { memberOf, quietly } from "./client-reads";

/**
 * What a boundary takes: the call that gives what it draws, what it draws once that threw, and
 * the calls it tells of its mounting, of the error it caught and of its leaving.
 * @category Client pages
 */
export interface BoundaryProps {
  /** Gives what the boundary draws. */
  readonly draw: () => unknown;
  /** What it draws once what `draw` gave threw; nothing by default. */
  readonly fallback?: unknown;
  /** Told once it mounted without an error; a function it answers is called as that one leaves. */
  readonly onMounted?: () => unknown;
  /** Told of the error it caught. */
  readonly onFailed?: () => void;
  /** Told as it leaves the tree. */
  readonly onUnmounted?: () => void;
}

/**
 * The calls the package draws with: React's `createElement` and a boundary component, both of the
 * React given.
 * @category Client pages
 */
export interface Drawing {
  /** Makes an element of `type` with `props`, the key among them. */
  readonly createElement: (type: unknown, props: object) => unknown;
  /** The boundary component, made from the React given. */
  readonly Boundary: unknown;
}

interface BoundaryInstance {
  readonly props: BoundaryProps;
  state: { readonly failed: boolean };
}

type ComponentBase = new (props: BoundaryProps) => BoundaryInstance;

const tell = (call: (() => void) | undefined): void => {
  if (call) quietly(call);
};

function boundaryOver(Component: ComponentBase): ComponentBase {
  return class Boundary extends Component {
    // The props may be another piece's by the time it leaves.
    #leave: unknown;
    static getDerivedStateFromError() {
      return { failed: true };
    }
    constructor(props: BoundaryProps) {
      super(props);
      this.state = { failed: false };
    }
    componentDidMount() {
      if (!this.state.failed)
        quietly(() => {
          this.#leave = this.props.onMounted?.();
        });
    }
    #left() {
      if (typeof this.#leave === "function") quietly(this.#leave as () => void);
      this.#leave = undefined;
    }
    componentDidCatch() {
      this.#left();
      tell(this.props.onFailed);
    }
    componentWillUnmount() {
      this.#left();
      tell(this.props.onUnmounted);
    }
    render() {
      return this.state.failed ? (this.props.fallback ?? null) : this.props.draw();
    }
  };
}

// One drawing for each React, so each element the package makes of a type keeps its type.
const DRAWINGS = new WeakMap<object, Drawing>();

function made(react: object): Drawing | null {
  const createElement = memberOf(react, "createElement");
  const Component = memberOf(react, "Component");
  if (typeof createElement !== "function" || typeof Component !== "function") return null;
  try {
    const Boundary = boundaryOver(Component as ComponentBase);
    return Object.freeze({
      createElement: (type: unknown, props: object) => createElement.call(react, type, props),
      Boundary,
    });
  } catch {
    return null;
  }
}

/**
 * The calls to draw with the React given; null when it offers no `createElement` and `Component`.
 * @category Client pages
 */
export function drawingOf(react: unknown): Drawing | null {
  if ((typeof react !== "object" && typeof react !== "function") || react === null) return null;
  const kept = DRAWINGS.get(react);
  if (kept) return kept;
  const drawing = made(react);
  if (drawing) DRAWINGS.set(react, drawing);
  return drawing;
}
