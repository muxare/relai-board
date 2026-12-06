import { allowlistedRepos } from '../nightshift/allowlist';
import { sourcesOf, tiersOf, verifyCommand } from '../nightshift/proposal';
import {
  oldestFirst,
  promote,
  promoteBlocker,
  reject,
  triageQuery,
} from '../nightshift/triage';
import type { SearchIssue } from '../types/github';
import { IssueList } from './IssueList';
import { repoFromUrl, type RowAction, type Widget } from './types';

const promoteAction: RowAction<SearchIssue> = {
  id: 'promote',
  label: '▲ Promote',
  title: 'Label night:ready for the night shift',
  disabledReason: promoteBlocker,
  removesRow: true,
  run: (row, ctx) =>
    promote(
      ctx.api,
      repoFromUrl(row.repository_url),
      row.number,
      row.labels.some((l) => l.name === 'night:ready'),
    ),
};

const rejectAction: RowAction<SearchIssue> = {
  id: 'reject',
  label: '✕ Reject',
  title: 'Close as not planned',
  ask: (row) =>
    `Reject #${row.number} in ${repoFromUrl(row.repository_url)}? ` +
    'Optional one-line reason, posted as a comment:',
  removesRow: true,
  run: (row, ctx, reason) =>
    reject(ctx.api, repoFromUrl(row.repository_url), row.number, reason),
};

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
    description:
      'Open proposals in the night-shift allowlist, oldest first. Promote queues one for tonight.',
    fetch: async ({ api }) => {
      const query = triageQuery(repos);
      if (!query) return [];
      return oldestFirst(
        await api.searchIssues(query, {
          perPage: 100,
          sort: 'created',
          order: 'asc',
        }),
      );
    },
    render: (items, ctx) => (
      <IssueList
        items={items}
        ageFrom="created"
        extra={triageCells}
        actions={[promoteAction, rejectAction]}
        ctx={ctx}
      />
    ),
    empty: (items) => items.length === 0,
  };
}
