// Asks for many apps, made a group at a time: one group under way, each app in one group however
// many callers want it, and a second at least between two groups.

export interface GroupedAsksDeps {
  /** Asks for a group; answers whether it got through, and never rejects. */
  ask(group: readonly number[]): Promise<boolean>;
  after(ms: number, task: () => void): () => void;
}

export interface GroupedAsks {
  /** Settles once every app was asked for, once an ask failed or once the signal aborts. */
  request(appIds: readonly number[], signal?: AbortSignal): Promise<void>;
  /** How many apps are still to be answered. */
  asking(): number;
}

interface Call {
  readonly left: Set<number>;
  readonly end: () => void;
}

const GROUP = 30;
const REST = 1000;

export function groupedAsks(deps: GroupedAsksDeps): GroupedAsks {
  const calls = new Set<Call>();
  let busy = false;
  let rested: Promise<void> = Promise.resolve();

  const wanted = () => new Set([...calls].flatMap((call) => [...call.left]));

  function strikeFrom(call: Call, group: readonly number[]): void {
    for (const appId of group) call.left.delete(appId);
    if (call.left.size === 0) call.end();
  }

  function strike(group: readonly number[]): void {
    for (const call of [...calls]) strikeFrom(call, group);
  }

  async function askNext(): Promise<void> {
    await rested;
    const group = [...wanted()].slice(0, GROUP);
    if (group.length === 0) return;
    const through = await deps.ask(group);
    rested = new Promise((resolve) => void deps.after(REST, resolve));
    // With no way through, the others left would fail one by one.
    strike(through ? group : [...wanted()]);
  }

  async function askAll(): Promise<void> {
    busy = true;
    while (calls.size > 0) await askNext();
    busy = false;
  }

  return {
    request(appIds, signal) {
      if (appIds.length === 0 || signal?.aborted) return Promise.resolve();
      return new Promise((resolve) => {
        const end = () => {
          calls.delete(call);
          signal?.removeEventListener("abort", end);
          resolve();
        };
        const call: Call = { left: new Set(appIds), end };
        calls.add(call);
        signal?.addEventListener("abort", end);
        if (!busy) void askAll();
      });
    },
    asking: () => wanted().size,
  };
}
