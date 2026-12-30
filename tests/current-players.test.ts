import { describe, expect, it } from "vitest";
import { createCurrentPlayers } from "../src";
import { currentPlayersOf } from "../src/engine";
import type { CurrentPlayersFetch } from "../src";

const ADDRESS =
  "https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=620";

// A fetch that answers every ask with the status and body given, and notes each address asked.
function answering(ok: boolean, body: unknown) {
  const asked: string[] = [];
  const fetch: CurrentPlayersFetch = async (address) => {
    asked.push(address);
    return { ok, json: async () => body };
  };
  return { fetch, asked };
}

describe("the current players", () => {
  it("reads the count Steam gives, with one ask per read", async () => {
    const { fetch, asked } = answering(true, { response: { result: 1, player_count: 4512 } });
    const players = createCurrentPlayers({ fetch });
    expect(await players.read(620)).toEqual({ ok: true, count: 4512 });
    expect(await players.read(620)).toEqual({ ok: true, count: 4512 });
    expect(asked).toEqual([ADDRESS, ADDRESS]);
    expect(players.address(620)).toBe(ADDRESS);
    expect(players.report()).toEqual({ fetch: true });
  });

  it("asks nothing for an id that is not an app's", async () => {
    const { fetch, asked } = answering(true, {});
    const players = createCurrentPlayers({ fetch });
    for (const id of [0, -1, 1.5, Number.NaN])
      expect(await players.read(id)).toEqual({ ok: false, reason: "bad-app" });
    expect(players.address(0)).toBeUndefined();
    expect(asked).toEqual([]);
  });

  it("says why there is no count", async () => {
    const error = createCurrentPlayers({ fetch: answering(false, {}).fetch });
    expect(await error.read(620)).toEqual({ ok: false, reason: "refused" });
    const uncounted = createCurrentPlayers({
      fetch: answering(false, { response: { result: 42 } }).fetch,
    });
    expect(await uncounted.read(2)).toEqual({ ok: false, reason: "no-count" });
    const unreadableError = createCurrentPlayers({
      fetch: async () => ({ ok: false, json: () => Promise.reject(new SyntaxError("x")) }),
    });
    expect(await unreadableError.read(620)).toEqual({ ok: false, reason: "refused" });
    for (const body of [{ response: { result: 42 } }, { response: { result: 1 } }, null, "x"]) {
      const none = createCurrentPlayers({ fetch: answering(true, body).fetch });
      expect(await none.read(620)).toEqual({ ok: false, reason: "no-count" });
    }
    const thrown = createCurrentPlayers({
      fetch: () => Promise.reject(new TypeError("blocked")),
    });
    expect(await thrown.read(620)).toEqual({ ok: false, reason: "unreachable" });
    const throwing = createCurrentPlayers({
      fetch: () => {
        throw new TypeError("blocked");
      },
    });
    expect(await throwing.read(620)).toEqual({ ok: false, reason: "unreachable" });
    const unreadable = createCurrentPlayers({
      fetch: async () => ({ ok: true, json: () => Promise.reject(new SyntaxError("x")) }),
    });
    expect(await unreadable.read(620)).toEqual({ ok: false, reason: "unreachable" });
  });

  it("hands the signal to the ask", async () => {
    const seen: unknown[] = [];
    const controller = new AbortController();
    const players = createCurrentPlayers({
      fetch: async (_address, init) => {
        seen.push(init?.signal);
        throw new DOMException("aborted", "AbortError");
      },
    });
    expect(await players.read(620, { signal: controller.signal })).toEqual({
      ok: false,
      reason: "unreachable",
    });
    expect(seen).toEqual([controller.signal]);
  });

  it("answers unreachable without a function to ask with", async () => {
    const players = createCurrentPlayers({ fetch: undefined });
    const original = globalThis.fetch;
    Reflect.deleteProperty(globalThis, "fetch");
    try {
      const bare = createCurrentPlayers();
      expect(bare.report()).toEqual({ fetch: false });
      expect(await bare.read(620)).toEqual({ ok: false, reason: "unreachable" });
    } finally {
      globalThis.fetch = original;
    }
    expect(players.report().fetch).toBe(typeof original === "function");
  });

  it("takes only a whole count of zero or more", () => {
    expect(currentPlayersOf({ response: { result: 1, player_count: 0 } })).toBe(0);
    for (const count of [-1, 2.5, "7", Number.POSITIVE_INFINITY])
      expect(currentPlayersOf({ response: { result: 1, player_count: count } })).toBeUndefined();
  });
});
