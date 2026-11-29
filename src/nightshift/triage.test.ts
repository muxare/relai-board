import { describe, expect, it, vi } from 'vitest';
import type { GitHubAPI } from '../api/github';
import type { SearchIssue } from '../types/github';
import {
  oldestFirst,
  promote,
  promoteBlocker,
  readyQuery,
  reject,
  triageQuery,
} from './triage';

function issue(labels: string[], created_at = '2026-11-20T00:00:00Z') {
  return {
    labels: labels.map((name) => ({ name, color: '' })),
    created_at,
  } as SearchIssue;
}

/** An API that records each call in order and fails the ones named. */
function makeApi(failing: string[] = []) {
  const log: string[] = [];
  const step = (name: string) =>
    vi.fn((...args: unknown[]) => {
      const entry = `${name} ${args.slice(2).flat().join(',')}`.trim();
      log.push(entry);
      return failing.includes(entry)
        ? Promise.reject(new Error(`${entry} failed`))
        : Promise.resolve();
    });
  const api = {
    addLabels: step('add'),
    removeLabel: step('remove'),
    closeIssue: step('close'),
    addComment: step('comment'),
  };
  return { log, api: api as unknown as GitHubAPI };
}

describe('queries', () => {
  it('scopes both searches to the repos and none for an empty list', () => {
    expect(triageQuery(['o/a', 'o/b'])).toBe(
      'is:issue is:open label:proposed repo:o/a repo:o/b',
    );
    expect(readyQuery(['o/a'])).toBe(
      'is:issue is:open label:"night:ready" repo:o/a',
    );
    expect(triageQuery([])).toBeNull();
    expect(readyQuery([])).toBeNull();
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

describe('promoteBlocker', () => {
  it.each([
    [['A1'], null],
    [['A2', 'proposed'], null],
    [['A3'], 'A3 needs a human'],
    [['A1', 'A3'], 'A3 needs a human'],
    [[], 'No tier label'],
    [['A1', 'A2'], 'More than one tier'],
  ])('%j → %s', (labels, expected) => {
    expect(promoteBlocker(issue(labels))).toBe(expected);
  });
});

describe('promote', () => {
  it('adds night:ready before removing proposed', async () => {
    const { log, api } = makeApi();
    await promote(api, 'o/a', 7);
    expect(log).toEqual(['add night:ready', 'remove proposed']);
  });

  it('takes night:ready off again when proposed cannot be removed', async () => {
    const { log, api } = makeApi(['remove proposed']);
    await expect(promote(api, 'o/a', 7)).rejects.toThrow('remove proposed');
    expect(log).toEqual([
      'add night:ready',
      'remove proposed',
      'remove night:ready',
    ]);
  });

  it('changes nothing else when adding fails', async () => {
    const { log, api } = makeApi(['add night:ready']);
    await expect(promote(api, 'o/a', 7)).rejects.toThrow();
    expect(log).toEqual(['add night:ready']);
  });
});

describe('promote when the issue was already ready', () => {
  it('keeps night:ready when proposed cannot be removed', async () => {
    const { log, api } = makeApi(['remove proposed']);
    await expect(promote(api, 'o/a', 7, true)).rejects.toThrow();
    expect(log).toEqual(['add night:ready', 'remove proposed']);
  });

  it('says so when the rollback fails too', async () => {
    const { api } = makeApi(['remove proposed', 'remove night:ready']);
    await expect(promote(api, 'o/a', 7)).rejects.toThrow(
      /remove proposed failed; undoing it also failed/,
    );
  });
});

describe('reject', () => {
  it('removes proposed, closes as not planned, then posts the reason', async () => {
    const { log, api } = makeApi();
    await reject(api, 'o/a', 7, 'duplicate of #3');
    expect(log).toEqual([
      'remove proposed',
      'close not_planned',
      'comment Rejected in triage: duplicate of #3',
    ]);
  });

  it('posts no comment without a reason', async () => {
    const { log, api } = makeApi();
    await reject(api, 'o/a', 7);
    expect(log).toEqual(['remove proposed', 'close not_planned']);
  });

  it('posts nothing and puts proposed back when closing fails', async () => {
    const { log, api } = makeApi(['close not_planned']);
    await expect(reject(api, 'o/a', 7, 'x')).rejects.toThrow();
    expect(log).toEqual([
      'remove proposed',
      'close not_planned',
      'add proposed',
    ]);
  });

  it('posts nothing when it may not change labels', async () => {
    const { log, api } = makeApi(['remove proposed']);
    await expect(reject(api, 'o/a', 7, 'x')).rejects.toThrow();
    expect(log).toEqual(['remove proposed']);
  });

  it('reports a reason that could not be posted after rejecting', async () => {
    const { api } = makeApi(['comment Rejected in triage: x']);
    await expect(reject(api, 'o/a', 7, 'x')).rejects.toThrow(
      /^Rejected, but the reason was not posted/,
    );
  });
});
