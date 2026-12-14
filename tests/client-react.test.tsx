import * as React from "react";
import * as ReactDOM from "react-dom";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { clientReactOver } from "../src/client-react";
import { createClientReact } from "../src/index";
import { mountClient } from "./stand-in";

// React DOM as the client keeps it, with no root call; and one that has it.
const dom = { ...ReactDOM };
const withRoots = { ...ReactDOM, createRoot };

const readerOver = (global: object, page: Document | null = document) =>
  clientReactOver({ global, document: page });

describe("the client's React", () => {
  it("hands out the React the mounted tree draws with, and its React DOM's portal", () => {
    mountClient(null);
    const client = readerOver({ SP_REACT: React, SP_REACTDOM: dom });
    expect(client.react()).toBe(React);
    expect(client.report()).toEqual({
      react: "found",
      dom: "found",
      roots: false,
      version: React.version,
    });
    expect(client.dom()?.createRoot).toBeUndefined();
    const portal = client.dom()?.createPortal(React.createElement("i"), document.body);
    expect((portal as { $$typeof?: symbol }).$$typeof).toBe(Symbol.for("react.portal"));
  });

  it("makes roots where the client's React DOM holds the call", () => {
    mountClient(null);
    const client = readerOver({ SP_REACT: React, SP_REACTDOM: withRoots });
    expect(client.report().roots).toBe(true);
    const host = document.createElement("div");
    const root = client.dom()?.createRoot?.(host);
    React.act(() => root?.render(React.createElement("b", null, "drawn")));
    expect(host.textContent).toBe("drawn");
    React.act(() => root?.unmount());
  });

  it("hands out no copy of React the tree does not draw with", () => {
    mountClient(null);
    class Component {}
    const copy = { ...React, Component, PureComponent: class extends Component {} };
    const client = readerOver({ SP_REACT: copy, SP_REACTDOM: dom });
    expect(client.react()).toBeUndefined();
    expect(client.dom()).toBeUndefined();
    expect(client.report()).toMatchObject({ react: "not-clients-react", dom: "not-clients-react" });
  });

  it("confirms nothing until there is a tree", () => {
    const client = readerOver({ SP_REACT: React, SP_REACTDOM: dom }, null);
    expect(client.report()).toMatchObject({ react: "no-tree", version: React.version });
    expect(
      readerOver({ SP_REACT: React }, document.implementation.createHTMLDocument()).react(),
    ).toBe(undefined);
  });

  it("gives React alone when the client holds no React DOM that goes with it", () => {
    mountClient(null);
    for (const [held, miss] of [
      [undefined, "not-held"],
      [{ createRoot }, "not-held"],
      [{ createPortal: "portal", version: React.version }, "not-held"],
      [{ ...dom, version: "18.3.1" }, "other-version"],
    ] as const) {
      const client = readerOver({ SP_REACT: React, SP_REACTDOM: held });
      expect(client.react()).toBe(React);
      expect(client.dom()).toBeUndefined();
      expect(client.report().dom).toBe(miss);
    }
  });

  it("reads the client anew at each ask and judges a namespace once", () => {
    mountClient(null);
    const global: Record<string, unknown> = {};
    const client = readerOver(global);
    expect(client.report()).toEqual({
      react: "not-held",
      dom: "not-held",
      roots: false,
      version: null,
    });
    let reads = 0;
    Object.defineProperty(global, "SP_REACT", {
      get: () => {
        reads++;
        return React;
      },
    });
    global.SP_REACTDOM = dom;
    expect(client.react()).toBe(React);
    expect(client.dom()).toBe(client.dom());
    expect(reads).toBe(3);
  });

  it("is the global object's by default and throws nothing", () => {
    expect(createClientReact().report()).toEqual({
      react: "not-held",
      dom: "not-held",
      roots: false,
      version: null,
    });
    const throwing = Object.defineProperty({}, "SP_REACT", {
      get: () => {
        throw new Error("starting");
      },
    });
    expect(readerOver(throwing).report().react).toBe("not-held");
  });
});
