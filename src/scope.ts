/**
 * The one place that reads the global object: the document of the context the package runs in, the
 * client's user agent, the clock, the scheduler and the object itself, for what the client keeps
 * on it. Everything else takes them from here.
 * @category Scope
 */
export interface ClientScope {
  readonly document: Document | null;
  readonly userAgent: string;
  now(): number;
  later(task: () => void): void;
}

interface Global {
  readonly document?: Document;
  readonly navigator?: { readonly userAgent?: unknown };
  readonly performance?: { now(): number };
  setTimeout?(task: () => void, ms: number): unknown;
}

/** @category Scope */
export function contextScope(given: Partial<ClientScope> = {}): ClientScope {
  const global = globalThis as Global;
  const agent = global.navigator?.userAgent;
  return {
    document: given.document ?? global.document ?? null,
    userAgent: given.userAgent ?? (typeof agent === "string" ? agent : ""),
    now: given.now ?? (() => global.performance?.now() ?? Date.now()),
    later: given.later ?? ((task) => void global.setTimeout?.(task, 0)),
  };
}

export const globalObject = (): object => globalThis;
