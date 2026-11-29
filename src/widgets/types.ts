import type { ReactNode } from 'react';
import type { GitHubAPI } from '../api/github';
import type { SearchIssue, Viewer } from '../types/github';

export interface WidgetContext {
  api: GitHubAPI;
  viewer: Viewer;
  pinnedRepos: string[];
}

/** What a widget can use while rendering; `fetch` must not trigger a refresh. */
export interface WidgetRenderContext extends WidgetContext {
  /** Refetches this widget. Resolves when done and never rejects. */
  refresh: () => Promise<void>;
}

export interface RowAction<TRow> {
  id: string;
  label: string;
  title?: string;
  /** Optional predicate; row hides this action when it returns false. */
  visible?: (row: TRow, ctx: WidgetContext) => boolean;
  /** Optional confirm prompt shown before running. */
  confirm?: (row: TRow) => string;
  /**
   * Optional one-line input asked for before running; its answer, possibly
   * empty, is passed to `run`. Cancelling the prompt cancels the action.
   */
  ask?: (row: TRow) => string;
  /** When it returns a reason, the button is disabled and shows the reason. */
  disabledReason?: (row: TRow) => string | null;
  /**
   * The action takes the row out of the widget's results, so the row is hidden
   * as soon as the action starts and shown again only if it fails.
   */
  removesRow?: boolean;
  run: (row: TRow, ctx: WidgetContext, input?: string) => Promise<void>;
}

export interface Widget<TData> {
  id: string;
  title: string;
  description?: string;
  fetch: (ctx: WidgetContext) => Promise<TData>;
  render: (data: TData, ctx: WidgetRenderContext) => ReactNode;
  empty?: (data: TData) => boolean;
}

export function repoFromUrl(repository_url: string): string {
  return repository_url.replace('https://api.github.com/repos/', '');
}

export function searchIssueRows(items: SearchIssue[]): SearchIssue[] {
  return items.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}
