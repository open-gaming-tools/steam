// What the simulated render guarantees about the one thing it writes: React's dispatcher slot is
// given back as found, and a slot it cannot give back is never written.
import * as React from "react";
import { describe, expect, it, onTestFinished } from "vitest";
import { type DispatcherSlot, dispatcherSlotOf, simulateRender } from "../src/simulate";
import { mountClient } from "./stand-in";

const h = React.createElement;
// A clock that stands still, so no render here runs long unless its test moves the clock.
const now = () => 0;

function realSlot(): DispatcherSlot {
  const { slot } = dispatcherSlotOf(React);
  if (slot === null) throw new Error("no dispatcher slot in the test's React");
  return slot;
}

const held = (slot: DispatcherSlot): unknown => (slot.holder as Record<string, unknown>)[slot.key];

const Counted = (props: { label: string }) => {
  const [count] = React.useState(2);
  return h("i", null, `${props.label}${count}`);
};

// A simulated render through a slot of the test's own.
const through = (holder: object, key = "current") =>
  simulateRender(Counted, { label: "x" }, { now, renderLimit: 5, slot: { holder, key } });

const textOf = (result: ReturnType<typeof simulateRender>): unknown =>
  result.ok ? (result.output as { props: { children: unknown } }).props.children : undefined;

describe("the simulated render", () => {
  it("gives the slot back when the component throws or runs long", () => {
    const slot = realSlot();
    const deps = { now, renderLimit: 5, slot };
    const before = held(slot);
    const throwing = () => {
      React.useState(0);
      throw new Error("no");
    };
    const endless = () => {
      for (;;) React.useState(0);
    };

    expect(simulateRender(throwing, {}, deps)).toEqual({
      ok: false,
      restored: true,
      overran: false,
    });
    expect(held(slot)).toBe(before);
    let at = 0;
    const moving = { ...deps, now: () => at++ };
    expect(simulateRender(endless, {}, moving)).toEqual({
      ok: false,
      restored: true,
      overran: true,
    });
    expect(held(slot)).toBe(before);
    // Outside a render React's own hooks refuse to run, as before.
    expect(() => React.useState(0)).toThrow();
  });

  it("never writes a slot that takes no write", () => {
    const frozen = Object.freeze({ current: null });
    let writes = 0;
    const computed = {
      get current() {
        return null;
      },
      set current(_value: unknown) {
        writes++;
      },
    };
    const refused = { ok: false, restored: true, overran: false };

    for (const holder of [frozen, computed, {}]) expect(through(holder)).toEqual(refused);
    expect(writes).toBe(0);
    // A slot the holder does not have is not made.
    const empty = {};
    through(empty, "H");
    expect(Object.keys(empty)).toEqual([]);
  });

  it("finds no slot in a runtime whose internals take no write", () => {
    const useState = (internals: { H: unknown }) => (initial: unknown) =>
      (internals.H as { useState(value: unknown): unknown }).useState(initial);
    const open = { H: null };
    const closed = Object.freeze({ H: null });

    expect(dispatcherSlotOf({ internals: open, useState: useState(open) })).toEqual({
      slot: { holder: open, key: "H" },
      tried: 1,
      restored: true,
    });
    expect(dispatcherSlotOf({ internals: closed, useState: useState(closed) })).toEqual({
      slot: null,
      tried: 0,
      restored: true,
    });
    expect(open.H).toBeNull();
  });

  it("leaves a slot that holds anything but a dispatcher as it is", () => {
    const slot = realSlot();
    const holder = slot.holder as Record<string, unknown>;
    const before = holder[slot.key];
    onTestFinished(() => {
      holder[slot.key] = before;
    });
    // What React's own slot would hold if it came to mean something else.
    for (const other of [{ version: 3 }, "text", 7, undefined, []]) {
      holder[slot.key] = other;
      expect(simulateRender(Counted, { label: "x" }, { now, renderLimit: 5, slot }).ok).toBe(false);
      expect(holder[slot.key]).toBe(other);
    }
  });

  it("gives a render under way its own dispatcher back", () => {
    const slot = realSlot();
    const deps = { now, renderLimit: 5, slot };
    const seen: unknown[] = [];
    // A component that asks for a simulated render while React draws it, then goes on drawing.
    const Drawing = () => {
      const [first] = React.useState("a");
      const during = held(slot);
      seen.push(textOf(simulateRender(Counted, { label: "x" }, deps)), held(slot) === during);
      const [second] = React.useState("b");
      return h("p", { id: "drawing" }, first, second);
    };
    const mounted = mountClient(h(Drawing));

    expect(mounted.container.querySelector("#drawing")?.textContent).toBe("ab");
    expect(seen.slice(0, 2)).toEqual(["x2", true]);
  });

  it("gives an outer simulated render its dispatcher back after an inner one", () => {
    const slot = realSlot();
    const deps = { now, renderLimit: 5, slot };
    const before = held(slot);
    const Outer = () => {
      const inner = textOf(simulateRender(Counted, { label: "in" }, deps));
      const [count] = React.useState(1);
      return h("b", null, `${String(inner)}-out${count}`);
    };

    expect(textOf(simulateRender(Outer, {}, deps))).toBe("in2-out1");
    expect(held(slot)).toBe(before);
  });

  it("runs no effect and no handler of the component", () => {
    const slot = realSlot();
    const ran: string[] = [];
    const Effectful = () => {
      React.useEffect(() => void ran.push("effect"));
      React.useLayoutEffect(() => void ran.push("layout effect"));
      React.useInsertionEffect(() => void ran.push("insertion effect"));
      const ref = React.useRef<HTMLButtonElement>(null);
      React.useImperativeHandle(ref, () => void ran.push("handle") as never);
      return h("button", { ref, onClick: () => ran.push("click") }, "press");
    };
    class Mounting extends React.Component {
      componentDidMount() {
        ran.push("mount");
      }
      componentWillUnmount() {
        ran.push("unmount");
      }
      render() {
        return h("span");
      }
    }
    const deps = { now, renderLimit: 5, slot };

    expect(simulateRender(Effectful, {}, deps).ok).toBe(true);
    expect(simulateRender(Mounting, {}, deps).ok).toBe(true);
    expect(ran).toEqual([]);
  });
});
