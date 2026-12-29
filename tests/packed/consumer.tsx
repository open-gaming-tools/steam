// A consumer of its own: it makes the reader over a stand-in of the client and draws each member it
// finds with the props the reader confirms, or its own piece where the member is absent.
import { createClientUi } from "@open-gaming-tools/steam";
import * as React from "react";

const client = document.implementation.createHTMLDocument("client");
const ui = createClientUi({ react: React, document: client, later: (task) => task() });

function FocusArea() {
  const FocusTarget = ui.map.focus?.FocusTarget;
  return FocusTarget ? (
    <FocusTarget onButtonDown={(event) => typeof event.detail.button === "number"} />
  ) : null;
}

function Reset({ onReset }: { onReset: () => void }) {
  const ActionButton = ui.map.controls?.ActionButton;
  return ActionButton ? (
    <ActionButton onClick={onReset} disabled={false}>
      Reset
    </ActionButton>
  ) : (
    <button type="button" onClick={onReset}>
      Reset
    </button>
  );
}

function Enabled({ on, onEnabled }: { on: boolean; onEnabled: (on: boolean) => void }) {
  const ToggleRow = ui.map.controls?.ToggleRow;
  return ToggleRow ? <ToggleRow label="Enabled" checked={on} onChange={onEnabled} /> : null;
}

function Volume({ value, onVolume }: { value: number; onVolume: (value: number) => void }) {
  const SliderRow = ui.map.controls?.SliderRow;
  return SliderRow ? (
    <SliderRow label="Volume" value={value} min={0} max={100} step={5} onChange={onVolume} />
  ) : null;
}

function Name({ value }: { value: string }) {
  const TextInput = ui.map.controls?.TextInput;
  return TextInput ? (
    <TextInput value={value} placeholder="Name" onChange={() => undefined} />
  ) : null;
}

export function Settings() {
  return (
    <section>
      <FocusArea />
      <Reset onReset={() => undefined} />
      <Enabled on onEnabled={() => undefined} />
      <Volume value={50} onVolume={() => undefined} />
      <Name value="Deck" />
    </section>
  );
}
