import { useEffect, useState, type ReactNode } from 'react';
import type { SearchIssue } from '../types/github';
import { repoFromUrl } from './types';
import type { RowAction, WidgetRenderContext } from './types';

interface IssueListProps {
  items: SearchIssue[];
  highlightStaleDays?: number;
  actions?: RowAction<SearchIssue>[];
  ctx?: WidgetRenderContext;
  /** Which timestamp the age counts from. Defaults to the last update. */
  ageFrom?: 'updated' | 'created';
  /** Extra cells shown between the title and the age. */
  extra?: (row: SearchIssue) => ReactNode;
}

function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

export function IssueList({
  items,
  highlightStaleDays,
  actions,
  ctx,
  ageFrom = 'updated',
  extra,
}: IssueListProps) {
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<Record<string, string>>({});
  // Rows hidden by an action that removes them. A successful one stays hidden
  // until a fetch no longer returns it, because the search index can lag.
  const [hidden, setHidden] = useState<Record<string, boolean>>({});

  // Forget the state of rows that are gone, so a row that returns starts clean.
  useEffect(() => {
    const present = (k: string) =>
      items.some((it) => k === it.html_url || k.startsWith(`${it.html_url}:`));
    const prune = <T,>(prev: Record<string, T>) => {
      const kept = Object.entries(prev).filter(([k]) => present(k));
      return kept.length === Object.keys(prev).length
        ? prev
        : Object.fromEntries(kept);
    };
    setError(prune);
    setHidden(prune);
  }, [items]);

  async function runAction(action: RowAction<SearchIssue>, row: SearchIssue) {
    if (!ctx) return;
    if (action.confirm && !window.confirm(action.confirm(row))) return;
    let input: string | undefined;
    if (action.ask) {
      const answer = window.prompt(action.ask(row), '');
      if (answer === null) return;
      input = answer.trim();
    }
    const key = `${row.html_url}:${action.id}`;
    setBusy((b) => ({ ...b, [key]: true }));
    setError((e) => ({ ...e, [key]: '' }));
    if (action.removesRow) setHidden((h) => ({ ...h, [row.html_url]: true }));
    try {
      await action.run(row, ctx, input);
      // Stay busy until the refetch is done, so that the action cannot be fired
      // again on a row that is about to disappear.
      await ctx.refresh();
    } catch (e) {
      if (action.removesRow)
        setHidden((h) => ({ ...h, [row.html_url]: false }));
      setError((s) => ({ ...s, [key]: (e as Error).message }));
    } finally {
      setBusy((b) => ({ ...b, [key]: false }));
    }
  }

  if (items.length > 0 && items.every((it) => hidden[it.html_url])) {
    return <div className="widget-placeholder">Nothing to show.</div>;
  }

  return (
    <ul className="widget-issue-list">
      {items
        .filter((it) => !hidden[it.html_url])
        .map((it) => {
          const repo = repoFromUrl(it.repository_url);
          const isPr = !!it.pull_request;
          const age = daysSince(
            ageFrom === 'created' ? it.created_at : it.updated_at,
          );
          const stale =
            highlightStaleDays !== undefined && age >= highlightStaleDays;
          const rowKey = it.html_url;
          const visibleActions =
            actions && ctx
              ? actions.filter((a) => (a.visible ? a.visible(it, ctx) : true))
              : [];
          const rowError = Object.entries(error).find(
            ([k, v]) => k.startsWith(`${rowKey}:`) && v,
          );
          return (
            <li key={rowKey} className="widget-issue-row">
              <a
                className="widget-issue-link"
                href={it.html_url}
                target="_blank"
                rel="noreferrer"
              >
                <span className="widget-issue-repo">{repo}</span>
                <span className="widget-issue-num">
                  #{it.number}
                  {isPr && it.draft ? ' (draft)' : ''}
                </span>
                <span className="widget-issue-title">{it.title}</span>
              </a>
              {extra && <span className="widget-issue-extra">{extra(it)}</span>}
              <span
                className={`widget-issue-age${stale ? ' stale' : ''}`}
                title={`${ageFrom === 'created' ? 'Created' : 'Updated'} ${
                  ageFrom === 'created' ? it.created_at : it.updated_at
                }`}
              >
                {age === 0 ? 'today' : `${age}d`}
              </span>
              {visibleActions.length > 0 && (
                <span className="widget-issue-actions">
                  {visibleActions.map((a) => {
                    const key = `${rowKey}:${a.id}`;
                    const reason = a.disabledReason?.(it) ?? null;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        className="btn btn-xs"
                        title={reason ?? a.title ?? a.label}
                        disabled={!!busy[key] || reason !== null}
                        onClick={() => runAction(a, it)}
                      >
                        {busy[key] ? '…' : (reason ?? a.label)}
                      </button>
                    );
                  })}
                </span>
              )}
              {rowError && (
                <span className="widget-issue-error" title={rowError[1]}>
                  ⚠
                </span>
              )}
            </li>
          );
        })}
    </ul>
  );
}
