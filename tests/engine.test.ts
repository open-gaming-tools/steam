import * as React from "react";
import { describe, expect, it } from "vitest";
import { clientBuildOf } from "../src/build";
import { RECORDED_CODES, buttonCodesFrom } from "../src/button-codes";
import type { ConfirmationContext } from "../src/confirm";
import {
  type Candidate,
  type CriteriaRecord,
  type Criterion,
  elementsIn,
  outputCarries,
  validateCriteriaRecord,
} from "../src/criteria";
import { kindOf } from "../src/inspect";
import { MEMBER_RECORDS } from "../src/members";
import { dataProvidedAbove, indexMounted } from "../src/mounted";
import { settleRecord } from "../src/resolve";
import { dispatcherSlotOf, simulateRender } from "../src/simulate";
import { hookStates, recordOf, rootContainersOf, walk } from "../src/tree";
import { BUILD, FocusTarget, USER_AGENT, mountClient } from "./stand-in";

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

const candidate = (value: unknown): Candidate => ({ value, kind: kindOf(value) });

// A context over the mounted document, with the test environment's React.
function contextOver(extra: Partial<ConfirmationContext> = {}): ConfirmationContext {
  const roots = rootContainersOf(document).map((root) => root.record);
  const index = indexMounted(roots, 10_000);
  const slot = dispatcherSlotOf(React).slot;
  return {
    valueOf: () => undefined,
    render: (component, props) => {
      const result = simulateRender(component, props, { now, renderMs: 5, slot });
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
  settleRecord(read, pool.map(candidate), ctx, {
    now,
    busyMs: 8,
    later: () => Promise.resolve(),
    describe: true,
  });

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
    for (const criterion of forbidden)
      expect(validateCriteriaRecord({ ...base, groups: [group("g", criterion)] })).not.toHaveLength(
        0,
      );
    expect(validateCriteriaRecord({ ...base, groups: [] })).not.toHaveLength(0);
    expect(validateCriteriaRecord({ ...base, required: 2 })).not.toHaveLength(0);
    const named = record({ groups: [group("g", { is: "members", functions: ["createElement"] })] });
    expect(validateCriteriaRecord(named)).not.toHaveLength(0);
    expect(validateCriteriaRecord({ ...named, library: true })).toHaveLength(0);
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
    expect(validateCriteriaRecord(twoEssential)).toEqual([expect.stringContaining("essential")]);
    for (const real of MEMBER_RECORDS) expect(validateCriteriaRecord(real)).toHaveLength(0);
  });

  it("takes a custom criterion only with the keys its caller names for it", () => {
    const tied = record({ groups: [group("client", { is: "custom", name: "tied", by: "scope" })] });
    expect(validateCriteriaRecord(tied)).toEqual([expect.stringContaining("unknown criterion")]);
    expect(validateCriteriaRecord(tied, { tied: ["by"] })).toHaveLength(0);
    expect(validateCriteriaRecord(tied, { tied: [] })).toEqual([
      expect.stringContaining("carries a key the rules forbid: by"),
    ]);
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
    const deps = { now, renderMs: 5, slot };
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
    expect(simulateRender(looping, {}, deps)).toMatchObject({ ok: false, overran: true });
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
});
