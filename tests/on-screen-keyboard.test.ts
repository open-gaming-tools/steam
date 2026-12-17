import { describe, expect, it, vi } from "vitest";
import { createOnScreenKeyboard } from "../src/index";
import { type KeyboardInput, onScreenKeyboardOver } from "../src/on-screen-keyboard";

type Props = Record<string, unknown>;
type Call = (...args: unknown[]) => unknown;

interface Target {
  ShowVirtualKeyboard(): void;
  HideVirtualKeyboard(): void;
  BIsElementValidForInput(): boolean;
}

// The client's keyboard manager as the package reads it: a call that makes a target from props,
// a value that tells whether the keyboard shows, and the target it is open for.
function clientKeyboard() {
  const subscribers = new Set<(showing: boolean) => void>();
  const showing = {
    Value: false,
    Subscribe(heard: (showing: boolean) => void) {
      subscribers.add(heard);
      return { Unsubscribe: () => subscribers.delete(heard) };
    },
  };
  const shown = (value: boolean) => {
    showing.Value = value;
    for (const heard of Array.from(subscribers)) heard(value);
  };
  const manager = {
    m_currentVirtualKeyboardRef: null as Target | null,
    m_lastActiveVirtualKeyboardRef: null as Target | null,
    active: null as Props | null,
    hides: 0,
    IsShowingVirtualKeyboard: showing,
    CreateVirtualKeyboardRef(props: Props): Target {
      const target: Target = {
        ShowVirtualKeyboard: () => {
          manager.m_currentVirtualKeyboardRef = target;
          manager.active = props;
          shown(true);
        },
        HideVirtualKeyboard: () => {
          manager.hides++;
          manager.m_lastActiveVirtualKeyboardRef = target;
          manager.m_currentVirtualKeyboardRef = null;
          manager.active = null;
          shown(false);
        },
        BIsElementValidForInput: () => (props.BIsElementValidForInput as () => boolean)(),
      };
      return target;
    },
  };
  // A key pressed on the keyboard, handed to the props the keyboard is open for.
  const press = (key: string) => {
    const props = manager.active;
    const enter = props?.onEnterKeyPress as Call | undefined;
    if (key === "Enter" && enter) enter();
    else (props?.onTextEntered as Call | undefined)?.(key);
  };
  // The user closing the keyboard, as with B.
  const closeByUser = () => {
    manager.m_currentVirtualKeyboardRef = null;
    manager.active = null;
    shown(false);
  };
  // A field of the client's own taking the keyboard, which keeps showing.
  const takenByClient = () => {
    manager.m_currentVirtualKeyboardRef = manager.CreateVirtualKeyboardRef({});
  };
  const global = {
    SteamUIStore: {
      WindowStore: { GamepadUIMainWindowInstance: { VirtualKeyboardManager: manager } },
    },
  };
  return { global, manager, subscribers, press, closeByUser, takenByClient };
}

function field(id = "field") {
  const element = document.createElement("div");
  element.id = id;
  element.tabIndex = 0;
  document.body.appendChild(element);
  return element;
}

function heard(onEnter = true) {
  const keys: string[] = [];
  const input = {
    onKey: vi.fn((key: string) => keys.push(key)),
    onEnter: onEnter ? vi.fn() : undefined,
    onClose: vi.fn(),
  } satisfies KeyboardInput;
  return { keys, input };
}

const opened = (answer: ReturnType<ReturnType<typeof onScreenKeyboardOver>["open"]>) => {
  if (!answer.ok) throw new Error(answer.reason);
  return answer;
};

