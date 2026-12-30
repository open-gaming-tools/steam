import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { RECORDED_CODES } from "../src/button-codes";
import { type ClientUi, readerOver } from "../src/client-ui";
import type { CriteriaRecord } from "../src/criteria";
import { MEMBER_RECORDS, RELIED_PROPS } from "../src/members";
import {
  BUILD,
  FocusTarget,
  Plain,
  Shell,
  USER_AGENT,
  agentOf,
  clientRows,
  isPluginRoot,
  lookalikes,
  mountClient,
  notingScope,
  plainTree,
  pluginRoot,
  recordsBelow,
  refusing,
  repeated,
  scopeOver,
  verifiedRecords,
  workOn,
} from "./stand-in";

const h = React.createElement;

const reader = (options: Partial<Parameters<typeof readerOver>[0]> = {}): ClientUi =>
  readerOver({
    react: React,
    scope: scopeOver(),
    records: verifiedRecords(),
    pluginRoot: isPluginRoot,
    ...options,
  });

const lineOf = (client: ClientUi, path: string) => {
  const line = client.report().members.find((member) => member.path === path);
  if (!line) throw new Error(`no member ${path}`);
  return line;
};

const found = (client: ClientUi) =>
  client
    .report()
    .members.filter((member) => member.found)
    .map((member) => member.path);

const EVERY_MEMBER = [
  "focus.FocusTarget",
  "focus.buttonCodes",
  "choice.PickerRow",
  "controls.ActionButton",
  "controls.LabeledRow",
  "controls.ToggleRow",
  "controls.SliderRow",
  "controls.TextInput",
  "page.ControlGroup",
  "text.RichText",
];
// The codes are recorded data and no search.
const SEARCHES = EVERY_MEMBER.length - 1;

