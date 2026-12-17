// Gives an object getters that throw, as a client object does for a member it has not made yet.
export function throwingOn<T extends object>(holder: T, ...names: string[]): T {
  for (const name of names)
    Object.defineProperty(holder, name, {
      configurable: true,
      get: () => {
        throw new Error("not yet");
      },
    });
  return holder;
}
