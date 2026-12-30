import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { RECORDED_CODES } from "../src/button-codes";
import { type ClientUi, readerOver } from "../src/client-ui";
import { BUILD, agentOf, mountClient, scopeOver } from "./stand-in";

type Hints = Record<string, number>;

// A focus target of the client's given what some controls do, its node keeping each by a code.
const Node = React.createContext<object | null>(null);
function Hinting({ children }: { readonly children?: unknown }) {
  const value = { m_Properties: { actionDescriptionMap: children } };
  return React.createElement(Node.Provider, { value });
}
function hinting(hints: Hints): React.ReactElement {
  const under = Object.entries(hints).map(([prop, code]) => [code, `what ${prop} does`]);
  const props = Object.fromEntries(Object.keys(hints).map((prop) => [prop, `what ${prop} does`]));
  return React.createElement(
    Hinting as React.FC<{ children?: unknown }>,
    { ...props, key: Object.keys(hints).join() },
    Object.fromEntries(under),
  );
}

const NEW_BUILD = agentOf("1899999999");
const OK = { onOKActionDescription: 1 };
const CANCEL = { onCancelActionDescription: 2 };
const SECONDARY = { onSecondaryActionDescription: 3 };
const OPTIONS = { onOptionsActionDescription: 4 };
const MENU = { onMenuActionDescription: 14 };

type Options = Partial<Parameters<typeof readerOver>[0]>;
const readerIn = (options: Options = {}) =>
  readerOver({ react: React, scope: scopeOver(NEW_BUILD), ...options });

const lineOf = (client: ClientUi) =>
  client.report().members.find((member) => member.path === "focus.buttonCodes");

// The client's screen, and a read of it after each change.
function screen(hints: Hints, options?: Options) {
  const mounted = mountClient(hinting(hints));
  const client = readerIn(options);
  const next = async (now: Hints) => {
    mounted.render(hinting(now));
    await client.read();
    return client.map.focus;
  };
  return { client, mounted, next };
}

const EVERY = { ...OK, ...CANCEL, ...SECONDARY, ...OPTIONS, ...MENU };

describe("the button codes on a build with a record", () => {
  it("come at once, the ones not confirmed on it apart", async () => {
    mountClient(null);
    const client = readerIn({ scope: scopeOver(agentOf("1798075442")) });
    await client.read();
    const { buttonCodes, unconfirmedCodes } = client.map.focus ?? {};
    expect(buttonCodes).toMatchObject({ CANCEL: 2, DIR_UP: 9 });
    expect(unconfirmedCodes).toEqual({ TRIGGER_LEFT: 7, TRIGGER_RIGHT: 8 });
    expect({ ...buttonCodes, ...unconfirmedCodes }).toEqual(RECORDED_CODES);
    expect(lineOf(client)).toMatchObject({ found: true, canJoin: false });
  });
});

describe("the button codes on a build with no record", () => {
  it("are all unconfirmed at first, and the report says so", async () => {
    const { client } = screen({});
    await client.read();
    expect(client.map.focus?.buttonCodes).toBeUndefined();
    expect(client.map.focus?.unconfirmedCodes).toEqual(RECORDED_CODES);
    expect(Object.isFrozen(client.map.focus?.unconfirmedCodes)).toBe(true);
    expect(lineOf(client)).toMatchObject({ found: false, reason: "unconfirmed-build" });
  });

  it("move one by one as a hint confirms them, told each time and never in both", async () => {
    const { client, next } = screen({});
    await client.read();
    const told = vi.fn();
    client.subscribe(told);

    const first = await next({ ...OK, ...MENU });
    expect(first?.buttonCodes).toEqual({ OK: 1, START: 14 });
    expect(first?.unconfirmedCodes).toMatchObject({ CANCEL: 2, DIR_UP: 9 });
    expect(first?.unconfirmedCodes).not.toHaveProperty("OK");
    expect(lineOf(client)).toMatchObject({ found: true, canJoin: true });

    const back = await next(CANCEL);
    expect(back?.buttonCodes).toEqual({ OK: 1, CANCEL: 2, START: 14 });
    expect(back?.unconfirmedCodes).not.toHaveProperty("CANCEL");
    await next(CANCEL);
    expect(told).toHaveBeenCalledTimes(2);

    const last = await next({ ...SECONDARY, ...OPTIONS });
    expect(Object.keys(last?.unconfirmedCodes ?? {})).toHaveLength(9);
    expect(lineOf(client)?.canJoin).toBe(false);
  });

  it("are confirmed once no read is left too", async () => {
    let now = 0;
    const waits: (() => void)[] = [];
    const after = (_ms: number, task: () => void) => {
      waits.push(task);
      return () => {};
    };
    const scope = scopeOver(NEW_BUILD, () => now);
    const { client, next } = screen({}, { scope, after });
    for (let asked = 0; asked < 9; asked++) await client.read();
    expect(lineOf(client)).toMatchObject({ readsLeft: 0, canJoin: true });
    now += 1;
    const asked = next(CANCEL);
    expect(waits).toHaveLength(1);
    now += 2_000;
    waits[0]?.();
    expect((await asked)?.buttonCodes).toEqual({ CANCEL: 2 });
  });

  // The client's answer about its build, given after the reads began.
  it.each([
    ["with a record", BUILD, RECORDED_CODES, undefined],
    ["with none", "1899999999", { OK: 1, CANCEL: 2, SECONDARY: 3, OPTIONS: 4, START: 14 }, 9],
  ])(
    "give nothing before the client told its build, then as for one %s",
    async (_which, build, confirmed, rest) => {
      mountClient(hinting(EVERY));
      let named = false;
      const details = { steamVersion: Number(build), osVariantId: "steamdeck" };
      const system = () => (named ? details : undefined);
      const client = readerIn({ scope: { ...scopeOver(agentOf(null)), system } });
      await client.read();
      expect(client.map.focus?.buttonCodes).toBeUndefined();
      expect(client.map.focus?.unconfirmedCodes).toBeUndefined();
      expect(lineOf(client)).toMatchObject({ reason: "unconfirmed-build", canJoin: true });

      named = true;
      await client.read();
      expect(client.map.focus?.buttonCodes).toEqual(confirmed);
      const others = client.map.focus?.unconfirmedCodes;
      expect(others && Object.keys(others).length).toBe(rest);
    },
  );

  // Last: the page keeps what a hint contradicted.
  it("go from both fields, for every reader of the page, at a hint under another code", async () => {
    const { client, next } = screen({ ...OK, ...MENU });
    await client.read();
    const other = readerIn();
    await other.read();
    expect(other.map.focus?.unconfirmedCodes?.CANCEL).toBe(2);

    const gone = await next({ onCancelActionDescription: 13 });
    expect(gone?.buttonCodes).toBeUndefined();
    expect(gone?.unconfirmedCodes).toBeUndefined();
    expect((await next(EVERY))?.unconfirmedCodes).toBeUndefined();
    expect(lineOf(client)).toMatchObject({
      reason: "unconfirmed-build",
      detail: "a control is tied to another code",
      canJoin: false,
    });
    for (const reader of [other, readerIn()]) {
      await reader.read();
      expect(reader.map.focus?.buttonCodes).toBeUndefined();
      expect(reader.map.focus?.unconfirmedCodes).toBeUndefined();
      expect(lineOf(reader)?.canJoin).toBe(false);
    }
  });
});
