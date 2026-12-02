import { describe, expect, it } from 'vitest';
import { buildRepoSections, shouldSearchRemote } from './repoList';

const repos = (...names: string[]) => names.map((full_name) => ({ full_name }));

describe('shouldSearchRemote', () => {
  it('does not search for a query shorter than two characters', () => {
    expect(shouldSearchRemote('', repos())).toBe(false);
    expect(shouldSearchRemote('a', repos())).toBe(false);
  });

  it('does not search when five or more local repos match', () => {
    const own = repos('me/ab1', 'me/ab2', 'me/ab3', 'me/ab4', 'me/ab5');
    expect(shouldSearchRemote('ab', own)).toBe(false);
  });

  it('searches when fewer than five local repos match', () => {
    const own = repos('me/ab1', 'me/ab2', 'me/ab3', 'me/ab4', 'me/xy');
    expect(shouldSearchRemote('ab', own)).toBe(true);
  });

  it('matches local repos case-insensitively', () => {
    const own = repos('me/AB1', 'me/Ab2', 'me/aB3', 'me/ab4', 'ME/AB5');
    expect(shouldSearchRemote('aB', own)).toBe(false);
  });

  it('searches when the user repos have not loaded yet', () => {
    expect(shouldSearchRemote('ab', null)).toBe(true);
  });
});

describe('buildRepoSections', () => {
  it('lists everything when the query is empty', () => {
    const s = buildRepoSections(['me/r'], repos('me/a', 'me/b'), [], '');
    expect(s.flat).toEqual(['me/r', 'me/a', 'me/b']);
  });

  it('leaves recent repos out of the all section', () => {
    const s = buildRepoSections(['me/a'], repos('me/a', 'me/b'), [], '');
    expect(s.recent.map((e) => e.name)).toEqual(['me/a']);
    expect(s.all.map((e) => e.name)).toEqual(['me/b']);
  });

  it('merges search results with own repos without duplicates', () => {
    const s = buildRepoSections(
      [],
      repos('me/a', 'me/b'),
      repos('me/b', 'org/c'),
      '',
    );
    expect(s.all.map((e) => e.name)).toEqual(['me/a', 'me/b', 'org/c']);
  });

  it('filters both sections by the query, case-insensitively', () => {
    const s = buildRepoSections(
      ['me/Board', 'me/other'],
      repos('me/board-x', 'me/nope'),
      repos('org/BOARD'),
      'board',
    );
    expect(s.flat).toEqual(['me/Board', 'me/board-x', 'org/BOARD']);
  });

  it('handles repos that have not loaded yet', () => {
    const s = buildRepoSections(['me/r'], null, [], '');
    expect(s.flat).toEqual(['me/r']);
    expect(s.all).toEqual([]);
  });

  it('gives every entry its position in the flat list', () => {
    const s = buildRepoSections(
      ['me/r1', 'me/r2'],
      repos('me/a', 'me/r1', 'me/b'),
      repos('org/c'),
      '',
    );
    for (const e of [...s.recent, ...s.all]) {
      expect(s.flat[e.index]).toBe(e.name);
    }
    expect([...s.recent, ...s.all].map((e) => e.index)).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });
});
