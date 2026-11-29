import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { GitHubAPI } from '../api/github';
import { NIGHTSHIFT_LABELS } from '../labels/styles';
import { LabelSync } from './LabelSync';

/** Repos named in `existing` have every label; those in `broken` cannot be read. */
function makeApi(existing: string[] = [], broken: string[] = []) {
  const createLabel = vi.fn(() => Promise.resolve({ name: '', color: '' }));
  const forRepo = vi.fn((repo: string) => ({
    getLabels: () =>
      broken.includes(repo)
        ? Promise.reject(new Error('GitHub API 404'))
        : Promise.resolve(
            existing.includes(repo)
              ? NIGHTSHIFT_LABELS.map((name) => ({ name, color: '' }))
              : [],
          ),
    createLabel,
  }));
  return { api: { forRepo } as unknown as GitHubAPI, createLabel, forRepo };
}

const button = () => screen.getByRole('button') as HTMLButtonElement;

describe('LabelSync', () => {
  it('shows a result per repo and goes on after a failed one', async () => {
    const { api, createLabel } = makeApi(['o/full'], ['o/broken']);
    render(<LabelSync api={api} repos={['o/broken', 'o/new', 'o/full']} />);
    await act(async () => {
      fireEvent.click(button());
    });

    const rows = screen.getAllByRole('listitem').map((r) => r.textContent);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatch(/^o\/broken failedGitHub API 404$/);
    expect(rows[1]).toContain('o/new created (8 created, 0 already present');
    expect(rows[2]).toContain('o/full already present (0 created, 8 already');
    expect(createLabel).toHaveBeenCalledTimes(NIGHTSHIFT_LABELS.length);
  });

  it('is disabled while it runs', async () => {
    const { api, createLabel } = makeApi();
    let finish!: () => void;
    createLabel.mockReturnValueOnce(
      new Promise((res) => {
        finish = () => res({ name: '', color: '' });
      }),
    );
    render(<LabelSync api={api} repos={['o/new']} />);
    await act(async () => {
      fireEvent.click(button());
    });
    expect(button().disabled).toBe(true);

    await act(async () => finish());
    expect(button().disabled).toBe(false);
  });

  it('is disabled when the allowlist is empty', () => {
    const { api, forRepo } = makeApi();
    render(<LabelSync api={api} repos={[]} />);
    expect(button().disabled).toBe(true);
    expect(forRepo).not.toHaveBeenCalled();
  });
});
