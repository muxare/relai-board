import { describe, expect, it } from 'vitest';
import type { Repo } from '../types/github';
import { buildRepoSections, needsRemoteSearch } from './repoList';

function repos(...names: string[]): Repo[] {
  return names.map((full_name) => ({
    full_name,
    description: null,
    private: false,
  }));
}

describe('needsRemoteSearch', () => {
  const five = repos(
    'me/app-a',
    'me/app-b',
    'me/app-c',
    'me/app-d',
    'me/APP-e',
  );

  it('skips queries shorter than two characters', () => {
    expect(needsRemoteSearch('', null)).toBe(false);
    expect(needsRemoteSearch('a', null)).toBe(false);
  });

  it('searches a two-character query with no loaded repos', () => {
    expect(needsRemoteSearch('ab', null)).toBe(true);
  });

  it('skips when five or more loaded repos match, case-insensitively', () => {
    expect(needsRemoteSearch('App', five)).toBe(false);
  });

  it('searches when fewer than five loaded repos match', () => {
    expect(needsRemoteSearch('app', five.slice(0, 4))).toBe(true);
    expect(needsRemoteSearch('app-a', five)).toBe(true);
  });
});

describe('buildRepoSections', () => {
  it('returns everything unfiltered for an empty query', () => {
    const s = buildRepoSections(['me/r'], repos('me/a', 'me/b'), [], '');
    expect(s.recent).toEqual(['me/r']);
    expect(s.all).toEqual(['me/a', 'me/b']);
    expect(s.flat).toEqual(['me/r', 'me/a', 'me/b']);
  });

  it('filters both sections case-insensitively', () => {
    const s = buildRepoSections(
      ['me/Board', 'me/other'],
      repos('me/board-api', 'me/x'),
      [],
      'BOARD',
    );
    expect(s.recent).toEqual(['me/Board']);
    expect(s.all).toEqual(['me/board-api']);
  });

  it('merges loaded and searched repos without duplicates, loaded first', () => {
    const s = buildRepoSections(
      [],
      repos('me/a', 'me/b'),
      repos('you/c', 'me/a'),
      '',
    );
    expect(s.all).toEqual(['me/a', 'me/b', 'you/c']);
  });

  it('leaves recent repos out of the all section', () => {
    const s = buildRepoSections(['me/b'], repos('me/a', 'me/b'), [], '');
    expect(s.all).toEqual(['me/a']);
    expect(s.flat).toEqual(['me/b', 'me/a']);
  });

  it('treats missing loaded repos as empty', () => {
    const s = buildRepoSections([], null, repos('you/c'), '');
    expect(s.all).toEqual(['you/c']);
  });
});
