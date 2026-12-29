import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { clientBuildOf, clientIdentityOf } from "../src/build";
import {
  RECORDED_CODES,
  buttonCodesFrom,
  codesOn,
  codesTied,
  contradicts,
  describedCodesOf,
} from "../src/button-codes";
import type { ConfirmationContext, ReliedMember } from "../src/confirm";
import type { CriteriaRecord, Criterion } from "../src/criteria";
import { type Candidate, elementsIn, outputCarries } from "../src/criteria-evaluation";
import { type CustomCriterionKeys, validateCriteriaRecord } from "../src/criteria-validation";
import { EVALUATION_VERSION, fingerprintAt, fingerprintOf } from "../src/fingerprint";
import { kindOf } from "../src/inspect";
import { MEMBER_RECORDS, RELIED_PROPS } from "../src/members";
import { type MountedIndex, dataProvidedAbove, indexTimed, indexMounted } from "../src/mounted";
import { settleRecord, settling } from "../src/resolve";
import { contextScope } from "../src/scope";
import { dispatcherSlotOf, simulateRender } from "../src/simulate";
import { hookStates, recordOf, rootContainersOf, startWalk, walk, walkOn } from "../src/tree";
import { type Work, perform, timerFrom } from "../src/work";
import { BUILD, FocusTarget, USER_AGENT, mountClient, quickAccessPanel, workOn } from "./stand-in";

const h = React.createElement;
const now = () => performance.now();

const group = (name: string, ...criteria: Criterion[]) => ({
  name,
  criteria,
  verified: [{ build: BUILD }],
});

const record = (
  fields: Partial<CriteriaRecord> & Pick<CriteriaRecord, "groups">,
): CriteriaRecord => ({
  capability: "thing",
  target: "value",
  required: fields.groups.length,
  confirm: { by: "kind-and-place" },
  verified: [{ build: BUILD }],
  ...fields,
});

// The record as one just verified: with the fingerprint it reads now.
const verifiedNow = (read: CriteriaRecord, relied?: readonly ReliedMember[]): CriteriaRecord => ({
  ...read,
  fingerprint: fingerprintOf(read, relied),
});

// What the rules say of a record whose fingerprint is its own.
const problemsOf = (read: CriteriaRecord, keys?: CustomCriterionKeys) =>
  validateCriteriaRecord(verifiedNow(read), keys);

const candidate = (value: unknown): Candidate => ({ value, kind: kindOf(value) });

// A context over the mounted document, with the test environment's React.
function contextOver(extra: Partial<ConfirmationContext> = {}): ConfirmationContext {
  const roots = rootContainersOf(document).map((root) => root.record);
  const index = indexMounted(roots, 10_000);
  const slot = dispatcherSlotOf(React).slot;
  return {
    valueOf: () => undefined,
    render: (component, props) => {
      const result = simulateRender(component, props, { now, renderLimit: 5, slot });
      return result.ok ? { ok: true, output: result.output } : { ok: false };
    },
    makeElement: () => h("span"),
    classOf: () => "shared",
    hookStates,
    mounted: () => index,
    members: [],
    mainRoots: roots,
    treeWalkLimit: 10_000,
    ...extra,
  };
}

const settle = (read: CriteriaRecord, pool: unknown[], ctx = contextOver()) =>
  settleRecord(read, pool.map(candidate), ctx, { now, describe: true });

// The judgings (j) and the times the timer acts (l) while 600 candidates that no criterion accepts
// are settled, on a caller's timer that began at `started` or on one that starts with the call.
async function traceOf(now: () => number, started?: number): Promise<string> {
  const trace: string[] = [];
  const judge = () => {
    trace.push("j");
    return false;
  };
  const timer = timerFrom({ now, limit: 8, next: async () => void trace.push("l") }, started);
  const refused = record({ groups: [group("client", { is: "custom", name: "tied" })] });
  const pool = Array.from({ length: 600 }, () => candidate(() => null));
  await perform(settling(refused, pool, contextOver({ judge }), { describe: false }), timer);
  return trace.join("");
}

