import * as React from "react";
import { createPortal } from "react-dom";
import { expect, it } from "vitest";
import { committedRoot, panelChain, wideStateOf } from "../src/quick-access";
import { contextsAbove } from "../src/quick-access-tabs";
import { committedLine, hookStates, recordOf } from "../src/tree";
import { mountClient, quickAccessPanel } from "./stand-in";

const LEVELS = 8;
const CHANGES = 1_500;

function seededDraws(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0;
    return (state >>> 8) % below;
  };
}

function levels() {
  const held = Array.from({ length: LEVELS }, () => 0);
  const setters: ((value: number) => void)[] = [];
  const Level = ({ at, children }: { at: number; children?: React.ReactNode }) => {
    const [value, set] = React.useState(0);
    setters[at] = set;
    return React.createElement("div", { id: `level-${at}`, title: String(value) }, children);
  };
  let tree: React.ReactNode = null;
  for (let at = LEVELS - 1; at >= 0; at--) {
    const level: React.ReactNode = React.createElement(Level, { at, key: "level" }, tree);
    const beside = React.createElement("i", { key: "beside" });
    tree = at === LEVELS / 2 ? createPortal([beside, level], document.body) : [beside, level];
  }
  const change = (at: number, value: number) => {
    held[at] = value;
    React.act(() => setters[at]?.(value));
  };
  return { tree, held, change };
}

it("gives the committed records above a node, whatever renders and from either of its pair", () => {
  const { tree, held, change } = levels();
  const mounted = mountClient(React.createElement("main", null, tree));
  const innermost = document.getElementById(`level-${LEVELS - 1}`) as Element;
  const starts = [recordOf(innermost) as { alternate?: unknown }];
  const draw = seededDraws(7);
  for (let turn = 1; turn <= CHANGES; turn++) {
    if (draw(20) === 0) mounted.render(React.createElement("main", { title: turn }, tree));
    else change(draw(LEVELS), turn);
    const [start] = starts;
    for (const from of [start, start?.alternate ?? start]) {
      const states = committedLine(from)
        .map((record) => hookStates(record)[0])
        .filter((state) => typeof state === "number");
      expect(states).toEqual([...held].reverse());
    }
  }
  mounted.render(React.createElement("main"));
  expect(committedLine(starts[0])).toEqual([]);
});

it("reads the panel's wide state after every change", () => {
  const panel = quickAccessPanel();
  const drawPanel = (generation: number) =>
    panel.drawContained({ selected: 5, mounted: [5], generation });
  const mounted = mountClient(drawPanel(0));
  const tabs = panel.panelDocument.querySelector(".tabs") as Element;
  const root = (recordOf(tabs) as { return?: unknown }).return;
  const draw = seededDraws(3);
  for (let turn = 1; turn <= CHANGES; turn++) {
    const isWide = draw(2) === 0;
    React.act(() => (isWide ? panel.menus.show() : panel.menus.hide()));
    if (draw(3) === 0) mounted.render(drawPanel(turn));
    expect(wideStateOf(root)).toMatchObject({ wide: isWide });
    expect(panelChain(root, 0)).toMatchObject({ rootProps: { expanded: isWide } });
    expect(committedRoot(root)).not.toBeNull();
  }
});

it("gives what the contexts above an element hold after every change", () => {
  const contexts = Array.from({ length: LEVELS }, () => React.createContext({ turn: 0 }));
  const setters: ((value: { turn: number }) => void)[] = [];
  const held = contexts.map(() => ({ turn: 0 }));
  const Provided = ({ at, children }: { at: number; children?: React.ReactNode }) => {
    const [value, set] = React.useState(held[at] as { turn: number });
    setters[at] = set;
    const { Provider } = contexts[at] as React.Context<{ turn: number }>;
    return React.createElement(Provider, { value }, children);
  };
  const tree = contexts.reduceRight<React.ReactNode>(
    (inner, _, at) => React.createElement(Provided, { at }, inner),
    React.createElement("b", { id: "inner" }),
  );
  mountClient(React.createElement("main", null, tree));
  const inner = document.getElementById("inner") as Element;
  const draw = seededDraws(5);
  for (let turn = 1; turn <= CHANGES; turn++) {
    const at = draw(LEVELS);
    held[at] = { turn };
    React.act(() => setters[at]?.({ turn }));
    const given = new Map(contextsAbove(inner).map(({ context, value }) => [context, value]));
    expect(contexts.map((context) => given.get(context))).toEqual(held);
  }
});
