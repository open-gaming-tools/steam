import { describe, expect, it } from "vitest";
import { accountWishlistOf, sessionWishlistOf, wishlistOver } from "../src/engine";
import { type WishlistFetch, createWishlist } from "../src/index";

const ID = "76561198000000001";
const SESSION = "https://store.steampowered.com/dynamicstore/userdata/";
const ACCOUNT = `https://api.steampowered.com/IWishlistService/GetWishlist/v1/?steamid=${ID}`;

// A fetch that answers every ask with the status and body given, and notes each ask.
function answering(ok: boolean, body: unknown) {
  const asked: unknown[] = [];
  const fetch: WishlistFetch = async (address, init) => {
    asked.push([address, init]);
    return { ok, json: async () => body };
  };
  return { fetch, asked };
}

describe("the session's wishlist", () => {
  it("reads the ids in the store's order, asking with the session's cookies", async () => {
    const { fetch, asked } = answering(true, { rgWishlist: [620, 7, 400], rgOwnedApps: [1] });
    const wishlist = createWishlist({ fetch });
    const read = await wishlist.session();
    expect(read).toEqual({ ok: true, items: [{ appId: 620 }, { appId: 7 }, { appId: 400 }] });
    expect(Object.isFrozen(read.ok && read.items)).toBe(true);
    expect(asked).toEqual([[SESSION, { credentials: "include", signal: undefined }]]);
    expect(wishlist.report()).toEqual({ fetch: true });
  });

  it("gives no list for an answer that holds none or holds anything but ids", async () => {
    for (const body of [{}, { rgWishlist: "x" }, { rgWishlist: [620, "7"] }, null]) {
      const wishlist = createWishlist({ fetch: answering(true, body).fetch });
      expect(await wishlist.session()).toEqual({ ok: false, reason: "no-list" });
    }
    expect(sessionWishlistOf({ rgWishlist: [] })).toEqual([]);
  });
});

describe("an account's wishlist", () => {
  it("reads each app with the day it was added, in the answer's order", async () => {
    const items = [
      { appid: 620, priority: 0, date_added: 1765000000 },
      { appid: 7, priority: 0, date_added: 0 },
      { appid: 400, priority: 2, date_added: 1700000000 },
    ];
    const { fetch, asked } = answering(true, { response: { items } });
    const read = await createWishlist({ fetch }).account(ID);
    expect(read).toEqual({
      ok: true,
      items: [
        { appId: 620, addedAt: 1765000000 },
        { appId: 7 },
        { appId: 400, addedAt: 1700000000 },
      ],
    });
    expect(asked).toEqual([[ACCOUNT, undefined]]);
    expect(accountWishlistOf({ response: { items: [{ appid: "620" }] } })).toBeUndefined();
    expect(accountWishlistOf({ response: {} })).toBeUndefined();
  });

  it("asks nothing for an id that is not a SteamID64", async () => {
    const { fetch, asked } = answering(true, {});
    const wishlist = createWishlist({ fetch });
    for (const id of ["", "123", "7656119800000000x", 7 as unknown as string])
      expect(await wishlist.account(id)).toEqual({ ok: false, reason: "bad-account" });
    expect(asked).toEqual([]);
  });
});

describe("a wishlist read that fails", () => {
  it("says why, and hands the signal to the ask", async () => {
    const error = createWishlist({ fetch: answering(false, {}).fetch });
    expect(await error.session()).toEqual({ ok: false, reason: "refused" });
    const blocked = createWishlist({ fetch: () => Promise.reject(new TypeError("blocked")) });
    expect(await blocked.account(ID)).toEqual({ ok: false, reason: "unreachable" });
    const none = wishlistOver({});
    expect(await none.session()).toEqual({ ok: false, reason: "unreachable" });
    expect(await none.account(ID)).toEqual({ ok: false, reason: "unreachable" });
    expect(none.report()).toEqual({ fetch: false });
    const seen: unknown[] = [];
    const controller = new AbortController();
    const signalled = createWishlist({
      fetch: async (_address, init) => {
        seen.push(init?.signal);
        return { ok: true, json: async () => ({ response: { items: [] } }) };
      },
    });
    expect(await signalled.account(ID, { signal: controller.signal })).toEqual({
      ok: true,
      items: [],
    });
    expect(seen).toEqual([controller.signal]);
  });
});
