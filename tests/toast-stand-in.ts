// A stand-in for the client's toast window: its notification store, the toast view's element in
// a window of its own with the record and props React keeps on it, and the view's record in the
// shared tree below a portal into that window.
import { nativeToastsOver } from "../src/native-toasts";
import { contextScope } from "../src/scope";
import type { SystemInfo } from "../src/system-info";
import { toastWindowOf } from "../src/toast-window";
import { USER_AGENT } from "./stand-in";

const ELEMENT = Symbol.for("react.transitional.element");

// The notification store as the client keeps one: an instance whose prototypes hold many
// methods, with two arrays, two maps and its submit entry among its own data values.
export function makeStore(onSubmit: (id: number, kind: number, message: Uint8Array) => void) {
  class Base {}
  for (let n = 0; n < 90; n++)
    Object.defineProperty(Base.prototype, `m${n}`, { value: () => n, enumerable: false });
  const store = new Base() as Record<string, unknown>;
  Object.assign(store, {
    groups: [],
    toasts: [],
    byKind: new Map(),
    seen: new Set(),
    count: 10_000,
    submit(id: number, kind: number, message: Uint8Array, _extra?: unknown) {
      onSubmit(id, kind, message);
    },
  });
  return store;
}

// The client's toast window and what the shared tree holds of it: the window's document with the
// view's element, carrying its record and the props React keeps on it, and the view's record below
// a portal into that window.
export function makeClient() {
  // A window of its own, as the client's toast window is.
  const holder = document.createElement("iframe");
  document.body.appendChild(holder);
  const page = holder.contentDocument as Document;
  const container = page.createElement("div");
  const element = page.createElement("div");
  element.setAttribute("role", "alert");
  container.appendChild(element);
  page.body.appendChild(container);
  let visible = false;
  Object.defineProperty(page, "visibilityState", { get: () => (visible ? "visible" : "hidden") });
  let box = { width: 0, height: 0 };
  element.getBoundingClientRect = () => ({ ...box, x: 0, y: 0 }) as DOMRect;
  const record: Record<string, unknown> = { stateNode: element, memoizedProps: { children: null } };
  Object.assign(element, { _record: record, _props: record.memoizedProps });

  const name = (id: number | null, durationMs = 5000) => {
    const props =
      id === null
        ? { children: null }
        : {
            style: { "--toast-time": `${durationMs}ms` },
            children: { $$typeof: ELEMENT, props: { notification: { body: { id } } } },
          };
    record.memoizedProps = props;
    Object.assign(element, { _props: props });
  };
  const show = (id: number | null, sized = true) => {
    name(id);
    visible = id !== null;
    box = sized && visible ? { width: 300, height: 80 } : { width: 0, height: 0 };
    page.dispatchEvent(new Event("visibilitychange"));
  };

  const submitted: { id: number; kind: number; message: Uint8Array }[] = [];
  const store = makeStore((id, kind, message) => submitted.push({ id, kind, message }));
  const global: object = { notifications: store, other: { plain: true } };

  const shared = document.implementation.createHTMLDocument("shared");
  const host = shared.createElement("div");
  shared.body.appendChild(host);
  const root: Record<string, unknown> = {};
  const portal: Record<string, unknown> = { return: root, stateNode: { containerInfo: container } };
  function View(_props: unknown) {
    return null;
  }
  const view = {
    type: View,
    elementType: View,
    return: portal,
    memoizedProps: { notification: null, onDismiss: () => {}, refToast: {} },
  };
  root.child = portal;
  portal.child = view;
  Object.assign(host, { _root: { containerInfo: host, current: root } });

  return { page, container, element, store, global, shared, root, submitted, show, name };
}

export type Client = ReturnType<typeof makeClient>;

export function toastsOver(client: Client, userAgent = USER_AGENT, system?: () => SystemInfo) {
  const scope = contextScope({ document: client.shared, userAgent, system });
  return nativeToastsOver({
    scope,
    window: () => toastWindowOf(client.global, [client.root], client.shared),
    after: (ms, task) => {
      const timer = setTimeout(task, ms);
      return () => clearTimeout(timer);
    },
    start: 0,
  });
}