describe("the reader", () => {
  it("reads nothing until asked", () => {
    mountClient(clientRows().all);
    const client = reader();
    expect(client.map).toEqual({ reportFailure: expect.any(Function) });
    expect(client.report().reads).toBe(0);
    expect(client.report().members.every((member) => member.reason === "not-read")).toBe(true);
  });

  it("finds each member from its mounted type and passes its wrappers over", async () => {
    const rows = clientRows();
    mountClient(rows.all);
    const client = reader();
    const report = await client.read();

    expect(found(client)).toEqual(EVERY_MEMBER);
    expect(client.map.focus?.FocusTarget).toBe(FocusTarget);
    expect(client.map.controls).toEqual({
      ActionButton: rows.ActionButton,
      LabeledRow: rows.LabeledRow,
      ToggleRow: rows.ToggleRow,
      SliderRow: rows.SliderRow,
      TextInput: rows.TextInput,
    });
    expect(client.map.choice?.PickerRow).toBe(rows.PickerRow);
    expect(client.map.text?.RichText).toBe(rows.RichText);
    expect(client.map.page?.ControlGroup).toBe(rows.ControlGroup);
    expect(lineOf(client, "controls.SliderRow").detail).toContain("2 of 3 types that passed");
    expect(lineOf(client, "controls.ActionButton").detail).toContain("1 of 2 types that passed");
    // The picker row was rendered with what its window provides.
    expect(rows.touched).toEqual([]);
    expect(report).toMatchObject({
      build: BUILD,
      buildFrom: "user-agent",
      unnamedBuild: false,
      clientsReact: true,
      reads: 1,
    });
    expect(report.reactVersion).toBe(React.version);
    expect(report.records).toBeGreaterThan(200);
  });

  it("hands out frozen families, the same map until a member changes", async () => {
    const rows = clientRows();
    const mounted = mountClient([rows.places.toggle]);
    const client = reader();
    await client.read();
    const first = client.map;

    expect(Object.isFrozen(first)).toBe(true);
    expect(Object.isFrozen(first.controls)).toBe(true);
    expect(Object.keys(first).sort()).toEqual(["controls", "focus", "reportFailure"]);
    await client.read();
    expect(client.map).toBe(first);

    mounted.render([rows.places.toggle, rows.places.input]);
    await client.read();
    expect(client.map).not.toBe(first);
    expect(client.map.controls?.ToggleRow).toBe(first.controls?.ToggleRow);
    expect(client.map.controls?.TextInput).toBe(rows.TextInput);
  });

  it("never enters a plugin's root", async () => {
    const rows = clientRows();
    const own = lookalikes();
    // The plugin draws its own rows and one of the client's inside its root.
    const plugin = pluginRoot(...own.all, h(rows.ToggleRow, { checked: true, onChange() {} }));
    const mounted = mountClient(plugin);
    const asked: unknown[] = [];
    const rule = (element: Element) => {
      asked.push(element);
      return isPluginRoot(element);
    };
    const client = reader({ pluginRoot: rule });
    await client.read();

    expect(found(client)).toEqual(["focus.FocusTarget", "focus.buttonCodes"]);
    expect(lineOf(client, "controls.ToggleRow").reason).toBe("not-found");
    expect(lineOf(client, "controls.SliderRow").reason).toBe("not-found");
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((element) => element instanceof Element)).toBe(true);

    mounted.render([plugin, ...rows.all]);
    await client.read();
    expect(client.map.controls?.ToggleRow).toBe(rows.ToggleRow);
    expect(client.map.controls?.SliderRow).toBe(rows.SliderRow);
    expect(client.map.controls?.TextInput).toBe(rows.TextInput);
  });

  it("reads every element as the client's without a plugin-root rule", async () => {
    const own = lookalikes();
    mountClient(pluginRoot(...own.all));
    const ruled = reader();
    const open = reader({ pluginRoot: undefined });
    const left = await ruled.read();
    const whole = await open.read();

    expect(whole.records - left.records).toBeGreaterThan(own.all.length);
    expect(lineOf(ruled, "controls.ToggleRow").reason).toBe("not-found");
    // The plugin's own toggle is a candidate now, and its output is what refuses it.
    expect(lineOf(open, "controls.ToggleRow").reason).toBe("confirmation-failed");
  });

  it("leaves a member out when two types pass and neither draws the other", async () => {
    const rows = clientRows();
    const own = lookalikes();
    mountClient([...rows.all, ...own.all]);
    const client = reader();
    await client.read();

    for (const path of ["controls.ToggleRow", "controls.SliderRow", "controls.TextInput"]) {
      expect(lineOf(client, path)).toMatchObject({ found: false, reason: "several-candidates" });
      expect(lineOf(client, path).detail).toContain("2 candidates");
    }
    expect(client.map.controls).toEqual({
      ActionButton: rows.ActionButton,
      LabeledRow: rows.LabeledRow,
    });
  });

  it("tells the labeled row from another type of its shape mounted as often", async () => {
    const rows = clientRows();
    const Tile = (_props: unknown, _ref?: unknown) => h(Plain, null, "tile");
    mountClient([...rows.all, ...repeated(Tile, 20, "tile")]);
    const client = reader();
    await client.read();
    expect(client.map.controls?.LabeledRow).toBe(rows.LabeledRow);
  });

  it("leaves a member out when its output no longer shows a relied prop", async () => {
    const rows = clientRows({ toggleDrops: "description" });
    const unstable = clientRows({ sliderUnstable: true });
    mountClient([rows.places.toggle, ...unstable.places.sliders]);
    const client = reader();
    await client.read();

    expect(lineOf(client, "controls.ToggleRow")).toMatchObject({
      found: false,
      reason: "confirmation-failed",
    });
    expect(lineOf(client, "controls.ToggleRow").detail).toContain("description");
    expect(lineOf(client, "controls.SliderRow").detail).toContain(
      "two renders of the same props differ",
    );
  });

  it("hands out the members verified as this reader finds them and searches the others without handing them out", async () => {
    const rows = clientRows();
    mountClient(rows.all);
    const client = readerOver({ react: React, scope: scopeOver() });
    await client.read();

    // As the package holds them: the members verified as this reader finds them.
    expect(found(client)).toEqual([
      "focus.FocusTarget",
      "focus.buttonCodes",
      "choice.PickerRow",
      "controls.ActionButton",
      "controls.LabeledRow",
      "controls.ToggleRow",
      "controls.SliderRow",
      "controls.TextInput",
    ]);
    for (const path of ["controls.ActionButton", "controls.SliderRow"])
      expect(lineOf(client, path).verifiedBuilds).toEqual([
        "1795567705",
        "1797808375",
        "1797911173",
        "1798075442",
      ]);
    expect(lineOf(client, "choice.PickerRow").detail).toContain("1 of 2 types that passed");
    for (const path of ["choice.PickerRow", "controls.LabeledRow"])
      expect(lineOf(client, path).verifiedBuilds).toEqual(["1798075442"]);
    expect(lineOf(client, "page.ControlGroup")).toMatchObject({
      reason: "unverified",
      readsLeft: 0,
      verifiedBuilds: [],
    });
    expect(lineOf(client, "text.RichText").reason).toBe("unverified");
    await client.read();
    expect(client.report().reads).toBe(1);
  });

  it("refuses a host's record that changed since it was verified, once, as the reader is made", async () => {
    mountClient(clientRows().all);
    let looks = 0;
    // Only the validation reads a record's fingerprint, so its looks count the validations.
    const counted = (record: CriteriaRecord): CriteriaRecord => {
      const { fingerprint, ...rest } = record;
      const stale = record.capability === "controls.ToggleRow" ? "00000000" : fingerprint;
      const get = () => {
        looks++;
        return stale;
      };
      return Object.defineProperty(rest, "fingerprint", { get });
    };
    const client = reader({ records: verifiedRecords().map(counted) });
    const made = looks;
    const refused = {
      found: false,
      reason: "unverified",
      readsLeft: 0,
      durationMs: 0,
      detail: expect.stringContaining("changed since it was verified"),
    };

    expect(lineOf(client, "controls.ToggleRow")).toMatchObject(refused);
    await client.read();
    await client.read();
    expect(lineOf(client, "controls.ToggleRow")).toMatchObject(refused);
    expect(client.map.controls?.ToggleRow).toBeUndefined();
    expect(client.map.controls?.SliderRow).toBeDefined();
    expect(made).toBeGreaterThan(0);
    expect(looks).toBe(made);
  });

  it("throws nothing at a getter or a proxy that throws, and hands out what it settled first", async () => {
    mountClient(clientRows().all);
    const records = recordsBelow();
    const toggles = records.filter((record) => {
      const props = record.memoizedProps;
      return typeof props === "object" && props !== null && "checked" in props;
    });
    const kept = toggles.map((record) => record.memoizedProps);
    const throwing = () => {
      throw new Error("refused");
    };
    for (const record of toggles)
      record.memoizedProps = Object.defineProperty({}, "checked", {
        get: throwing,
        enumerable: true,
      });
    const client = reader();
    await client.read();
    toggles.forEach((record, at) => {
      record.memoizedProps = kept[at];
    });

    expect(found(client)).toEqual(EVERY_MEMBER.slice(0, 5));
    expect(client.map.focus?.FocusTarget).toBe(FocusTarget);
    expect(lineOf(client, "controls.ToggleRow").reason).toBe("not-read");
    await client.read();
    expect(found(client)).toEqual(EVERY_MEMBER);

    const parent = records.find((record) => record.child !== null) as (typeof records)[number];
    const child = parent.child;
    parent.child = refusing as typeof child;
    const blocked = reader();
    const report = await blocked.read();
    parent.child = child;
    expect(found(blocked)).toEqual([]);
    expect(report.members.map((line) => line.reason)).toEqual(report.members.map(() => "not-read"));
  });

  it("finds a member once the client mounts its place, and gives up one it never hands out", async () => {
    const rows = clientRows();
    const mounted = mountClient([rows.places.toggle]);
    const scope = scopeOver();
    const kept = ["focus.FocusTarget", "controls.ToggleRow", "controls.SliderRow"];
    const records = verifiedRecords().map((record) =>
      kept.includes(record.capability) ? record : { ...record, verified: [] },
    );
    const client = reader({ scope, records });
    const changes = vi.fn();
    client.subscribe(changes);

    await client.read();
    expect(lineOf(client, "controls.SliderRow")).toMatchObject({
      reason: "not-found",
      readsLeft: 8,
    });
    expect(changes).toHaveBeenCalledTimes(1);

    mounted.render([rows.places.toggle, ...rows.places.sliders]);
    await client.read();
    expect(client.map.controls?.SliderRow).toBe(rows.SliderRow);
    expect(changes).toHaveBeenCalledTimes(2);

    for (let i = 0; i < 12; i++) await client.read();
    expect(lineOf(client, "text.RichText")).toMatchObject({
      reason: "not-found",
      readsLeft: 0,
      canJoin: false,
    });
    // The first read and eight more, then none.
    expect(client.report().reads).toBe(9);
    const before = scope.scheduled();
    await client.read();
    expect(scope.scheduled()).toBe(before);
    expect(changes).toHaveBeenCalledTimes(2);
  });

  it("finds a row the client first draws once no read is left, at the next one asked for", async () => {
    const rows = clientRows();
    const mounted = mountClient(null);
    let now = 0;
    const waits: { ms: number; task: () => void }[] = [];
    const after = (ms: number, task: () => void) => {
      waits.push({ ms, task });
      return () => {};
    };
    const client = reader({ scope: scopeOver(USER_AGENT, () => now), after });
    for (let asked = 0; asked < 9; asked++) await client.read();
    expect(client.map.controls).toBeUndefined();
    expect(lineOf(client, "controls.ToggleRow")).toMatchObject({ readsLeft: 0, canJoin: true });

    // With nobody asking, nothing is looked for.
    const scheduled = waits.length;
    now += 3_600_000;
    expect([client.report().reads, waits.length]).toEqual([9, scheduled]);
    await client.read();
    expect(client.report().reads).toBe(10);

    mounted.render(rows.places.toggle);
    now += 500;
    const changes = vi.fn();
    client.subscribe(changes);
    const asked = client.read();
    expect(waits.map(({ ms }) => ms)).toEqual([1_500]);
    now += 1_500;
    waits[0]?.task();
    await asked;
    expect(client.map.controls?.ToggleRow).toBe(rows.ToggleRow);
    expect(changes).toHaveBeenCalledOnce();
  });

  it("joins a request to the read under way", async () => {
    mountClient(clientRows().all);
    const client = reader();
    const [one, two] = await Promise.all([client.read(), client.read()]);
    expect(one).toBe(two);
    expect(client.report().reads).toBe(1);
  });

  it("keeps an empty map with a React that is not the client's", async () => {
    mountClient(clientRows().all);
    class Component {}
    const copy = { ...React, Component, PureComponent: class extends Component {} };
    for (const react of [copy, {}]) {
      const client = reader({ react });
      const report = await client.read();
      expect(Object.keys(client.map)).toEqual(["reportFailure"]);
      expect(report.clientsReact).toBe(false);
      expect(lineOf(client, "focus.FocusTarget").reason).toBe("not-clients-react");
      expect(lineOf(client, "focus.buttonCodes").reason).toBe("not-clients-react");
      expect(lineOf(client, "controls.ToggleRow").readsLeft).toBe(0);
    }
  });

  it("finds the focus target only while enough of it is mounted", async () => {
    mountClient([...repeated(Plain, 60, "plain")], 12);
    const client = reader();
    await client.read();
    expect(lineOf(client, "focus.FocusTarget")).toMatchObject({
      found: false,
      reason: "not-found",
      detail: expect.stringContaining("12 of the 40 asked"),
    });
  });

  it("confirms the button codes on a build with a record, and none on another by itself", async () => {
    mountClient(null);
    const named = reader();
    await named.read();
    expect(named.map.focus?.buttonCodes).toEqual(RECORDED_CODES);
    expect(Object.isFrozen(named.map.focus?.buttonCodes)).toBe(true);
    expect(named.map.focus?.buttonCodes).not.toBe(RECORDED_CODES);

    for (const build of ["1899999999", null]) {
      const other = reader({ scope: scopeOver(agentOf(build)) });
      const report = await other.read();
      expect(lineOf(other, "focus.buttonCodes")).toMatchObject({
        found: false,
        reason: "unconfirmed-build",
        detail: build
          ? "0 of the 5 controls with a hint tied"
          : "the client has not told its build",
        readsLeft: 8,
        canJoin: true,
      });
      expect(other.map.focus?.buttonCodes).toBeUndefined();
      expect(report).toMatchObject({ build, unnamedBuild: true });
      // The components are read on a build no record names.
      expect(other.map.focus?.FocusTarget).toBe(FocusTarget);
    }
  });

  it("takes the build from the system's details when the user agent names none", async () => {
    mountClient(null);
    const unnamed = "Mozilla/5.0 (X11; Linux x86_64; Valve Steam Client/default/0) Chrome/126.0";
    let answered = false;
    const details = { steamVersion: Number(BUILD), osVariantId: "steamdeck" };
    const system = () => (answered ? details : undefined);
    const client = reader({ scope: { ...scopeOver(unnamed), system } });
    expect(await client.read()).toMatchObject({ build: null, buildFrom: "none" });
    answered = true;
    expect(await client.read()).toMatchObject({ build: BUILD, buildFrom: "system" });
    expect(client.map.focus?.buttonCodes).toEqual(RECORDED_CODES);
  });

  it("names every member of the table, withheld ones with their reason", async () => {
    mountClient(null);
    const client = reader();
    const report = await client.read();
    expect(report.members).toHaveLength(MEMBER_RECORDS.length + 1);
    const withheld = report.members.filter((member) => member.reason === "withheld");
    expect(withheld.map((member) => member.path)).toEqual([
      "focus.moveTo",
      "dialogs.DialogFrame",
      "dialogs.ConfirmPrompt",
      "choice.ActionMenu",
      "choice.ActionMenuItem",
      "choice.Picker",
      "page.ContentArea",
      "page.TabStrip",
      "feedback.LoadingIndicator",
      "dialogs.open",
      "choice.openMenu",
    ]);
    for (const member of withheld) {
      expect(member.detail).toMatch(/\w/);
      expect(member.readsLeft).toBe(0);
    }
  });

  it("holds the relied props of every component confirmed by them", () => {
    const confirmed = MEMBER_RECORDS.flatMap((record) =>
      record.confirm.by === "relied-props" ? [record.confirm.member] : [],
    );
    // The focus target's row only types it.
    expect(RELIED_PROPS.map((row) => row.path)).toEqual(["focus.FocusTarget", ...confirmed]);
  });

  it("takes a member reported failed off the map for good", async () => {
    const rows = clientRows();
    mountClient(rows.all);
    const client = reader();
    await client.read();
    const before = client.map;
    const told: string[] = [];
    client.subscribe(() => {
      throw new Error("a subscriber's own");
    });
    client.subscribe(() => told.push("told"));

    const detail = `TypeError: ${"x".repeat(200)}\n    at render (client.js:1:1)`;
    before.reportFailure("controls.ToggleRow", detail);
    expect(client.map).not.toBe(before);
    expect(client.map.controls?.ToggleRow).toBeUndefined();
    expect(client.map.controls?.SliderRow).toBe(rows.SliderRow);
    const line = lineOf(client, "controls.ToggleRow");
    expect(line).toMatchObject({ found: false, reason: "failed", readsLeft: 0 });
    expect(line.detail).toHaveLength(120);
    expect(told).toEqual(["told"]);

    const after = client.map;
    client.map.reportFailure("controls.ToggleRow", "again");
    client.map.reportFailure("controls.Unknown", "nothing");
    client.map.reportFailure("focus.buttonCodes", "data, no component");
    (client.map.reportFailure as (path: string, detail: unknown) => void)("text.RichText", 7);
    expect(lineOf(client, "text.RichText")).toMatchObject({ reason: "failed" });
    expect(lineOf(client, "text.RichText").detail).toBeUndefined();
    expect(client.map.focus?.buttonCodes).toBe(after.focus?.buttonCodes);
    await client.read();
    expect(client.map.controls?.ToggleRow).toBeUndefined();
  });

  it("leaves what a long read did not reach for the next, and reads no tree as none", async () => {
    mountClient(clientRows().all);
    let clock = 0;
    // Every look at the clock finds it half a second on.
    const slow = reader({ scope: scopeOver(undefined, () => (clock += 500)) });
    const report = await slow.read();
    const left = report.members.filter((member) => member.reason === "not-reached");
    expect(left.length).toBeGreaterThan(0);
    expect(left.every((member) => member.readsLeft > 0)).toBe(true);

    const empty = document.implementation.createHTMLDocument("empty");
    const bare = reader({ scope: { ...scopeOver(), document: empty } });
    await bare.read();
    expect(lineOf(bare, "focus.FocusTarget")).toMatchObject({ reason: "no-tree", readsLeft: 9 });
    expect(Object.keys(bare.map)).toEqual(["reportFailure"]);
  });

  it("finds every member within its timer's limit in every task", async () => {
    const clock = { at: 0, advance: 0.0005 };
    const rows = clientRows({ onRender: () => (clock.at += 0.4) });
    mountClient(rows.all);
    plainTree(clock);
    const scope = notingScope(clock);
    const client = reader({ scope });
    await client.read();
    const taskTimes = scope.taskTimes();
    const work = taskTimes.reduce((total, time) => total + time, 0);

    expect(found(client)).toEqual(EVERY_MEMBER);
    expect(Math.max(...taskTimes)).toBeLessThanOrEqual(8);
    // One more task before each search, and no more than the work asks for.
    expect(taskTimes.length - 1).toBeLessThanOrEqual(SEARCHES + Math.floor(work / 6));
  });

  it("does not count what the asking task does once the call returns", async () => {
    const clock = { at: 0, advance: 0.0005 };
    // The client's own root container is indexed in the asking task, then the tree that costs.
    mountClient(clientRows({ onRender: () => (clock.at += 0.4) }).all);
    plainTree(clock);
    const taskTimesOf = async (afterAsking: () => void) => {
      const scope = notingScope(clock);
      const client = reader({ scope });
      const reading = client.read();
      // The asking task's share is over when the call returns.
      const first = scope.taskTimes()[0];
      afterAsking();
      await reading;
      expect(scope.taskTimes()[0]).toBe(first);
      expect(found(client)).toEqual(EVERY_MEMBER);
      // Each share is a whole number of the clock's ticks, so four decimals tell them apart.
      return scope.taskTimes().map((time) => time.toFixed(4));
    };
    const idle = await taskTimesOf(() => undefined);
    expect(await taskTimesOf(() => workOn(clock))).toEqual(idle);
  });

  it("moves to a new task at each check once its timer is spent", async () => {
    const events: string[] = [];
    const rows = clientRows({ onRender: () => events.push("render") });
    mountClient([rows.places.input], 0);
    // React drew the input once to mount it.
    events.length = 0;
    // Every look at the clock finds the timer spent.
    let clock = 0;
    const scope = {
      ...scopeOver(undefined, () => (clock += 6)),
      later: (task: () => void) => {
        events.push("task");
        setTimeout(task, 0);
      },
    };
    const input = verifiedRecords().filter((record) => record.capability === "controls.TextInput");
    const client = reader({ scope, records: input });
    await client.read();

    expect(client.map.controls?.TextInput).toBe(rows.TextInput);
    // Before the index, the check of React, the search, the listing, the judging and the
    // candidate's render; then before the resolving and before the confirmation.
    expect(events).toEqual([...Array(6).fill("task"), "render", "task", "task", "render"]);
  });

  it("indexes a record once when the walk reaches it again", async () => {
    const clock = { at: 0, advance: 0.0005 };
    mountClient(clientRows().all);
    const tree = plainTree(clock);
    const whole = await reader({ scope: notingScope(clock) }).read();

    // The client renders between two tasks of the read: the last record of the walk now leads
    // back to one it went below long before.
    const noting = notingScope(clock);
    const scope = {
      ...noting,
      later: (task: () => void) => {
        tree.last.sibling = tree.first;
        noting.later(task);
      },
    };
    const client = reader({ scope });
    const report = await client.read();
    expect(report.records).toBe(whole.records);
    expect(found(client)).toEqual(EVERY_MEMBER);
  });

  it("writes nothing, leaves no global, listener, timer or element", async () => {
    const rows = clientRows();
    mountClient(rows.all);
    const globals = Object.getOwnPropertyNames(globalThis).sort();
    const nodes = document.querySelectorAll("*").length;
    const listen = vi.spyOn(EventTarget.prototype, "addEventListener");
    const timer = vi.spyOn(globalThis, "setTimeout");
    const repeating = vi.spyOn(globalThis, "setInterval");
    const scope = scopeOver();
    const prototypes = [rows.ToggleRow, Shell].map((type) =>
      Object.getOwnPropertyNames(type.prototype).join(),
    );
    const functions = [rows.SliderRow, rows.PickerRow, rows.RichText, FocusTarget].map((fn) =>
      Object.getOwnPropertyNames(fn).join(),
    );
    // The object that holds React's dispatcher slot, and what each slot holds by identity.
    const internals = Object.entries(React).find(([name]) => name.startsWith("__"))?.[1] as Record<
      string,
      unknown
    >;
    const slots = Object.entries(internals).filter(([, held]) => typeof held === "object");

    const client = reader({ scope });
    await client.read();
    await client.read();

    expect(found(client)).toEqual(EVERY_MEMBER);
    expect(Object.getOwnPropertyNames(globalThis).sort()).toEqual(globals);
    expect(document.querySelectorAll("*").length).toBe(nodes);
    expect(listen).not.toHaveBeenCalled();
    // Each timer is one of the scheduler it was given, and none is left once the read answers.
    expect(timer).toHaveBeenCalledTimes(scope.scheduled());
    expect(scope.outstanding()).toBe(0);
    expect(repeating).not.toHaveBeenCalled();
    expect(
      [rows.ToggleRow, Shell].map((type) => Object.getOwnPropertyNames(type.prototype).join()),
    ).toEqual(prototypes);
    expect(
      [rows.SliderRow, rows.PickerRow, rows.RichText, FocusTarget].map((fn) =>
        Object.getOwnPropertyNames(fn).join(),
      ),
    ).toEqual(functions);
    for (const [name, held] of slots) expect(internals[name]).toBe(held);
    for (const spy of [listen, timer, repeating]) spy.mockRestore();
  });

  it("reports counts and kinds, never a name or a text of the tree", async () => {
    const rows = clientRows();
    mountClient([...rows.all, ...lookalikes().all]);
    const client = reader();
    const text = JSON.stringify(await client.read());
    for (const name of ["QuickToggle", "BrightnessRow", "OwnSlider", "notes", "press", "group"])
      expect(text).not.toContain(name);
  });
});
