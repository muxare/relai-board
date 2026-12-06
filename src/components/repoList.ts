import type { Repo } from '../types/github';

/** Queries shorter than this never reach the search API. */
export const MIN_SEARCH_LENGTH = 2;
/** With at least this many local matches the user's own repos are enough. */
export const LOCAL_MATCH_THRESHOLD = 5;

export interface RepoSections {
  recent: string[];
  all: string[];
  /** recent followed by all: the order keyboard navigation walks. */
  flat: string[];
}

/**
 * Whether a query should go to the search API: it must be long enough and
 * the already-loaded repositories must not match it well.
 */
export function needsRemoteSearch(
  query: string,
  allRepos: Repo[] | null,
): boolean {
  if (query.length < MIN_SEARCH_LENGTH) return false;
  const lower = query.toLowerCase();
  const localMatches = (allRepos ?? []).filter((r) =>
    r.full_name.toLowerCase().includes(lower),
  );
  return localMatches.length < LOCAL_MATCH_THRESHOLD;
}

/**
 * Builds the two dropdown sections. Both are filtered case-insensitively by
 * the query; "all" merges loaded and searched repositories, drops duplicates
 * and leaves out anything already shown under "recent".
 */
export function buildRepoSections(
  recent: string[],
  allRepos: Repo[] | null,
  searchResults: Repo[],
  query: string,
): RepoSections {
  const lowerQuery = query.toLowerCase();
  const filterByQuery = (list: string[]) =>
    lowerQuery
      ? list.filter((n) => n.toLowerCase().includes(lowerQuery))
      : list;

  const recentSection = filterByQuery(recent);
  const seenNames = new Set(recentSection);
  const mergedAll = [
    ...(allRepos ?? []).map((r) => r.full_name),
    ...searchResults.map((r) => r.full_name),
  ];
  const allSection = Array.from(new Set(filterByQuery(mergedAll))).filter(
    (n) => !seenNames.has(n),
  );

  return {
    recent: recentSection,
    all: allSection,
    flat: [...recentSection, ...allSection],
  };
}
