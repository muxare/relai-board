import type { Repo } from '../types/github';

/** Shortest query that is worth sending to the GitHub search API. */
export const MIN_REMOTE_QUERY = 2;
/** With this many local matches the user's own repos are enough. */
export const ENOUGH_LOCAL_MATCHES = 5;

type NamedRepo = Pick<Repo, 'full_name'>;

export interface RepoEntry {
  name: string;
  /** Position in `flat`, which keyboard navigation and highlighting use. */
  index: number;
}

export interface RepoSections {
  recent: RepoEntry[];
  all: RepoEntry[];
  flat: string[];
}

/**
 * Whether a query should go to the remote search: it must be long enough,
 * and the user's own repos must not already match it well.
 */
export function shouldSearchRemote(
  query: string,
  repos: NamedRepo[] | null,
): boolean {
  if (query.length < MIN_REMOTE_QUERY) return false;
  const lower = query.toLowerCase();
  const localMatches = (repos ?? []).filter((r) =>
    r.full_name.toLowerCase().includes(lower),
  );
  return localMatches.length < ENOUGH_LOCAL_MATCHES;
}

/**
 * Builds the two dropdown sections. Recent repos come first; the "all"
 * section merges the user's repos with search results, without duplicates
 * and without anything already shown as recent. Each entry carries its
 * index in the flat list.
 */
export function buildRepoSections(
  recent: string[],
  allRepos: NamedRepo[] | null,
  searchResults: NamedRepo[],
  query: string,
): RepoSections {
  const lowerQuery = query.toLowerCase();
  const filterByQuery = (list: string[]) =>
    lowerQuery
      ? list.filter((n) => n.toLowerCase().includes(lowerQuery))
      : list;

  const recentNames = filterByQuery(recent);
  const seenNames = new Set(recentNames);
  const mergedAll = [
    ...(allRepos ?? []).map((r) => r.full_name),
    ...searchResults.map((r) => r.full_name),
  ];
  const allNames = Array.from(new Set(filterByQuery(mergedAll))).filter(
    (n) => !seenNames.has(n),
  );

  return {
    recent: recentNames.map((name, i) => ({ name, index: i })),
    all: allNames.map((name, i) => ({
      name,
      index: recentNames.length + i,
    })),
    flat: [...recentNames, ...allNames],
  };
}
