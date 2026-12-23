import { clientBuildOf } from "./build";
import { type SystemInfo, systemInfoOver } from "./system-info";

/**
 * The one place that reads the global object: the document of the context the package runs in, the
 * client's user agent, the system's details, the clock, the scheduler and the object itself, for
 * what the client keeps on it. Everything else takes them from here.
 * @category Scope
 */
export interface ClientScope {
  /** The document of the context the package runs in; null when it has none. */
  readonly document: Document | null;
  /** The client's user agent, empty when it names none. */
  readonly userAgent: string;
  /**
   * The system's details the client gave, read once when the user agent names no client build;
   * undefined until the client answers, or when it does not.
   */
  readonly system?: () => SystemInfo | undefined;
  /** A clock in milliseconds. */
  now(): number;
  /** Calls `task` once the current task is over. */
  later(task: () => void): void;
}

interface Global {
  readonly document?: Document;
  readonly navigator?: { readonly userAgent?: unknown };
  readonly performance?: { now(): number };
  setTimeout?(task: () => void, ms: number): unknown;
}

// The system's details, asked of the client once per global object; asked again by a later scope
// while the client has not given them.
interface Asked {
  info?: SystemInfo;
  waiting: boolean;
}

const SYSTEMS = new WeakMap<object, Asked>();

function ask(global: object, asked: Asked): void {
  asked.waiting = true;
  SYSTEMS.set(global, asked);
  void systemInfoOver({ global })
    .info()
    .then((info) => {
      asked.info = info;
      asked.waiting = false;
    });
}

function systemOf(global: object): () => SystemInfo | undefined {
  const known = SYSTEMS.get(global) ?? { waiting: false };
  if (!known.info && !known.waiting) ask(global, known);
  return () => known.info;
}

// The system's details are asked for only when the user agent does not name the build.
const systemFor = (userAgent: string, global: object) =>
  clientBuildOf(userAgent) === null ? systemOf(global) : undefined;

function agentOf(global: Global): string {
  const agent = global.navigator?.userAgent;
  return typeof agent === "string" ? agent : "";
}

/**
 * The scope of the context the package runs in, with any part given in its place.
 * @category Scope
 */
export function contextScope(given: Partial<ClientScope> = {}): ClientScope {
  const global = globalThis as Global;
  const userAgent = given.userAgent ?? agentOf(global);
  return {
    document: given.document ?? global.document ?? null,
    userAgent,
    system: given.system ?? systemFor(userAgent, global),
    now: given.now ?? (() => global.performance?.now() ?? Date.now()),
    later: given.later ?? ((task) => void global.setTimeout?.(task, 0)),
  };
}

export const globalObject = (): object => globalThis;

/**
 * Calls `task` once `ms` milliseconds have passed; answers the call that cancels it.
 * @category Scope
 */
export function timerAfter(ms: number, task: () => void): () => void {
  const timer = setTimeout(task, ms);
  return () => clearTimeout(timer);
}
