// The React and React DOM the page holds on its global object for what draws in the client's
// windows. React is handed out once the mounted tree confirms it is the copy the client draws
// with; React DOM once it is of the same version and makes portals, and roots where it holds them.
import { memberOf, offers, textOf } from "./client-reads";
import { RECORDS_LIMIT } from "./client-ui";
import { clientsReact } from "./confirm";
import { rootContainersOf } from "./tree";

/**
 * Why the client's React or React DOM is not handed out.
 * @since 0.4.0
 */
export type ClientReactMiss = "not-held" | "no-tree" | "not-clients-react" | "other-version";

/**
 * A root of the client's React DOM in one element.
 * @since 0.4.0
 */
export interface ClientRoot {
  /** Draws `children` in the root's element. */
  render(children: unknown): void;
  /** Takes what the root drew out of its element. */
  unmount(): void;
}

/**
 * The calls of the client's React DOM that draw outside its own trees.
 * @since 0.4.0
 */
export interface ClientReactDom {
  /** Carries `children`, drawn where the element made from it is placed, into `container`. */
  createPortal(children: unknown, container: Element): unknown;
  /**
   * Makes a root in `container`, drawn with the client's React; only where the React DOM the page
   * holds offers the call, which it does not on the client's builds that load as modules.
   */
  readonly createRoot?: (container: Element) => ClientRoot;
}

/**
 * What the reader of the client's React finds now.
 * @since 0.4.0
 */
export interface ClientReactReport {
  /** Whether the client holds a React of its own, and whether the mounted tree confirms it. */
  readonly react: "found" | ClientReactMiss;
  /** Whether the client holds a React DOM of its own that goes with that React. */
  readonly dom: "found" | ClientReactMiss;
  /** Whether that React DOM makes roots. */
  readonly roots: boolean;
  /** The version the client's React gives; null when it holds none. */
  readonly version: string | null;
}

/**
 * Reads the client's own React and React DOM.
 * @since 0.4.0
 */
export interface ClientReact {
  /**
   * The client's React namespace, confirmed by the mounted tree: draw with it as with your own
   * `react`. Undefined while the client holds none or the tree confirms none.
   */
  react(): object | undefined;
  /** The client's React DOM calls, once its React is found and it is of the same version. */
  dom(): ClientReactDom | undefined;
  /** What the reader finds now. */
  report(): ClientReactReport;
}

/**
 * What the reader of the client's React is made over.
 * @category Client React
 */
export interface ClientReactDeps {
  /** The object the client keeps its React and React DOM on. */
  readonly global: object;
  /** The document whose mounted tree confirms the React. */
  readonly document: Document | null;
}

const REACT = "SP_REACT";
const DOM = "SP_REACTDOM";

const versionOf = (holder: unknown) => textOf(memberOf(holder, "version")) ?? null;

const isNamespace = (value: unknown): value is object =>
  typeof value === "object" && value !== null;

type Call = (...args: unknown[]) => unknown;

const boundCall = (dom: object, name: string) => {
  const call = memberOf(dom, name) as Call;
  return (...args: unknown[]) => call.apply(dom, args);
};

function domCalls(dom: object): ClientReactDom {
  const createPortal = boundCall(dom, "createPortal");
  const createRoot = offers(dom, "createRoot")
    ? (boundCall(dom, "createRoot") as (container: Element) => ClientRoot)
    : undefined;
  return Object.freeze(createRoot ? { createPortal, createRoot } : { createPortal });
}

type Read<T> = { readonly value?: T; readonly miss?: ClientReactMiss };

const rootsIn = (document: Document | null) =>
  document ? rootContainersOf(document).map((root) => root.record) : [];

// The mounted tree's verdict on a React namespace, once there is a tree to give it.
function judged(react: object, document: Document | null): Read<object> {
  const roots = rootsIn(document);
  if (roots.length === 0) return { miss: "no-tree" };
  return clientsReact(react, roots, RECORDS_LIMIT).ok
    ? { value: react }
    : { miss: "not-clients-react" };
}

const makesPortals = (dom: unknown): dom is object =>
  isNamespace(dom) && offers(dom, "createPortal");

function domFor(dom: unknown, react: object): Read<object> {
  if (!makesPortals(dom)) return { miss: "not-held" };
  return versionOf(dom) === versionOf(react) ? { value: dom } : { miss: "other-version" };
}

/**
 * The reader of the client's React, over the object and the document given rather than the
 * global ones.
 * @category Client React
 */
export function clientReactOver(deps: ClientReactDeps): ClientReact {
  const confirmed = new WeakSet<object>();
  const calls = new WeakMap<object, ClientReactDom>();

  // A namespace the tree confirmed once is not judged again; another one the client holds is.
  const kept = (read: Read<object>): Read<object> => {
    if (read.value) confirmed.add(read.value);
    return read;
  };

  function reactRead(): Read<object> {
    const react = memberOf(deps.global, REACT);
    if (!isNamespace(react)) return { miss: "not-held" };
    return confirmed.has(react) ? { value: react } : kept(judged(react, deps.document));
  }

  function domRead(react: Read<object>): Read<ClientReactDom> {
    if (!react.value) return { miss: react.miss };
    const dom = domFor(memberOf(deps.global, DOM), react.value);
    if (!dom.value) return { miss: dom.miss };
    const made = calls.get(dom.value) ?? domCalls(dom.value);
    calls.set(dom.value, made);
    return { value: made };
  }

  return {
    react: () => reactRead().value,
    dom: () => domRead(reactRead()).value,
    report: () => {
      const react = reactRead();
      const dom = domRead(react);
      return {
        react: react.miss ?? "found",
        dom: dom.miss ?? "found",
        roots: dom.value?.createRoot !== undefined,
        version: versionOf(memberOf(deps.global, REACT)),
      };
    },
  };
}
