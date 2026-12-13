import * as React from "react";
import { describe, expect, it } from "vitest";
import { compatibilityMarkOver } from "../src/compatibility-mark";
import { createCompatibilityMark } from "../src/index";
import type { ClientScope } from "../src/scope";
import { isPluginRoot, mountClient, pluginRoot, scopeOver } from "./stand-in";

const h = React.createElement;
type Props = { category?: number; className?: string };

// The mark as a client draws it: a pill holding the device's logo and the verdict's sign.
const Logo = () => h("svg", { viewBox: "0 0 20 20" });
const Verdict = (props: { className?: string }) => h("svg", { className: props.className });
const ClientMark = (props: Props) =>
  h("div", { className: `pill ${props.className ?? ""}` }, [
    h(Logo, { key: "logo" }),
    h(Verdict, { key: "verdict", className: `verdict-${props.category}` }),
  ]);

// What draws it on a game's art, as the client's library does.
const Art = (props: { category: number; mark?: React.FC<Props> }) =>
  h(
    "div",
    { role: "link" },
    h(props.mark ?? ClientMark, { category: props.category, className: "on-art" }),
  );

const arts = (count: number, mark?: React.FC<Props>) =>
  Array.from({ length: count }, (_, at) =>
    h(Art, { key: `art${at}`, category: (at % 3) + 1, mark }),
  );

const reader = (scope: ClientScope = scopeOver()) =>
  compatibilityMarkOver({ scope, pluginRoot: isPluginRoot });

describe("the client's compatibility mark", () => {
  it("finds the mark the client draws on its art, and keeps it", async () => {
    mountClient(arts(6));
    const marks = reader();
    let told = 0;
    marks.subscribe(() => told++);
    expect(marks.component).toBeUndefined();
    expect(marks.report()).toMatchObject({ found: false, reason: "not-read", reads: 0 });

    const report = await marks.read();
    expect(report).toMatchObject({ found: true, reads: 1 });
    expect(report.reason).toBeUndefined();
    expect(report.records).toBeGreaterThan(6);
    expect(marks.component).toBe(ClientMark);
    expect(told).toBe(1);

    expect(await marks.read()).toBe(report);
    expect(told).toBe(1);
  });

  it("finds nothing while the client draws no art, and finds it once it does", async () => {
    const client = mountClient(null);
    const marks = reader();
    expect(await marks.read()).toMatchObject({ found: false, reason: "not-found", reads: 1 });
    client.render(arts(2));
    expect(await marks.read()).toMatchObject({ found: true, reads: 2 });
  });

  it("leaves out the marks a plugin draws, and refuses two types without the rule", async () => {
    const OwnMark = (props: Props) => h(ClientMark, props);
    mountClient([...arts(2), pluginRoot(h("div", { key: "own" }, arts(2, OwnMark)))]);
    const ruled = reader();
    await ruled.read();
    expect(ruled.component).toBe(ClientMark);

    const unruled = compatibilityMarkOver({ scope: scopeOver() });
    expect(await unruled.read()).toMatchObject({ found: false, reason: "several-candidates" });
    expect(unruled.component).toBeUndefined();
  });

  it("refuses a type that takes the props but draws something else", async () => {
    const Badge = (props: Props) => h("span", { className: props.className }, props.category);
    mountClient(arts(2, Badge));
    expect(await reader().read()).toMatchObject({ found: false, reason: "confirmation-failed" });
  });

  it("refuses a mark that reads React's hooks, called outside a render", async () => {
    const Hooked = (props: Props) => {
      const [shown] = React.useState(true);
      return shown ? ClientMark(props) : null;
    };
    mountClient(arts(2, Hooked));
    expect(await reader().read()).toMatchObject({ found: false, reason: "confirmation-failed" });
  });

  it("reads nothing without a document, and shares a read already running", async () => {
    const none = reader({ ...scopeOver(), document: null });
    expect(await none.read()).toMatchObject({ found: false, reason: "no-tree", records: 0 });

    mountClient(arts(3));
    const marks = reader();
    const [first, second] = await Promise.all([marks.read(), marks.read()]);
    expect(first).toBe(second);
    expect(first.reads).toBe(1);
  });

  it("is made with the global document by default and reads nothing until asked", async () => {
    mountClient(arts(1));
    const marks = createCompatibilityMark({ pluginRoot: isPluginRoot });
    expect(marks.report().reads).toBe(0);
    await marks.read();
    expect(marks.component).toBe(ClientMark);
    const stop = marks.subscribe(() => undefined);
    stop();
  });
});
