import type { SearchIssue } from '../types/github';

/** The search for open proposals in `repos`, or null when there are none. */
export function triageQuery(repos: string[]): string | null {
  if (repos.length === 0) return null;
  return `is:issue is:open label:proposed ${repos.map((r) => `repo:${r}`).join(' ')}`;
}

export function oldestFirst(items: SearchIssue[]): SearchIssue[] {
  return items.slice().sort((a, b) => a.created_at.localeCompare(b.created_at));
}