function chain(count: number): Record<string, unknown> {
  const root: Record<string, unknown> = { child: null, sibling: null, return: null };
  let current = root;
  for (let i = 1; i < count; i++) {
    const next = { child: null, sibling: null, return: current };
    current.child = next;
    current = next;
  }
  return root;
}

describe("the engine", () => {
  it("refuses records that break the rules", () => {
    const base = record({ groups: [group("g", { is: "kind", oneOf: ["function"] })] });
    const forbidden = [
      { is: "kind", oneOf: ["function"], moduleNumber: 70240 },
      { is: "parameters", functionName: "render" },
      { is: "own-properties", className: "tab_1a2b" },
      { is: "render", props: {}, expect: {}, source: "function(){}" },
      { is: "no-such-criterion" },
    ] as unknown as Criterion[];
    expect(problemsOf(base)).toHaveLength(0);
    for (const criterion of forbidden)
      expect(problemsOf({ ...base, groups: [group("g", criterion)] })).not.toHaveLength(0);
    expect(problemsOf({ ...base, groups: [] })).not.toHaveLength(0);
    expect(problemsOf({ ...base, required: 2 })).not.toHaveLength(0);
    const named = record({ groups: [group("g", { is: "members", functions: ["createElement"] })] });
    expect(problemsOf(named)).not.toHaveLength(0);
    expect(problemsOf({ ...named, library: true })).toHaveLength(0);
    const held = { ...base, groups: [], required: 0, withheld: "not read yet" };
    expect(validateCriteriaRecord(held)).toHaveLength(0);
    expect(validateCriteriaRecord({ ...held, withheld: " " })).not.toHaveLength(0);
    const twoEssential = record({
      required: 1,
      groups: [
        { ...group("kind", { is: "kind", oneOf: ["function"] }), essential: true },
        { ...group("arity", { is: "parameters", count: 1 }), essential: true },
      ],
    });
    expect(problemsOf(twoEssential)).toEqual([expect.stringContaining("essential")]);
  });

  it("takes a custom criterion only with the keys its caller names for it", () => {
    const tied = record({ groups: [group("client", { is: "custom", name: "tied", by: "scope" })] });
    expect(problemsOf(tied)).toEqual([expect.stringContaining("unknown criterion")]);
    expect(problemsOf(tied, { tied: ["by"] })).toHaveLength(0);
    expect(problemsOf(tied, { tied: [] })).toEqual([
      expect.stringContaining("carries a key the rules forbid: by"),
    ]);
  });

  it("refuses a record edited since it was verified", () => {
    const table: ReliedMember[] = [
      { path: "thing", props: { label: "text", onChange: "function" } },
    ];
    const shape = group(
      "shape",
      { is: "kind", oneOf: ["function"] },
      { is: "parameters", count: 1 },
    );
    const place = group("place", { is: "mounted", min: 2 });
    const searched = record({
      target: "mounted-type",
      groups: [shape, place],
      required: 1,
      confirm: { by: "relied-props", member: "thing" },
    });
    const verified = verifiedNow(searched, table);
    const edits: [Partial<CriteriaRecord>, readonly ReliedMember[]][] = [
      [{ groups: [group("shape", { is: "kind", oneOf: ["class"] }), place] }, table],
      [{ groups: [{ ...shape, essential: true }, place] }, table],
      [{ groups: [place, shape] }, table],
      [{ required: 2 }, table],
      [{ target: "mounted" }, table],
      [{ innermost: true }, table],
      [{ renders: 4 }, table],
      [{ confirm: { by: "relied-props", member: "thing", samples: { label: "a" } } }, table],
      [{ confirm: { by: "mounted" } }, table],
      [{}, [{ path: "thing", props: { label: "text", onChange: "function", icon: "node" } }]],
      [{}, [{ path: "thing", props: { label: "node", onChange: "function" } }]],
      [{}, []],
    ];

    expect(validateCriteriaRecord(verified, {}, table)).toEqual([]);
    for (const [edit, relied] of edits)
      expect(validateCriteriaRecord({ ...verified, ...edit }, {}, relied)).toEqual([
        expect.stringContaining("changed since it was verified"),
      ]);
    expect(validateCriteriaRecord(searched, {}, table)).toEqual([
      expect.stringContaining("carries no fingerprint"),
    ]);
  });

  it("takes a record whose names, reasons and verified builds alone changed", () => {
    const table: ReliedMember[] = [{ path: "thing", props: { label: "text" } }];
    const searched = record({
      target: "mounted-type",
      groups: [group("shape", { is: "kind", oneOf: ["function"] })],
      confirm: { by: "relied-props", member: "thing" },
    });
    const verified = verifiedNow(searched, table);
    const renamed: CriteriaRecord = {
      fingerprint: verified.fingerprint,
      confirm: { member: "other.Thing", by: "relied-props" },
      verified: [{ build: "1" }, { build: "2" }],
      required: 1,
      groups: [{ verified: [], criteria: [{ oneOf: ["function"], is: "kind" }], name: "kind" }],
      target: "mounted-type",
      capability: "other.Thing",
    };
    const moved = [{ props: { label: "text" }, path: "other.Thing" }] as const;

    expect(validateCriteriaRecord(renamed, {}, moved)).toEqual([]);
    expect(fingerprintOf(renamed, moved)).toMatch(/^[0-9a-f]{8}$/);
  });

  it("asks for a new verification once what the evaluation means changes, and not for text", () => {
    const searched = record({ groups: [group("shape", { is: "kind", oneOf: ["function"] })] });
    const raised = fingerprintAt(searched, [], EVALUATION_VERSION + 1);

    expect(raised).not.toBe(fingerprintOf(searched));
    expect(validateCriteriaRecord({ ...searched, fingerprint: raised })).toEqual([
      expect.stringContaining("changed since it was verified"),
    ]);
    expect(fingerprintOf({ ...searched, withheld: "one reason" })).toBe(
      fingerprintOf({ ...searched, withheld: "another" }),
    );
  });

  it("holds its own records as they were verified, with the props each is confirmed by", () => {
    for (const real of MEMBER_RECORDS)
      expect(validateCriteriaRecord(real, {}, RELIED_PROPS), real.capability).toEqual([]);
    const toggle = MEMBER_RECORDS.find((held) => held.capability === "controls.ToggleRow");
    const fewer = RELIED_PROPS.map((row) =>
      row.path === "controls.ToggleRow" ? { ...row, props: { checked: "boolean" as const } } : row,
    );
    expect(validateCriteriaRecord(toggle as CriteriaRecord, {}, fewer)).toEqual([
      expect.stringContaining("changed since it was verified"),
    ]);
  });

  it("confirms the focus target by no prop its row names, and names calls of functions alone", () => {
    const target = MEMBER_RECORDS.find((held) => held.capability === "focus.FocusTarget");
    expect(validateCriteriaRecord(target as CriteriaRecord, {}, [])).toEqual([]);
    for (const row of RELIED_PROPS.filter((one) => "calls" in one)) {
      const props: Record<string, string> = row.props;
      expect(Object.keys(row.calls).map((name) => props[name])).toEqual(
        Object.keys(row.calls).map(() => "function"),
      );
    }
  });

  it("finds exactly one candidate and refuses zero or several", async () => {
    const one = record({
      groups: [group("shape", { is: "kind", oneOf: ["function"] }, { is: "parameters", count: 2 })],
    });
    const two = (_a: unknown, _b: unknown) => null;
    const other = (_a: unknown, _b: unknown) => undefined;
    expect((await settle(one, [() => null, "text", {}])).outcome).toMatchObject({
      state: "unavailable",
      reason: "not-found",
      count: 0,
    });
    const found = await settle(one, [() => null, two, two]);
    expect(found.outcome).toMatchObject({ state: "found", candidate: { value: two } });
    expect((await settle(one, [two, other])).outcome).toMatchObject({
      reason: "several-candidates",
      count: 2,
    });
  });

  it("finds degraded on the required groups alone, unless an essential one fails", async () => {
    const groups = [
      group("kind", { is: "kind", oneOf: ["function"] }),
      group("arity", { is: "parameters", count: 1 }),
    ];
    const loose = record({ groups, required: 1 });
    const none = () => null;
    expect((await settle(loose, [none])).outcome).toMatchObject({
      state: "degraded",
      failedGroups: ["arity"],
    });
    const strict = record({
      groups: [groups[0]!, { ...groups[1]!, essential: true }],
      required: 1,
    });
    expect((await settle(strict, [none])).outcome).toMatchObject({ reason: "not-found" });
    // One passing every group beside one passing the required number is two matches.
    expect((await settle(loose, [none, (_p: unknown) => null])).outcome).toMatchObject({
      reason: "several-candidates",
      count: 2,
    });
  });

  it("hands nothing out unconfirmed or from a record never verified", async () => {
    const Drops = (props: { title?: string }) => h("div", null, props.title ? "fixed" : null);
    const Keeps = (props: { title?: string }) => h("div", null, props.title);
    const shown = record({
      groups: [group("kind", { is: "kind", oneOf: ["function"] })],
      confirm: { by: "render", props: { title: "$text" }, expect: { carries: ["$text"] } },
    });
    expect(await settle(shown, [Drops])).toMatchObject({
      outcome: { reason: "confirmation-failed", detail: "render" },
      confirmation: { ok: false },
    });
    expect((await settle(shown, [Keeps])).outcome).toMatchObject({ state: "found" });
    const never = await settle({ ...shown, verified: [] }, [Keeps]);
    expect(never).toMatchObject({ outcome: { reason: "unverified" }, confirmation: { ok: true } });
  });

  it("asks the caller for what only the caller knows", async () => {
    const mine = (_props: unknown) => null;
    const theirs = (_props: unknown) => null;
    const tied = record({
      groups: [
        { ...group("client", { is: "custom", name: "tied" }), essential: true },
        group("kind", { is: "kind", oneOf: ["function"] }),
      ],
    });
    const judge = (_criterion: unknown, read: Candidate) => read.value === mine;
    const found = await settle(tied, [mine, theirs], contextOver({ judge }));
    expect(found.outcome).toMatchObject({ state: "found", candidate: { value: mine } });
    // With no caller to answer, nothing passes.
    expect((await settle(tied, [mine, theirs])).outcome).toMatchObject({ reason: "not-found" });
    const confirmed = { ...tied, confirm: { by: "custom", name: "seen" } } as CriteriaRecord;
    expect((await settle(confirmed, [mine], contextOver({ judge }))).outcome).toMatchObject({
      reason: "confirmation-failed",
      detail: "seen",
    });
    const confirm = () => ({ ok: true, name: "seen", notes: ["seen by the caller"] });
    expect(await settle(confirmed, [mine], contextOver({ judge, confirm }))).toMatchObject({
      outcome: { state: "found" },
      notes: ["seen by the caller"],
    });
  });

  it("walks records to a bound, past a parent's other record and around what it may not enter", () => {
    const root = chain(12_000);
    let visited = 0;
    expect(walk(root, () => void visited++, 10_000)).toBe(10_000);
    expect(visited).toBe(10_000);

    const node = (name: string) =>
      ({ name, child: null, sibling: null, return: null }) as Record<string, unknown>;
    const [top, a, b, aChild, aPair] = ["top", "a", "b", "a-child", "a-pair"].map(node) as [
      Record<string, unknown>,
      Record<string, unknown>,
      Record<string, unknown>,
      Record<string, unknown>,
      Record<string, unknown>,
    ];
    Object.assign(top, { child: a });
    Object.assign(a, { return: top, sibling: b, child: aChild, alternate: aPair });
    Object.assign(aPair, { return: top, sibling: null, alternate: a });
    Object.assign(aChild, { return: aPair });
    Object.assign(b, { return: top });
    const names: unknown[] = [];
    const visit = (r: unknown) => void names.push((r as { name: string }).name);
    walk(top, visit, 100);
    expect(names).toEqual(["top", "a", "a-child", "b"]);
    names.length = 0;
    walk(top, visit, 100, (r) => r !== a);
    expect(names).toEqual(["top", "a", "b"]);

    // Two records at a time, the walk that goes on across calls takes the same way.
    const inTwos = (enters: (record: unknown) => boolean) => {
      names.length = 0;
      const seen = (record: unknown) => {
        visit(record);
        return enters(record);
      };
      const walking = startWalk(top);
      while (walking?.next) walkOn(walking, 2, seen);
      return [...names];
    };
    expect(inTwos(() => true)).toEqual(["top", "a", "a-child", "b"]);
    expect(inTwos((r) => r !== a)).toEqual(["top", "a", "b"]);
  });

  it("indexes the mounted records by type and reads a node's record", () => {
    const mounted = mountClient(h("section", { id: "sample" }), 5);
    const roots = rootContainersOf(document).map((root) => root.record);
    const index = indexMounted(roots, 10_000);
    expect(index.recordsOf(FocusTarget)).toHaveLength(5);
    expect(index.types).toContain(FocusTarget);
    const section = mounted.container.querySelector("#sample") as Element;
    expect((recordOf(section) as { stateNode?: unknown }).stateNode).toBe(section);
    expect(index.documentOf(recordOf(section))).toBe(document);
    expect(indexMounted(roots, 3).records).toHaveLength(3);
  });

  it("builds the same index whatever its timer says", async () => {
    const panel = quickAccessPanel();
    mountClient(panel.draw(), 100);
    const roots = rootContainersOf(document).map((root) => root.record);
    const whole = indexMounted(roots, 10_000);
    // Every look at the clock finds the timer spent, so it acts at every check.
    let clock = 0;
    let acted = 0;
    const timer = timerFrom({
      now: () => (clock += 10),
      limit: 8,
      next: async () => void acted++,
    });
    const timed = await indexTimed(roots, 10_000, () => true, timer);
    const same = (ours: readonly unknown[], theirs: readonly unknown[]) =>
      ours.length === theirs.length && ours.every((item, at) => item === theirs[at]);
    const documents = (index: MountedIndex) => index.records.map(index.documentOf);

    expect(acted).toBe(Math.ceil(whole.records.length / 250));
    expect(same(timed.records, whole.records)).toBe(true);
    expect(same(timed.types, whole.types)).toBe(true);
    expect(same(documents(timed), documents(whole))).toBe(true);
    expect(documents(timed)).toContain(panel.panelDocument);

    // The bound counts across the roots: it ends this walk three records into a second tree.
    mountClient(null, 5);
    const both = rootContainersOf(document).map((root) => root.record);
    const bound = whole.records.length + 3;
    const bounded = await indexTimed(both, bound, () => true, timer);
    expect(same(bounded.records, indexMounted(both, bound).records)).toBe(true);
  });

  it("moves to a new task at its first check on a caller's timer already spent", async () => {
    const still = () => 100;
    expect(await traceOf(still, 94)).toMatch(/^lj{600}$/);
    expect(await traceOf(still)).toMatch(/^j{600}$/);
  });

  it("checks its timer between the candidates it judges", async () => {
    // Every look at the clock is past the limit, so the timer acts at every check.
    let clock = 0;
    expect(await traceOf(() => (clock += 10))).toMatch(/^(lj{50}){12}l$/);
  });

  it("counts nothing its caller does after the call", async () => {
    mountClient(null, 30);
    mountClient(null, 5);
    const roots = rootContainersOf(document).map((root) => root.record);
    const records = indexMounted(roots, 10_000).records.length;
    const clock = { at: 0, advance: 0 };
    const onClock = () => clock.at;
    let acted = 0;
    let visited = 0;
    const timer = timerFrom({ now: onClock, limit: 8, next: async () => void acted++ });
    const indexed = indexTimed(roots, 10_000, () => ++visited > 0, timer);
    // Both root containers are indexed before the caller goes on with its task.
    expect(visited).toBe(records);
    workOn(clock);
    expect((await indexed).records).toHaveLength(records);
    expect(acted).toBe(0);

    const traced = traceOf(onClock);
    workOn(clock);
    expect(await traced).toMatch(/^j{600}$/);
  });

  it("resets its timer in each new task", async () => {
    let clock = 0;
    let acted = 0;
    // The task the read goes on in has more of its own queued.
    const next = () =>
      new Promise<void>((resolve) => {
        acted++;
        setTimeout(() => {
          resolve();
          queueMicrotask(() => {
            clock += 20;
          });
        }, 0);
      });
    const work = function* (): Work<number> {
      yield "fresh";
      yield "check";
      return clock;
    };
    const timer = timerFrom({ now: () => clock, limit: 8, next });
    expect(await perform(work(), timer)).toBe(0);
    expect(acted).toBe(1);
  });

  it("counts how close a mounted type came, checking the clock as it counts", async () => {
    const often = record({
      target: "mounted-type",
      groups: [group("place", { is: "mounted", min: 40 })],
    });
    const pool = Array.from({ length: 600 }, () => ({ ...candidate(() => null), records: [] }));
    let clock = 0;
    let acted = 0;
    const timer = timerFrom({
      now: () => (clock += 10),
      limit: 8,
      next: async () => void acted++,
    });
    const settled = await perform(settling(often, pool, contextOver(), { describe: false }), timer);
    expect(settled.outcome).toMatchObject({ reason: "not-found", detail: "0 of the 40 asked" });
    // Twelve checks while the candidates are judged, one at the resolving, twelve while they are
    // counted.
    expect(acted).toBe(25);
  });

  it("simulates function, memo, forward-ref and class components and restores the slot", () => {
    const slot = dispatcherSlotOf(React).slot;
    expect(slot).not.toBeNull();
    const Theme = React.createContext("default-theme");
    let effects = 0;
    const Hooked = (props: { label: string }) => {
      const [count] = React.useState(() => 3);
      const theme = React.useContext(Theme);
      const memo = React.useMemo(() => count * 2, [count]);
      React.useEffect(() => void effects++, []);
      React.useLayoutEffect(() => void effects++, []);
      return h("p", { "data-theme": theme }, `${props.label}-${memo}`);
    };
    const Forwarded = React.forwardRef((props: { label: string }, ref) =>
      h("span", { ref }, props.label),
    );
    class Classy extends React.Component<{ label: string }> {
      render() {
        return h("b", null, this.props.label);
      }
    }
    const deps = { now: () => 0, renderLimit: 5, slot };
    const holder = (slot as { holder: Record<string, unknown>; key: string }).holder;
    const key = (slot as { key: string }).key;
    const before = holder[key];
    for (const component of [Hooked, React.memo(Hooked), Forwarded, Classy])
      expect(simulateRender(component, { label: "x" }, deps)).toMatchObject({
        ok: true,
        restored: true,
      });
    const hooked = simulateRender(Hooked, { label: "x" }, deps);
    expect(hooked.ok && (hooked.output as { props: { children: string } }).props.children).toBe(
      "x-6",
    );
    expect(effects).toBe(0);
    const placed = simulateRender(
      Hooked,
      { label: "x" },
      { ...deps, provided: () => ({ value: "dark" }) },
    );
    expect(
      placed.ok && (placed.output as { props: Record<string, unknown> }).props["data-theme"],
    ).toBe("dark");
    const throwing = () => {
      throw new Error("no");
    };
    expect(simulateRender(throwing, {}, deps)).toMatchObject({ ok: false, restored: true });
    const looping = () => {
      for (;;) React.useState(0);
    };
    const start = now();
    expect(simulateRender(looping, {}, { ...deps, now })).toMatchObject({
      ok: false,
      overran: true,
    });
    expect(now() - start).toBeLessThan(500);
    expect(holder[key]).toBe(before);
    expect(simulateRender(Hooked, { label: "x" }, { ...deps, slot: null }).ok).toBe(false);
  });

  it("reads a context from the provider above a record only when it gives data", () => {
    const context = {};
    const outer = { type: context, memoizedProps: { value: { wide: true } } };
    const reader = { return: outer, type: context, memoizedProps: { children: () => null } };
    expect(dataProvidedAbove({ return: reader }, context)).toEqual({ value: { wide: true } });
    const live = { type: context, memoizedProps: { value: { store: new Map() } } };
    expect(dataProvidedAbove({ return: live }, context)).toBeNull();
    expect(dataProvidedAbove({ return: outer }, {})).toBeNull();
  });

  it("ends at its bounds over props that lead back to themselves", () => {
    const loop: unknown[] = [];
    for (let i = 0; i < 8; i++) loop.push(loop);
    const marked = h("i");
    loop.push(marked);
    const output = h("div", { loop }, h("span", { again: loop }));
    const started = now();
    expect(elementsIn(output)).toContain(marked);
    expect(outputCarries(output, marked)).toBe(true);
    expect(outputCarries(output, h("b"))).toBe(false);
    expect(now() - started).toBeLessThan(200);
  });

  it("takes the build and the device from the system's details when the user agent names none", () => {
    const unnamed = "Mozilla/5.0 (X11; Linux x86_64; Valve Steam Client/default/0) Chrome/126.0";
    const deck = { steamVersion: 1797911173, osVariantId: "steamdeck" };
    expect(clientIdentityOf(USER_AGENT, { steamVersion: 1, osVariantId: "" })).toEqual({
      build: BUILD,
      from: "user-agent",
      deck: true,
    });
    expect(clientIdentityOf(unnamed, deck)).toEqual({
      build: "1797911173",
      from: "system",
      deck: true,
    });
    expect(clientIdentityOf(unnamed, { steamVersion: 1797451042, osVariantId: "" })).toEqual({
      build: "1797451042",
      from: "system",
      deck: false,
    });
    for (const system of [undefined, { steamVersion: 0 }, { steamVersion: 1.5 }, {}])
      expect(clientIdentityOf(unnamed, system)).toEqual({
        build: null,
        from: "none",
        deck: false,
      });
  });

  it("knows a Deck by a user agent that says its channel too", () => {
    const beta = USER_AGENT.replace("[Steam Deck]", "[Steam Deck Beta]");
    expect(beta).not.toBe(USER_AGENT);
    expect(clientIdentityOf(beta)).toEqual({ build: BUILD, from: "user-agent", deck: true });
  });

  it("asks the client for the system's details once, and only when the user agent names no build", async () => {
    const asked = vi.fn(async () => ({ nSteamVersion: 1797911173, sOSVariantId: "steamdeck" }));
    vi.stubGlobal("SteamClient", { System: { GetSystemInfo: asked } });
    try {
      const unnamed = "Mozilla/5.0 (X11; Linux x86_64; Valve Steam Client/default/0) Chrome/126.0";
      expect(contextScope({ userAgent: USER_AGENT }).system).toBeUndefined();
      const scope = contextScope({ userAgent: unnamed });
      expect(scope.system?.()).toBeUndefined();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(scope.system?.()).toEqual({ steamVersion: 1797911173, osVariantId: "steamdeck" });
      expect(contextScope({ userAgent: unnamed }).system?.()).toEqual(scope.system?.());
      expect(asked).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reads the client build from the user agent and the codes an enumeration holds", () => {
    expect(clientBuildOf(USER_AGENT)).toBe(BUILD);
    expect(clientBuildOf(USER_AGENT.replace(BUILD, "0"))).toBeNull();
    expect(clientBuildOf("Mozilla/5.0 Chrome/126.0")).toBeNull();
    const enumeration: Record<string, unknown> = {};
    ["INVALID", "OK", "CANCEL"].forEach((name, code) => {
      enumeration[code] = name;
      enumeration[name] = code;
    });
    expect(buttonCodesFrom(enumeration)).toEqual({ OK: 1, CANCEL: 2 });
    expect(buttonCodesFrom({})).toBeUndefined();
    expect(RECORDED_CODES.START).toBe(14);
  });

  it("hands out a button code only when the enumeration holds it both ways", () => {
    const whole = { 1: "OK", OK: 1, 2: "CANCEL", CANCEL: 2 };
    expect(buttonCodesFrom(whole)).toEqual({ OK: 1, CANCEL: 2 });
    // Another name under the code, another code under the name, and each way alone.
    expect(buttonCodesFrom({ ...whole, 1: "ACCEPT" })).toEqual({ CANCEL: 2 });
    expect(buttonCodesFrom({ ...whole, OK: 3 })).toEqual({ CANCEL: 2 });
    expect(buttonCodesFrom({ 1: "OK", 2: "CANCEL" })).toBeUndefined();
    expect(buttonCodesFrom({ OK: 1, CANCEL: 2 })).toBeUndefined();
    // A getter is never run, and what a prototype holds is not the enumeration's.
    const computed = Object.defineProperty({ 1: "OK" }, "OK", { get: () => 1 });
    expect(buttonCodesFrom(computed)).toBeUndefined();
    expect(buttonCodesFrom(Object.create(whole))).toBeUndefined();
  });

  it("ties a control to the one code its description stands under", () => {
    const target = (props: object, map: unknown) => ({
      memoizedProps: props,
      child: { memoizedProps: { value: { m_Properties: { actionDescriptionMap: map } } } },
    });
    const props = { onOKActionDescription: "Play", onMenuActionDescription: "Menu" };
    expect(describedCodesOf(target(props, { 1: "Play", 14: "Menu" }))).toEqual([
      ["OK", 1],
      ["START", 14],
    ]);
    const alike = { onOKActionDescription: "Open", onOptionsActionDescription: "Open" };
    expect(describedCodesOf(target(alike, { 1: "Open", 4: "Open" }))).toEqual([]);
    expect(describedCodesOf(target(props, { 1: "Other" }))).toEqual([]);
    for (const odd of [undefined, null, {}, target(props, null), { memoizedProps: props }])
      expect(describedCodesOf(odd)).toEqual([]);
  });

  it("sorts every code as confirmed or not, never both", () => {
    const some = codesTied(new Set(["OK", "CANCEL"]));
    expect(some.confirmed).toEqual({ OK: 1, CANCEL: 2 });
    expect(some.unconfirmed).toMatchObject({ SECONDARY: 3, DIR_UP: 9, START: 14 });
    expect({ ...some.confirmed, ...some.unconfirmed }).toEqual(RECORDED_CODES);
    expect(some.unconfirmed).not.toHaveProperty("CANCEL");
    expect(codesTied(new Set()).confirmed).toEqual({});
    expect(codesOn({ build: "1", unconfirmed: ["SELECT"] }).unconfirmed).toEqual({ SELECT: 13 });
    expect(codesOn({ build: "1" }).unconfirmed).toEqual({});
    expect(
      contradicts([
        ["OK", 1],
        ["CANCEL", 13],
      ]),
    ).toBe(true);
  });
});