describe("the on-screen keyboard", () => {
  it("shows the client's keyboard for the field and hands the keys over", () => {
    const client = clientKeyboard();
    const keyboard = onScreenKeyboardOver({ global: client.global });
    const { keys, input } = heard();
    expect(client.subscribers.size).toBe(0);

    opened(keyboard.open(field(), input));
    expect(keyboard.shown()).toBe(true);
    expect(keyboard.report()).toEqual({ keyboard: true, showing: true, open: true });
    expect(client.subscribers.size).toBe(1);

    for (const key of ["g", "h", "Backspace", "Enter"]) client.press(key);
    expect(keys).toEqual(["g", "h", "Backspace"]);
    expect(input.onEnter).toHaveBeenCalledTimes(1);
  });

  it("hands Enter over as a key without an Enter listener", () => {
    const client = clientKeyboard();
    const keyboard = onScreenKeyboardOver({ global: client.global });
    const { keys, input } = heard(false);
    opened(keyboard.open(field(), input));
    client.press("Enter");
    expect(keys).toEqual(["Enter"]);
  });

  it("closes once, and leaves the client nothing of the caller's", () => {
    const client = clientKeyboard();
    const keyboard = onScreenKeyboardOver({ global: client.global });
    const { keys, input } = heard();
    const answer = opened(keyboard.open(field(), input));
    const props = client.manager.active as Props;

    answer.close();
    answer.close();
    expect(client.manager.hides).toBe(1);
    expect(input.onClose).toHaveBeenCalledTimes(1);
    expect(keyboard.report()).toEqual({ keyboard: true, showing: false, open: false });
    expect(client.subscribers.size).toBe(0);
    expect(client.manager.m_lastActiveVirtualKeyboardRef?.BIsElementValidForInput()).toBe(false);
    expect(props.current).toBeNull();
    (props.onTextEntered as Call)("x");
    (props.onEnterKeyPress as Call)();
    expect(keys).toEqual([]);
    expect(input.onEnter).not.toHaveBeenCalled();
  });

  it("ends when the user closes the keyboard, asking nothing more", () => {
    const client = clientKeyboard();
    const keyboard = onScreenKeyboardOver({ global: client.global });
    const { input } = heard();
    const answer = opened(keyboard.open(field(), input));
    client.closeByUser();
    expect(input.onClose).toHaveBeenCalledTimes(1);
    expect(keyboard.report().open).toBe(false);
    answer.close();
    expect(client.manager.hides).toBe(0);
    expect(client.subscribers.size).toBe(0);
  });

  it("closes when the focus moves from the field to another element, not when it leaves", () => {
    const client = clientKeyboard();
    const keyboard = onScreenKeyboardOver({ global: client.global });
    const { input } = heard();
    const mine = field();
    const other = field("other");
    opened(keyboard.open(mine, input));

    mine.dispatchEvent(new FocusEvent("focusout", { relatedTarget: null }));
    expect(keyboard.report().open).toBe(true);
    mine.focus();
    other.focus();
    expect(keyboard.report().open).toBe(false);
    expect(client.manager.hides).toBe(1);
    expect(input.onClose).toHaveBeenCalledTimes(1);
  });

  it("closes the first field's opening when another field of yours opens it", () => {
    const client = clientKeyboard();
    const keyboard = onScreenKeyboardOver({ global: client.global });
    const first = heard();
    const second = heard();
    opened(keyboard.open(field(), first.input));
    opened(keyboard.open(field("second"), second.input));
    expect(first.input.onClose).toHaveBeenCalledTimes(1);
    expect(client.subscribers.size).toBe(1);
    client.press("q");
    expect(first.keys).toEqual([]);
    expect(second.keys).toEqual(["q"]);
  });

  it("ends without hiding once a field of the client's took the keyboard", () => {
    const client = clientKeyboard();
    const keyboard = onScreenKeyboardOver({ global: client.global });
    const { keys, input } = heard();
    opened(keyboard.open(field(), input));
    const props = client.manager.active as Props;
    client.takenByClient();
    (props.onTextEntered as Call)("x");
    expect(keys).toEqual([]);
    expect(input.onClose).toHaveBeenCalledTimes(1);
    expect(client.manager.hides).toBe(0);
    expect(keyboard.shown()).toBe(true);
  });

  it("says the field no longer takes keys once it leaves its document", () => {
    const client = clientKeyboard();
    const keyboard = onScreenKeyboardOver({ global: client.global });
    const mine = field();
    opened(keyboard.open(mine, heard().input));
    const target = client.manager.m_currentVirtualKeyboardRef as Target;
    expect(target.BIsElementValidForInput()).toBe(true);
    mine.remove();
    expect(target.BIsElementValidForInput()).toBe(false);
  });

  it("says why it does not open, and asks nothing then", () => {
    const client = clientKeyboard();
    const make = vi.spyOn(client.manager, "CreateVirtualKeyboardRef");
    const keyboard = onScreenKeyboardOver({ global: client.global });
    expect(keyboard.open(document.createElement("div"), heard().input)).toEqual({
      ok: false,
      reason: "not-connected",
    });
    expect(make).not.toHaveBeenCalled();

    const none = onScreenKeyboardOver({ global: {} });
    expect(none.open(field(), heard().input)).toEqual({ ok: false, reason: "no-keyboard" });
    expect(none.shown()).toBeUndefined();
    expect(none.report()).toEqual({ keyboard: false, showing: false, open: false });

    const silent = clientKeyboard();
    Reflect.deleteProperty(silent.manager.IsShowingVirtualKeyboard, "Subscribe");
    expect(onScreenKeyboardOver({ global: silent.global }).open(field(), heard().input)).toEqual({
      ok: false,
      reason: "no-keyboard",
    });
  });

  it("answers refused when the client throws as it is asked", () => {
    const making = clientKeyboard();
    making.manager.CreateVirtualKeyboardRef = () => {
      throw new Error("make");
    };
    const showing = clientKeyboard();
    const make = showing.manager.CreateVirtualKeyboardRef.bind(showing.manager);
    showing.manager.CreateVirtualKeyboardRef = (props: Props) => ({
      ...make(props),
      ShowVirtualKeyboard: () => {
        throw new Error("show");
      },
    });
    for (const client of [making, showing]) {
      const keyboard = onScreenKeyboardOver({ global: client.global });
      expect(keyboard.open(field(), heard().input)).toEqual({ ok: false, reason: "refused" });
      expect(keyboard.report().open).toBe(false);
      expect(client.subscribers.size).toBe(0);
    }
  });

  it("keeps a caller's throw from the client", () => {
    const client = clientKeyboard();
    const keyboard = onScreenKeyboardOver({ global: client.global });
    const throwing = () => {
      throw new Error("caller");
    };
    const answer = opened(
      keyboard.open(field(), { onKey: throwing, onEnter: throwing, onClose: throwing }),
    );
    expect(() => client.press("a")).not.toThrow();
    expect(() => client.press("Enter")).not.toThrow();
    expect(() => answer.close()).not.toThrow();
  });

  it("is made over the global object by the package entry", () => {
    const client = clientKeyboard();
    const keyboard = createOnScreenKeyboard({ global: client.global });
    expect(keyboard.shown()).toBe(false);
    expect(createOnScreenKeyboard().report().keyboard).toBe(false);
  });
});
