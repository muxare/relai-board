import { describe, expect, it } from 'vitest';
import type { SearchIssue } from '../types/github';
import { oldestFirst, triageQuery } from './triage';

function issue(labels: string[], created_at = '2026-11-20T00:00:00Z') {
  return {
    labels: labels.map((name) => ({ name, color: '' })),
    created_at,
  } as SearchIssue;
}

describe('queries', () => {
  it('scopes the search to the repos and none for an empty list', () => {
    expect(triageQuery(['o/a', 'o/b'])).toBe(
      'is:issue is:open label:proposed repo:o/a repo:o/b',
    );
    expect(triageQuery([])).toBeNull();
  });

  it('sorts oldest first', () => {
    const rows = [
      issue([], '2026-11-22T00:00:00Z'),
      issue([], '2026-11-01T00:00:00Z'),
    ];
    expect(oldestFirst(rows).map((r) => r.created_at)).toEqual([
      '2026-11-01T00:00:00Z',
      '2026-11-22T00:00:00Z',
    ]);
  });
});
