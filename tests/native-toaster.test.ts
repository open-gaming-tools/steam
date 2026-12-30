import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createNativeToaster, createNativeToasts } from "../src/index";
import { TOAST_FRAME } from "../src/native-toasts";
import { NATIVE_TOASTER, type NativeToasterDeps, nativeToasterOver } from "../src/native-toaster";
import { TOAST_PART_MARK } from "../src/toast-drawing";
import { agentOf, USER_AGENT } from "./stand-in";
import { type Client, makeClient, toastsOver } from "./toast-stand-in";

const after = (ms: number, task: () => void) => {
  const timer = setTimeout(task, ms);
  return () => clearTimeout(timer);
};

function toasterOver(client: Client, deps: Partial<NativeToasterDeps> = {}) {
  const toasts = toastsOver(client);
  return { toasts, toaster: nativeToasterOver({ toasts, after, ...deps }) };
}

const idOf = (client: Client, n: number) => client.submitted[n]?.id ?? null;
const titleOf = (client: Client, n: number) =>
  new TextDecoder().decode(client.submitted[n]?.message.slice(5));
const frameIn = (client: Client) =>
  client.page.querySelector(`[${TOAST_FRAME.mark}]`) as HTMLElement | null;
const partIn = (client: Client, part: string) =>
  client.page.querySelector(`[${TOAST_PART_MARK}="${part}"]`) as HTMLElement | null;

// The client shows the n-th notification handed over, then hides its window again.
function showThenHide(client: Client, n: number): void {
  client.show(idOf(client, n));
  client.show(null);
}

function sheetIn(client: Client, css: string): void {
  const style = client.page.createElement("style");
  style.textContent = css;
  client.page.head.appendChild(style);
}

const outcomeOf = (sent: ReturnType<ReturnType<typeof nativeToasterOver>["toast"]>) =>
  sent.ok ? sent.outcome : Promise.reject(new Error(`refused: ${sent.reason}`));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  for (const holder of document.querySelectorAll("iframe")) holder.remove();
});

describe("the toaster's queue", () => {
  it("hands a toast over at once, and draws its title and body once the client shows it", async () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    const sent = toaster.toast({ title: "Library synced", body: "12 games updated" });
    expect(sent.ok).toBe(true);
    expect(client.submitted).toHaveLength(1);
    expect(titleOf(client, 0)).toBe("Library synced");
    client.show(idOf(client, 0));
    expect(partIn(client, "title")?.textContent).toBe("Library synced");
    expect(partIn(client, "body")?.textContent).toBe("12 games updated");
    await expect(outcomeOf(sent)).resolves.toBe("shown");
  });

  it("shows one at a time, in order, each once the one before is over", async () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    const sent = ["One", "Two", "Three"].map((title) => toaster.toast({ title }));
    expect(sent.every((one) => one.ok)).toBe(true);
    expect(client.submitted).toHaveLength(1);
    expect(toaster.report().waiting).toBe(2);
    showThenHide(client, 0);
    expect(client.submitted).toHaveLength(2);
    expect(titleOf(client, 1)).toBe("Two");
    // The client never shows the second: it is over after a second, and the third goes.
    vi.advanceTimersByTime(TOAST_FRAME.drawWithinMs + TOAST_FRAME.recheckMs);
    expect(client.submitted).toHaveLength(3);
    expect(titleOf(client, 2)).toBe("Three");
    showThenHide(client, 2);
    const outcomes = await Promise.all(sent.map(outcomeOf));
    expect(outcomes).toEqual(["shown", "unknown", "shown"]);
    expect(toaster.report().waiting).toBe(0);
  });

  it("keeps at most a few waiting, and drops the oldest of them for a new one", async () => {
    const client = makeClient();
    const { toaster } = toasterOver(client, { waitingMax: 2 });
    toaster.toast({ title: "Shown" });
    const waiting = ["A", "B", "C"].map((title) => toaster.toast({ title }));
    expect(toaster.report()).toMatchObject({ waiting: 2, dropped: 1 });
    await expect(outcomeOf(waiting[0] as never)).resolves.toBe("dropped");
    showThenHide(client, 0);
    expect(titleOf(client, 1)).toBe("B");
    expect(nativeToasterOver({ toasts: toastsOver(client), after }).report().waiting).toBe(0);
  });

  it("waits while the client shows its own notification, and goes once it is over", async () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    client.show(42);
    const sent = toaster.toast({ title: "Later" });
    expect(sent.ok).toBe(true);
    expect(client.submitted).toHaveLength(0);
    expect(toaster.report().waiting).toBe(1);
    client.show(null);
    expect(client.submitted).toHaveLength(1);
    client.show(idOf(client, 0));
    await expect(outcomeOf(sent)).resolves.toBe("shown");
  });

  it("looks again now and then while a toast waits, when nothing tells it", () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    const other = client.page.createElement("section");
    client.page.body.appendChild(other);
    toaster.toast({ title: "Later" });
    expect(client.submitted).toHaveLength(0);
    other.remove();
    vi.advanceTimersByTime(NATIVE_TOASTER.retryMs);
    expect(client.submitted).toHaveLength(1);
    expect(toaster.report().waiting).toBe(0);
  });
});

