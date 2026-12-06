import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { GitHubAPI } from '../api/github';
import type { SearchIssue } from '../types/github';
import { makeTriageWidget } from './Triage';

const VERIFIED = '## Verify with\n\n```sh\nnpm test\n```\n';

function proposal(
  number: number,
  created_at: string,
  labels: string[],
  body: string | null = VERIFIED,
): SearchIssue {
  return {
    number,
    title: `Proposal ${number}`,
    state: 'open',
    html_url: `https://github.com/o/a/issues/${number}`,
    repository_url: 'https://api.github.com/repos/o/a',
    updated_at: '2026-11-28T00:00:00Z',
    created_at,
    user: null,
    labels: ['proposed', ...labels].map((name) => ({ name, color: '' })),
    body,
  };
}

const viewer = { login: 'me', avatar_url: '', name: null };

function setup(rows: SearchIssue[], overrides: Partial<GitHubAPI> = {}) {
  const searchIssues = vi.fn(() => Promise.resolve(rows));
  const api = {
    searchIssues,
    addLabels: vi.fn(() => Promise.resolve()),
    removeLabel: vi.fn(() => Promise.resolve()),
    closeIssue: vi.fn(() => Promise.resolve()),
    addComment: vi.fn(() => Promise.resolve()),
    ...overrides,
  } as unknown as GitHubAPI;
  const widget = makeTriageWidget(['o/a', 'o/b']);
  const ctx = { api, viewer, pinnedRepos: [] };
  const refresh = vi.fn(() => Promise.resolve());
  return { api, searchIssues, widget, ctx, refresh };
}

async function show(s: ReturnType<typeof setup>) {
  const data = await s.widget.fetch(s.ctx);
  render(<>{s.widget.render(data, { ...s.ctx, refresh: s.refresh })}</>);
  return data;
}

function row(title: string) {
  return within(screen.getByText(title).closest('li')!);
}

afterEach(() => vi.restoreAllMocks());

describe('Triage widget', () => {
  it('searches open proposals in the allowlisted repos and sorts oldest first', async () => {
    const s = setup([
      proposal(2, '2026-11-25T00:00:00Z', ['A1']),
      proposal(1, '2026-11-02T00:00:00Z', ['A2']),
    ]);
    const data = await show(s);
    expect(s.searchIssues).toHaveBeenCalledWith(
      'is:issue is:open label:proposed repo:o/a repo:o/b',
      { perPage: 100, sort: 'created', order: 'asc' },
    );
    expect(data.map((d) => d.number)).toEqual([1, 2]);
    const titles = screen
      .getAllByText(/^Proposal \d$/)
      .map((e) => e.textContent);
    expect(titles).toEqual(['Proposal 1', 'Proposal 2']);
  });

  it('fetches nothing for an empty allowlist', async () => {
    const s = setup([]);
    const widget = makeTriageWidget([]);
    await expect(widget.fetch(s.ctx)).resolves.toEqual([]);
    expect(s.searchIssues).not.toHaveBeenCalled();
  });

  it('shows source and tier, and flags only rows without Verify with', async () => {
    const s = setup([
      proposal(1, '2026-11-02T00:00:00Z', ['A1', 'src:smellfix']),
      proposal(2, '2026-11-03T00:00:00Z', ['A2'], 'No command here'),
    ]);
    await show(s);
    expect(row('Proposal 1').getByText('src:smellfix')).toBeTruthy();
    expect(row('Proposal 1').getByText('A1')).toBeTruthy();
    expect(row('Proposal 1').queryByText('no Verify with')).toBeNull();
    expect(row('Proposal 2').getByText('no Verify with')).toBeTruthy();
    expect(row('Proposal 2').getByText('no src')).toBeTruthy();
  });

  it('disables Promote for A3 and says why', async () => {
    const s = setup([proposal(1, '2026-11-02T00:00:00Z', ['A3'])]);
    await show(s);
    const button = row('Proposal 1').getByRole('button', {
      name: 'A3 needs a human',
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('hides a promoted row at once and refreshes', async () => {
    let finish!: () => void;
    const s = setup([proposal(1, '2026-11-02T00:00:00Z', ['A1'])], {
      addLabels: vi.fn(
        () =>
          new Promise<void>((res) => {
            finish = res;
          }),
      ),
    });
    await show(s);
    await act(async () => {
      fireEvent.click(screen.getByText('▲ Promote'));
    });
    expect(screen.queryByText('Proposal 1')).toBeNull();
    await act(async () => finish());
    expect(s.api.removeLabel).toHaveBeenCalledWith('o/a', 1, 'proposed');
    expect(s.refresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Proposal 1')).toBeNull();
    expect(screen.getByText('Nothing to show.')).toBeTruthy();
  });

  it('keeps an existing night:ready label when the promotion is undone', async () => {
    const s = setup(
      [proposal(1, '2026-11-02T00:00:00Z', ['A1', 'night:ready'])],
      { removeLabel: vi.fn(() => Promise.reject(new Error('forbidden'))) },
    );
    await show(s);
    await act(async () => {
      fireEvent.click(screen.getByText('▲ Promote'));
    });
    expect(s.api.removeLabel).toHaveBeenCalledTimes(1);
    expect(s.api.removeLabel).toHaveBeenCalledWith('o/a', 1, 'proposed');
  });

  it('shows the row again with the error when promoting fails', async () => {
    const s = setup([proposal(1, '2026-11-02T00:00:00Z', ['A1'])], {
      addLabels: vi.fn(() => Promise.reject(new Error('forbidden'))),
    });
    await show(s);
    await act(async () => {
      fireEvent.click(screen.getByText('▲ Promote'));
    });
    expect(screen.getByText('Proposal 1')).toBeTruthy();
    expect(screen.getByTitle('forbidden')).toBeTruthy();
    expect(s.refresh).not.toHaveBeenCalled();
  });

  it('rejects with the reason typed into the prompt', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('  out of scope ');
    const s = setup([proposal(1, '2026-11-02T00:00:00Z', ['A3'])]);
    await show(s);
    await act(async () => {
      fireEvent.click(screen.getByText('✕ Reject'));
    });
    expect(s.api.addComment).toHaveBeenCalledWith(
      'o/a',
      1,
      'Rejected in triage: out of scope',
    );
    expect(s.api.closeIssue).toHaveBeenCalledWith('o/a', 1, 'not_planned');
  });

  it('does nothing when the reject prompt is cancelled', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue(null);
    const s = setup([proposal(1, '2026-11-02T00:00:00Z', ['A1'])]);
    await show(s);
    await act(async () => {
      fireEvent.click(screen.getByText('✕ Reject'));
    });
    expect(s.api.closeIssue).not.toHaveBeenCalled();
    expect(screen.getByText('Proposal 1')).toBeTruthy();
  });
});
