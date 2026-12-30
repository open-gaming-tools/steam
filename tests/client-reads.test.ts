import { describe, expect, it, vi } from "vitest";
import { type Registration, changesOver, noticesOver } from "../src/client-reads";

// A source of the client's: one that hands back a way out, or keeps what is registered with it.
function source(removable: boolean) {
  const heard: (() => void)[] = [];
  const start = (check: () => void): Registration[] => {
    heard.push(check);
    return [{ removable, off: () => heard.splice(heard.indexOf(check), 1) }];
  };
  const tell = () => {
    for (const one of heard) one();
  };
  return { heard, start, tell };
}

describe("the listeners of a value that is read", () => {
  it("ends what can be ended when the client keeps another source", () => {
    const kept = source(false);
    const ended = source(true);
    const changes = changesOver(() => 1, [kept.start, ended.start]);
    const stop = changes.subscribe(() => {});
    expect(changes.live()).toBe(true);
    stop();
    expect([kept.heard.length, ended.heard.length]).toEqual([1, 0]);
    expect(changes.live()).toBe(false);
    changes.subscribe(() => {})();
    expect(kept.heard).toHaveLength(1);
  });

  it("starts from the value as it is when a listener comes back", () => {
    const kept = source(false);
    let value = 1;
    const changes = changesOver(() => value, [kept.start]);
    const heard = vi.fn();
    changes.subscribe(heard)();
    value = 2;
    kept.tell();
    expect(heard).not.toHaveBeenCalled();
    changes.subscribe(heard);
    value = 1;
    kept.tell();
    expect(heard.mock.calls).toEqual([[1]]);
  });
});

describe("a notice the client did not offer at first", () => {
  it("is registered for once it does, while someone listens", () => {
    const { heard, start } = source(true);
    let offered = false;
    const tries = vi.fn((tell: () => void) => (offered ? start(tell) : []));
    const notices = noticesOver<void>((tell) => tries(() => tell()));
    notices.retry();
    expect(tries).not.toHaveBeenCalled();

    const stop = notices.subscribe(() => {});
    notices.retry();
    expect(heard).toHaveLength(0);
    offered = true;
    notices.retry();
    notices.retry();
    expect(heard).toHaveLength(1);
    stop();
    notices.retry();
    expect(heard).toHaveLength(0);
  });
});