describe("what the toaster refuses or drops", () => {
  it("refuses an empty title, a key that waits, and a client without the toast window", () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    expect(toaster.toast({ title: "  " })).toEqual({ ok: false, reason: "empty" });
    expect(toaster.toast({ title: 7 as unknown as string })).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(toaster.toast({ title: "One", key: "sync" }).ok).toBe(true);
    expect(toaster.toast({ title: "Again", key: "sync" })).toEqual({
      ok: false,
      reason: "duplicate",
    });
    const desktop = nativeToasterOver({ toasts: toastsOver(client, agentOf(null)), after });
    expect(desktop.toast({ title: "x" })).toEqual({ ok: false, reason: "unsupported" });
    expect(client.submitted).toHaveLength(1);
  });

  it("refuses a key the client's toasts took before, and drops one taken while it waits", async () => {
    const client = makeClient();
    const { toasts, toaster } = toasterOver(client);
    toaster.toast({ title: "First", key: "sync" });
    showThenHide(client, 0);
    expect(toaster.toast({ title: "Again", key: "sync" })).toEqual({
      ok: false,
      reason: "duplicate",
    });
    const other = client.page.createElement("section");
    client.page.body.appendChild(other);
    const mine = toaster.toast({ title: "Mine", key: "news" });
    const next = toaster.toast({ title: "Next" });
    other.remove();
    // Another caller of the same toasts takes the key before the toaster looks again.
    expect(toasts.show({ title: "Theirs", key: "news" }, () => undefined).ok).toBe(true);
    showThenHide(client, 1);
    await expect(outcomeOf(mine)).resolves.toBe("dropped");
    expect(titleOf(client, 2)).toBe("Next");
    expect(toaster.report().lastRefusal).toBe("duplicate");
    client.show(idOf(client, 2));
    await expect(outcomeOf(next)).resolves.toBe("shown");
  });

  it("drops every waiting toast once the client's toasts fail, and refuses the next", async () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    client.show(42);
    const waiting = [toaster.toast({ title: "A" }), toaster.toast({ title: "B" })];
    client.store.submit = (_a: unknown, _b: unknown, _c: unknown, _d: unknown) => {
      throw new Error("refused");
    };
    client.show(null);
    await expect(Promise.all(waiting.map(outcomeOf))).resolves.toEqual(["dropped", "dropped"]);
    expect(toaster.report()).toMatchObject({ waiting: 0, lastRefusal: "failed" });
    expect(toaster.toast({ title: "C" })).toEqual({ ok: false, reason: "failed" });
  });

  it("answers why when a toast behind others is refused before it is taken", async () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    const other = client.page.createElement("section");
    client.page.body.appendChild(other);
    const first = toaster.toast({ title: "A" });
    client.store.submit = (_a: unknown, _b: unknown, _c: unknown, _d: unknown) => {
      throw new Error("refused");
    };
    other.remove();
    expect(toaster.toast({ title: "B" })).toEqual({ ok: false, reason: "failed" });
    await expect(outcomeOf(first)).resolves.toBe("dropped");
  });
});

