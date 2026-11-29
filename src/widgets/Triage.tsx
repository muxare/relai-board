import { allowlistedRepos } from '../nightshift/allowlist';
import { sourcesOf, tiersOf, verifyCommand } from '../nightshift/proposal';
import { oldestFirst, triageQuery } from '../nightshift/triage';
import type { SearchIssue } from '../types/github';
import { IssueList } from './IssueList';
import type { Widget } from './types';

/** A plain function rather than a component, so this file stays refreshable. */
function triageCells(row: SearchIssue) {
  const tiers = tiersOf(row.labels);
  const sources = sourcesOf(row.labels);
  const verified = verifyCommand(row.body) !== null;
  return (
    <>
      <span className="triage-src">{sources.join(' ') || 'no src'}</span>
      <span className="triage-tier">{tiers.join(' ') || 'no tier'}</span>
      {!verified && (
        <span
          className="triage-unverified"
          title='The body has no "Verify with" command, so the runner will refuse it'
        >
          no Verify with
        </span>
      )}
    </>
  );
}

export function makeTriageWidget(
  repos: string[] = allowlistedRepos,
): Widget<SearchIssue[]> {
  return {
    id: 'triage',
    title: 'Triage',
    description: 'Open proposals in the night-shift allowlist, oldest first.',
    fetch: async ({ api }) => {
      const query = triageQuery(repos);
      if (!query) return [];
      return oldestFirst(await api.searchIssues(query, 100, 'created', 'asc'));
    },
    render: (items) => (
      <IssueList items={items} ageFrom="created" extra={triageCells} />
    ),
    empty: (items) => items.length === 0,
  };
}
