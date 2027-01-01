// The texts the client keeps for the account on a caller's behalf, under a prefix of the caller's
// or at the exact names it gives: read, written and removed only when it asks, and no other key.
// What a write or a removal came to is read from the client after it.
import { accountStoreOver } from "./account-store";
import { memberOf, offers, textOf } from "./client-reads";

/**
 * Why a call was not carried out.
 *
 * Before the client is called: `bad-key`, the key does not start with the prefix, has nothing
 * after it, or the prefix is blank or reaches the client's own keys; with names given, the key is
 * none of them as written, is blank or is the client's; `bad-text`, what was given to write is no
 * text; `not-offered`, the client lacks a call it needs; `account-changed`, nobody is signed in,
 * or no longer the account it was asked for.
 *
 * After it: `refused`, the client said no, with its own words as the error's `message`;
 * `unconfirmed`, a read gave something else than a text, or the key does not read as asked after a
 * write or a removal, which may still have been made: read the key before you ask again;
 * `account-changed`, another account signed in meanwhile: what was read is not given, and a change
 * may have been made in either account.
 * @since 0.8.0
 */
export type RoamingKeysRefusal =
  "bad-key" | "bad-text" | "not-offered" | "account-changed" | "refused" | "unconfirmed";

/**
 * The error a call of `RoamingKeys` rejects with. Its `message` and `cause` may hold what the
 * client says of the account: in a log, keep only the `reason`.
 * @since 0.8.0
 */
export interface RoamingKeysError extends Error {
  /** Why the call was not carried out. */
  readonly reason: RoamingKeysRefusal;
  /** What the client gave as its reason, as it gave it; only when it refused. */
  readonly cause?: unknown;
}

/**
 * What the client offers for the keys now. A write or a removal counts only beside the read.
 * @since 0.8.0
 */
export interface RoamingKeysReport {
  /** Whether a key can be read. */
  readonly read: boolean;
  /** Whether a text can be written. */
  readonly write: boolean;
  /** Whether a key can be removed. */
  readonly remove: boolean;
}

/**
 * Texts of yours the client keeps for the signed-in account, under your prefix or at the names you
 * gave. Keys are given whole, prefix included, and two that differ only in case are the same key. A
 * write or a removal that settles says this client reads the key as asked.
 *
 * A change made on another device of the account's shows here only after this client restarts, and
 * the first restart may not bring it. So a key this client lacks may be kept already, a text read
 * may be older than the other device's, and a write may take the place of a newer one: never write
 * a default only because a read gave undefined.
 *
 * Writes and removals asked of one object are made in the order asked, each once: one that failed
 * is never made again for you. Each waits for the one before with no time limit, so a client that
 * never answers holds all the later ones.
 * @since 0.8.0
 */
export interface RoamingKeys {
  /**
   * The text this client has under a key, an empty one included; undefined when it has no such
   * key, which another device of the account's may have written already.
   * @throws {RoamingKeysError} when it cannot be told.
   */
  read(key: string): Promise<string | undefined>;
  /**
   * Keeps a text under a key, in place of the one there, and settles once the key reads as that
   * text.
   * @throws {RoamingKeysError} with the client's reason when it refuses.
   */
  write(key: string, text: string): Promise<void>;
  /**
   * Removes a key and its text, and settles once this client has no such key, as when it had
   * none before; undefined while the client offers no removal.
   * @throws {RoamingKeysError} with the client's reason when it refuses.
   */
  readonly remove: ((key: string) => Promise<void>) | undefined;
  /** What the client offers now. It reads, writes and removes no key. */
  report(): RoamingKeysReport;
}

/**
 * What the keys of a caller are made over.
 * @category Roaming storage
 */
export interface RoamingKeysDeps {
  /** The object the client keeps its scripting object on. */
  readonly global: object;
  /** What every key starts with. */
  readonly prefix: string;
}

/**
 * What the keys of a caller that names each one are made over.
 * @category Roaming storage
 */
export interface NamedRoamingKeysDeps {
  /** The object the client keeps its scripting object on. */
  readonly global: object;
  /** The keys, whole and as they are to be asked for. */
  readonly names: readonly string[];
}

const READ = "GetString";
const WRITE = "SetString";
const REMOVE = "DeleteKey";
// The client's reason for a key it does not have.
const NEVER_WRITTEN = "Not found";
// Where the client keeps keys of its own, in lower case: it takes keys in any case.
const CLIENTS = ["showcases", "library.review.", "spotlight.review."];

const errorOf = (
  reason: RoamingKeysRefusal,
  message: string,
  options?: ErrorOptions,
): RoamingKeysError =>
  Object.assign(new Error(message, options), { name: "RoamingKeysError", reason });

function refusedFor(cause: unknown): RoamingKeysError {
  const words = textOf(cause) ?? textOf(memberOf(cause, "message"));
  return errorOf("refused", words ?? "the client gave no reason", { cause });
}

const storageIn = (global: object) => memberOf(memberOf(global, "SteamClient"), "RoamingStorage");