describe("taking toasts away", () => {
  it("takes a waiting toast out of the queue, and a shown one's frame away", async () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    const shown = toaster.toast({ title: "Shown" });
    const waiting = toaster.toast({ title: "Waiting" });
    if (!shown.ok || !waiting.ok) throw new Error("refused");
    waiting.end();
    await expect(waiting.outcome).resolves.toBe("dropped");
    expect(toaster.report().waiting).toBe(0);
    client.show(idOf(client, 0));
    expect(frameIn(client)).not.toBeNull();
    shown.end();
    shown.end();
    expect(frameIn(client)).toBeNull();
    await expect(shown.outcome).resolves.toBe("shown");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops for good: drops what waits, takes the frame away and holds nothing", async () => {
    const client = makeClient();
    const added = vi.spyOn(client.page, "addEventListener");
    const removed = vi.spyOn(client.page, "removeEventListener");
    const { toaster } = toasterOver(client);
    toaster.toast({ title: "Shown" });
    const waiting = toaster.toast({ title: "Waiting" });
    client.show(idOf(client, 0));
    toaster.stop();
    await expect(outcomeOf(waiting)).resolves.toBe("dropped");
    expect(frameIn(client)).toBeNull();
    expect(toaster.toast({ title: "After" })).toEqual({ ok: false, reason: "stopped" });
    expect(toaster.report()).toMatchObject({ stopped: true, waiting: 0 });
    expect(added.mock.calls.length).toBe(removed.mock.calls.length);
    expect(vi.getTimerCount()).toBe(0);
    expect(client.submitted).toHaveLength(1);
  });
});

describe("the toaster's drawing", () => {
  it("falls back to a look of its own when the client's names are not found", () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    toaster.toast({ title: "Saved", body: "All done" });
    client.show(idOf(client, 0));
    const panel = partIn(client, "panel") as HTMLElement;
    expect(panel.parentElement).toBe(frameIn(client));
    expect(panel.className).toBe("");
    expect(panel.style.backgroundColor).toBe("rgb(35, 38, 46)");
    expect(panel.style.borderRadius).toBe("6px");
    expect(partIn(client, "title")?.style.color).toBe("rgb(255, 255, 255)");
    expect(partIn(client, "body")?.style.color).toBe("rgb(184, 188, 191)");
    expect(partIn(client, "logo")).toBeNull();
    expect(toaster.report().look).toBe("fallback");
  });

  it("takes the class names given once the window's stylesheets name them and paint", () => {
    const client = makeClient();
    sheetIn(client, ".toastPanel_a { background-color: rgb(1, 2, 3); } .toastTitle_b { }");
    const classes = { panel: "toastPanel_a", title: "toastTitle_b" };
    const { toaster } = toasterOver(client, { classes });
    toaster.toast({ title: "Saved", body: "All done" });
    client.show(idOf(client, 0));
    const panel = partIn(client, "panel") as HTMLElement;
    expect(panel.classList.contains("toastPanel_a")).toBe(true);
    expect(panel.style.backgroundColor).toBe("");
    expect(partIn(client, "title")?.className).toBe("toastTitle_b");
    expect(partIn(client, "title")?.style.fontSize).toBe("");
    expect(partIn(client, "body")?.style.fontSize).toBe("13px");
    expect(partIn(client, "body")?.style.color).toBe("");
    expect(toaster.report().look).toBe("given");
  });

  it("leaves names given that the window does not hold, and reads the client's toast", () => {
    const client = makeClient();
    sheetIn(client, ".toastView_q { background-color: rgb(9, 9, 9); }");
    client.element.className = "toastView_q unstyled_z";
    const classes = { panel: "toastPanel_a", title: "missing_c" };
    const { toaster } = toasterOver(client, { classes });
    toaster.toast({ title: "Saved" });
    client.show(idOf(client, 0));
    const panel = partIn(client, "panel") as HTMLElement;
    expect(panel.className).toBe("toastView_q");
    expect(panel.style.position).toBe("relative");
    expect(toaster.report().look).toBe("client");
    expect(client.element.className).toBe("toastView_q unstyled_z");
  });

  it("falls back when the client's names paint no panel", () => {
    const client = makeClient();
    sheetIn(client, ".toastView_q { color: red; } .toastPanel_a { color: blue; }");
    client.element.className = "toastView_q";
    const { toaster } = toasterOver(client, { classes: { panel: "toastPanel_a" } });
    toaster.toast({ title: "Saved" });
    client.show(idOf(client, 0));
    expect(partIn(client, "panel")?.className).toBe("");
    expect(toaster.report().look).toBe("fallback");
  });

  it("shows the logo left of the text, and leaves it out quietly when it does not load", () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    toaster.toast({ title: "Saved", logo: "https://example.com/logo.png" });
    client.show(idOf(client, 0));
    const logo = partIn(client, "logo") as HTMLImageElement;
    expect(logo.src).toBe("https://example.com/logo.png");
    expect(logo.nextElementSibling).toBe(partIn(client, "text"));
    expect(logo.style.width).toBe("48px");
    logo.dispatchEvent(new Event("error"));
    expect(partIn(client, "logo")).toBeNull();
    expect(partIn(client, "title")?.textContent).toBe("Saved");
  });

  it("draws your own drawing in place of its own, with the client's toast element given", () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    const cleanup = vi.fn();
    const draw = vi.fn((frame: { element: HTMLElement; clientToast?: Element }) => {
      frame.element.textContent = "mine";
      return cleanup;
    });
    toaster.toast({ title: "Saved", draw });
    client.show(idOf(client, 0));
    expect(draw).toHaveBeenCalledWith(expect.objectContaining({ clientToast: client.element }));
    expect(frameIn(client)?.textContent).toBe("mine");
    expect(partIn(client, "panel")).toBeNull();
    client.show(null);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(toaster.report().look).toBeNull();
  });
});

