// The store's tags the apps of the client's library carry, counted from each overview's own list.
// An app whose list the client does not give is told apart from one that has no tags.
import { callOf, held, idOf, memberOf, wholeListOf } from "./client-reads";

/**
 * One of the store's tags, as the library carries it.
 * @since 0.7.0
 */
export interface LibraryTag {
  /** The store's id for the tag. */
  readonly id: number;
  /** Its name in the client's language, absent when the client has none for it. */
  readonly name?: string;
  /** How many apps of the library carry it. */
  readonly apps: number;
}

/**
 * The store's tags the library carries and how much of the library they were read from. Every app
 * the client lists counts, whatever its kind, and is in one of `tagged`, `untagged` and `unread`.
 * @since 0.7.0
 */
export interface LibraryTags {
  /** Each tag once, by ascending id. */
  readonly tags: readonly LibraryTag[];
  /** How many apps the client lists. */
  readonly apps: number;
  /** How many of them carry at least one tag. */
  readonly tagged: number;
  /** How many have a list with no tag in it. */
  readonly untagged: number;
  /** How many gave no list, or one that could not be read: their tags are not known. */
  readonly unread: number;
  /** How many of `tags` have no name. */
  readonly unnamed: number;
}

function tagIdsOf(raw: unknown): ReadonlySet<number> | undefined {
  const list = wholeListOf(callOf(raw, "GetStoreTags"));
  return list && new Set(list.flatMap((tag) => idOf(tag) ?? []));
}

function carriedBy(lists: readonly ReadonlySet<number>[]): ReadonlyMap<number, number> {
  const apps = new Map<number, number>();
  for (const id of lists.flatMap((ids) => [...ids])) apps.set(id, (apps.get(id) ?? 0) + 1);
  return apps;
}

/** The tags of the overviews listed; undefined when none of them is an app. */
export function libraryTagsOf(
  listed: readonly unknown[],
  nameOf: (tag: number) => string | undefined,
): LibraryTags | undefined {
  const apps = listed.filter((raw) => idOf(memberOf(raw, "appid")) !== undefined);
  // A library the client has not loaded yet looks like one with no apps.
  if (apps.length === 0) return undefined;
  const lists = apps.flatMap((raw) => tagIdsOf(raw) ?? []);
  const tagged = lists.filter((ids) => ids.size > 0).length;
  const tags = [...carriedBy(lists)]
    .sort(([one], [other]) => one - other)
    .map(([id, carriers]): LibraryTag => held({ id, name: nameOf(id), apps: carriers }));
  return Object.freeze({
    tags: Object.freeze(tags),
    apps: apps.length,
    tagged,
    untagged: lists.length - tagged,
    unread: apps.length - lists.length,
    unnamed: tags.filter((tag) => tag.name === undefined).length,
  });
}
