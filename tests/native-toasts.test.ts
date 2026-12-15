import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createNativeToasts } from "../src/index";
import { nativeToastsOver, TOAST_FRAME } from "../src/native-toasts";
import { contextScope } from "../src/scope";
import {
  notificationStoreOf,
  openingMessage,
  TOAST_OPENING,
  toastContainerOf,
  toastRecordOf,
  toastWindowOf,
} from "../src/toast-window";
import { agentOf, USER_AGENT } from "./stand-in";

const ELEMENT = Symbol.for("react.transitional.element");

// The notification store as the client keeps one: an instance whose prototypes hold many
// methods, with two arrays, two maps and its submit entry among its own data values.
function makeStore(onSubmit: (id: number, kind: number, message: Uint8Array) => void) {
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
function makeClient() {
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

type Client = ReturnType<typeof makeClient>;

function toastsOver(client: Client, userAgent = USER_AGENT) {
  const scope = contextScope({ document: client.shared, userAgent });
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

// Lets the observers' records reach their callbacks.
const settled = () => new Promise<void>((resolve) => queueMicrotask(resolve));

const frameIn = (client: Client) => client.page.querySelector(`[${TOAST_FRAME.mark}]`);

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  for (const holder of document.querySelectorAll("iframe")) holder.remove();
});

describe("finding the client's toast window", () => {
  it("finds the one store of the notification store's shape and its entry", () => {
    const client = makeClient();
    expect(notificationStoreOf(client.global)).toBe(client.store);
    const twice = { a: client.store, b: makeStore(() => {}) };
    expect(notificationStoreOf(twice)).toBeNull();
    expect(notificationStoreOf({ a: { plain: true } })).toBeNull();
  });

  it("gives the store under whatever key the global object holds it", () => {
    const store = makeStore(() => {});
    for (const key of ["s", "x7", "store", "a_b"])
      expect(notificationStoreOf({ [key]: store, other: { plain: true } })).toBe(store);
  });

  it("finds the view's container below its portal, outside the shared document", () => {
    const client = makeClient();
    expect(toastContainerOf([client.root], client.shared)).toBe(client.container);
    expect(toastContainerOf([client.root], client.page)).toBeNull();
    expect(toastContainerOf([{}], client.shared)).toBeNull();
  });

  it("reads the record's notification by its id, a few values down, and its time", () => {
    const client = makeClient();
    const view = { document: client.page, element: client.element };
    expect(toastRecordOf(view, 7)).toEqual({ names: false, matches: false, durationMs: null });
    client.name(2_000_000_005, 4000);
    expect(toastRecordOf(view, 2_000_000_005)).toEqual({
      names: true,
      matches: true,
      durationMs: 4000,
    });
    expect(toastRecordOf(view, 2_000_000_006)?.matches).toBe(false);
  });

  it("writes the handle that names nothing, then the title, as text fields", () => {
    expect(Array.from(openingMessage("Hi"))).toEqual([0x0a, 1, 0x30, 0x12, 2, 0x48, 0x69]);
    const long = openingMessage("x".repeat(200));
    expect(Array.from(long.slice(3, 6))).toEqual([0x12, 0xc8, 0x01]);
  });
});

describe("showing a native toast", () => {
  it("hands the client one notification of the opening kind, with an id of its own", () => {
    const client = makeClient();
    const sent = toastsOver(client).show({ title: "Library synced" }, () => undefined);
    expect(sent.ok).toBe(true);
    expect(client.submitted).toHaveLength(1);
    const [one] = client.submitted;
    expect(one?.kind).toBe(TOAST_OPENING.kind);
    expect(one?.id).toBeGreaterThanOrEqual(TOAST_OPENING.ids.first);
    expect(one?.message).toEqual(openingMessage("Library synced"));
    expect(client.store.count).toBe(10_000);
  });

  it("draws once the client's record names the toast and the window shows", async () => {
    const client = makeClient();
    const draw = vi.fn((frame: { element: HTMLElement; width: number; height: number }) => {
      frame.element.textContent = "drawn";
      return undefined;
    });
    const sent = toastsOver(client).show({ title: "Library synced" }, draw);
    client.show(client.submitted[0]?.id ?? null);
    expect(draw).toHaveBeenCalledWith(
      expect.objectContaining({ document: client.page, width: 300, height: 80 }),
    );
    const frame = frameIn(client) as HTMLElement;
    expect(frame.parentElement).toBe(client.page.body);
    expect(frame.style.position).toBe("fixed");
    expect(frame.style.pointerEvents).toBe("none");
    expect(client.element.childNodes).toHaveLength(0);
    await expect(sent.ok && sent.outcome).resolves.toBe("shown");
  });

  it("never says shown when the record names another notification", async () => {
    const client = makeClient();
    const draw = vi.fn(() => undefined);
    const sent = toastsOver(client).show({ title: "Library synced" }, draw);
    client.show(1234);
    vi.advanceTimersByTime(TOAST_FRAME.drawWithinMs + TOAST_FRAME.recheckMs);
    expect(draw).not.toHaveBeenCalled();
    await expect(sent.ok && sent.outcome).resolves.toBe("unknown");
  });

  it("draws as soon as the window takes its size, with no event telling it", async () => {
    const client = makeClient();
    const sent = toastsOver(client).show({ title: "Saved" }, () => undefined);
    const id = client.submitted[0]?.id ?? null;
    client.show(id, false);
    expect(frameIn(client)).toBeNull();
    client.name(id);
    client.element.getBoundingClientRect = () => ({ width: 300, height: 80 }) as DOMRect;
    vi.advanceTimersByTime(TOAST_FRAME.recheckMs);
    expect(frameIn(client)).not.toBeNull();
    await expect(sent.ok && sent.outcome).resolves.toBe("shown");
  });

  it("takes the frame away when the window hides, and calls the draw's cleanup once", () => {
    const client = makeClient();
    const cleanup = vi.fn();
    toastsOver(client).show({ title: "Saved" }, () => cleanup);
    client.show(client.submitted[0]?.id ?? null);
    client.show(null);
    expect(frameIn(client)).toBeNull();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it("keeps the frame for the toast's own time, or for the time the client gives", () => {
    const client = makeClient();
    const toasts = toastsOver(client);
    toasts.show({ title: "Saved", durationMs: 2000 }, () => undefined);
    client.show(client.submitted[0]?.id ?? null);
    vi.advanceTimersByTime(1999);
    expect(frameIn(client)).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(frameIn(client)).toBeNull();
    client.show(null);
    toasts.show({ title: "Again" }, () => undefined);
    client.show(client.submitted[1]?.id ?? null);
    vi.advanceTimersByTime(4999);
    expect(frameIn(client)).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(frameIn(client)).toBeNull();
  });

  it("gives way at once when the client draws in its own element", async () => {
    const client = makeClient();
    toastsOver(client).show({ title: "Saved" }, () => undefined);
    client.show(client.submitted[0]?.id ?? null);
    expect(frameIn(client)).not.toBeNull();
    client.element.appendChild(client.page.createElement("span"));
    await settled();
    expect(frameIn(client)).toBeNull();
  });

  it("is made by the package over the client's global object and shared document", async () => {
    const client = makeClient();
    const toasts = createNativeToasts({
      global: client.global,
      document: client.shared,
      userAgent: USER_AGENT,
    });
    expect(toasts.report()).toEqual({ window: true, opening: true, busy: false, off: false });
    const sent = toasts.show({ title: "Saved" }, () => undefined);
    vi.advanceTimersByTime(TOAST_FRAME.drawWithinMs + TOAST_FRAME.recheckMs);
    await expect(sent.ok && sent.outcome).resolves.toBe("unknown");
    expect(createNativeToasts({ global: {}, document: client.shared }).report().window).toBe(false);
  });

  it("ends the frame when the caller asks, and settles what was left open", async () => {
    const client = makeClient();
    const sent = toastsOver(client).show({ title: "Saved" }, () => undefined);
    if (!sent.ok) throw new Error("refused");
    sent.end();
    sent.end();
    await expect(sent.outcome).resolves.toBe("unknown");
    expect(frameIn(client)).toBeNull();
  });
});

describe("what a toast is refused for", () => {
  it("refuses a client without the opening kind on record, or not the Deck", () => {
    const client = makeClient();
    for (const userAgent of [agentOf("1"), agentOf(null)])
      expect(toastsOver(client, userAgent).show({ title: "x" }, () => undefined)).toEqual({
        ok: false,
        reason: "unsupported",
      });
    const bare = { ...client, global: {} };
    expect(toastsOver(bare).show({ title: "x" }, () => undefined)).toEqual({
      ok: false,
      reason: "unsupported",
    });
    expect(client.submitted).toEqual([]);
  });

  it("refuses an empty title and a key already taken", () => {
    const client = makeClient();
    const toasts = toastsOver(client);
    expect(toasts.show({ title: "  " }, () => undefined)).toEqual({ ok: false, reason: "empty" });
    expect(toasts.show({ title: "One", key: "sync" }, () => undefined).ok).toBe(true);
    vi.advanceTimersByTime(TOAST_FRAME.drawWithinMs + TOAST_FRAME.recheckMs);
    expect(toasts.show({ title: "One", key: "sync" }, () => undefined)).toEqual({
      ok: false,
      reason: "duplicate",
    });
    expect(client.submitted).toHaveLength(1);
  });

  it("hands nothing over while a toast is pending, or the client's view shows one", () => {
    const client = makeClient();
    const toasts = toastsOver(client);
    toasts.show({ title: "One" }, () => undefined);
    expect(toasts.show({ title: "Two" }, () => undefined)).toEqual({ ok: false, reason: "busy" });
    vi.advanceTimersByTime(TOAST_FRAME.drawWithinMs + TOAST_FRAME.recheckMs);
    client.show(42);
    expect(toasts.ready()).toBe(false);
    expect(toasts.show({ title: "Three" }, () => undefined)).toEqual({ ok: false, reason: "busy" });
    expect(client.submitted).toHaveLength(1);
  });

  it("hands nothing over beside another party's element in the window", () => {
    const client = makeClient();
    client.page.body.appendChild(client.page.createElement("section"));
    const toasts = toastsOver(client);
    expect(toasts.ready()).toBe(false);
    expect(toasts.show({ title: "One" }, () => undefined)).toEqual({ ok: false, reason: "busy" });
  });

  it("turns off after an entry that throws, and after three toasts never shown", () => {
    const client = makeClient();
    client.store.submit = (_a: unknown, _b: unknown, _c: unknown, _d: unknown) => {
      throw new Error("refused");
    };
    const throwing = toastsOver(client);
    expect(throwing.show({ title: "x" }, () => undefined)).toEqual({ ok: false, reason: "failed" });
    expect(throwing.report().off).toBe(true);
    expect(throwing.show({ title: "y" }, () => undefined)).toEqual({ ok: false, reason: "failed" });

    const quiet = makeClient();
    const toasts = toastsOver(quiet);
    for (let n = 0; n < TOAST_FRAME.missedMax; n++) {
      expect(toasts.show({ title: `t${n}` }, () => undefined).ok).toBe(true);
      vi.advanceTimersByTime(TOAST_FRAME.drawWithinMs + TOAST_FRAME.recheckMs);
    }
    expect(toasts.show({ title: "more" }, () => undefined)).toEqual({
      ok: false,
      reason: "failed",
    });
  });

  it("fails the toast and removes the frame when the draw throws", async () => {
    const client = makeClient();
    const sent = toastsOver(client).show({ title: "x" }, () => {
      throw new Error("draw");
    });
    client.show(client.submitted[0]?.id ?? null);
    await expect(sent.ok && sent.outcome).resolves.toBe("failed");
    expect(frameIn(client)).toBeNull();
  });

  it("refuses a submit entry the client replaced since it was found", () => {
    const client = makeClient();
    const toasts = toastsOver(client);
    const at = toastWindowOf(client.global, [client.root], client.shared);
    client.store.submit = (_a: unknown, _b: unknown, _c: unknown, _d: unknown) => undefined;
    expect(() => at?.submit(1, new Uint8Array())).toThrow();
    expect(toasts.show({ title: "x" }, () => undefined).ok).toBe(true);
  });
});

describe("what a toast leaves in the client", () => {
  it("holds no listener, observer or timer at rest or after a toast", () => {
    const client = makeClient();
    const added = vi.spyOn(client.page, "addEventListener");
    const removed = vi.spyOn(client.page, "removeEventListener");
    const toasts = toastsOver(client);
    toasts.ready();
    toasts.report();
    expect(added).not.toHaveBeenCalled();
    toasts.show({ title: "Saved" }, () => undefined);
    client.show(client.submitted[0]?.id ?? null);
    vi.advanceTimersByTime(5000);
    expect(added.mock.calls.length).toBe(removed.mock.calls.length);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("writes nothing of the client's: not the store, the element or its container", () => {
    const client = makeClient();
    const own = (value: object) =>
      Object.getOwnPropertyNames(value).map((name) => [name, Reflect.get(value, name)]);
    const store = own(client.store);
    const markup = client.container.outerHTML;
    const toasts = toastsOver(client);
    toasts.show({ title: "Saved" }, (frame) => {
      frame.element.textContent = "Saved";
      return undefined;
    });
    client.show(client.submitted[0]?.id ?? null);
    expect(client.container.outerHTML).toBe(markup);
    vi.advanceTimersByTime(5000);
    client.show(null);
    expect(own(client.store)).toEqual(store);
    expect(client.page.body.children).toHaveLength(1);
    expect(client.submitted).toHaveLength(1);
  });

  it("tells a listener when the view turns idle, only while it listens", () => {
    const client = makeClient();
    const toasts = toastsOver(client);
    const heard = vi.fn();
    const leave = toasts.subscribe(heard);
    client.show(42);
    expect(toasts.ready()).toBe(false);
    client.show(null);
    expect(toasts.ready()).toBe(true);
    const calls = heard.mock.calls.length;
    expect(calls).toBeGreaterThan(0);
    leave();
    client.show(43);
    expect(heard).toHaveBeenCalledTimes(calls);
  });
});