describe("pressing a toast", () => {
  it("calls onClick once on a press and ends the toast, and the next one goes", async () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    const onClick = vi.fn();
    const sent = toaster.toast({ title: "Open", onClick });
    toaster.toast({ title: "Next" });
    expect(toaster.report().clicks).toBe("untried");
    client.show(idOf(client, 0));
    const frame = frameIn(client) as HTMLElement;
    expect(frame.style.pointerEvents).toBe("auto");
    expect(frame.getAttribute("role")).toBe("button");
    expect(frame.tabIndex).toBe(0);
    expect(toaster.report().clicks).toBe("unconfirmed");
    frame.click();
    frame.click();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(frameIn(client)).toBeNull();
    expect(toaster.report().clicks).toBe("reached");
    await expect(outcomeOf(sent)).resolves.toBe("shown");
    client.show(null);
    expect(titleOf(client, 1)).toBe("Next");
  });

  it("takes Enter or Space on the frame as a press, and leaves other keys", () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    const onClick = vi.fn(() => {
      throw new Error("the plugin's");
    });
    toaster.toast({ title: "Open", onClick });
    client.show(idOf(client, 0));
    const frame = frameIn(client) as HTMLElement;
    const view = client.page.defaultView as Window & typeof globalThis;
    frame.dispatchEvent(new view.KeyboardEvent("keydown", { key: "a" }));
    expect(onClick).not.toHaveBeenCalled();
    frame.dispatchEvent(new view.KeyboardEvent("keydown", { key: "Enter", cancelable: true }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(frameIn(client)).toBeNull();
  });

  it("leaves a toast without onClick to the client's window, taking no press", () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    toaster.toast({ title: "Saved" });
    client.show(idOf(client, 0));
    expect(frameIn(client)?.style.pointerEvents).toBe("none");
    expect(frameIn(client)?.hasAttribute("role")).toBe(false);
    expect(toaster.report().clicks).toBe("untried");
  });

  it("fails the toast whose own drawing throws, and lets go of its press", async () => {
    const client = makeClient();
    const { toaster } = toasterOver(client);
    const onClick = vi.fn();
    const sent = toaster.toast({
      title: "Open",
      onClick,
      draw: () => {
        throw new Error("draw");
      },
    });
    client.show(idOf(client, 0));
    await expect(outcomeOf(sent)).resolves.toBe("failed");
    expect(frameIn(client)).toBeNull();
  });
});

describe("the toaster the package makes", () => {
  it("is made over the client's global object and shared document, or the toasts given", () => {
    const client = makeClient();
    const options = { global: client.global, document: client.shared, userAgent: USER_AGENT };
    const toaster = createNativeToaster(options);
    expect(toaster.report()).toEqual({
      toasts: { window: true, opening: true, unnamedBuild: false, busy: false, off: false },
      waiting: 0,
      dropped: 0,
      lastRefusal: null,
      look: null,
      clicks: "untried",
      stopped: false,
    });
    expect(toaster.toast({ title: "Saved" }).ok).toBe(true);
    const toasts = createNativeToasts(options);
    const shared = createNativeToaster({ toasts, waitingMax: 1 });
    expect(toasts.show({ title: "Mine" }, () => undefined).ok).toBe(true);
    expect(shared.toast({ title: "Waits" }).ok).toBe(true);
    expect(shared.report().waiting).toBe(1);
    shared.stop();
    toaster.stop();
  });
});
