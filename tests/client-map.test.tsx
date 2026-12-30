// The map's members as a caller draws them: straight off the map, by the props the reader confirms
// for each, with no cast.
import * as React from "react";
import { describe, expect, it } from "vitest";
import { type ClientUiMap, readerOver } from "../src/client-ui";
import { clientRows, isPluginRoot, mountClient, scopeOver, verifiedRecords } from "./stand-in";

async function readMap(): Promise<ClientUiMap> {
  const client = readerOver({
    react: React,
    scope: scopeOver(),
    records: verifiedRecords(),
    pluginRoot: isPluginRoot,
  });
  await client.read();
  return client.map;
}

function present<Held>(held: Held | undefined): Held {
  if (held === undefined) throw new Error("the member is absent");
  return held;
}

describe("the map's members", () => {
  it("are drawn by a caller with the props the reader confirms, and no cast", async () => {
    const mounted = mountClient(clientRows().all);
    const map = await readMap();
    const FocusTarget = present(map.focus?.FocusTarget);
    const ActionButton = present(map.controls?.ActionButton);
    const ToggleRow = present(map.controls?.ToggleRow);
    const SliderRow = present(map.controls?.SliderRow);
    const TextInput = present(map.controls?.TextInput);
    const LabeledRow = present(map.controls?.LabeledRow);
    const PickerRow = present(map.choice?.PickerRow);
    const told: unknown[] = [];

    mounted.render(
      <div data-test-plugin="org.example.plugin">
        <FocusTarget
          role="group"
          focusable
          flow-children="row"
          onActivate={(event) => told.push(event.detail.button + 1)}
          onMoveDown={({ button, is_repeat }) => told.push(is_repeat ? 0 : button)}
        >
          <ActionButton onClick={() => told.push("pressed")} disabled={false}>
            Press
          </ActionButton>
        </FocusTarget>
        <ToggleRow
          label="Sound"
          description="Plays on every press"
          checked
          onChange={(on) => told.push(!on)}
        />
        <SliderRow
          label="Volume"
          icon={<i />}
          value={3}
          min={0}
          max={9}
          step={1}
          onChange={(value) => told.push(value + 1)}
        />
        <LabeledRow label="Mine" description="A control of the caller's">
          <em>mine</em>
        </LabeledRow>
        <PickerRow
          label="Quality"
          rgOptions={[{ data: "low", label: "Low" }]}
          selectedOption="low"
          onChange={({ data }) => told.push(data)}
          inlineWrap="shift-children-below"
        />
        <TextInput
          value="deck"
          placeholder="Name"
          className="wide"
          onChange={() => told.push("typed")}
        />
      </div>,
    );

    const drawn = present(mounted.container.querySelector("[data-test-plugin]") ?? undefined);
    const button = present(drawn.querySelector("[role=group] button") ?? undefined);
    React.act(() => button.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(button.textContent).toBe("Press");
    expect(told).toEqual(["pressed"]);
    expect(drawn.querySelectorAll("[data-field]")).toHaveLength(4);
    expect(drawn.querySelector("em")?.textContent).toBe("mine");
    expect(drawn.querySelectorAll("[role=combobox]")).toHaveLength(1);
    expect(drawn.querySelectorAll("[role=slider]")).toHaveLength(1);
    expect(drawn.querySelector("input")).toMatchObject({
      value: "deck",
      placeholder: "Name",
      className: "field wide",
    });
  });

  it("take a prop of its confirmed kind only, and the client's other props as given", async () => {
    mountClient(clientRows().all);
    const map = await readMap();
    const SliderRow = present(map.controls?.SliderRow);
    const ToggleRow = present(map.controls?.ToggleRow);
    const TextInput = present(map.controls?.TextInput);

    const taken = [
      <SliderRow key="none" />,
      <SliderRow key="more" onChange={(value, other) => [value + 1, typeof other]} />,
      <SliderRow key="other" value={3} some-other-prop="as the client reads it" />,
    ];
    const refused = [
      // @ts-expect-error a text where the reader confirms a number
      <SliderRow key="kind" value="3" />,
      // @ts-expect-error a number where the reader confirms a function
      <ToggleRow key="function" onChange={5} />,
      // @ts-expect-error a flag read as a number
      <ToggleRow key="flag" onChange={(on: number) => on} />,
      // @ts-expect-error what the client calls this one with is not known, so a caller checks it
      <TextInput key="argument" onChange={(event: Event) => event} />,
    ];

    expect(taken.concat(refused).every(React.isValidElement)).toBe(true);
  });

  it("stay unknown where the reader hands none out yet", async () => {
    mountClient(clientRows().all);
    const map = await readMap();
    const ControlGroup = map.page?.ControlGroup;

    // @ts-expect-error not typed until the reader hands it out
    expect(() => <ControlGroup />).not.toThrow();
  });
});
