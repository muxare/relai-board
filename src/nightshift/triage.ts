import type { GitHubAPI } from '../api/github';
import type { SearchIssue } from '../types/github';
import { tiersOf } from './proposal';

/** The search for open proposals in `repos`, or null when there are none. */
export function triageQuery(repos: string[]): string | null {
  if (repos.length === 0) return null;
  return `is:issue is:open label:proposed ${repos.map((r) => `repo:${r}`).join(' ')}`;
}

/** The search for issues waiting for the runner in `repos`, or null. */
export function readyQuery(repos: string[]): string | null {
  if (repos.length === 0) return null;
  return `is:issue is:open label:"night:ready" ${repos.map((r) => `repo:${r}`).join(' ')}`;
}

export function oldestFirst(items: SearchIssue[]): SearchIssue[] {
  return items.slice().sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/**
 * Why a proposal cannot be promoted, or null when it can. The runner selects on
 * the tier label, so a proposal needs exactly one, and A3 is never unattended.
 */
export function promoteBlocker(row: SearchIssue): string | null {
  const tiers = tiersOf(row.labels);
  if (tiers.includes('A3')) return 'A3 needs a human';
  if (tiers.length === 0) return 'No tier label';
  if (tiers.length > 1) return 'More than one tier';
  return null;
}

/**
 * Swaps `proposed` for `night:ready`. The new label is added first, so that a
 * failure never leaves an issue with neither. If removing `proposed` fails, the
 * label is taken off again, unless the issue already had it.
 */
export async function promote(
  api: GitHubAPI,
  repo: string,
  number: number,
  alreadyReady = false,
): Promise<void> {
  await api.addLabels(repo, number, ['night:ready']);
  try {
    await api.removeLabel(repo, number, 'proposed');
  } catch (err) {
    if (alreadyReady) throw err;
    await undo(err, () => api.removeLabel(repo, number, 'night:ready'));
  }
}

/**
 * Closes a proposal as not planned, then posts the reason. Closing and removing
 * labels need triage rights while anyone may comment, so the comment comes last:
 * a refused rejection never leaves a "Rejected" comment behind. If closing fails
 * after `proposed` was removed, the label is put back.
 */
export async function reject(
  api: GitHubAPI,
  repo: string,
  number: number,
  reason = '',
): Promise<void> {
  await api.removeLabel(repo, number, 'proposed');
  try {
    await api.closeIssue(repo, number, 'not_planned');
  } catch (err) {
    await undo(err, () => api.addLabels(repo, number, ['proposed']));
  }
  if (!reason) return;
  try {
    await api.addComment(repo, number, `Rejected in triage: ${reason}`);
  } catch (err) {
    throw new Error(
      `Rejected, but the reason was not posted: ${(err as Error).message}`,
    );
  }
}

/** Runs a rollback after `err` and rethrows, saying if the rollback failed. */
async function undo(
  err: unknown,
  rollback: () => Promise<void>,
): Promise<never> {
  try {
    await rollback();
  } catch (rollbackErr) {
    throw new Error(
      `${(err as Error).message}; undoing it also failed, so the labels are ` +
        `half changed: ${(rollbackErr as Error).message}`,
    );
  }
  throw err;
}
