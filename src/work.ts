import type { ClientScope } from "./scope";

export interface TimerDeps {
  readonly now: () => number;
  readonly next: () => Promise<void>;
  // The timer's limit, in milliseconds.
  readonly limit: number;
}

export interface Timer {
  spent(): boolean;
  // Continues in the scheduler's next task.
  next(): Promise<void>;
  reset(): void;
}

// "check" lets the timer act once it is spent; "fresh" always does.
export type Point = "check" | "fresh";

// A read's work. Nothing outside its points lets the timer act, so what a caller does once the
// call returned counts against no read.
export type Work<T> = Generator<Point, T, void>;

// Kept below the limit for the work a check lets start.
const MARGIN = 2;

// How many records a read indexes, or candidates it lists, between two checks.
export const CHECK_EVERY = 250;

// Fewer for the candidates it judges, which cost more each.
export const JUDGED_EVERY = 50;

export const TIMER_LIMIT = 8;

// The timer of a read that began at `started`: by default, now.
export function timerFrom(deps: TimerDeps, started = deps.now()): Timer {
  let began = started;
  return {
    spent: () => deps.now() - began >= deps.limit - MARGIN,
    next: () => deps.next(),
    reset: () => {
      began = deps.now();
    },
  };
}

// The timer of a read that began at `started`, on the scope's clock and scheduler.
export const timerOf = (scope: ClientScope, started: number): Timer =>
  timerFrom(
    {
      now: scope.now,
      limit: TIMER_LIMIT,
      next: () => new Promise<void>((resolve) => scope.later(resolve)),
    },
    started,
  );

export async function perform<T>(work: Work<T>, timer: Timer): Promise<T> {
  let point = work.next();
  while (!point.done) {
    if (point.value === "fresh" || timer.spent()) {
      await timer.next();
      timer.reset();
    }
    point = work.next();
  }
  return point.value;
}

// Maps a list with a check before every `every` items.
export function* mapChecked<T, U>(
  items: readonly T[],
  map: (item: T) => U,
  every = CHECK_EVERY,
): Work<U[]> {
  const mapped: U[] = [];
  for (let at = 0; at < items.length; at += every) {
    yield "check";
    for (const item of items.slice(at, at + every)) mapped.push(map(item));
  }
  return mapped;
}
