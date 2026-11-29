import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import type { GitHubAPI } from '../api/github';
import { QueueSize } from './QueueSize';

function apiCounting(...counts: number[]) {
  const countIssues = vi.fn();
  counts.forEach((n) => countIssues.mockResolvedValueOnce(n));
  return { countIssues, api: { countIssues } as unknown as GitHubAPI };
}

async function mount(api: GitHubAPI, refreshKey = 0, repos = ['o/a']) {
  let result!: ReturnType<typeof render>;
  await act(async () => {
    result = render(
      <QueueSize
        api={api}
        refreshKey={refreshKey}
        repos={repos}
        capacity={3}
      />,
    );
  });
  return result;
}

const counter = () => screen.getByText(/ready for tonight/);

describe('QueueSize', () => {
  it('counts night:ready issues in the allowlist against the capacity', async () => {
    const { api, countIssues } = apiCounting(2);
    await mount(api);
    expect(countIssues).toHaveBeenCalledWith(
      'is:issue is:open label:"night:ready" repo:o/a',
    );
    expect(counter().textContent).toBe('2 ready for tonight / capacity 3');
    expect(counter().className).not.toContain('over');
  });

  it('is not amber at exactly the capacity, and is above it', async () => {
    const { api } = apiCounting(3, 4);
    const { rerender } = await mount(api);
    expect(counter().className).not.toContain('over');
    await act(async () => {
      rerender(
        <QueueSize api={api} refreshKey={1} repos={['o/a']} capacity={3} />,
      );
    });
    expect(counter().textContent).toBe('4 ready for tonight / capacity 3');
    expect(counter().className).toContain('over');
  });

  it('shows the error instead of a count', async () => {
    const countIssues = vi.fn(() => Promise.reject(new Error('rate limited')));
    await mount({ countIssues } as unknown as GitHubAPI);
    expect(counter().textContent).toBe('⚠ ready for tonight / capacity 3');
    expect(counter().title).toBe('rate limited');
  });
});