function reportOf(storage: unknown): RoamingKeysReport {
  const read = offers(storage, READ);
  return {
    read,
    write: read && offers(storage, WRITE),
    remove: read && offers(storage, REMOVE),
  };
}

async function answerTo(storage: unknown, name: string, ...args: string[]): Promise<unknown> {
  const method = memberOf(storage, name) as (...args: string[]) => unknown;
  try {
    return await method.apply(storage, args);
  } catch (cause) {
    throw refusedFor(cause);
  }
}

// A key the client does not have is one it refuses to read or to remove, in these words.
function unlessNeverWritten(error: RoamingKeysError): undefined {
  if (error.message !== NEVER_WRITTEN) throw error;
}

async function textUnder(storage: unknown, key: string): Promise<string | undefined> {
  const answer = answerTo(storage, READ, key).then((text) => {
    if (typeof text === "string") return text;
    throw errorOf("unconfirmed", "the client answered with no text");
  });
  return answer.catch(unlessNeverWritten);
}

async function confirm(storage: unknown, key: string, asked: string | undefined): Promise<void> {
  const kept = await textUnder(storage, key).catch(() => null);
  if (kept !== asked) throw errorOf("unconfirmed", "the key does not read as asked");
}

/**
 * Whether a key, or a prefix, is one the client keeps for itself, in any case, or the beginning of
 * one. Keys made under such a prefix, or with such a name among theirs, refuse it. The empty text
 * begins them all, so it answers true; a value that is no text throws.
 * @since 0.8.0
 */
export function isClientRoamingKey(name: string): boolean {
  const lower = name.toLowerCase();
  return CLIENTS.some((own) => own.startsWith(lower) || lower.startsWith(own));
}

const isUsable = (name: unknown): name is string =>
  typeof name === "string" && name.trim() !== "" && !isClientRoamingKey(name);

const isUnder = (prefix: unknown, key: unknown): boolean =>
  isUsable(prefix) && typeof key === "string" && key.startsWith(prefix) && key !== prefix;

// Makes the tasks given one after another, whatever became of the ones before.
function inOrder(): (task: () => Promise<void>) => Promise<void> {
  let last: Promise<void> = Promise.resolve();
  return (task) => {
    last = last.then(task, task);
    return last;
  };
}

type Make = (storage: unknown) => Promise<unknown>;

// The keys `isTheirs` takes; `notTheirs` is the message for any other.
function keysOver(
  global: object,
  isTheirs: (key: unknown) => boolean,
  notTheirs: string,
): RoamingKeys {
  const next = inOrder();
  const accounts = accountStoreOver({ global });
  const account = () => accounts.user()?.steamId;
  // The client's storage, once the key is the caller's and the client offers the call.
  const storageFor = (key: string, call: keyof RoamingKeysReport): unknown => {
    if (!isTheirs(key)) throw errorOf("bad-key", notTheirs);
    const storage = storageIn(global);
    if (!reportOf(storage)[call]) throw errorOf("not-offered", `the client offers no ${call}`);
    return storage;
  };
  // Throws, whenever it is called, unless the account signed in now still is.
  const accountCheck = () => {
    const askedFor = account();
    return () => {
      if (askedFor === undefined || account() !== askedFor)
        throw errorOf("account-changed", "the account it was asked for is not signed in");
    };
  };
  const change = (key: string, call: "write" | "remove", make: Make, text?: string) => {
    storageFor(key, call);
    const checkAccount = accountCheck();
    return next(async () => {
      checkAccount();
      const storage = storageFor(key, call);
      await make(storage).finally(checkAccount);
      await confirm(storage, key, text).finally(checkAccount);
    });
  };
  const remove = async (key: string) =>
    change(key, "remove", (storage) => answerTo(storage, REMOVE, key).catch(unlessNeverWritten));
  return {
    read: async (key) => {
      const storage = storageFor(key, "read");
      const checkAccount = accountCheck();
      checkAccount();
      return textUnder(storage, key).finally(checkAccount);
    },
    write: async (key, text) => {
      if (typeof text !== "string") throw errorOf("bad-text", "only a text can be written");
      return change(key, "write", (storage) => answerTo(storage, WRITE, key, text), text);
    },
    get remove() {
      return reportOf(storageIn(global)).remove ? remove : undefined;
    },
    report: () => reportOf(storageIn(global)),
  };
}

/**
 * The caller's own keys in the account's roaming storage, over the object given rather than the
 * global one.
 * @category Roaming storage
 */
export const roamingKeysOver = ({ global, prefix }: RoamingKeysDeps): RoamingKeys =>
  keysOver(global, (key) => isUnder(prefix, key), "the key is not under a prefix of yours");

/**
 * The keys with the names given in the account's roaming storage, and no other, over the object
 * given rather than the global one.
 * @category Roaming storage
 */
export function namedRoamingKeysOver({ global, names }: NamedRoamingKeysDeps): RoamingKeys {
  const theirs = new Set<unknown>(Array.isArray(names) ? names.filter(isUsable) : []);
  return keysOver(global, (key) => theirs.has(key), "the key is not one of the names you gave");
}
